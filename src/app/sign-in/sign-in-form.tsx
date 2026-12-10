"use client";

import { useActionState, useState } from "react";
import { signIn, type SignInState } from "./actions";

const field =
  "h-12 w-full rounded-[10px] border border-line-strong bg-white px-3.5 text-[15px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

export function SignInForm() {
  const [state, act, pending] = useActionState<SignInState, FormData>(signIn, {});
  const [show, setShow] = useState(false);
  return (
    <form action={act} className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-[32px] font-bold tracking-tight">Sign in</h1>
        <p className="mt-1.5 text-[15px] text-muted">Use the email and password your admin gave you.</p>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Email ID
        <input name="email" type="email" autoComplete="email" placeholder="name@company.com" defaultValue={state.email} className={field} required />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Password
        <span className="relative">
          <input name="password" type={show ? "text" : "password"} autoComplete="current-password" className={`${field} pr-20`} required />
          <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} className="absolute inset-y-0 right-2 my-auto h-9 rounded-md px-2.5 text-[13px] font-semibold text-brand hover:bg-brand-soft">
            {show ? "Hide" : "Show"}
          </button>
        </span>
      </label>
      {state.error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
      <button className="flex h-[50px] w-full items-center justify-center rounded-[10px] bg-brand font-semibold text-white hover:bg-brand-dark disabled:opacity-60" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-[13px] leading-relaxed text-muted">You&apos;ll see the screens for your role: sales, ticketing, client relations or admin.</p>
    </form>
  );
}
