import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Opens a traveller's ID photo through a 60-second signed link (staff only).
export async function GET(_req: NextRequest, ctx: RouteContext<"/bookings/[code]/photo/[traveller]">) {
  if (!(await getStaff())) return new Response("Sign in first", { status: 401 });
  const { traveller } = await ctx.params;
  const supabase = await createClient();
  const { data: t } = await supabase.from("travellers").select("id_photo_path").eq("id", traveller).maybeSingle();
  if (!t?.id_photo_path) return new Response("No ID photo", { status: 404 });
  const { data } = await supabase.storage.from("id-proofs").createSignedUrl(t.id_photo_path, 60);
  if (!data?.signedUrl) return new Response("Could not open the photo", { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
