"use server";

import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type FormInfo = {
  booking_code: string; contact_name: string; pax: number; package: string; batch_code: string;
  start_date: string; end_date: string; depart_from: string; boarding_point: string | null;
  filled: number; filled_names: string[]; contact_filled: boolean; others_left: number;
};
import type { FieldErrors } from "@/components/field-error";

export type SubmitState = { error?: string; fieldErrors?: FieldErrors; done?: FormInfo; values?: Record<string, string> };

const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf" };

// Public: anyone with the link can submit one traveller. The token is checked
// in the database (form_info / form_submit); the ID photo is stored privately
// and only staff can open it.
export async function submitTraveller(token: string, _prev: SubmitState, form: FormData): Promise<SubmitState> {
  const supabase = await createClient();
  const { data: info } = await supabase.rpc("form_info", { p_token: token });
  if (!info) return { error: "This link has expired. Ask your travel agent for a new one." };
  const i = info as FormInfo;
  if (i.filled >= i.pax) return { error: "Everyone in this group has already filled in." };

  const get = (k: string) => String(form.get(k) ?? "").trim();
  // Sent back with any error so the form keeps what the customer typed.
  const values = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string") as [string, string][]);
  const fail = (error: string): SubmitState => ({ error, values });
  const failOn = (fieldErrors: FieldErrors): SubmitState => ({ fieldErrors, values });
  const who = get("who"); // "contact" | "other"
  const errs: FieldErrors = {};
  if (!i.contact_filled && i.others_left > 0 && !who) errs.who = `Choose who you are: ${i.contact_name}, or someone else in the group.`;
  if (get("full_name").length < 2) errs.full_name = "Enter your full name as on your ID.";
  if (!form.get("consent")) errs.consent = "Tick this box to confirm your details are correct.";
  if (Object.keys(errs).length) return failOn(errs);

  let photoPath = "";
  const photo = form.get("id_photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > 5 * 1024 * 1024) return failOn({ id_photo: "The ID photo is too large (max 5 MB)." });
    const ext = PHOTO_TYPES[photo.type];
    if (!ext) return failOn({ id_photo: "The ID photo must be a JPG, PNG, WEBP, HEIC or PDF." });
    photoPath = `${i.booking_code}/${randomUUID()}.${ext}`;
    const { error } = await createAdminClient().storage.from("id-proofs").upload(photoPath, photo, { contentType: photo.type });
    if (error) return fail("Could not upload the ID photo. Try again, or submit without it.");
  }

  const { data, error } = await supabase.rpc("form_submit", {
    p_token: token,
    p: {
      as_contact: who === "contact" || (!i.contact_filled && i.others_left === 0),
      full_name: get("full_name"), date_of_birth: get("date_of_birth"), gender: get("gender"), mobile: get("mobile"), email: get("email"),
      id_type: get("id_type"), id_number: get("id_number"), id_photo_path: photoPath, boarding_point: get("boarding_point"),
      food: get("food"), medical_notes: get("medical_notes"), emergency_name: get("emergency_name"), emergency_phone: get("emergency_phone"),
    },
  });
  if (error) {
    if (photoPath) await createAdminClient().storage.from("id-proofs").remove([photoPath]);
    return fail(error.code === "P0001" ? error.message : "Could not save your details. Try again.");
  }
  return { done: data as FormInfo };
}
