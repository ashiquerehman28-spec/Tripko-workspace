"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ROLE_LABEL, type Role } from "@/lib/roles";

export type FormState = { ok?: string; error?: string };

const ROLES = Object.keys(ROLE_LABEL) as Role[];

// Admin adds a staff member: creates their sign-in account (no password; they
// sign in with an emailed code) and their profile with a role.
export async function addStaff(_prev: FormState, form: FormData): Promise<FormState> {
  await requireStaff("/admin/staff");
  const fullName = String(form.get("full_name") ?? "").trim();
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role = String(form.get("role") ?? "") as Role;
  const team = String(form.get("team") ?? "").trim() || null;

  if (!fullName || !username || !email) return { error: "Fill in name, username and email." };
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) return { error: "Username: 3–32 characters, lowercase letters, numbers, dot, dash or underscore." };
  if (!ROLES.includes(role)) return { error: "Choose a role." };

  const admin = createAdminClient();
  const { data: created, error: authError } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (authError || !created.user) {
    return { error: authError?.message.includes("already") ? "That email already has an account." : "Could not create the account. Try again." };
  }

  const supabase = await createClient(); // as the admin: RLS checks the role again
  const { error } = await supabase.from("profiles").insert({ id: created.user.id, username, full_name: fullName, email, role, team });
  if (error) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: error.code === "23505" ? "That username or email is already taken." : "Could not save the staff member." };
  }
  refresh();
  return { ok: `${fullName} added as ${ROLE_LABEL[role]}. They can sign in with ${username} and ${email}.` };
}

// Change role, team or active flag. Admin cannot lock themselves out.
export async function updateStaff(form: FormData) {
  const me = await requireStaff("/admin/staff");
  const id = String(form.get("id") ?? "");
  const role = String(form.get("role") ?? "") as Role;
  const active = form.get("active") === "on";
  const team = String(form.get("team") ?? "").trim() || null;
  if (!ROLES.includes(role)) return;
  if (id === me.id && (!active || role !== "admin")) return;

  const supabase = await createClient();
  await supabase.from("profiles").update({ role, active, team }).eq("id", id);
  refresh();
}
