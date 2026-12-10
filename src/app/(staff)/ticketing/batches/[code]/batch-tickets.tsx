"use client";

import { useActionState, useState } from "react";
import type { TicketBatch } from "@/lib/ticketing";
import { addTicket, type TicketState } from "./actions";

const field = "h-11 w-full min-w-0 rounded-[10px] border border-line-strong bg-white px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const label = "flex flex-col gap-1.5 text-[13px] font-semibold";
const chip = (ok: boolean, l: string) => (
  <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>{l}{ok ? " ✓ booked" : " · not booked"}</span>
);
const short = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function BatchTickets({ batch, initialLeg }: { batch: TicketBatch; initialLeg: "onward" | "return" }) {
  const [state, action, pending] = useActionState<TicketState, FormData>(addTicket, {});
  const [leg, setLeg] = useState<"onward" | "return">(initialLeg);
  // Ticks belong to the current attempt: after a save they are cleared.
  const [ticks, setTicks] = useState<{ ids: string[]; attempt: TicketState }>({ ids: [], attempt: state });
  const selected = ticks.attempt === state || state.error ? ticks.ids : [];
  // A save clears the file input, so the chosen file's name belongs to one attempt.
  const [file, setFile] = useState<{ name: string; attempt: TicketState } | null>(null);
  const fileName = file && file.attempt === state ? file.name : "";
  const v = state.error ? state.values ?? {} : {};

  const needs = (k: TicketBatch["bookings"][number]) => (leg === "onward" ? !k.onward : !k.ret);
  const pendingRows = batch.bookings.filter((k) => !k.onward || !k.ret).sort((a, b) => Number(a.onward) + Number(a.ret) - (Number(b.onward) + Number(b.ret)));
  const doneRows = batch.bookings.filter((k) => k.onward && k.ret);
  const chosen = batch.bookings.filter((k) => selected.includes(k.id) && needs(k));
  const toggle = (id: string) => setTicks({ ids: selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id], attempt: state });

  return (
    <div className="flex flex-wrap items-start gap-6">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
        <section aria-label="Not booked yet" className="overflow-hidden rounded-2xl border-2 border-[#F3C4C0] bg-white">
          <div className="border-b border-[#F3C4C0] bg-[#FEF6F5] px-5 py-3.5">
            <h2 className="text-[17px] font-bold text-bad">Not booked yet · {pendingRows.length} {pendingRows.length === 1 ? "booking" : "bookings"} · {pendingRows.reduce((a, k) => a + k.pax, 0)} travellers</h2>
            <p className="text-[13px] text-ink-2">Tick the bookings one {leg} ticket covers, then fill in the ticket on the right.</p>
          </div>
          {pendingRows.length === 0 && <p className="px-5 py-5 text-[15px] font-semibold text-ok">Every traveller in this batch has both tickets.</p>}
          {pendingRows.map((k) => {
            const can = needs(k);
            const on = can && selected.includes(k.id);
            return (
              <label key={k.id} className={`flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-[#EEF1F4] px-5 py-3 ${on ? "bg-brand-soft" : ""} ${can ? "cursor-pointer" : "opacity-60"}`}>
                <input type="checkbox" checked={on} disabled={!can} onChange={() => toggle(k.id)} aria-label={`Select ${k.contactName}`} className="h-5 w-5 shrink-0 accent-brand" />
                <span className="min-w-0 flex-[1_1_220px]">
                  <span className="block text-[15px] font-semibold">{k.contactName} <span className="font-normal text-muted">· {k.pax} pax · {k.coach === "ac" ? "AC" : "Non-AC"}</span></span>
                  <span className="block text-[13px] text-ink-2">{k.code} · by {k.salesPerson} · boards at {k.boardingPoint ?? batch.departFrom}</span>
                  {k.notes && <span className="block text-xs text-warn">{k.notes}</span>}
                </span>
                <span className="flex flex-col items-end gap-1">{chip(k.onward, "Onward")}{chip(k.ret, "Return")}</span>
              </label>
            );
          })}
        </section>

        <section aria-label="Booked" className="overflow-hidden rounded-2xl border border-line bg-white">
          <div className="border-b border-line px-5 py-3.5"><h2 className="font-semibold text-ok">Booked ✓ · {doneRows.length} {doneRows.length === 1 ? "booking" : "bookings"}</h2><div className="text-xs text-muted">Onward and return tickets both done</div></div>
          {doneRows.length === 0 && <p className="px-5 py-4 text-sm text-muted">None yet.</p>}
          {doneRows.map((k) => (
            <div key={k.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-[#EEF1F4] px-5 py-3 text-sm text-ink-2">
              <span className="min-w-0 flex-[1_1_200px]"><b className="text-ink">{k.contactName}</b> · {k.pax} pax · {k.code}</span>
              <span className="rounded-md bg-ok-soft px-2 py-0.5 text-xs font-semibold text-ok">Onward ✓</span>
              <span className="rounded-md bg-ok-soft px-2 py-0.5 text-xs font-semibold text-ok">Return ✓</span>
            </div>
          ))}
        </section>
      </div>

      <aside aria-label="Add a ticket" className="flex flex-[1_1_340px] flex-col gap-4 rounded-2xl border border-line bg-white p-5">
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="batch_id" value={batch.id} />
          <input type="hidden" name="batch_code" value={batch.code} />
          <input type="hidden" name="leg" value={leg} />
          <input type="hidden" name="booking_ids" value={JSON.stringify(chosen.map((k) => k.id))} />
          <div>
            <h2 className="font-display text-xl font-semibold">Add a ticket</h2>
            <div role="radiogroup" aria-label="Ticket leg" className="mt-3 flex gap-1 rounded-[10px] bg-[#EEF1F4] p-1">
              {(["onward", "return"] as const).map((l) => (
                <button key={l} type="button" role="radio" aria-checked={leg === l} onClick={() => { setLeg(l); setTicks({ ids: [], attempt: state }); }}
                  className={`h-[38px] flex-1 rounded-md text-sm ${leg === l ? "bg-white font-semibold shadow-sm" : "text-ink-2"}`}>
                  {l === "onward" ? `Onward · ${short(batch.startDate)}` : `Return · ${short(batch.endDate)}`}
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm text-ink-2">Covers <b>{chosen.length} {chosen.length === 1 ? "booking" : "bookings"} · {chosen.reduce((a, k) => a + k.pax, 0)} travellers</b></p>
            <p className="text-[13px] text-muted">{chosen.length ? chosen.map((k) => k.contactName).join(", ") : "Tick bookings on the left"}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>PNR / Booking ref<input name="pnr" className={field} placeholder="PNR" defaultValue={v.pnr} /></label>
            <label className={label}>Mode<select name="mode" className={field} defaultValue={v.mode ?? "train"}><option value="train">Train</option><option value="flight">Flight</option><option value="bus">Bus</option><option value="other">Other</option></select></label>
            <label className={label}>Train / flight no.<input name="carrier_number" className={field} placeholder="e.g. 12617" defaultValue={v.carrier_number} /></label>
            <label className={label}>Travel date<input name="travel_date" type="date" className={field} defaultValue={v.travel_date ?? (leg === "onward" ? batch.startDate : batch.endDate)} key={leg} /></label>
          </div>
          <label className="flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-[#AEB5C0] bg-[#F8F9FB] px-4 py-5 text-center text-sm text-ink-2">
            <b className="text-brand">{fileName || "Upload ticket file"}</b>
            <span className="text-xs text-muted">{fileName ? "Click to change" : "PDF, JPG or PNG · max 10 MB"}</span>
            <input name="file" type="file" accept="application/pdf,image/*" className="sr-only" onChange={(e) => setFile({ name: e.target.files?.[0]?.name ?? "", attempt: state })} />
          </label>
          {state.error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
          {state.ok && <p role="status" className="rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok">{state.ok}</p>}
          <button disabled={pending} className="h-12 rounded-[10px] bg-brand font-semibold text-white hover:bg-brand-dark disabled:opacity-60">{pending ? "Saving…" : "Save ticket & notify"}</button>
          <p className="text-xs leading-relaxed text-muted">Booked travellers move down to &ldquo;Booked ✓&rdquo;. Sales and client relations see the ticket on the booking.</p>
        </form>

        <div className="border-t border-line pt-3.5">
          <div className="mb-2 text-[13px] font-bold text-ink-2">Tickets in this batch ({batch.tickets.length})</div>
          {batch.tickets.length === 0 && <p className="text-sm text-muted">None yet.</p>}
          <ul className="flex flex-col gap-1.5">
            {batch.tickets.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                <span className={`w-[58px] rounded px-1.5 py-0.5 text-center text-[11px] font-bold ${t.leg === "onward" ? "bg-brand-soft text-brand" : "bg-[#F3E8FF] text-[#6B21A8]"}`}>{t.leg === "onward" ? "Onward" : "Return"}</span>
                <span className="font-semibold">{t.pnr}</span>
                <span className="text-muted">· {t.pax} pax{t.carrierNumber ? ` · ${t.carrierNumber}` : ""}</span>
                {t.hasFile && <a href={`/files/tickets/${t.id}`} target="_blank" rel="noopener" className="ml-auto font-semibold text-brand">File</a>}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
