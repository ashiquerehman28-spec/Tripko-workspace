"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createStaffAccount, setStaffPassword } from "@/lib/staff";
import { passwordProblem } from "@/lib/password";
import { ROLE_LABEL, type Role } from "@/lib/roles";

import type { FieldErrors } from "@/components/field-error";

export type FormState = { ok?: string; error?: string };
// Add-staff form: problems are shown on the field they belong to, and what was
// typed is sent back so the form is not emptied.
export type AddStaffState = FormState & { fieldErrors?: FieldErrors; values?: Record<string, string> };

const ROLES = Object.keys(ROLE_LABEL) as Role[];

// Admin adds a staff member: creates their sign-in account (email + a starting
// password the admin shares with them) and their profile with a role.
export async function addStaff(_prev: AddStaffState, form: FormData): Promise<AddStaffState> {
  await requireStaff("/admin/staff");
  const fullName = String(form.get("full_name") ?? "").trim();
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role = String(form.get("role") ?? "") as Role;
  const team = String(form.get("team") ?? "").trim() || null;
  const password = String(form.get("password") ?? "");
  const values = { full_name: String(form.get("full_name") ?? ""), username: String(form.get("username") ?? ""), email: String(form.get("email") ?? ""), role, team: team ?? "", password };

  const errs: FieldErrors = {};
  if (!fullName) errs.full_name = "Enter their full name.";
  if (!username) errs.username = "Enter a username.";
  else if (!/^[a-z0-9._-]{3,32}$/.test(username)) errs.username = "3–32 characters: small letters, numbers, dot (.), dash (-) or underscore (_). No spaces.";
  if (!email) errs.email = "Enter their email.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = "This doesn't look like an email address.";
  const weak = passwordProblem(password);
  if (weak) errs.password = weak.replace(/^Password: /, "");
  if (!ROLES.includes(role)) errs.role = "Choose a role.";
  if (Object.keys(errs).length) return { fieldErrors: errs, values };

  const supabase = await createClient();
  const [byName, byEmail] = await Promise.all([
    supabase.from("profiles").select("id").eq("username", username).limit(1),
    supabase.from("profiles").select("id").eq("email", email).limit(1),
  ]);
  const taken: FieldErrors = {};
  if (byName.data?.length) taken.username = "This username is already taken. Try another.";
  if (byEmail.data?.length) taken.email = "This email is already added as staff.";
  if (Object.keys(taken).length) return { fieldErrors: taken, values };

  const res = await createStaffAccount({ fullName, username, email, password, role, team });
  if (res.error) {
    if (res.error.startsWith("That email")) return { fieldErrors: { email: res.error }, values };
    return { error: res.error, values };
  }
  refresh();
  return { ok: `${fullName} added as ${ROLE_LABEL[role]}. Share their email (${email}) and password with them.` };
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

// Admin sets a new password (someone forgot theirs).
export async function resetPassword(_prev: FormState, form: FormData): Promise<FormState> {
  await requireStaff("/admin/staff");
  const password = String(form.get("password") ?? "");
  const weak = passwordProblem(password);
  if (weak) return { error: weak };
  const res = await setStaffPassword(String(form.get("id") ?? ""), password);
  return res.error ? { error: res.error } : { ok: `New password set: ${password}` };
}
