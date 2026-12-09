"use client";

import { useActionState, useState } from "react";
import { requestCode, verifyCode, type SignInState } from "./actions";

const field =
  "h-12 w-full rounded-[10px] border border-line-strong bg-white px-3.5 text-[15px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const primary =
  "flex h-[50px] w-full items-center justify-center gap-2 rounded-[10px] bg-brand font-semibold text-white hover:bg-brand-dark disabled:opacity-60";

// Remounting with a new key resets both steps ("use a different email").
export function SignInForm() {
  const [attempt, setAttempt] = useState(0);
  return <Flow key={attempt} onReset={() => setAttempt((n) => n + 1)} />;
}

function Flow({ onReset }: { onReset: () => void }) {
  const [details, sendCode, sending] = useActionState<SignInState, FormData>(requestCode, { step: "details" });

  if (details.step === "code") return <CodeStep start={details} onBack={onReset} />;

  return (
    <form action={sendCode} className="flex flex-col gap-5">
      <Heading title="Sign in" sub="Use the username and email your admin gave you." />
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Username
        <input name="username" autoComplete="username" placeholder="e.g. arjun.r" defaultValue={details.username} className={field} required />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Email ID
        <input name="email" type="email" autoComplete="email" placeholder="name@company.com" defaultValue={details.email} className={field} required />
      </label>
      {details.error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{details.error}</p>}
      <button className={primary} disabled={sending}>{sending ? "Sending code…" : "Send me a code"}</button>
      <p className="text-[13px] leading-relaxed text-muted">We email a 6-digit code — no password needed. You&apos;ll see the screens for your role: sales, ticketing, client relations or admin.</p>
    </form>
  );
}

function CodeStep({ start, onBack }: { start: Extract<SignInState, { step: "code" }>; onBack: () => void }) {
  const [state, check, checking] = useActionState<SignInState, FormData>(verifyCode, start);
  const msg = state.step === "code" ? state : null;
  return (
    <form action={check} className="flex flex-col gap-5">
      <Heading title="Enter your code" sub={`Sent to ${start.email}. It expires in a few minutes.`} />
      {msg?.info && !msg.error && <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-dark">{msg.info}</p>}
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        6-digit code
        <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" className={`${field} tracking-[0.3em] text-lg`} required autoFocus />
      </label>
      {state.error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
      <button className={primary} disabled={checking}>{checking ? "Checking…" : "Sign in"}</button>
      <button type="button" onClick={onBack} className="text-sm font-semibold text-brand hover:underline">Use a different username or email</button>
    </form>
  );
}

function Heading({ title, sub }: { title: string; sub: string }) {
  return (
    <div>
      <h1 className="font-display text-[32px] font-bold tracking-tight">{title}</h1>
      <p className="mt-1.5 text-[15px] text-muted">{sub}</p>
    </div>
  );
}
