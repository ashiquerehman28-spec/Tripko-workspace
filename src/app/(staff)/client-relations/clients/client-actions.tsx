"use client";

import { useActionState, useTransition } from "react";
import { addIssue, callDone, logTouch, setIssueStatus } from "../actions";
import { FieldError, fieldClass, invalid, useFormKey } from "@/components/field-error";

// Opens WhatsApp with the message and records that the tickets were sent.
export function SendWhatsApp({ bookingId, href, disabled, again }: { bookingId: string; href: string; disabled: boolean; again: boolean }) {
  const [pending, start] = useTransition();
  if (disabled) return <span className="inline-flex h-11 items-center rounded-[10px] bg-[#E9ECF0] px-4 text-sm font-semibold text-muted">Send on WhatsApp</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" onClick={() => start(async () => { await logTouch(bookingId, "tickets_sent"); })}
      className={`inline-flex h-11 items-center gap-2 rounded-[10px] px-4 text-sm font-semibold ${again ? "border border-line-strong text-brand" : "bg-[#1FA855] text-white hover:bg-[#178a45]"}`}>
      {pending ? "Saving…" : again ? "Send again on WhatsApp" : "Send on WhatsApp"}
    </a>
  );
}

export function MarkDone({ bookingId, kind }: { bookingId: string; kind: "added_to_group" }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(async () => { await logTouch(bookingId, kind); })}
      className="ml-auto h-7 shrink-0 whitespace-nowrap rounded-md border border-line-strong px-2 text-xs font-semibold text-brand disabled:opacity-50">
      {pending ? "Saving…" : "Mark done"}
    </button>
  );
}

const KINDS = [
  { v: "welcome_call", l: "Welcome call" },
  { v: "pre_trip_call", l: "Pre-trip call" },
  { v: "follow_up_call", l: "Follow-up call" },
];

export function CallDone({ bookingId, defaultKind }: { bookingId: string; defaultKind: string }) {
  const [state, action, pending] = useActionState(callDone, {});
  const formKey = useFormKey(state);
  return (
    <form key={formKey} action={action} className="mt-3 flex flex-col gap-2.5">
      <input type="hidden" name="booking_id" value={bookingId} />
      <label className="text-[13px] font-medium">Call type
        <select name="kind" defaultValue={state.values?.kind ?? defaultKind} className="mt-1 block h-10 w-full rounded-lg border border-line-strong bg-white px-2 text-sm">
          {KINDS.map((k) => <option key={k.v} value={k.v}>{k.l}</option>)}
        </select>
      </label>
      <label className="text-[13px] font-medium">Call notes
        <textarea name="notes" defaultValue={state.values?.notes} rows={2} placeholder="What did the client say?" className="mt-1 block w-full rounded-lg border border-line-strong px-3 py-2 text-sm" />
      </label>
      {state.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
      <button disabled={pending} className="h-10 rounded-[9px] bg-brand text-sm font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "Call done"}</button>
    </form>
  );
}

export function AddIssue({ bookingId }: { bookingId: string }) {
  const [state, action, pending] = useActionState(addIssue, {});
  return (
    <form action={action} className="mt-4 flex flex-wrap items-start gap-2 border-t border-line pt-4">
      <input type="hidden" name="booking_id" value={bookingId} />
      <label className="min-w-0 flex-[1_1_260px] text-[13px] font-medium">Log an issue
        <input name="description" defaultValue={state.values?.description} {...invalid(`issue-${bookingId}`, state.fieldError)} placeholder="e.g. Wants a lower berth for her mother" className={fieldClass("mt-1 block h-10 w-full rounded-lg border border-line-strong px-3 text-sm", state.fieldError)} />
        <FieldError id={`issue-${bookingId}`} error={state.fieldError} className="mt-1 block" />
      </label>
      <button disabled={pending} className="mt-[22px] h-10 rounded-[9px] border border-line-strong px-4 text-sm font-semibold disabled:opacity-60">{pending ? "Saving…" : "Add issue"}</button>
      {state.error && <p role="alert" className="w-full text-sm text-bad">{state.error}</p>}
    </form>
  );
}

const STATUSES = [
  { v: "open", l: "Open" },
  { v: "waiting_on_sales", l: "Waiting on sales" },
  { v: "waiting_on_ticketing", l: "Waiting on ticketing" },
  { v: "resolved", l: "Resolved" },
];

export function IssueStatus({ id, status, label }: { id: string; status: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <select aria-label={label} defaultValue={status} disabled={pending}
      onChange={(e) => { const f = new FormData(); f.set("id", id); f.set("status", e.target.value); start(() => setIssueStatus(f)); }}
      className="h-8 rounded-md border border-line-strong bg-white px-1.5 text-xs text-ink">
      {STATUSES.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
    </select>
  );
}
