"use client";

import { useActionState } from "react";
import { PASSWORD_MIN } from "@/lib/password";
import { changePassword, type PwState } from "./actions";
import { FieldError, fieldClass, invalid } from "@/components/field-error";

const field = "mt-1.5 h-11 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const label = "flex flex-col text-[13px] font-semibold";

export function PasswordForm() {
  const [state, action, pending] = useActionState<PwState, FormData>(changePassword, {});
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} noValidate className="flex max-w-md flex-col gap-4 rounded-2xl border border-line bg-white p-5">
      <label className={label}>Current password
        <input name="current" type="password" autoComplete="current-password" defaultValue={v.current} className={fieldClass(field, e.current)} {...invalid("current", e.current)} />
        <FieldError id="current" error={e.current} className="mt-1" />
      </label>
      <label className={label}>New password
        <input name="next" type="password" autoComplete="new-password" defaultValue={v.next} className={fieldClass(field, e.next)} {...invalid("next", e.next)} />
        <FieldError id="next" error={e.next} className="mt-1" />
      </label>
      <label className={label}>New password again
        <input name="confirm" type="password" autoComplete="new-password" defaultValue={v.confirm} className={fieldClass(field, e.confirm)} {...invalid("confirm", e.confirm)} />
        <FieldError id="confirm" error={e.confirm} className="mt-1" />
      </label>
      <p className="text-xs text-muted">At least {PASSWORD_MIN} characters, with letters and numbers.</p>
      {state.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-ok">{state.ok}</p>}
      <button disabled={pending} className="h-11 rounded-[10px] bg-brand text-sm font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "Change password"}</button>
    </form>
  );
}
