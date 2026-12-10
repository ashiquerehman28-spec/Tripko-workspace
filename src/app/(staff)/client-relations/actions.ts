"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// values: what was typed, sent back with an error so the form keeps it.
type Result = { ok?: boolean; error?: string; fieldError?: string; values?: Record<string, string> };
type Kind = "tickets_sent" | "itinerary_sent" | "welcome_call" | "pre_trip_call" | "follow_up_call" | "added_to_group";
const MESSAGE: Record<Kind, (name: string) => string> = {
  tickets_sent: (n) => `sent the tickets and itinerary to ${n} on WhatsApp`,
  itinerary_sent: (n) => `sent the itinerary to ${n}`,
  welcome_call: (n) => `made the welcome call to ${n}`,
  pre_trip_call: (n) => `made the pre-trip call to ${n}`,
  follow_up_call: (n) => `followed up with ${n}`,
  added_to_group: (n) => `added ${n} to the batch WhatsApp group`,
};

async function booking(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("bookings").select("id, code, batch_id, contact_name").eq("id", id).maybeSingle();
  return { supabase, b: data as { id: string; code: string; batch_id: string; contact_name: string } | null };
}

// Logs what client relations did for a booking (and tells the sales person).
export async function logTouch(bookingId: string, kind: Kind, notes?: string): Promise<Result> {
  const me = await requireStaff("/client-relations");
  const { supabase, b } = await booking(bookingId);
  if (!b) return { error: "Booking not found." };
  const { error } = await supabase.from("client_touchpoints").insert({ booking_id: b.id, kind, done_by: me.id, notes: notes?.trim() || null });
  if (error) return { error: "Could not save." };
  await supabase.from("activity").insert({ booking_id: b.id, batch_id: b.batch_id, actor_id: me.id, kind: `cr_${kind}`, message: `${me.fullName} ${MESSAGE[kind](b.contact_name)} (${b.code})` });
  refresh();
  return { ok: true };
}

export async function callDone(_prev: Result, form: FormData): Promise<Result> {
  const kind = (String(form.get("kind") ?? "pre_trip_call") as Kind);
  const notes = String(form.get("notes") ?? "");
  const res = await logTouch(String(form.get("booking_id")), kind, notes);
  return res.error ? { ...res, values: { kind, notes } } : res;
}

export async function addIssue(_prev: Result, form: FormData): Promise<Result> {
  const me = await requireStaff("/client-relations");
  const description = String(form.get("description") ?? "").trim();
  const values = { description: String(form.get("description") ?? "") };
  if (description.length < 3) return { fieldError: "Describe the issue (a few words).", values };
  const { supabase, b } = await booking(String(form.get("booking_id")));
  if (!b) return { error: "Booking not found.", values };
  const { error } = await supabase.from("client_issues").insert({ booking_id: b.id, description, raised_by: me.id });
  if (error) return { error: "Could not save the issue.", values };
  await supabase.from("activity").insert({ booking_id: b.id, batch_id: b.batch_id, actor_id: me.id, kind: "issue", message: `${me.fullName} logged an issue for ${b.contact_name} (${b.code}): ${description}` });
  refresh();
  return { ok: true };
}

export async function setIssueStatus(form: FormData) {
  await requireStaff("/client-relations");
  const status = String(form.get("status"));
  if (!["open", "waiting_on_sales", "waiting_on_ticketing", "resolved"].includes(status)) return;
  const supabase = await createClient();
  await supabase.from("client_issues").update({ status, resolved_at: status === "resolved" ? new Date().toISOString() : null }).eq("id", String(form.get("id")));
  refresh();
}
