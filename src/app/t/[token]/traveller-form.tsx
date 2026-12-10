"use client";

import { useActionState, useState } from "react";
import { submitTraveller, type FormInfo, type SubmitState } from "./actions";
import { FieldError, fieldClass as fc, invalid, useFormKey } from "@/components/field-error";

const field = "h-12 w-full min-w-0 rounded-[10px] border border-line-strong bg-white px-3 text-[15px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const label = "flex flex-col gap-1.5 text-sm font-semibold";

// Each traveller gets a fresh form; it starts from the latest counts, so
// "Who are you?" disappears once only the contact (or only others) are left.
export function TravellerForm({ token, info }: { token: string; info: FormInfo }) {
  const [round, setRound] = useState({ n: 0, info });
  return <OneTraveller key={round.n} token={token} info={round.info} onAnother={(latest) => setRound((r) => ({ n: r.n + 1, info: latest }))} />;
}

function OneTraveller({ token, info, onAnother }: { token: string; info: FormInfo; onAnother: (latest: FormInfo) => void }) {
  const [state, action, pending] = useActionState<SubmitState, FormData>(submitTraveller.bind(null, token), {});
  // "Who are you?" only while both the contact and others are still to fill in.
  const askWho = !info.contact_filled && info.others_left > 0;
  const [who, setWho] = useState(state.values?.who ?? (info.contact_filled ? "other" : info.others_left === 0 ? "contact" : ""));
  const [gender, setGender] = useState("");
  const [food, setFood] = useState("");
  // The chosen photo belongs to the current attempt: a failed submit clears the
  // file input (browsers can't refill it), so the name is dropped with it.
  const [photo, setPhoto] = useState<{ name: string; attempt: SubmitState } | null>(null);
  const photoName = photo && photo.attempt === state ? photo.name : "";
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  const failed = Boolean(state.error || state.fieldErrors);
  const formKey = useFormKey(state);
  const now = state.done ?? info;
  const left = now.pax - now.filled;

  if (state.done) {
    const share = typeof window !== "undefined" ? window.location.href : "";
    return (
      <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-ok-soft text-3xl text-ok" aria-hidden="true">✓</div>
        <h2 className="font-display text-2xl font-bold">Thank you, you&apos;re in!</h2>
        <p className="text-[15px] leading-relaxed text-ink-2">
          {now.filled} of {now.pax} travellers done.{left > 0 ? ` Send this link to the ${left} ${left === 1 ? "person" : "people"} in your group who haven't filled it in yet.` : " Your whole group is done."}
        </p>
        {left > 0 && (
          <>
            <a href={`https://wa.me/?text=${encodeURIComponent(`Please fill in your details for our ${now.package} trip: ${share}`)}`} className="flex h-12 items-center rounded-xl bg-brand px-5 font-semibold text-white">Share the link on WhatsApp</a>
            <button type="button" onClick={() => onAnother(now)} className="h-11 rounded-xl border border-line-strong px-4 text-sm font-semibold">Fill in for another traveller</button>
          </>
        )}
      </div>
    );
  }

  if (left <= 0 && !state.done) {
    return <p className="px-5 py-10 text-center text-[15px] text-ink-2">Everyone in this group has already filled in. Thank you!</p>;
  }

  return (
    <div className="flex flex-col gap-4 px-5 pb-8 pt-5">
      <div className="rounded-xl border border-line bg-white p-4">
        <div className="flex justify-between text-sm"><b>{now.filled} of {now.pax} travellers done</b><span className="text-muted">{left} to go</span></div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#EEF1F4]"><div className="h-full bg-brand" style={{ width: `${(now.filled / now.pax) * 100}%` }} /></div>
        <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs font-semibold">
          {now.filled_names.map((n, i) => <span key={i} className="rounded-md bg-ok-soft px-2 py-0.5 text-ok">{n} ✓</span>)}
        </div>
      </div>
      <div>
        <h2 className="text-lg font-bold">Your details</h2>
        <p className="text-[13px] text-muted">One form per traveller. Takes about 2 minutes.</p>
      </div>
      <form key={formKey} action={action} noValidate className="flex flex-col gap-3.5">
        <input type="hidden" name="who" value={who} />
        {askWho && (
          <div className={label}>
            <span>Who are you?</span>
            <div role="radiogroup" aria-label="Who are you" {...invalid("who", e.who)} className={`grid gap-2 ${e.who && !who ? "rounded-xl outline-2 outline-offset-2 outline-bad" : ""}`}>
              {[["contact", `I am ${now.contact_name}`, "I booked this trip"], ["other", "Someone else in the group", "Travelling with " + now.contact_name.split(" ")[0]]].map(([val, l, sub]) => (
                <button key={val} type="button" role="radio" aria-checked={who === val} onClick={() => setWho(val)}
                  className={`rounded-[10px] p-3 text-left ${who === val ? "border-2 border-brand bg-brand-soft" : "m-px border border-line-strong bg-white"}`}>
                  <span className="block text-[15px] font-semibold">{l}</span><span className="block text-xs font-normal text-muted">{sub}</span>
                </button>
              ))}
            </div>
            {!who && <FieldError id="who" error={e.who} />}
          </div>
        )}
        <label className={label}>Full name (as on your ID)<input name="full_name" key={who} defaultValue={v.full_name ?? (who === "contact" ? now.contact_name : "")} autoComplete="name" className={fc(field, e.full_name)} {...invalid("full_name", e.full_name)} /><FieldError id="full_name" error={e.full_name} /></label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className={label}>Date of birth<input name="date_of_birth" defaultValue={v.date_of_birth} type="date" className={field} /></label>
          <div className={label}>
            <span>Gender</span>
            <input type="hidden" name="gender" value={gender} />
            <div role="radiogroup" aria-label="Gender" className="flex h-12 gap-1 rounded-[10px] bg-[#EEF1F4] p-[3px]">
              {[["male", "Male"], ["female", "Female"], ["other", "Other"]].map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={gender === v} onClick={() => setGender(v)} className={`flex-1 rounded-lg text-sm ${gender === v ? "bg-white font-semibold shadow-sm" : "text-ink-2"}`}>{l}</button>
              ))}
            </div>
          </div>
        </div>
        <label className={label}>Mobile (WhatsApp)<input name="mobile" defaultValue={v.mobile} type="tel" autoComplete="tel" className={field} placeholder="+91" /></label>
        <label className={label}>Email<input name="email" defaultValue={v.email} type="email" autoComplete="email" className={field} /></label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className={label}>ID type<select name="id_type" className={field} defaultValue={v.id_type ?? "Aadhaar"}><option>Aadhaar</option><option>Passport</option><option>Driving licence</option><option>Voter ID</option></select></label>
          <label className={label}>ID number<input name="id_number" defaultValue={v.id_number} className={field} /></label>
        </div>
        <label className={`flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-dashed p-3.5 text-sm text-ink-2 ${e.id_photo && !photoName ? "border-bad bg-bad-soft/40" : "border-[#AEB5C0] bg-white"}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-brand"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></svg>
          <span><b className="text-brand">{photoName ? "ID photo added" : "Add a photo of your ID"}</b><br /><span className="text-xs text-muted">{photoName || (e.id_photo ? <span className="font-medium text-bad">{e.id_photo}</span> : failed ? "Please add the photo again" : "Front side · camera or gallery · max 5 MB")}</span></span>
          <input name="id_photo" type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => setPhoto({ name: e.target.files?.[0]?.name ?? "", attempt: state })} />
        </label>
        <label className={label}>Boarding point<input name="boarding_point" className={field} defaultValue={v.boarding_point ?? now.boarding_point ?? now.depart_from} /></label>
        <div className={label}>
          <span>Food</span>
          <input type="hidden" name="food" value={food} />
          <div role="radiogroup" aria-label="Food" className="flex h-12 gap-1 rounded-[10px] bg-[#EEF1F4] p-[3px]">
            {[["veg", "Veg"], ["non_veg", "Non-veg"]].map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={food === v} onClick={() => setFood(v)} className={`flex-1 rounded-lg text-sm ${food === v ? "bg-white font-semibold shadow-sm" : "text-ink-2"}`}>{l}</button>
            ))}
          </div>
        </div>
        <label className={label}>Medical needs (optional)<input name="medical_notes" defaultValue={v.medical_notes} className={field} placeholder="e.g. asthma, needs lower berth" /></label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className={label}>Emergency contact<input name="emergency_name" defaultValue={v.emergency_name} className={field} placeholder="Name" /></label>
          <label className={label}>Their phone<input name="emergency_phone" defaultValue={v.emergency_phone} type="tel" className={field} placeholder="+91" /></label>
        </div>
        <label className={`flex items-start gap-2.5 text-[13px] leading-snug text-ink-2 ${e.consent ? "rounded-lg bg-bad-soft p-2.5 ring-1 ring-bad" : ""}`}>
          <input type="checkbox" name="consent" defaultChecked={v.consent === "on"} className="mt-0.5 h-5 w-5 shrink-0 accent-brand" {...invalid("consent", e.consent)} />
          <span>My details are correct and match my ID. The travel company may use them to book my tickets.<FieldError id="consent" error={e.consent} className="mt-1 block" /></span>
        </label>
        {state.fieldErrors && <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">Please fix the {Object.keys(e).length === 1 ? "part" : "parts"} marked in red.</p>}
        {state.error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
        <button disabled={pending} className="h-[52px] rounded-xl bg-brand text-base font-semibold text-white disabled:opacity-60">{pending ? "Sending…" : "Submit my details"}</button>
      </form>
    </div>
  );
}
