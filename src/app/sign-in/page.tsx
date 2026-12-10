import type { Metadata } from "next";
import { SignInForm } from "./sign-in-form";
import { company } from "@/lib/company";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <div className="flex min-h-screen flex-wrap">
      <section className="flex flex-[1_1_480px] flex-col justify-between gap-10 bg-brand p-10 text-white sm:p-14">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-white text-brand">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 16l20-6-20-6 4 6-4 6z" /></svg>
          </div>
          <span className="font-display text-xl font-bold">{company().name}</span>
        </div>
        <div className="max-w-md">
          <p className="font-display text-4xl font-bold leading-tight tracking-tight">One workspace for every batch.</p>
          <p className="mt-4 text-base leading-relaxed text-[#D7EEEB]">Sales registers bookings, ticketing uploads tickets, client relations keeps every traveller informed.</p>
        </div>
        <div className="flex flex-wrap gap-2.5 text-[13px] font-semibold">
          {["Sales", "Ticketing", "Client relations", "Admin"].map((r) => (
            <span key={r} className="rounded-lg bg-white/15 px-3 py-2">{r}</span>
          ))}
        </div>
      </section>
      <section className="flex flex-[1_1_480px] items-center justify-center px-6 py-14">
        <div className="w-full max-w-[400px]">
          <SignInForm />
        </div>
      </section>
    </div>
  );
}
