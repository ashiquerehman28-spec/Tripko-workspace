import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export type BatchStatus = "draft" | "open" | "full" | "completed" | "cancelled";
export type Batch = {
  id: string;
  code: string;
  packageId: string;
  packageName: string;
  startDate: string;
  endDate: string;
  departureTime: string | null;
  departFrom: string;
  transport: string | null;
  acSeats: number;
  nonAcSeats: number;
  capacity: number;
  priceAc: number | null;
  priceNonAc: number | null;
  status: BatchStatus;
  booked: number;
  stops: string[];
  days: { day: number; title: string; description: string | null; stay: string | null }[];
};

const SELECT = `id, code, package_id, start_date, end_date, departure_time, depart_from, transport,
  ac_seats, non_ac_seats, capacity, price_ac, price_non_ac, status,
  packages ( name ),
  batch_route_stops ( position, place ),
  batch_itinerary_days ( day_number, title, description, stay )`;

type Row = {
  id: string; code: string; package_id: string; start_date: string; end_date: string; departure_time: string | null;
  depart_from: string; transport: string | null; ac_seats: number; non_ac_seats: number; capacity: number;
  price_ac: number | null; price_non_ac: number | null; status: BatchStatus;
  packages: { name: string } | null;
  batch_route_stops: { position: number; place: string }[];
  batch_itinerary_days: { day_number: number; title: string; description: string | null; stay: string | null }[];
};

function toBatch(r: Row, booked: number): Batch {
  return {
    id: r.id, code: r.code, packageId: r.package_id, packageName: r.packages?.name ?? r.code,
    startDate: r.start_date, endDate: r.end_date, departureTime: r.departure_time, departFrom: r.depart_from,
    transport: r.transport, acSeats: r.ac_seats, nonAcSeats: r.non_ac_seats, capacity: r.capacity,
    priceAc: r.price_ac == null ? null : Number(r.price_ac), priceNonAc: r.price_non_ac == null ? null : Number(r.price_non_ac),
    status: r.status, booked,
    stops: [...r.batch_route_stops].sort((a, b) => a.position - b.position).map((s) => s.place),
    days: [...r.batch_itinerary_days].sort((a, b) => a.day_number - b.day_number)
      .map((x) => ({ day: x.day_number, title: x.title, description: x.description, stay: x.stay })),
  };
}

async function withSeats(rows: Row[], client?: SupabaseClient) {
  if (!rows.length) return [];
  const supabase = client ?? (await createClient());
  const { data } = await supabase.from("batch_seats").select("batch_id, booked").in("batch_id", rows.map((r) => r.id));
  const booked = new Map((data ?? []).map((s) => [s.batch_id as string, s.booked as number]));
  return rows.map((r) => toBatch(r, booked.get(r.id) ?? 0));
}

// Every batch starting in `year` that the signed-in user may see
// (row level security hides drafts from everyone but admin).
export async function batchesForYear(year: number): Promise<Batch[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("batches")
    .select(SELECT)
    .gte("start_date", `${year}-01-01`)
    .lte("start_date", `${year}-12-31`)
    .neq("status", "cancelled")
    .order("start_date");
  if (error) throw error;
  return withSeats((data ?? []) as unknown as Row[]);
}

// `client` lets server code that has already checked access (the customer's
// itinerary link) read with the service client; otherwise row level security applies.
export async function batchByCode(code: string, client?: SupabaseClient): Promise<Batch | null> {
  const supabase = client ?? (await createClient());
  const { data } = await supabase.from("batches").select(SELECT).eq("code", code).maybeSingle();
  if (!data) return null;
  return (await withSeats([data as unknown as Row], supabase))[0];
}

export async function packages() {
  const supabase = await createClient();
  const { data } = await supabase.from("packages").select("id, name, code_prefix").order("name");
  return (data ?? []) as { id: string; name: string; code_prefix: string }[];
}
