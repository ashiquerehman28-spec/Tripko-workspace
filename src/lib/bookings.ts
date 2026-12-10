import "server-only";

import { createClient } from "@/lib/supabase/server";

export type Coach = "ac" | "non_ac";

export type OpenBatch = {
  id: string; code: string; packageName: string; startDate: string; endDate: string; departFrom: string;
  acLeft: number; nonAcLeft: number; priceAc: number | null; priceNonAc: number | null;
};

// Batches sales can book into now: open, not yet departed, with seats left.
export async function openBatches(): Promise<OpenBatch[]> {
  const supabase = await createClient();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const { data } = await supabase
    .from("batches")
    .select("id, code, start_date, end_date, depart_from, ac_seats, non_ac_seats, price_ac, price_non_ac, packages(name)")
    .eq("status", "open")
    .gte("start_date", today)
    .order("start_date");
  const rows = (data ?? []) as unknown as {
    id: string; code: string; start_date: string; end_date: string; depart_from: string; ac_seats: number; non_ac_seats: number;
    price_ac: number | null; price_non_ac: number | null; packages: { name: string } | null;
  }[];
  if (!rows.length) return [];
  const { data: seats } = await supabase.from("batch_seats").select("batch_id, booked_ac, booked_non_ac").in("batch_id", rows.map((r) => r.id));
  const s = new Map((seats ?? []).map((x) => [x.batch_id as string, x as { booked_ac: number; booked_non_ac: number }]));
  return rows
    .map((r) => ({
      id: r.id, code: r.code, packageName: r.packages?.name ?? r.code, startDate: r.start_date, endDate: r.end_date, departFrom: r.depart_from,
      acLeft: r.ac_seats - (s.get(r.id)?.booked_ac ?? 0), nonAcLeft: r.non_ac_seats - (s.get(r.id)?.booked_non_ac ?? 0),
      priceAc: r.price_ac == null ? null : Number(r.price_ac), priceNonAc: r.price_non_ac == null ? null : Number(r.price_non_ac),
    }))
    .filter((b) => b.acLeft + b.nonAcLeft > 0);
}

export type Traveller = {
  id: string; position: number; isContact: boolean; fullName: string | null; dateOfBirth: string | null; gender: string | null;
  mobile: string | null; email: string | null; idType: string | null; idNumber: string | null; idPhotoPath: string | null;
  boardingPoint: string | null; food: string | null; medicalNotes: string | null; emergencyName: string | null;
  emergencyPhone: string | null; filledVia: "sales" | "form" | null; submittedAt: string | null; bookingCode?: string;
};

export type BookingDetail = {
  id: string; code: string; contactName: string; contactPhone: string; boardingPoint: string | null; coach: Coach; pax: number;
  pricePerHead: number; total: number; paid: number; balance: number; balanceDueDate: string | null; notes: string | null; createdAt: string;
  salesPersonId: string; salesPerson: string;
  batch: { id: string; code: string; packageName: string; startDate: string; endDate: string; departFrom: string };
  invoice: { number: string; issuedAt: string } | null;
  formToken: string | null; formExpiresAt: string | null;
  payments: { amount: number; mode: string; receivedAt: string }[];
  travellers: Traveller[];
  tickets: { id: string; leg: "onward" | "return"; mode: string; pnr: string; carrierNumber: string | null; travelDate: string | null; hasFile: boolean }[];
};

const TRAVELLER_COLS =
  "id, position, is_contact, full_name, date_of_birth, gender, mobile, email, id_type, id_number, id_photo_path, boarding_point, food, medical_notes, emergency_name, emergency_phone, filled_via, submitted_at";

type TRow = {
  id: string; position: number; is_contact: boolean; full_name: string | null; date_of_birth: string | null; gender: string | null;
  mobile: string | null; email: string | null; id_type: string | null; id_number: string | null; id_photo_path: string | null;
  boarding_point: string | null; food: string | null; medical_notes: string | null; emergency_name: string | null;
  emergency_phone: string | null; filled_via: "sales" | "form" | null; submitted_at: string | null;
};
function toTraveller(t: TRow, bookingCode?: string): Traveller {
  return {
    id: t.id, position: t.position, isContact: t.is_contact, fullName: t.full_name, dateOfBirth: t.date_of_birth, gender: t.gender,
    mobile: t.mobile, email: t.email, idType: t.id_type, idNumber: t.id_number, idPhotoPath: t.id_photo_path,
    boardingPoint: t.boarding_point, food: t.food, medicalNotes: t.medical_notes, emergencyName: t.emergency_name,
    emergencyPhone: t.emergency_phone, filledVia: t.filled_via, submittedAt: t.submitted_at, bookingCode,
  };
}

export async function bookingByCode(code: string): Promise<BookingDetail | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("bookings")
    .select(`id, code, contact_name, contact_phone, boarding_point, coach, pax, price_per_head, total_amount, balance_due_date,
      notes_for_ticketing, created_at, sales_person_id,
      profiles!bookings_sales_person_id_fkey ( full_name ),
      batches ( id, code, start_date, end_date, depart_from, packages ( name ) ),
      invoices ( number, issued_at ),
      form_links ( token, expires_at, revoked_at ),
      payments ( amount, mode, received_at ),
      travellers ( ${TRAVELLER_COLS} ),
      ticket_bookings ( tickets ( id, leg, mode, pnr, carrier_number, travel_date, file_path ) )`)
    .eq("code", code)
    .maybeSingle();
  if (!data) return null;
  const r = data as unknown as {
    id: string; code: string; contact_name: string; contact_phone: string; boarding_point: string | null; coach: Coach; pax: number;
    price_per_head: number; total_amount: number; balance_due_date: string | null; notes_for_ticketing: string | null; created_at: string;
    sales_person_id: string; profiles: { full_name: string } | null;
    batches: { id: string; code: string; start_date: string; end_date: string; depart_from: string; packages: { name: string } | null };
    invoices: { number: string; issued_at: string } | null;
    form_links: { token: string; expires_at: string; revoked_at: string | null } | null;
    payments: { amount: number; mode: string; received_at: string }[];
    travellers: TRow[];
    ticket_bookings: { tickets: { id: string; leg: "onward" | "return"; mode: string; pnr: string; carrier_number: string | null; travel_date: string | null; file_path: string | null } | null }[];
  };
  const paid = r.payments.reduce((a, p) => a + Number(p.amount), 0);
  const link = r.form_links && !r.form_links.revoked_at && new Date(r.form_links.expires_at) > new Date() ? r.form_links : null;
  return {
    id: r.id, code: r.code, contactName: r.contact_name, contactPhone: r.contact_phone, boardingPoint: r.boarding_point, coach: r.coach,
    pax: r.pax, pricePerHead: Number(r.price_per_head), total: Number(r.total_amount), paid, balance: Number(r.total_amount) - paid,
    balanceDueDate: r.balance_due_date, notes: r.notes_for_ticketing, createdAt: r.created_at,
    salesPersonId: r.sales_person_id, salesPerson: r.profiles?.full_name ?? "",
    batch: { id: r.batches.id, code: r.batches.code, packageName: r.batches.packages?.name ?? r.batches.code, startDate: r.batches.start_date, endDate: r.batches.end_date, departFrom: r.batches.depart_from },
    invoice: r.invoices ? { number: r.invoices.number, issuedAt: r.invoices.issued_at } : null,
    formToken: link?.token ?? null, formExpiresAt: link?.expires_at ?? null,
    payments: r.payments.map((p) => ({ amount: Number(p.amount), mode: p.mode, receivedAt: p.received_at })),
    travellers: [...r.travellers].sort((a, b) => a.position - b.position).map((t) => toTraveller(t)),
    tickets: r.ticket_bookings.flatMap((x) => (x.tickets ? [x.tickets] : []))
      .sort((a, b) => (a.leg === b.leg ? 0 : a.leg === "onward" ? -1 : 1))
      .map((t) => ({ id: t.id, leg: t.leg, mode: t.mode, pnr: t.pnr, carrierNumber: t.carrier_number, travelDate: t.travel_date, hasFile: Boolean(t.file_path) })),
  };
}

// Every traveller in a batch, grouped by booking, for the whole-batch sheet.
export async function travellersForBatch(batchId: string): Promise<Traveller[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("bookings")
    .select(`code, created_at, travellers ( ${TRAVELLER_COLS} )`)
    .eq("batch_id", batchId)
    .is("cancelled_at", null)
    .order("created_at");
  return ((data ?? []) as unknown as { code: string; travellers: TRow[] }[]).flatMap((b) =>
    [...b.travellers].sort((x, y) => x.position - y.position).map((t) => toTraveller(t, b.code)),
  );
}

export function whatsappLink(phone: string, text: string) {
  const digits = phone.replace(/\D/g, "");
  const to = digits.length === 10 ? "91" + digits : digits;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
