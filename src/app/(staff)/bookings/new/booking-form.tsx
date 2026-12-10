"use client";

import { useActionState, useMemo, useState } from "react";
import type { OpenBatch } from "@/lib/bookings";
import { createBooking, type NewBookingInput, type NewBookingState } from "./actions";
import { FieldError, fieldClass as fc, invalid } from "@/components/field-error";

const field = "h-11 w-full min-w-0 rounded-[10px] border border-line-strong bg-white px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const label = "flex flex-col gap-1.5 text-[13px] font-semibold";
const legend = "px-1.5 text-[13px] font-bold tracking-wide text-muted";
const box = "rounded-2xl border border-line bg-white p-5";
const inr = (n: number) => "₹ " + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const short = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function BookingForm({ batches, salesName }: { batches: OpenBatch[]; salesName: string }) {
  const [state, action, pending] = useActionState<NewBookingState, FormData>(createBooking, {});
  const [b, setB] = useState<NewBookingInput>({
    batchId: batches[0]?.id ?? "", contactName: "", contactPhone: "", boardingPoint: "", coach: "ac", pax: 1, collect: "link",
    travellers: [], amountReceived: "", paymentMode: "upi", balanceDueDate: "", notes: "",
  });
  const set = <K extends keyof NewBookingInput>(k: K, v: NewBookingInput[K]) => setB((x) => ({ ...x, [k]: v }));
  const batch = batches.find((x) => x.id === b.batchId);
  const e = state.fieldErrors ?? {};
  const wrong = Object.keys(e).length;
  const left = batch ? (b.coach === "ac" ? batch.acLeft : batch.nonAcLeft) : 0;
  const price = batch ? (b.coach === "ac" ? batch.priceAc : batch.priceNonAc) : null;
  const total = price == null ? null : price * b.pax;
  const others = useMemo(() => Array.from({ length: Math.max(0, b.pax - 1) }, (_, i) => b.travellers[i] ?? { fullName: "", mobile: "", idNumber: "" }), [b.pax, b.travellers]);
  const setOther = (i: number, k: "fullName" | "mobile" | "idNumber", v: string) => set("travellers", others.map((t, j) => (j === i ? { ...t, [k]: v } : t)));

  if (!batches.length) {
    return <div className={`${box} text-ink-2`}>No batch is open for booking right now. Admin opens batches from the Batch calendar.</div>;
  }

  return (
    <form action={action} noValidate className="flex flex-wrap items-start gap-6">
      <input type="hidden" name="booking" value={JSON.stringify({ ...b, travellers: others })} />
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
        <fieldset className={box}>
          <legend className={legend}>1 · BATCH</legend>
          <div role="radiogroup" aria-label="Batch" className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3">
            {batches.map((x) => {
              const on = x.id === b.batchId;
              return (
                <button key={x.id} type="button" role="radio" aria-checked={on} onClick={() => { set("batchId", x.id); set("pax", 1); }}
                  className={`rounded-xl p-3.5 text-left ${on ? "border-2 border-brand bg-brand-soft" : "m-px border border-line-strong bg-white"}`}>
                  <span className="flex justify-between text-xs font-semibold text-muted"><span>{x.code}</span><span>{x.acLeft + x.nonAcLeft} seats left</span></span>
                  <span className="mt-1 block font-display text-[17px] font-semibold">{x.packageName}</span>
                  <span className="mt-0.5 block text-[13px] text-ink-2">{short(x.startDate)} – {short(x.endDate)}</span>
                </button>
              );
            })}
          </div>
          <FieldError id="batchId" error={e.batchId} className="mt-2 block" />
        </fieldset>

        <fieldset className={box}>
          <legend className={legend}>2 · CONTACT PERSON</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={label}>Contact person — full name<input className={fc(field, e.contactName)} {...invalid("contactName", e.contactName)} value={b.contactName} onChange={(ev) => set("contactName", ev.target.value)} placeholder="As on ID" /><FieldError id="contactName" error={e.contactName} /></label>
            <label className={label}>Phone / WhatsApp<input type="tel" className={fc(field, e.contactPhone)} {...invalid("contactPhone", e.contactPhone)} value={b.contactPhone} onChange={(ev) => set("contactPhone", ev.target.value)} placeholder="+91" /><FieldError id="contactPhone" error={e.contactPhone} /></label>
            <label className={label}>Boarding point<input className={field} value={b.boardingPoint} onChange={(e) => set("boardingPoint", e.target.value)} placeholder={batch?.departFrom ?? ""} /></label>
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-6">
            <div>
              <div className="mb-1.5 text-[13px] font-semibold">Coach</div>
              <div role="radiogroup" aria-label="Coach" className="flex gap-1 rounded-[10px] bg-[#EEF1F4] p-1">
                {(["ac", "non_ac"] as const).map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={b.coach === c} onClick={() => { set("coach", c); set("pax", 1); }}
                    className={`h-9 rounded-md px-5 text-sm ${b.coach === c ? "bg-white font-semibold shadow-sm" : "text-ink-2"}`}>
                    {c === "ac" ? "AC" : "Non-AC"} <span className="text-xs text-muted">({c === "ac" ? batch?.acLeft : batch?.nonAcLeft} left)</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 text-[13px] font-semibold">Travellers (pax)</div>
              <div className="flex h-11 items-center rounded-[10px] border border-line-strong bg-white">
                <button type="button" aria-label="Fewer travellers" onClick={() => set("pax", Math.max(1, b.pax - 1))} className="h-11 w-11 text-lg">−</button>
                <span className="min-w-8 text-center font-bold" aria-live="polite">{b.pax}</span>
                <button type="button" aria-label="More travellers" disabled={b.pax >= left} onClick={() => set("pax", Math.min(left, b.pax + 1))} className="h-11 w-11 text-lg disabled:opacity-30">+</button>
              </div>
            </div>
          </div>
        </fieldset>

        {b.pax > 1 && (
          <fieldset className="rounded-2xl border-2 border-brand bg-white p-5">
            <legend className="px-1.5 text-[13px] font-bold tracking-wide text-brand">3 · TRAVELLER DETAILS · {b.pax} PEOPLE</legend>
            <div role="radiogroup" aria-label="How to collect traveller details" className="grid gap-2.5 sm:grid-cols-2">
              {([["link", "Send a form link to the group", "Each person fills in on their phone"], ["typed", "I'll type them in now", "Quick for 1 or 2 more people"]] as const).map(([v, l, sub]) => (
                <button key={v} type="button" role="radio" aria-checked={b.collect === v} onClick={() => set("collect", v)}
                  className={`rounded-[10px] p-3 text-left ${b.collect === v ? "border-2 border-brand bg-brand-soft" : "m-px border border-line-strong"}`}>
                  <span className="block text-sm font-semibold">{l}</span><span className="block text-xs text-muted">{sub}</span>
                </button>
              ))}
            </div>
            {b.collect === "link" ? (
              <p className="mt-3 text-[13px] leading-relaxed text-ink-2">After you register, you get a link to send to {b.contactName || "the contact person"}. Everyone in the group — {b.contactName ? b.contactName.split(" ")[0] : "the contact"} too — fills in their own details and ID on their phone, and they show up in the traveller sheet.</p>
            ) : (
              <div className="mt-4 flex flex-col gap-2.5">
                {others.map((t, i) => (
                  <div key={i} className="grid grid-cols-[88px_repeat(3,minmax(0,1fr))] items-center gap-2">
                    <span className="text-xs font-bold text-brand">Traveller {i + 2}</span>
                    <input className={field} placeholder="Full name as on ID" aria-label={`Traveller ${i + 2} name`} value={t.fullName} onChange={(e) => setOther(i, "fullName", e.target.value)} />
                    <input className={field} placeholder="Phone" aria-label={`Traveller ${i + 2} phone`} value={t.mobile} onChange={(e) => setOther(i, "mobile", e.target.value)} />
                    <input className={field} placeholder="ID number" aria-label={`Traveller ${i + 2} ID number`} value={t.idNumber} onChange={(e) => setOther(i, "idNumber", e.target.value)} />
                  </div>
                ))}
                <p className="text-xs text-muted">The contact person, and anyone you leave blank, fill in through the link.</p>
              </div>
            )}
          </fieldset>
        )}

        <fieldset className={box}>
          <legend className={legend}>{b.pax > 1 ? "4" : "3"} · PAYMENT</legend>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className={label}>Amount received (₹)<input inputMode="numeric" className={field} value={b.amountReceived} onChange={(e) => set("amountReceived", e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" /></label>
            <label className={label}>Payment mode
              <select className={field} value={b.paymentMode} onChange={(e) => set("paymentMode", e.target.value)}>
                <option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="card">Card</option><option value="other">Other</option>
              </select>
            </label>
            <label className={label}>Balance due by<input type="date" className={field} value={b.balanceDueDate} onChange={(e) => set("balanceDueDate", e.target.value)} max={batch?.startDate} /></label>
            <label className={label}>Notes for ticketing<input className={field} value={b.notes} onChange={(e) => set("notes", e.target.value)} placeholder="e.g. lower berth for parent" /></label>
          </div>
        </fieldset>
      </div>

      <aside aria-label="Summary" className={`${box} flex flex-[1_1_300px] flex-col gap-3.5`}>
        <h2 className="font-semibold">Summary</h2>
        {batch && (
          <div className="rounded-[10px] bg-ground p-3.5">
            <div className="text-xs font-semibold text-muted">{batch.code} · {short(batch.startDate)} – {short(batch.endDate)}</div>
            <div className="mt-0.5 font-display text-xl font-semibold">{batch.packageName}</div>
          </div>
        )}
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2.5 text-sm">
          <dt className="text-muted">Coach</dt><dd className="font-semibold">{b.coach === "ac" ? "AC" : "Non-AC"}</dd>
          <dt className="text-muted">Travellers</dt><dd className="font-semibold">{b.pax}</dd>
          <dt className="text-muted">Seats left after this</dt><dd className="font-semibold">{left - b.pax}</dd>
          <dt className="text-muted">Price per person</dt><dd className="font-semibold">{price == null ? "Not set" : inr(price)}</dd>
          <dt className="text-muted">Total</dt><dd className="font-semibold">{total == null ? "—" : inr(total)}</dd>
          <dt className="text-muted">Balance</dt><dd className="font-semibold">{total == null ? "—" : inr(Math.max(0, total - Number(b.amountReceived || 0)))}</dd>
          <dt className="text-muted">Sales person</dt><dd className="font-semibold">{salesName}</dd>
        </dl>
        {price == null && <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">Admin hasn&apos;t set the {b.coach === "ac" ? "AC" : "Non-AC"} price for this batch yet.</p>}
        {wrong > 0 && <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">Fix the {wrong === 1 ? "field" : `${wrong} fields`} marked in red.</p>}
        {state.error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
        <button disabled={pending || price == null} className="h-12 rounded-[10px] bg-brand font-semibold text-white hover:bg-brand-dark disabled:opacity-60">
          {pending ? "Registering…" : "Register & generate invoice"}
        </button>
        <p className="text-xs leading-relaxed text-muted">Only for confirmed admissions. Leads stay in your calling list. You&apos;ll get a form link for the contact person{b.pax > 1 ? " and the group" : ""} to fill in their ID details.</p>
      </aside>
    </form>
  );
}
