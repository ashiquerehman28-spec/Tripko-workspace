"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { homeFor, type Role } from "@/lib/roles";

export type SignInState =
  | { step: "details"; error?: string; username?: string; email?: string }
  | { step: "code"; email: string; error?: string; info?: string };

const GENERIC = "If the username and email match a staff account, a 6-digit code is on its way. Check your inbox.";

// Step 1: username + email. Sends a one-time code only when both match an
// active staff account. The reply is the same either way, so the form does not
// reveal which emails belong to staff.
export async function requestCode(_prev: SignInState, form: FormData): Promise<SignInState> {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!username || !email) return { step: "details", error: "Enter your username and email.", username, email };

  const admin = createAdminClient();
  const { data: staff } = await admin
    .from("profiles")
    .select("id")
    .eq("username", username)
    .ilike("email", email)
    .eq("active", true)
    .maybeSingle();

  if (staff) {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    if (error && error.status === 429) {
      return { step: "details", error: "Too many attempts. Wait a minute and try again.", username, email };
    }
  }
  return { step: "code", email, info: GENERIC };
}

// Step 2: the 6-digit code from the email. On success the session cookie is set
// and the staff member lands on their role's home screen.
export async function verifyCode(prev: SignInState, form: FormData): Promise<SignInState> {
  const email = prev.step === "code" ? prev.email : "";
  const token = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return { step: "code", email, error: "Enter the 6-digit code from the email." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error || !data.user) return { step: "code", email, error: "That code is wrong or has expired. Request a new one." };

  const { data: p } = await supabase.from("profiles").select("role, active").eq("id", data.user.id).maybeSingle();
  if (!p?.active) {
    await supabase.auth.signOut();
    return { step: "details", error: "This account is not active. Contact your admin." };
  }
  redirect(homeFor(p.role as Role));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}
