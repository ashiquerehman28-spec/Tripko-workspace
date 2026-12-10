import "server-only";

import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/sales";

export type TicketBooking = {
  id: string; code: string; contactName: string; salesPerson: string; pax: number; coach: "ac" | "non_ac";
  boardingPoint: string | null; notes: string | null; onward: boolean; ret: boolean; createdAt: string;
};
export type Ticket = {
  id: string; leg: "onward" | "return"; mode: string; pnr: string; carrierNumber: string | null; travelDate: string | null;
  hasFile: boolean; uploadedBy: string; createdAt: string; bookingIds: string[]; pax: number;
};
export type TicketBatch = {
  id: string; code: string; packageName: string; startDate: string; endDate: string; departFrom: string;
  bookings: TicketBooking[]; tickets: Ticket[];
  travellers: number; onwardLeft: number; returnLeft: number; daysToGo: number;
};

const dayDiff = (from: string, to: string) => Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000);

// Batches still to travel (start date today or later) with their bookings and tickets,
// earliest departure first. Pass a code for one batch (any date).
export async function ticketBatches(code?: string): Promise<TicketBatch[]> {
  const supabase = await createClient();
  const today = todayIST();
  let q = supabase.from("batches").select("id, code, start_date, end_date, depart_from, status, packages(name)").neq("status", "cancelled").neq("status", "draft").order("start_date");
  q = code ? q.eq("code", code) : q.gte("start_date", today);
  const { data: bs } = await q;
  const batches = (bs ?? []) as unknown as { id: string; code: string; start_date: string; end_date: string; depart_from: string; packages: { name: string } | null }[];
  if (!batches.length) return [];
  const ids = batches.map((b) => b.id);
  const [{ data: ks }, { data: ts }, { data: ps }] = await Promise.all([
    supabase.from("booking_overview").select("id, code, batch_id, sales_person_id, contact_name, pax, coach, boarding_point, notes_for_ticketing, onward_booked, return_booked, created_at").in("batch_id", ids).order("created_at"),
    supabase.from("tickets").select("id, batch_id, leg, mode, pnr, carrier_number, travel_date, file_path, uploaded_by, created_at, ticket_bookings(booking_id)").in("batch_id", ids).order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, full_name"),
  ]);
  const names = new Map((ps ?? []).map((p) => [p.id as string, p.full_name as string]));
  const paxOf = new Map(((ks ?? []) as { id: string; pax: number }[]).map((k) => [k.id, k.pax]));

  return batches.map((b) => {
    const bookings: TicketBooking[] = ((ks ?? []) as Record<string, unknown>[])
      .filter((k) => k.batch_id === b.id)
      .map((k) => ({
        id: k.id as string, code: k.code as string, contactName: k.contact_name as string, salesPerson: names.get(k.sales_person_id as string) ?? "",
        pax: k.pax as number, coach: k.coach as "ac" | "non_ac", boardingPoint: k.boarding_point as string | null,
        notes: k.notes_for_ticketing as string | null, onward: k.onward_booked as boolean, ret: k.return_booked as boolean, createdAt: k.created_at as string,
      }));
    const tickets: Ticket[] = ((ts ?? []) as Record<string, unknown>[])
      .filter((t) => t.batch_id === b.id)
      .map((t) => {
        const bookingIds = ((t.ticket_bookings as { booking_id: string }[]) ?? []).map((x) => x.booking_id);
        return {
          id: t.id as string, leg: t.leg as "onward" | "return", mode: t.mode as string, pnr: t.pnr as string,
          carrierNumber: t.carrier_number as string | null, travelDate: t.travel_date as string | null, hasFile: Boolean(t.file_path),
          uploadedBy: names.get(t.uploaded_by as string) ?? "", createdAt: t.created_at as string, bookingIds,
          pax: bookingIds.reduce((a, id) => a + (paxOf.get(id) ?? 0), 0),
        };
      });
    const travellers = bookings.reduce((a, k) => a + k.pax, 0);
    return {
      id: b.id, code: b.code, packageName: b.packages?.name ?? b.code, startDate: b.start_date, endDate: b.end_date, departFrom: b.depart_from,
      bookings, tickets, travellers,
      onwardLeft: bookings.filter((k) => !k.onward).reduce((a, k) => a + k.pax, 0),
      returnLeft: bookings.filter((k) => !k.ret).reduce((a, k) => a + k.pax, 0),
      daysToGo: dayDiff(today, b.start_date),
    };
  });
}

export function urgency(days: number) {
  if (days <= 10) return { cls: "bg-bad-soft text-bad", tone: "text-bad" };
  if (days <= 20) return { cls: "bg-warn-soft text-warn", tone: "text-warn" };
  return { cls: "bg-[#F1F3F5] text-ink-2", tone: "text-ink" };
}
export const departsIn = (d: number) => (d <= 0 ? "Departs today" : d === 1 ? "Departs tomorrow" : `Departs in ${d} days`);
