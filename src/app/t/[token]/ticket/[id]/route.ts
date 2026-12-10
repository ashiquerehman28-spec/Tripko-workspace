import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Customer's ticket link (no sign-in): opens a ticket only if it belongs to the
// booking of this form link, through a 5-minute signed URL.
export async function GET(_req: NextRequest, ctx: RouteContext<"/t/[token]/ticket/[id]">) {
  const { token, id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: path } = await supabase.rpc("form_ticket_path", { p_token: token, p_ticket: id });
  if (!path) return new Response("This ticket link has expired or is not valid. Ask your travel agent.", { status: 404 });
  const { data } = await createAdminClient().storage.from("tickets").createSignedUrl(path as string, 300);
  if (!data?.signedUrl) return new Response("Could not open the ticket", { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
