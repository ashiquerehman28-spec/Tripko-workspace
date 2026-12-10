import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { PageHeader, Screen } from "@/components/screen";
import { CopyButton } from "@/components/copy-button";
import { bookingByCode, whatsappLink } from "@/lib/bookings";
import { siteUrl } from "@/lib/company";
import { dateRange, rupees } from "@/lib/format";

export default function BookingPage({ params, searchParams }: PageProps<"/bookings/[code]">) {
  return (
    <Screen path="/bookings">
      {async () => {
        const { code } = await params;
        const sp = await searchParams;
        const b = await bookingByCode(code);
        if (!b) notFound();
        const filled = b.travellers.filter((t) => t.submittedAt).length;
        const link = b.formToken ? `${siteUrl((await headers()).get("host"))}/t/${b.formToken}` : null;
        const first = b.contactName.split(" ")[0];
        const message = link
          ? `Hi ${first}, your ${b.batch.packageName} trip (${dateRange(b.batch.startDate, b.batch.endDate)}) is booked — booking ${b.code}. Please ask everyone in your group to fill in their details here, one form per person: ${link}`
          : `Hi ${first}, your ${b.batch.packageName} trip (${dateRange(b.batch.startDate, b.batch.endDate)}) is booked — booking ${b.code}.`;

        return (
          <>
            {sp.new === "1" && (
              <div role="status" className="mb-6 flex flex-wrap items-center gap-4 rounded-2xl bg-ok-soft px-5 py-4 text-[#14532D]">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ok text-xl text-white" aria-hidden="true">✓</span>
                <div className="min-w-60 flex-1">
                  <h1 className="font-display text-2xl font-bold">Booking {b.code} registered</h1>
                  <p className="text-sm">{b.contactName} · {b.pax} {b.pax === 1 ? "traveller" : "travellers"} · {b.coach === "ac" ? "AC" : "Non-AC"} · {b.batch.packageName} {b.batch.code}. The ticketing desk can see it now.</p>
                </div>
              </div>
            )}
            {sp.new !== "1" && <PageHeader kicker={`${b.batch.packageName} · ${b.batch.code}`} title={`Booking ${b.code}`} />}

            <div className="flex flex-wrap items-start gap-6">
              <section aria-label="Invoice" className="min-w-0 flex-[999_1_520px] rounded-2xl border border-line bg-white p-6 sm:p-8">
                <div className="flex flex-wrap justify-between gap-4">
                  <div>
                    <div className="text-xs font-bold tracking-wide text-muted">BILLED TO</div>
                    <div className="mt-1 font-semibold">{b.contactName}</div>
                    <div className="text-sm text-ink-2">{b.contactPhone} · boards at {b.boardingPoint ?? b.batch.departFrom}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-2xl font-bold tracking-wider">INVOICE</div>
                    <div className="text-sm text-ink-2">No. <b>{b.invoice?.number}</b> · Booking {b.code}</div>
                  </div>
                </div>
                <table className="mt-6 w-full text-sm">
                  <thead><tr className="border-b border-line text-left text-xs tracking-wide text-muted"><th className="py-2 font-bold">DESCRIPTION</th><th className="py-2 text-right font-bold">QTY</th><th className="py-2 text-right font-bold">RATE</th><th className="py-2 text-right font-bold">AMOUNT</th></tr></thead>
                  <tbody><tr className="border-b border-[#EEF1F4]"><td className="py-3">{b.batch.packageName} package · {b.coach === "ac" ? "AC" : "Non-AC"} · {dateRange(b.batch.startDate, b.batch.endDate)}</td><td className="py-3 text-right">{b.pax}</td><td className="py-3 text-right">{rupees(b.pricePerHead)}</td><td className="py-3 text-right">{rupees(b.total)}</td></tr></tbody>
                </table>
                <dl className="ml-auto mt-4 grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
                  <dt className="font-bold">Total</dt><dd className="font-bold">{rupees(b.total)}</dd>
                  <dt className="text-ink-2">Paid</dt><dd>{rupees(b.paid)}</dd>
                  <dt className={`font-semibold ${b.balance > 0 ? "text-warn" : "text-ok"}`}>{b.balance > 0 ? `Balance${b.balanceDueDate ? " due " + new Date(b.balanceDueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""}` : "Paid in full"}</dt>
                  <dd className={`font-semibold ${b.balance > 0 ? "text-warn" : "text-ok"}`}>{rupees(Math.max(0, b.balance))}</dd>
                </dl>
              </section>

              <aside className="flex flex-[1_1_320px] flex-col gap-4">
                <div className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-5">
                  <h2 className="mb-1 font-semibold">Invoice</h2>
                  <a href={`/bookings/${b.code}/invoice`} download className="flex h-12 items-center justify-center rounded-[10px] bg-brand font-semibold text-white hover:bg-brand-dark">Download invoice (PDF)</a>
                  <a href={whatsappLink(b.contactPhone, message)} target="_blank" rel="noopener" className="flex h-11 items-center justify-center rounded-[10px] border border-line-strong font-semibold">Send on WhatsApp</a>
                </div>

                <div className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-5">
                  <h2 className="font-semibold">Tickets</h2>
                  {(["onward", "return"] as const).map((leg) => {
                    const ts = b.tickets.filter((t) => t.leg === leg);
                    return ts.length ? ts.map((t) => (
                      <div key={t.id} className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line px-3 py-2 text-sm">
                        <span className={`rounded px-2 py-0.5 text-xs font-bold ${leg === "onward" ? "bg-brand-soft text-brand" : "bg-[#F3E8FF] text-[#6B21A8]"}`}>{leg === "onward" ? "Onward" : "Return"}</span>
                        <span className="font-semibold">PNR {t.pnr}</span>
                        <span className="text-muted">{[t.carrierNumber, t.travelDate && new Date(t.travelDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })].filter(Boolean).join(" · ")}</span>
                        {t.hasFile && <a href={`/files/tickets/${t.id}`} target="_blank" rel="noopener" className="ml-auto font-semibold text-brand">Download</a>}
                      </div>
                    )) : (
                      <div key={leg} className="flex items-center gap-2 rounded-[10px] border border-dashed border-line-strong px-3 py-2 text-sm text-muted">
                        <span className="rounded bg-[#F1F3F5] px-2 py-0.5 text-xs font-bold text-ink-2">{leg === "onward" ? "Onward" : "Return"}</span>Waiting for ticketing
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-semibold">Travellers</h2>
                    <span className="text-sm font-semibold">{filled} of {b.pax} filled</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#EEF1F4]"><div className="h-full bg-brand" style={{ width: `${(filled / b.pax) * 100}%` }} /></div>
                  {link && (
                    <div className="flex flex-col gap-2">
                      <label className="flex h-10 items-center gap-2 rounded-[10px] border border-line-strong bg-ground px-3 text-sm">
                        <span className="sr-only">Traveller form link</span>
                        <input readOnly value={link} className="min-w-0 flex-1 bg-transparent outline-none" />
                      </label>
                      <div className="flex gap-2">
                        <CopyButton text={link} className="h-10 flex-1 rounded-[10px] border border-line-strong text-sm font-semibold" />
                        <a href={whatsappLink(b.contactPhone, message)} target="_blank" rel="noopener" className="flex h-10 flex-1 items-center justify-center rounded-[10px] bg-brand text-sm font-semibold text-white">Send link</a>
                      </div>
                    </div>
                  )}
                  <ul className="flex flex-col divide-y divide-[#EEF1F4] rounded-[10px] border border-line text-sm">
                    {b.travellers.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span><b>Traveller {t.position}</b> <span className="text-muted">· {t.fullName ?? "fills in from the link"}{t.isContact ? " (contact)" : ""}</span></span>
                        <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${t.submittedAt ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>{t.submittedAt ? "Filled" : "Waiting"}</span>
                      </li>
                    ))}
                  </ul>
                  <Link href={`/bookings/${b.code}/sheet`} className="text-sm font-semibold text-brand">Open the traveller sheet →</Link>
                </div>
                <div className="flex gap-4 text-sm font-semibold">
                  <Link href="/bookings/new" className="text-brand">Register another</Link>
                  <Link href={`/batches/${b.batch.code}`} className="text-brand">Open batch</Link>
                </div>
              </aside>
            </div>
          </>
        );
      }}
    </Screen>
  );
}
