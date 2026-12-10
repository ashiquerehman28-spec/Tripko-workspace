"use client";

import { useActionState, useState } from "react";
import { recordPayment, type PaymentState } from "@/app/(staff)/bookings/payment-actions";
import { fieldClass } from "@/components/field-error";

// "Mark paid" button that opens a small inline form (amount defaults to the balance).
export function MarkPaid({ bookingId, balance, name }: { bookingId: string; balance: number; name: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<PaymentState, FormData>(recordPayment, {});
  if (state.ok) return <span role="status" className="text-sm font-semibold text-ok">{state.ok}</span>;
  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className="h-[38px] rounded-[9px] bg-brand px-3 text-[13px] font-semibold text-white hover:bg-brand-dark">Mark paid</button>;
  }
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="booking_id" value={bookingId} />
      <label className="sr-only" htmlFor={`amt-${bookingId}`}>Amount received from {name}</label>
      <input id={`amt-${bookingId}`} name="amount" inputMode="numeric" defaultValue={state.amount ?? balance} aria-invalid={state.amount !== undefined ? true : undefined} className={fieldClass("h-[38px] w-28 rounded-[9px] border border-line-strong px-2 text-sm", state.amount !== undefined ? state.error : undefined)} autoFocus />
      <select name="mode" aria-label="Payment mode" className="h-[38px] rounded-[9px] border border-line-strong bg-white px-2 text-sm">
        <option value="upi">UPI</option><option value="bank_transfer">Bank</option><option value="cash">Cash</option><option value="card">Card</option>
      </select>
      <button disabled={pending} className="h-[38px] rounded-[9px] bg-brand px-3 text-[13px] font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "Save"}</button>
      <button type="button" onClick={() => setOpen(false)} className="h-[38px] px-2 text-[13px] font-semibold text-muted">Cancel</button>
      {state.error && <p role="alert" className="w-full text-xs text-bad">{state.error}</p>}
    </form>
  );
}
