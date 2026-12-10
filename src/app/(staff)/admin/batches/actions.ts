"use server";

import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import type { FieldErrors } from "@/components/field-error";

// fieldErrors: what to fix, shown under that part of the form.
export type BatchFormState = { error?: string; fieldErrors?: FieldErrors };

export type BatchInput = {
  id?: string;
  packageId: string; // "new" to create one
  newPackageName?: string;
  newPackagePrefix?: string;
  startDate: string;
  endDate: string;
  departureTime: string;
  departFrom: string;
  transport: string;
  acSeats: number;
  nonAcSeats: number;
  priceAc: string;
  priceNonAc: string;
  status: "draft" | "open" | "full" | "completed" | "cancelled";
  stops: string[];
  days: { title: string; description: string; stay: string }[];
};

export async function saveBatch(_prev: BatchFormState, form: FormData): Promise<BatchFormState> {
  await requireStaff("/admin/batches");
  let input: BatchInput;
  try {
    input = JSON.parse(String(form.get("batch") ?? ""));
  } catch {
    return { error: "Something went wrong reading the form. Reload and try again." };
  }

  const stops = input.stops.map((x) => x.trim()).filter(Boolean);
  const days = input.days.filter((d) => d.title.trim());
  const isNewPackage = !input.id && input.packageId === "new";
  const name = (input.newPackageName ?? "").trim();
  const prefix = (input.newPackagePrefix ?? "").trim().toUpperCase();

  // Check everything first, so every wrong field turns red at once.
  const errs: FieldErrors = {};
  if (!input.id && !input.packageId) errs.packageId = "Choose a package.";
  if (isNewPackage && !name) errs.newPackageName = "Name the new package (e.g. Kashmir).";
  if (isNewPackage && !/^[A-Z]{2,5}$/.test(prefix)) errs.newPackagePrefix = "2–5 capital letters (e.g. KSH).";
  if (!input.startDate) errs.startDate = "Choose the start date.";
  if (!input.endDate) errs.endDate = "Choose the end date.";
  else if (input.startDate && input.endDate < input.startDate) errs.endDate = "The end date is before the start date.";
  if (!input.departFrom.trim()) errs.departFrom = "Where does the batch depart from?";
  if (input.acSeats + input.nonAcSeats < 1) errs.seats = "Add at least one seat (AC or Non-AC).";
  if (stops.length < 2) errs.stops = "Add at least two route stops.";
  if (days.length < 1) errs.days = "Add at least one itinerary day with a title.";
  if (Object.keys(errs).length) return { fieldErrors: errs };

  const supabase = await createClient();
  let packageId = input.packageId;
  if (isNewPackage) {
    const { data, error } = await supabase.from("packages").insert({ name, code_prefix: prefix }).select("id").single();
    if (error) {
      return error.code === "23505"
        ? { fieldErrors: { newPackageName: "A package with this name or code already exists.", newPackagePrefix: "Try a different code." } }
        : { error: "Could not create the package." };
    }
    packageId = data.id;
  }

  const { data: code, error } = await supabase.rpc("save_batch", {
    p: {
      id: input.id ?? null,
      package_id: packageId,
      start_date: input.startDate,
      end_date: input.endDate,
      departure_time: input.departureTime,
      depart_from: input.departFrom.trim(),
      transport: input.transport.trim(),
      ac_seats: input.acSeats,
      non_ac_seats: input.nonAcSeats,
      price_ac: input.priceAc,
      price_non_ac: input.priceNonAc,
      status: input.status,
      stops,
      days,
    },
  });
  if (error) return { error: error.code === "P0001" ? error.message : "Could not save the batch. Try again." };

  const [y, m] = input.startDate.split("-");
  redirect(`/calendar?year=${y}&month=${Number(m)}&batch=${code}`);
}
