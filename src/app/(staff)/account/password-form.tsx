"use client";

import { useActionState } from "react";
import { PASSWORD_MIN } from "@/lib/password";
import { changePassword, type PwState } from "./actions";

const field = "mt-1.5 h-11 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

export function PasswordForm() {
  const [state, action, pending] = useActionState<PwState, FormData>(changePassword, {});
  return (
    <form action={action} className="flex max-w-md flex-col gap-4 rounded-2xl border border-line bg-white p-5">
      <label className="text-[13px] font-semibold">Current password<input name="current" type="password" autoComplete="current-password" required className={field} /></label>
      <label className="text-[13px] font-semibold">New password<input name="next" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} className={field} /></label>
      <label className="text-[13px] font-semibold">New password again<input name="confirm" type="password" autoComplete="new-password" required className={field} /></label>
      <p className="text-xs text-muted">At least {PASSWORD_MIN} characters, with letters and numbers.</p>
      {state.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-ok">{state.ok}</p>}
      <button disabled={pending} className="h-11 rounded-[10px] bg-brand text-sm font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "Change password"}</button>
    </form>
  );
}
