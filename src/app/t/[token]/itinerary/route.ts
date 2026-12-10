import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { batchByCode } from "@/lib/batches";
import { renderItineraryPdf } from "@/lib/itinerary-pdf";

// Customer's itinerary link (no sign-in): the itinerary of this link's batch.
export async function GET(_req: NextRequest, ctx: RouteContext<"/t/[token]/itinerary">) {
  const { token } = await ctx.params;
  const supabase = await createClient();
  const { data: code } = await supabase.rpc("form_batch_code", { p_token: token });
  if (!code) return new Response("This link has expired or is not valid. Ask your travel agent.", { status: 404 });
  const batch = await batchByCode(code as string, createAdminClient());
  if (!batch) return new Response("Not found", { status: 404 });
  const pdf = await renderItineraryPdf(batch);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${batch.code}-itinerary.pdf"`, "Cache-Control": "private, no-store" },
  });
}
