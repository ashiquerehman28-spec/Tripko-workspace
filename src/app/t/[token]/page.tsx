import type { Metadata } from "next";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { dateRange } from "@/lib/format";
import { TravellerForm } from "./traveller-form";
import type { FormInfo } from "./actions";

export const metadata: Metadata = { title: "Traveller details", robots: { index: false, follow: false } };

// Public page customers open from the link sales sends. No sign-in.
export default function TravellerFormPage({ params }: PageProps<"/t/[token]">) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-[480px] bg-ground">
      <Suspense fallback={<div className="p-8 text-center text-muted">Loading…</div>}>
        <Body params={params} />
      </Suspense>
    </div>
  );
}

async function Body({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("form_info", { p_token: token });
  const info = data as FormInfo | null;
  const company = process.env.COMPANY_NAME || "Your travel company";

  return (
    <>
      <header className="bg-brand px-5 pb-5 pt-6 text-white">
        <div className="font-display text-[15px] font-bold">{company}</div>
        {info ? (
          <>
            <h1 className="mt-4 font-display text-[26px] font-bold leading-tight">{info.package} trip · {dateRange(info.start_date, info.end_date)}</h1>
            <p className="mt-1.5 text-sm text-[#D7EEEB]">Booking {info.booking_code} · group of {info.pax} · contact {info.contact_name}</p>
          </>
        ) : (
          <h1 className="mt-4 font-display text-[26px] font-bold leading-tight">Traveller details</h1>
        )}
      </header>
      {info ? (
        <TravellerForm token={token} info={info} />
      ) : (
        <p className="px-6 py-10 text-center text-[15px] leading-relaxed text-ink-2">This link has expired or is not valid. Ask your travel agent to send you a new one.</p>
      )}
    </>
  );
}
