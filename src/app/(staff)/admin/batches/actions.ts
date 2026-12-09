"use server";

import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type BatchFormState = { error?: string };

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
  if (!input.startDate || !input.endDate) return { error: "Choose the start and end dates." };
  if (input.endDate < input.startDate) return { error: "The end date is before the start date." };
  if (!input.departFrom.trim()) return { error: "Where does the batch depart from?" };
  if (input.acSeats + input.nonAcSeats < 1) return { error: "Add at least one seat." };
  if (stops.length < 2) return { error: "Add at least two route stops." };
  if (days.length < 1) return { error: "Add at least one itinerary day with a title." };

  const supabase = await createClient();
  let packageId = input.packageId;
  if (!input.id && packageId === "new") {
    const name = (input.newPackageName ?? "").trim();
    const prefix = (input.newPackagePrefix ?? "").trim().toUpperCase();
    if (!name) return { error: "Name the new package (e.g. Kashmir)." };
    if (!/^[A-Z]{2,5}$/.test(prefix)) return { error: "Package code: 2–5 capital letters (e.g. KSH)." };
    const { data, error } = await supabase.from("packages").insert({ name, code_prefix: prefix }).select("id").single();
    if (error) return { error: error.code === "23505" ? "A package with that name or code already exists." : "Could not create the package." };
    packageId = data.id;
  }
  if (!input.id && !packageId) return { error: "Choose a package." };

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
