"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homeFor, type Role } from "@/lib/roles";

export type SignInState = { error?: string; email?: string };

// Email + password. The same message for a wrong email or a wrong password, so
// the form does not reveal who is staff. Inactive staff are signed out again.
export async function signIn(_prev: SignInState, form: FormData): Promise<SignInState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password.", email };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error?.status === 429) return { error: "Too many attempts. Wait a few minutes and try again.", email };
  if (error || !data.user) return { error: "Email or password is wrong. Forgot your password? Ask your admin to set a new one.", email };

  const { data: p, error: readError } = await supabase.from("profiles").select("role, active").eq("id", data.user.id).maybeSingle();
  if (readError) {
    console.error("sign-in: could not read profiles", readError.code, readError.message);
    await supabase.auth.signOut();
    return { error: "The password is right, but the staff list could not be read (database setup). Tell your admin.", email };
  }
  if (!p?.active) {
    await supabase.auth.signOut();
    return {
      error: p ? "This account is turned off. Contact your admin." : "The password is right, but this email isn't added as staff yet. Ask your admin to add you on the Staff page.",
      email,
    };
  }
  redirect(homeFor(p.role as Role));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}
