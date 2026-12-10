"use server";

import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { passwordProblem } from "@/lib/password";

export type PwState = { ok?: string; error?: string };

// Change your own password: the current one is checked first.
export async function changePassword(_prev: PwState, form: FormData): Promise<PwState> {
  const me = await requireStaff("/account");
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  if (next !== String(form.get("confirm") ?? "")) return { error: "The two new passwords don't match." };
  const weak = passwordProblem(next);
  if (weak) return { error: weak };
  if (next === current) return { error: "Choose a password different from the current one." };
  const supabase = await createClient();
  const { error: wrong } = await supabase.auth.signInWithPassword({ email: me.email, password: current });
  if (wrong) return { error: wrong.status === 429 ? "Too many attempts. Wait a few minutes." : "Current password is wrong." };
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return { error: "Could not change the password. Try again." };
  return { ok: "Password changed. Use the new one next time you sign in." };
}
