"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// amount: what was typed, sent back with an error so the box keeps it.
export type PaymentState = { ok?: string; error?: string; amount?: string };

// Records a payment on a booking (the sales person who owns it, or admin).
export async function recordPayment(_prev: PaymentState, form: FormData): Promise<PaymentState> {
  const me = await requireStaff("/bookings");
  const bookingId = String(form.get("booking_id") ?? "");
  const amount = Number(String(form.get("amount") ?? "").replace(/[^\d.]/g, ""));
  const mode = String(form.get("mode") ?? "upi");
  const typed = String(form.get("amount") ?? "");
  if (!(amount > 0)) return { error: "Enter the amount received.", amount: typed };

  const supabase = await createClient();
  const { data: b } = await supabase.from("booking_overview").select("code, batch_id, contact_name, balance_amount").eq("id", bookingId).maybeSingle();
  if (!b) return { error: "Booking not found." };
  if (amount > Number(b.balance_amount)) return { error: `That's more than the balance (₹ ${Number(b.balance_amount).toLocaleString("en-IN")}).`, amount: typed };

  const { error } = await supabase.from("payments").insert({ booking_id: bookingId, amount, mode, recorded_by: me.id });
  if (error) return { error: error.code === "42501" ? "Only the sales person who made this booking can record payments." : "Could not save the payment." };

  const left = Number(b.balance_amount) - amount;
  await supabase.from("activity").insert({
    booking_id: bookingId, batch_id: b.batch_id, actor_id: me.id, kind: "payment",
    message: `${me.fullName} recorded ₹ ${amount.toLocaleString("en-IN")} from ${b.contact_name} (${b.code})${left <= 0 ? " — paid in full" : ""}`,
  });
  refresh();
  return { ok: left <= 0 ? "Paid in full ✓" : `Saved. ₹ ${left.toLocaleString("en-IN")} still due.` };
}
