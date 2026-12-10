"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type TicketState = { ok?: string; error?: string; values?: Record<string, string> };
const TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// Ticketing adds one ticket (PNR + file) covering the ticked bookings.
export async function addTicket(_prev: TicketState, form: FormData): Promise<TicketState> {
  await requireStaff("/ticketing");
  const get = (k: string) => String(form.get(k) ?? "").trim();
  const values = { pnr: get("pnr"), mode: get("mode"), carrier_number: get("carrier_number"), travel_date: get("travel_date") };
  let bookingIds: string[] = [];
  try { bookingIds = JSON.parse(get("booking_ids") || "[]"); } catch { /* handled below */ }
  if (!bookingIds.length) return { error: "Tick the bookings this ticket covers.", values };
  if (!get("pnr")) return { error: "Enter the PNR or booking reference.", values };

  let filePath = "";
  const file = form.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > 10 * 1024 * 1024) return { error: "The ticket file is too large (max 10 MB).", values };
    const ext = TYPES[file.type];
    if (!ext) return { error: "Upload the ticket as a PDF, JPG, PNG or WEBP.", values };
    filePath = `${get("batch_code")}/${randomUUID()}.${ext}`;
    const { error } = await createAdminClient().storage.from("tickets").upload(filePath, file, { contentType: file.type });
    if (error) return { error: "Could not upload the ticket file. Try again.", values };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("add_ticket", {
    p: { batch_id: get("batch_id"), leg: get("leg"), mode: get("mode"), pnr: get("pnr"), carrier_number: get("carrier_number"), travel_date: get("travel_date"), file_path: filePath, booking_ids: bookingIds },
  });
  if (error) {
    if (filePath) await createAdminClient().storage.from("tickets").remove([filePath]);
    return { error: error.code === "P0001" ? error.message : "Could not save the ticket.", values };
  }
  refresh();
  return { ok: `Saved PNR ${get("pnr")} for ${bookingIds.length} ${bookingIds.length === 1 ? "booking" : "bookings"}. Sales and client relations can see it now.` };
}
