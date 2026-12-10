"use server";

import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import type { FieldErrors } from "@/components/field-error";

export type NewBookingState = { error?: string; fieldErrors?: FieldErrors };

export type NewBookingInput = {
  batchId: string;
  contactName: string;
  contactPhone: string;
  boardingPoint: string;
  coach: "ac" | "non_ac";
  pax: number;
  collect: "link" | "typed";
  travellers: { fullName: string; mobile: string; idNumber: string }[];
  amountReceived: string;
  paymentMode: string;
  balanceDueDate: string;
  notes: string;
};

export async function createBooking(_prev: NewBookingState, form: FormData): Promise<NewBookingState> {
  await requireStaff("/bookings/new");
  let b: NewBookingInput;
  try {
    b = JSON.parse(String(form.get("booking") ?? ""));
  } catch {
    return { error: "Something went wrong reading the form. Reload and try again." };
  }
  const errs: FieldErrors = {};
  if (!b.batchId) errs.batchId = "Choose a batch.";
  if (!b.contactName.trim()) errs.contactName = "Enter the contact person's name.";
  if (b.contactPhone.replace(/\D/g, "").length < 10) errs.contactPhone = "Enter a valid phone number (at least 10 digits).";
  if (Object.keys(errs).length) return { fieldErrors: errs };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_booking", {
    p: {
      batch_id: b.batchId,
      contact_name: b.contactName,
      contact_phone: b.contactPhone,
      boarding_point: b.boardingPoint,
      coach: b.coach,
      pax: b.pax,
      collect: b.pax > 1 ? b.collect : "typed",
      travellers: b.travellers.map((t) => ({ full_name: t.fullName, mobile: t.mobile, id_number: t.idNumber })),
      amount_received: b.amountReceived,
      payment_mode: b.paymentMode,
      balance_due_date: b.balanceDueDate,
      notes: b.notes,
    },
  });
  if (error) return { error: error.code === "P0001" ? error.message : "Could not register the booking. Try again." };
  redirect(`/bookings/${(data as { code: string }).code}?new=1`);
}
