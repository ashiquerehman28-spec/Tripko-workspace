"use client";

import { useActionState, useRef } from "react";
import { generatePassword } from "@/lib/password";
import { addStaff, type AddStaffState } from "./actions";
import { ROLE_LABEL } from "@/lib/roles";
import { FieldError, fieldClass, invalid, useFormKey } from "@/components/field-error";

const field = "h-11 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const label = "flex flex-col gap-1.5 text-[13px] font-semibold";

export function AddStaffForm() {
  const [state, action, pending] = useActionState<AddStaffState, FormData>(addStaff, {});
  const pw = useRef<HTMLInputElement>(null);
  // After a problem the form shows what was typed (only the wrong fields turn red);
  // after a success it starts empty for the next person.
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  const wrong = Object.keys(e).length;
  const formKey = useFormKey(state);
  return (
    <form key={formKey} action={action} noValidate className="rounded-2xl border border-line bg-white p-5">
      <h2 className="text-base font-semibold">Add a staff member</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className={label}>Full name
          <input name="full_name" defaultValue={v.full_name} className={fieldClass(field, e.full_name)} placeholder="Arjun R." {...invalid("full_name", e.full_name)} />
          <FieldError id="full_name" error={e.full_name} />
        </label>
        <label className={label}>Username
          <input name="username" defaultValue={v.username} className={fieldClass(field, e.username)} placeholder="arjun.r" autoCapitalize="none" {...invalid("username", e.username)} />
          <FieldError id="username" error={e.username} />
        </label>
        <label className={label}>Email
          <input name="email" type="email" defaultValue={v.email} className={fieldClass(field, e.email)} placeholder="name@company.com" {...invalid("email", e.email)} />
          <FieldError id="email" error={e.email} />
        </label>
        <label className={label}>Starting password
          <span className="flex gap-1.5">
            <input ref={pw} name="password" defaultValue={v.password} className={`${fieldClass(field, e.password)} font-mono`} placeholder="8+ letters & numbers" autoComplete="new-password" {...invalid("password", e.password)} />
            <button type="button" onClick={() => { if (pw.current) pw.current.value = generatePassword(); }} className="h-11 shrink-0 rounded-[10px] border border-line-strong px-2.5 text-xs font-semibold text-brand">Suggest</button>
          </span>
          <FieldError id="password" error={e.password} />
        </label>
        <label className={label}>Role
          <select name="role" className={fieldClass(field, e.role)} defaultValue={v.role ?? "sales"} {...invalid("role", e.role)}>
            {Object.entries(ROLE_LABEL).map(([val, l]) => <option key={val} value={val}>{l}</option>)}
          </select>
          <FieldError id="role" error={e.role} />
        </label>
        <label className={label}>Team (optional)<input name="team" defaultValue={v.team} className={field} placeholder="Team A" /></label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button disabled={pending} className="h-11 rounded-[10px] bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60">{pending ? "Adding…" : "Add staff member"}</button>
        {state.ok && <p role="status" className="text-sm text-ok">{state.ok}</p>}
        {wrong > 0 && <p className="text-sm text-bad">Fix the {wrong === 1 ? "field" : `${wrong} fields`} marked in red.</p>}
        {state.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
      </div>
    </form>
  );
}
