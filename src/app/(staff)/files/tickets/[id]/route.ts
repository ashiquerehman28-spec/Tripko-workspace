import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Opens a ticket file through a 60-second signed link (any staff member).
export async function GET(_req: NextRequest, ctx: RouteContext<"/files/tickets/[id]">) {
  if (!(await getStaff())) return new Response("Sign in first", { status: 401 });
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: t } = await supabase.from("tickets").select("file_path").eq("id", id).maybeSingle();
  if (!t?.file_path) return new Response("No file for this ticket", { status: 404 });
  const { data } = await supabase.storage.from("tickets").createSignedUrl(t.file_path, 60);
  if (!data?.signedUrl) return new Response("Could not open the file", { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
