import "server-only";

import { createClient } from "@/lib/supabase/server";
import { crBatches } from "@/lib/client-relations";
import { todayIST } from "@/lib/sales";

export type Period = "today" | "week" | "month";
export const PERIODS: { key: Period; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
];

// Start of the period in India time (week starts Monday), as an ISO timestamp.
export function periodStart(p: Period) {
  const d = new Date(todayIST() + "T00:00:00+05:30");
  if (p === "week") d.setUTCDate(d.getUTCDate() - ((new Date(todayIST()).getUTCDay() + 6) % 7));
  if (p === "month") d.setUTCDate(d.getUTCDate() - (Number(todayIST().slice(8)) - 1));
  return d.toISOString();
}

type Person = { id: string; name: string; a: number; b: number };
export type Overview = {
  bookings: number; travellers: number;
  journey: { registered: number; paid: number; balanceDue: number; ticketed: number; waiting: number; sent: number; ready: number; called: number; callsDue: number };
  sales: Person[]; ticketing: Person[]; cr: Person[];
  travellersNoOnward: number; openIssues: number; balanceDueAmount: number;
  batches: { code: string; name: string; startDate: string; daysToGo: number; capacity: number; booked: number; ticketed: number; sent: number; called: number }[];
  activity: { id: number; message: string; at: string }[];
};

// Everything the admin overview shows: the booking journey and batch progress
// across batches still to finish, and each team's output since `since`.
export async function overview(since: string): Promise<Overview> {
  const supabase = await createClient();
  const batches = await crBatches();
  const ids = batches.map((b) => b.id);
  const any = ids.length ? ids : ["00000000-0000-0000-0000-000000000000"];
  const [{ data: ov }, { data: caps }, { data: staff }, { data: period }, { data: tix }, { data: touches }, { data: act }] = await Promise.all([
    supabase.from("booking_overview").select("id, batch_id, pax, balance_amount, onward_booked").in("batch_id", any),
    supabase.from("batches").select("id, capacity").in("id", any),
    supabase.from("profiles").select("id, full_name, role").eq("active", true).order("full_name"),
    supabase.from("booking_overview").select("sales_person_id, balance_amount, onward_booked").gte("created_at", since),
    supabase.from("tickets").select("id, uploaded_by, ticket_bookings(bookings(pax))").gte("created_at", since),
    supabase.from("client_touchpoints").select("kind, done_by").gte("done_at", since),
    supabase.from("activity").select("id, message, created_at").order("created_at", { ascending: false }).limit(12),
  ]);
  const rows = (ov ?? []) as { id: string; batch_id: string; pax: number; balance_amount: number; onward_booked: boolean }[];
  const bal = new Map(rows.map((r) => [r.id, Number(r.balance_amount)]));
  const clients = batches.flatMap((b) => b.clients.map((c) => ({ ...c, daysToGo: b.daysToGo })));
  const people = (role: string) => ((staff ?? []) as { id: string; full_name: string; role: string }[]).filter((s) => s.role === role);

  const pb = ((period ?? []) as { sales_person_id: string; balance_amount: number; onward_booked: boolean }[])
    .map((x) => ({ by: x.sales_person_id, confirmed: Number(x.balance_amount) <= 0 && x.onward_booked }));
  const tk = (tix ?? []) as unknown as { uploaded_by: string; ticket_bookings: { bookings: { pax: number } | null }[] }[];
  const tp = (touches ?? []) as { kind: string; done_by: string }[];
  const CALLS = ["welcome_call", "pre_trip_call", "follow_up_call"];
  const desc = (xs: Person[]) => xs.sort((x, y) => y.a - x.a || y.b - x.b);

  return {
    bookings: clients.length,
    travellers: clients.reduce((a, c) => a + c.pax, 0),
    journey: {
      registered: clients.length,
      paid: clients.filter((c) => (bal.get(c.id) ?? 0) <= 0).length,
      balanceDue: clients.filter((c) => (bal.get(c.id) ?? 0) > 0).length,
      ticketed: clients.filter((c) => c.tickets.some((t) => t.leg === "onward")).length,
      waiting: clients.filter((c) => !c.tickets.some((t) => t.leg === "onward")).length,
      sent: clients.filter((c) => c.sentAt).length,
      ready: clients.filter((c) => c.status === "ready").length,
      called: clients.filter((c) => c.called).length,
      callsDue: clients.filter((c) => !c.called && c.daysToGo >= 0 && c.daysToGo <= 10).length,
    },
    sales: desc(people("sales").map((s) => ({ id: s.id, name: s.full_name, a: pb.filter((x) => x.by === s.id).length, b: pb.filter((x) => x.by === s.id && x.confirmed).length }))),
    ticketing: desc(people("ticketing").map((s) => ({ id: s.id, name: s.full_name, a: tk.filter((t) => t.uploaded_by === s.id).length, b: tk.filter((t) => t.uploaded_by === s.id).reduce((a, t) => a + t.ticket_bookings.reduce((n, x) => n + (x.bookings?.pax ?? 0), 0), 0) }))),
    cr: desc(people("client_relations").map((s) => ({ id: s.id, name: s.full_name, a: tp.filter((x) => x.done_by === s.id && x.kind === "tickets_sent").length, b: tp.filter((x) => x.done_by === s.id && CALLS.includes(x.kind)).length }))),
    travellersNoOnward: rows.filter((r) => !r.onward_booked).reduce((a, r) => a + r.pax, 0),
    openIssues: clients.reduce((a, c) => a + c.issues.length, 0),
    balanceDueAmount: rows.reduce((a, r) => a + Math.max(0, Number(r.balance_amount)), 0),
    batches: batches.map((b) => {
      const pax = (f: (c: (typeof b.clients)[number]) => boolean) => b.clients.filter(f).reduce((a, c) => a + c.pax, 0);
      return {
        code: b.code, name: b.packageName, startDate: b.startDate, daysToGo: b.daysToGo,
        capacity: Number(((caps ?? []) as { id: string; capacity: number }[]).find((x) => x.id === b.id)?.capacity ?? 0),
        booked: pax(() => true), ticketed: pax((c) => c.tickets.some((t) => t.leg === "onward")), sent: pax((c) => Boolean(c.sentAt)), called: pax((c) => c.called),
      };
    }),
    activity: ((act ?? []) as { id: number; message: string; created_at: string }[]).map((a) => ({ id: a.id, message: a.message, at: a.created_at })),
  };
}
