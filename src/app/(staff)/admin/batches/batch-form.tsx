"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveBatch, type BatchFormState, type BatchInput } from "./actions";
import { FieldError, fieldClass as fc, invalid } from "@/components/field-error";

const field = "h-11 w-full min-w-0 rounded-[10px] border border-line-strong bg-white px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const label = "flex flex-col gap-1.5 text-[13px] font-semibold";
const legend = "px-1.5 text-[13px] font-bold tracking-wide text-muted";
const box = "rounded-2xl border border-line bg-white p-5";

const STATUS_CHOICES: [BatchInput["status"], string, string][] = [
  ["draft", "Draft", "Only admin can see it"],
  ["open", "Open for booking", "All teams see it; sales can book"],
  ["full", "Full", "No more bookings"],
  ["completed", "Completed", "Trip is over"],
  ["cancelled", "Cancelled", "Hidden from the calendar"],
];

type Pkg = { id: string; name: string; code_prefix: string };

export function BatchForm({ initial, packages, code }: { initial: BatchInput; packages: Pkg[]; code?: string }) {
  const [b, setB] = useState<BatchInput>(initial);
  const [state, action, pending] = useActionState<BatchFormState, FormData>(saveBatch, {});
  const set = <K extends keyof BatchInput>(k: K, v: BatchInput[K]) => setB((x) => ({ ...x, [k]: v }));
  const editing = Boolean(b.id);
  const pkg = packages.find((p) => p.id === b.packageId);
  const e = state.fieldErrors ?? {};
  const wrong = Object.keys(e).length;

  return (
    <form action={action} noValidate className="flex flex-wrap items-start gap-6">
      <input type="hidden" name="batch" value={JSON.stringify(b)} />
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
        <fieldset className={box}>
          <legend className={legend}>1 · TRIP &amp; DATES</legend>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={label}>Package
              <select className={fc(field, e.packageId)} {...invalid("packageId", e.packageId)} value={b.packageId} disabled={editing} onChange={(ev) => set("packageId", ev.target.value)}>
                <option value="">Choose…</option>
                {packages.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code_prefix})</option>)}
                <option value="new">+ New package</option>
              </select>
              <FieldError id="packageId" error={e.packageId} />
            </label>
            {b.packageId === "new" && !editing && (
              <>
                <label className={label}>New package name<input className={fc(field, e.newPackageName)} {...invalid("newPackageName", e.newPackageName)} value={b.newPackageName ?? ""} onChange={(ev) => set("newPackageName", ev.target.value)} placeholder="e.g. Kashmir" /><FieldError id="newPackageName" error={e.newPackageName} /></label>
                <label className={label}>Code (2–5 letters)<input className={fc(field, e.newPackagePrefix)} {...invalid("newPackagePrefix", e.newPackagePrefix)} value={b.newPackagePrefix ?? ""} onChange={(ev) => set("newPackagePrefix", ev.target.value.toUpperCase())} placeholder="KSH" maxLength={5} /><FieldError id="newPackagePrefix" error={e.newPackagePrefix} /></label>
              </>
            )}
            <label className={label}>Batch code<input className={`${field} bg-ground`} value={code ?? (pkg ? `${pkg.code_prefix}-… (automatic)` : "Automatic")} readOnly /></label>
            <label className={label}>Start date<input type="date" className={fc(field, e.startDate)} {...invalid("startDate", e.startDate)} value={b.startDate} onChange={(ev) => set("startDate", ev.target.value)} /><FieldError id="startDate" error={e.startDate} /></label>
            <label className={label}>End date<input type="date" className={fc(field, e.endDate)} {...invalid("endDate", e.endDate)} value={b.endDate} min={b.startDate} onChange={(ev) => set("endDate", ev.target.value)} /><FieldError id="endDate" error={e.endDate} /></label>
            <label className={label}>Departure time<input type="time" className={field} value={b.departureTime} onChange={(e) => set("departureTime", e.target.value)} /></label>
            <label className={label}>Departs from<input className={fc(field, e.departFrom)} {...invalid("departFrom", e.departFrom)} value={b.departFrom} onChange={(ev) => set("departFrom", ev.target.value)} placeholder="Kochi (Ernakulam Jn)" /><FieldError id="departFrom" error={e.departFrom} /></label>
            <label className={label}>Transport<input className={field} value={b.transport} onChange={(e) => set("transport", e.target.value)} placeholder="Train + tempo traveller" /></label>
          </div>
        </fieldset>

        <fieldset className={box}>
          <legend className={legend}>2 · CUSTOMERS &amp; PRICE</legend>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <label className={label}>AC seats<input type="number" min={0} className={fc(field, e.seats)} {...invalid("seats", e.seats)} value={b.acSeats} onChange={(ev) => set("acSeats", Number(ev.target.value))} /></label>
            <label className={label}>Non-AC seats<input type="number" min={0} className={fc(field, e.seats)} {...invalid("seats", e.seats)} value={b.nonAcSeats} onChange={(ev) => set("nonAcSeats", Number(ev.target.value))} /></label>
            <div className={label}>Customers needed<div className={`${field} flex items-center bg-ground`}>{b.acSeats + b.nonAcSeats}</div></div>
            <label className={label}>Price AC (₹)<input inputMode="numeric" className={field} value={b.priceAc} onChange={(e) => set("priceAc", e.target.value.replace(/[^\d.]/g, ""))} placeholder="per person" /></label>
            <label className={label}>Price Non-AC (₹)<input inputMode="numeric" className={field} value={b.priceNonAc} onChange={(e) => set("priceNonAc", e.target.value.replace(/[^\d.]/g, ""))} placeholder="per person" /></label>
          </div>
          <FieldError id="seats" error={e.seats} className="mt-2 block" />
        </fieldset>

        <fieldset className={box}>
          <legend className={legend}>3 · ROUTE</legend>
          <div className="flex flex-col gap-2">
            {b.stops.map((stop, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-7 text-right text-xs font-bold text-muted">{i + 1}</span>
                <input className={fc(field, !stop.trim() ? e.stops : undefined)} value={stop} aria-label={`Stop ${i + 1}`} placeholder="Place" onChange={(ev) => set("stops", b.stops.map((x, j) => (j === i ? ev.target.value : x)))} />
                <IconBtn label={`Move stop ${i + 1} up`} disabled={i === 0} onClick={() => set("stops", swap(b.stops, i, i - 1))}>↑</IconBtn>
                <IconBtn label={`Remove stop ${i + 1}`} disabled={b.stops.length <= 2} onClick={() => set("stops", b.stops.filter((_, j) => j !== i))}>×</IconBtn>
              </div>
            ))}
          </div>
          <FieldError id="stops" error={e.stops} className="mt-2 block" />
          <button type="button" onClick={() => set("stops", [...b.stops, ""])} className="mt-3 h-10 rounded-[10px] border border-dashed border-[#AEB5C0] px-3.5 text-sm font-semibold text-ink-2">+ Add stop</button>
        </fieldset>

        <fieldset className={box}>
          <legend className={legend}>4 · ITINERARY</legend>
          <div className="flex flex-col gap-3">
            {b.days.map((d, i) => (
              <div key={i} className="grid grid-cols-[56px_1fr_auto] items-start gap-2">
                <span className="pt-3 text-xs font-bold text-brand">DAY {i + 1}</span>
                <div className="grid gap-2 sm:grid-cols-[2fr_3fr_1.2fr]">
                  <input className={fc(field, !d.title.trim() ? e.days : undefined)} value={d.title} aria-label={`Day ${i + 1} title`} placeholder="Title, e.g. Gulmarg snow day" onChange={(ev) => set("days", b.days.map((x, j) => (j === i ? { ...x, title: ev.target.value } : x)))} />
                  <input className={field} value={d.description} aria-label={`Day ${i + 1} details`} placeholder="Details (optional)" onChange={(e) => set("days", b.days.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                  <input className={field} value={d.stay} aria-label={`Day ${i + 1} stay`} placeholder="Night stay" onChange={(e) => set("days", b.days.map((x, j) => (j === i ? { ...x, stay: e.target.value } : x)))} />
                </div>
                <IconBtn label={`Remove day ${i + 1}`} disabled={b.days.length <= 1} onClick={() => set("days", b.days.filter((_, j) => j !== i))}>×</IconBtn>
              </div>
            ))}
          </div>
          <FieldError id="days" error={e.days} className="mt-2 block" />
          <button type="button" onClick={() => set("days", [...b.days, { title: "", description: "", stay: "" }])} className="mt-3 h-10 rounded-[10px] border border-dashed border-[#AEB5C0] px-3.5 text-sm font-semibold text-ink-2">+ Add day</button>
        </fieldset>
      </div>

      <aside className="flex flex-[1_1_300px] flex-col gap-4">
        <div className={`${box} flex flex-col gap-3`}>
          <h2 className="font-semibold">Publish</h2>
          {STATUS_CHOICES.filter((c) => editing || c[0] === "draft" || c[0] === "open").map(([v, l, sub]) => (
            <label key={v} className={`flex cursor-pointer gap-3 rounded-[10px] p-3 ${b.status === v ? "border-2 border-brand bg-brand-soft" : "m-px border border-line-strong"}`}>
              <input type="radio" name="status_choice" className="mt-1 accent-brand" checked={b.status === v} onChange={() => set("status", v)} />
              <span><span className="block text-sm font-semibold">{l}</span><span className="block text-xs text-muted">{sub}</span></span>
            </label>
          ))}
          {wrong > 0 && <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">Fix the {wrong === 1 ? "part" : `${wrong} parts`} marked in red.</p>}
          {state.error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
          <button disabled={pending} className="h-12 rounded-[10px] bg-brand font-semibold text-white hover:bg-brand-dark disabled:opacity-60">
            {pending ? "Saving…" : b.status === "draft" ? "Save as draft" : editing ? "Save changes" : "Publish batch"}
          </button>
          <Link href="/calendar" className="text-center text-sm font-semibold text-brand">Cancel</Link>
        </div>
        <div className={`${box} text-sm`}>
          <div className="text-xs font-bold tracking-wide text-muted">HOW STAFF WILL SEE IT</div>
          <div className="mt-2 font-display text-xl font-semibold">{pkg?.name ?? (b.newPackageName || "New package")}</div>
          <div className="mt-1 text-ink-2">{b.days.length} days · {b.acSeats + b.nonAcSeats} customers · AC {b.acSeats} · Non-AC {b.nonAcSeats}</div>
          <div className="mt-1 text-muted">{b.stops.filter(Boolean).join(" → ")}</div>
        </div>
      </aside>
    </form>
  );
}

function swap<T>(a: T[], i: number, j: number) {
  const c = [...a];
  [c[i], c[j]] = [c[j], c[i]];
  return c;
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={disabled} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-line-strong text-lg text-ink-2 disabled:opacity-30">
      {children}
    </button>
  );
}
