import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canOpen, homeFor, type Role } from "@/lib/roles";

export type Staff = { id: string; username: string; fullName: string; email: string; role: Role; team: string | null };

// The signed-in, active staff member for this request, or null. Reads cookies,
// so call it only inside a <Suspense> boundary.
export const getStaff = cache(async (): Promise<Staff | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: p } = await supabase
    .from("profiles")
    .select("id, username, full_name, email, role, team, active")
    .eq("id", userId)
    .maybeSingle();
  if (!p || !p.active) return null;
  return { id: p.id, username: p.username, fullName: p.full_name, email: p.email, role: p.role, team: p.team };
});

// Use at the top of a protected screen: sends people who aren't signed in to
// /sign-in, and people whose role may not open `path` to their own home.
export async function requireStaff(path: string): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect("/sign-in");
  if (!canOpen(staff.role, path)) redirect(homeFor(staff.role));
  return staff;
}
