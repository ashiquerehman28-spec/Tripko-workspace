import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Role } from "@/lib/roles";

// Creates a staff member's sign-in account (email + password) and profile. Call only after checking the caller is admin.
export async function createStaffAccount(p: { fullName: string; username: string; email: string; password: string; role: Role; team: string | null }): Promise<{ error?: string }> {
  const admin = createAdminClient();
  const { data: created, error: authError } = await admin.auth.admin.createUser({ email: p.email, password: p.password, email_confirm: true });
  if (authError || !created.user) {
    return { error: authError?.message.includes("already") ? "That email already has an account." : "Could not create the account. Try again." };
  }
  const supabase = await createClient(); // as the admin: RLS checks the role again
  const { error } = await supabase.from("profiles").insert({ id: created.user.id, username: p.username, full_name: p.fullName, email: p.email, role: p.role, team: p.team });
  if (error) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: error.code === "23505" ? "That username or email is already taken." : "Could not save the staff member." };
  }
  return {};
}

// Admin sets a new password for someone who forgot theirs.
export async function setStaffPassword(id: string, password: string): Promise<{ error?: string }> {
  const { error } = await createAdminClient().auth.admin.updateUserById(id, { password });
  return error ? { error: error.message.includes("weak") ? "That password is too weak." : "Could not change the password." } : {};
}
