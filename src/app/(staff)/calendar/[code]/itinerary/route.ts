import type { NextRequest } from "next/server";
import { getStaff } from "@/lib/auth";
import { batchByCode } from "@/lib/batches";
import { renderItineraryPdf } from "@/lib/itinerary-pdf";

// GET /calendar/KSH-07/itinerary → the batch's itinerary as a PDF.
// Any signed-in staff member; row level security hides draft batches from all but admin.
export async function GET(_req: NextRequest, ctx: RouteContext<"/calendar/[code]/itinerary">) {
  const staff = await getStaff();
  if (!staff) return new Response("Sign in first", { status: 401 });

  const { code } = await ctx.params;
  const batch = await batchByCode(code);
  if (!batch) return new Response("Batch not found", { status: 404 });

  const pdf = await renderItineraryPdf(batch);
  const file = `${batch.code}-${batch.packageName.replace(/[^A-Za-z0-9]+/g, "-")}-itinerary.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${file}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
