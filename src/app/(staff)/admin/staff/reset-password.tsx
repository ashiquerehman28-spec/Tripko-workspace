"use client";

import { useActionState, useState } from "react";
import { generatePassword } from "@/lib/password";
import { resetPassword, type FormState } from "./actions";

// Admin sets a new password for someone who forgot theirs, then tells them.
export function ResetPassword({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [state, action, pending] = useActionState<FormState, FormData>(resetPassword, {});
  if (state.ok) return <p role="status" className="text-[13px] text-ok">{state.ok}<span className="block text-xs text-muted">Tell {name.split(" ")[0]}; it is not shown again.</span></p>;
  if (!open) return <button type="button" onClick={() => { setPw(generatePassword()); setOpen(true); }} className="h-9 rounded-lg border border-line-strong px-3 font-semibold text-brand hover:bg-[#F8F9FB]">Set new password</button>;
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input name="password" value={pw} onChange={(e) => setPw(e.target.value)} aria-label={`New password for ${name}`} autoComplete="new-password" className="h-9 w-40 rounded-lg border border-line-strong px-2 font-mono text-[13px]" />
      <button disabled={pending} className="h-9 rounded-lg bg-brand px-3 font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "Save"}</button>
      <button type="button" onClick={() => setOpen(false)} className="h-9 px-1 text-[13px] text-muted">Cancel</button>
      {state.error && <p role="alert" className="w-full text-[13px] text-bad">{state.error}</p>}
    </form>
  );
}
