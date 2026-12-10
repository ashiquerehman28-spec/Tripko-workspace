import "server-only";

import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/sales";

export type CrStatus = "wait" | "ready" | "sent" | "done";
export const CR_STATUS: Record<CrStatus, { label: string; cls: string }> = {
  wait: { label: "Waiting for ticket", cls: "bg-[#F1F3F5] text-ink-2" },
  ready: { label: "Ready to send", cls: "bg-warn-soft text-warn" },
  sent: { label: "Sent · call due", cls: "bg-ac-soft text-ac" },
  done: { label: "Sent · called", cls: "bg-ok-soft text-ok" },
};

export type Issue = { id: string; bookingId: string; description: string; status: string; raisedBy: string; createdAt: string };
export type Client = {
  id: string; code: string; contactName: string; contactPhone: string; pax: number; coach: "ac" | "non_ac";
  salesPerson: string; createdAt: string; token: string | null; filled: number;
  tickets: { id: string; leg: "onward" | "return"; pnr: string; carrierNumber: string | null; travelDate: string | null; hasFile: boolean; createdAt: string }[];
  sentAt: string | null; called: boolean; welcomed: boolean; inGroup: boolean; notes: { at: string; text: string; who: string }[];
  issues: Issue[]; status: CrStatus; hasNewTicket: boolean;
};
export type CrBatch = { id: string; code: string; packageName: string; startDate: string; endDate: string; departFrom: string; daysToGo: number; clients: Client[] };

const days = (from: string, to: string) => Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000);

// Batches still to finish (end date today or later), earliest first, with each
// booking's tickets, what client relations has done and open issues.
export async function crBatches(code?: string): Promise<CrBatch[]> {
  const supabase = await createClient();
  const today = todayIST();
  let q = supabase.from("batches").select("id, code, start_date, end_date, depart_from, packages(name)").in("status", ["open", "full", "completed"]).order("start_date");
  q = code ? q.eq("code", code) : q.gte("end_date", today);
  const { data: bs } = await q;
  const batches = (bs ?? []) as unknown as { id: string; code: string; start_date: string; end_date: string; depart_from: string; packages: { name: string } | null }[];
  if (!batches.length) return [];
  const { data: ks } = await supabase.from("booking_overview")
    .select("id, code, batch_id, sales_person_id, contact_name, contact_phone, pax, coach, travellers_filled, created_at")
    .in("batch_id", batches.map((b) => b.id)).order("created_at");
  const bookings = (ks ?? []) as { id: string; code: string; batch_id: string; sales_person_id: string; contact_name: string; contact_phone: string; pax: number; coach: "ac" | "non_ac"; travellers_filled: number; created_at: string }[];
  const ids = bookings.length ? bookings.map((k) => k.id) : ["00000000-0000-0000-0000-000000000000"];
  const [{ data: tb }, { data: tp }, { data: is }, { data: fl }, { data: ps }] = await Promise.all([
    supabase.from("ticket_bookings").select("booking_id, tickets(id, leg, pnr, carrier_number, travel_date, file_path, created_at)").in("booking_id", ids),
    supabase.from("client_touchpoints").select("booking_id, kind, done_at, notes, done_by").in("booking_id", ids).order("done_at"),
    supabase.from("client_issues").select("id, booking_id, description, status, raised_by, created_at").in("booking_id", ids).neq("status", "resolved").order("created_at"),
    supabase.from("form_links").select("booking_id, token, expires_at, revoked_at").in("booking_id", ids),
    supabase.from("profiles").select("id, full_name"),
  ]);
  const names = new Map((ps ?? []).map((p) => [p.id as string, p.full_name as string]));
  const now = new Date().toISOString();

  return batches.map((b) => ({
    id: b.id, code: b.code, packageName: b.packages?.name ?? b.code, startDate: b.start_date, endDate: b.end_date, departFrom: b.depart_from,
    daysToGo: days(today, b.start_date),
    clients: bookings.filter((k) => k.batch_id === b.id).map((k) => {
      const tickets = ((tb ?? []) as unknown as { booking_id: string; tickets: { id: string; leg: "onward" | "return"; pnr: string; carrier_number: string | null; travel_date: string | null; file_path: string | null; created_at: string } | null }[])
        .filter((x) => x.booking_id === k.id && x.tickets).map((x) => x.tickets!)
        .sort((a, c) => (a.leg === c.leg ? a.created_at.localeCompare(c.created_at) : a.leg === "onward" ? -1 : 1))
        .map((t) => ({ id: t.id, leg: t.leg, pnr: t.pnr, carrierNumber: t.carrier_number, travelDate: t.travel_date, hasFile: Boolean(t.file_path), createdAt: t.created_at }));
      const touches = ((tp ?? []) as { booking_id: string; kind: string; done_at: string; notes: string | null; done_by: string }[]).filter((x) => x.booking_id === k.id);
      const sentAt = touches.filter((x) => x.kind === "tickets_sent").at(-1)?.done_at ?? null;
      const called = touches.some((x) => x.kind === "pre_trip_call");
      const latestTicket = tickets.map((t) => t.createdAt).sort().at(-1) ?? null;
      const hasOnward = tickets.some((t) => t.leg === "onward");
      const hasNewTicket = Boolean(latestTicket && (!sentAt || latestTicket > sentAt));
      const status: CrStatus = !hasOnward ? "wait" : hasNewTicket ? "ready" : called ? "done" : "sent";
      const link = ((fl ?? []) as { booking_id: string; token: string; expires_at: string; revoked_at: string | null }[]).find((f) => f.booking_id === k.id && !f.revoked_at && f.expires_at > now);
      return {
        id: k.id, code: k.code, contactName: k.contact_name, contactPhone: k.contact_phone, pax: k.pax, coach: k.coach,
        salesPerson: names.get(k.sales_person_id) ?? "", createdAt: k.created_at, token: link?.token ?? null, filled: Number(k.travellers_filled),
        tickets, sentAt, called, hasNewTicket,
        welcomed: touches.some((x) => x.kind === "welcome_call"),
        inGroup: touches.some((x) => x.kind === "added_to_group"),
        notes: touches.filter((x) => x.notes).map((x) => ({ at: x.done_at, text: x.notes!, who: names.get(x.done_by) ?? "" })).reverse(),
        issues: ((is ?? []) as { id: string; booking_id: string; description: string; status: string; raised_by: string; created_at: string }[])
          .filter((x) => x.booking_id === k.id)
          .map((x) => ({ id: x.id, bookingId: x.booking_id, description: x.description, status: x.status, raisedBy: names.get(x.raised_by) ?? "", createdAt: x.created_at })),
        status,
      };
    }),
  }));
}
