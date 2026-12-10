"use server";

import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { passwordProblem } from "@/lib/password";

import type { FieldErrors } from "@/components/field-error";

export type PwState = { ok?: string; error?: string; fieldErrors?: FieldErrors; values?: Record<string, string> };

// Change your own password: the current one is checked first.
export async function changePassword(_prev: PwState, form: FormData): Promise<PwState> {
  const me = await requireStaff("/account");
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const values = { current, next, confirm };
  const bad = (fieldErrors: FieldErrors): PwState => ({ fieldErrors, values });
  if (!current) return bad({ current: "Enter your current password." });
  const weak = passwordProblem(next);
  if (weak) return bad({ next: weak.replace(/^Password: /, "") });
  if (next === current) return bad({ next: "Choose a password different from the current one." });
  if (next !== confirm) return bad({ confirm: "This doesn't match the new password above." });
  const supabase = await createClient();
  const { error: wrong } = await supabase.auth.signInWithPassword({ email: me.email, password: current });
  if (wrong) return wrong.status === 429 ? { error: "Too many attempts. Wait a few minutes.", values } : bad({ current: "Current password is wrong." });
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return { error: "Could not change the password. Try again.", values };
  return { ok: "Password changed. Use the new one next time you sign in." };
}
