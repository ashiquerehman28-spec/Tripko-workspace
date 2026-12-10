"use client";

import { useActionState, useRef } from "react";
import { generatePassword } from "@/lib/password";
import { addStaff, type FormState } from "./actions";
import { ROLE_LABEL } from "@/lib/roles";

const field = "h-11 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

export function AddStaffForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(addStaff, {});
  const pw = useRef<HTMLInputElement>(null);
  return (
    <form action={action} className="rounded-2xl border border-line bg-white p-5">
      <h2 className="text-base font-semibold">Add a staff member</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Full name<input name="full_name" className={field} placeholder="Arjun R." required /></label>
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Username<input name="username" className={field} placeholder="arjun.r" required /></label>
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Email<input name="email" type="email" className={field} placeholder="name@company.com" required /></label>
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Starting password
          <span className="flex gap-1.5">
            <input ref={pw} name="password" className={`${field} font-mono`} placeholder="8+ letters & numbers" required autoComplete="new-password" />
            <button type="button" onClick={() => { if (pw.current) pw.current.value = generatePassword(); }} className="h-11 shrink-0 rounded-[10px] border border-line-strong px-2.5 text-xs font-semibold text-brand">Suggest</button>
          </span>
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Role
          <select name="role" className={field} defaultValue="sales">
            {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Team (optional)<input name="team" className={field} placeholder="Team A" /></label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button disabled={pending} className="h-11 rounded-[10px] bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60">{pending ? "Adding…" : "Add staff member"}</button>
        {state.ok && <p role="status" className="text-sm text-ok">{state.ok}</p>}
        {state.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
      </div>
    </form>
  );
}
