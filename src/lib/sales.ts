import "server-only";

import { createClient } from "@/lib/supabase/server";

export type Status = "confirmed" | "fully_paid" | "advance_paid";
export const STATUS_LABEL: Record<Status, string> = { confirmed: "Confirmed", fully_paid: "Fully paid", advance_paid: "Advance paid" };

export function todayIST() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export type BookingRow = {
  id: string; code: string; batchId: string; salesPersonId: string; salesPerson: string;
  contactName: string; contactPhone: string; coach: "ac" | "non_ac"; pax: number;
  total: number; paid: number; balance: number; balanceDueDate: string | null;
  onward: boolean; ret: boolean; filled: number; createdAt: string; status: Status;
};

export type BatchRow = {
  id: string; code: string; packageName: string; startDate: string; endDate: string; status: string;
  acSeats: number; nonAcSeats: number; capacity: number;
};

type OvRow = {
  id: string; code: string; batch_id: string; sales_person_id: string; contact_name: string; contact_phone: string;
  coach: "ac" | "non_ac"; pax: number; total_amount: number; paid_amount: number; balance_amount: number;
  balance_due_date: string | null; onward_booked: boolean; return_booked: boolean; travellers_filled: number; created_at: string;
};

const OV_COLS = "id, code, batch_id, sales_person_id, contact_name, contact_phone, coach, pax, total_amount, paid_amount, balance_amount, balance_due_date, onward_booked, return_booked, travellers_filled, created_at";

export function statusOf(balance: number, onward: boolean): Status {
  if (balance <= 0 && onward) return "confirmed";
  if (balance <= 0) return "fully_paid";
  return "advance_paid";
}

async function staffNames() {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name");
  return new Map((data ?? []).map((p) => [p.id as string, p.full_name as string]));
}

function toRow(r: OvRow, names: Map<string, string>): BookingRow {
  const balance = Number(r.balance_amount);
  return {
    id: r.id, code: r.code, batchId: r.batch_id, salesPersonId: r.sales_person_id, salesPerson: names.get(r.sales_person_id) ?? "",
    contactName: r.contact_name, contactPhone: r.contact_phone, coach: r.coach, pax: r.pax,
    total: Number(r.total_amount), paid: Number(r.paid_amount), balance, balanceDueDate: r.balance_due_date,
    onward: r.onward_booked, ret: r.return_booked, filled: Number(r.travellers_filled), createdAt: r.created_at,
    status: statusOf(balance, r.onward_booked),
  };
}

// Bookings (not cancelled) in the given batches, or by one sales person.
export async function bookings(filter: { batchIds?: string[]; salesPersonId?: string }): Promise<BookingRow[]> {
  const supabase = await createClient();
  let q = supabase.from("booking_overview").select(OV_COLS).order("created_at");
  if (filter.batchIds) q = q.in("batch_id", filter.batchIds.length ? filter.batchIds : ["00000000-0000-0000-0000-000000000000"]);
  if (filter.salesPersonId) q = q.eq("sales_person_id", filter.salesPersonId);
  const [{ data }, names] = await Promise.all([q, staffNames()]);
  return ((data ?? []) as OvRow[]).map((r) => toRow(r, names));
}

// Batches that haven't finished yet (end date today or later), plus any given ids.
export async function upcomingBatches(extraIds: string[] = []): Promise<BatchRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("batches")
    .select("id, code, start_date, end_date, status, ac_seats, non_ac_seats, capacity, packages(name)")
    .or(`end_date.gte.${todayIST()}${extraIds.length ? `,id.in.(${extraIds.join(",")})` : ""}`)
    .neq("status", "cancelled")
    .order("start_date");
  return ((data ?? []) as unknown as {
    id: string; code: string; start_date: string; end_date: string; status: string; ac_seats: number; non_ac_seats: number; capacity: number; packages: { name: string } | null;
  }[]).map((b) => ({
    id: b.id, code: b.code, packageName: b.packages?.name ?? b.code, startDate: b.start_date, endDate: b.end_date, status: b.status,
    acSeats: b.ac_seats, nonAcSeats: b.non_ac_seats, capacity: b.capacity,
  }));
}

export async function batchRowByCode(code: string): Promise<BatchRow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("batches")
    .select("id, code, start_date, end_date, status, ac_seats, non_ac_seats, capacity, depart_from, packages(name)")
    .eq("code", code)
    .maybeSingle();
  if (!data) return null;
  const b = data as unknown as { id: string; code: string; start_date: string; end_date: string; status: string; ac_seats: number; non_ac_seats: number; capacity: number; packages: { name: string } | null };
  return { id: b.id, code: b.code, packageName: b.packages?.name ?? b.code, startDate: b.start_date, endDate: b.end_date, status: b.status, acSeats: b.ac_seats, nonAcSeats: b.non_ac_seats, capacity: b.capacity };
}

export type Update = { id: number; message: string; who: string; at: string; kind: string };

// What others did on these bookings (newest first).
export async function updatesFor(bookingIds: string[], notBy: string, limit = 10): Promise<Update[]> {
  if (!bookingIds.length) return [];
  const supabase = await createClient();
  const [{ data }, names] = await Promise.all([
    supabase.from("activity").select("id, message, actor_id, created_at, kind").in("booking_id", bookingIds)
      .or(`actor_id.is.null,actor_id.neq.${notBy}`).order("created_at", { ascending: false }).limit(limit),
    staffNames(),
  ]);
  return (data ?? []).map((a) => ({
    id: a.id as number, message: a.message as string, kind: a.kind as string, at: a.created_at as string,
    who: a.actor_id ? names.get(a.actor_id as string) ?? "" : "Customer form",
  }));
}

export function relTime(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}
