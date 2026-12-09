import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Screen } from "@/components/screen";
import { AutoRefresh } from "@/components/auto-refresh";
import { bookingByCode, travellersForBatch, type Traveller } from "@/lib/bookings";
import { SHEET_COLUMNS } from "@/lib/traveller-rows";
import { nowMs } from "@/lib/time";

const FRESH_MS = 10 * 60 * 1000; // rows sent in the last 10 minutes are highlighted

export default function SheetPage({ params, searchParams }: PageProps<"/bookings/[code]/sheet">) {
  return (
    <Screen path="/bookings">
      {async () => {
        const { code } = await params;
        const all = (await searchParams).all === "1";
        const b = await bookingByCode(code);
        if (!b) notFound();
        const rows: Traveller[] = all ? await travellersForBatch(b.batch.id) : b.travellers.map((t) => ({ ...t, bookingCode: b.code }));
        const waiting = rows.filter((r) => !r.submittedAt).length;
        const now = nowMs();
        const csv = `/bookings/${b.code}/sheet.csv${all ? "?all=1" : ""}`;
        const tab = (on: boolean) => `flex h-9 items-center rounded-md px-3.5 text-[13px] ${on ? "bg-white font-semibold shadow-sm" : "text-ink-2"}`;

        return (
          <>
            <AutoRefresh seconds={15} />
            <PageHeader kicker={`${b.batch.packageName} · ${b.batch.code}`} title="Traveller sheet">
              <a href={csv} className="inline-flex h-10 items-center rounded-[10px] border border-line-strong bg-white px-3.5 text-sm font-semibold">Export to Excel (CSV)</a>
            </PageHeader>
            <nav aria-label="Which travellers" className="mb-5 inline-flex gap-1 rounded-[10px] bg-[#EEF1F4] p-1">
              <Link href={`/bookings/${b.code}/sheet`} aria-current={!all ? "page" : undefined} className={tab(!all)}>This booking · {b.code} ({b.pax})</Link>
              <Link href={`/bookings/${b.code}/sheet?all=1`} aria-current={all ? "page" : undefined} className={tab(all)}>Whole batch · {b.batch.code}</Link>
            </nav>

            {!all && (
              <section className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-line bg-white px-5 py-4">
                <div className="min-w-60 flex-1">
                  <div className="text-xs font-bold tracking-wide text-muted">{b.code} · GROUP OF {b.pax} · SOLD BY {b.salesPerson.toUpperCase()}</div>
                  <div className="mt-1 font-semibold">Contact: {b.contactName} · {b.contactPhone}</div>
                </div>
                <Link href={`/bookings/${b.code}`} className="text-sm font-semibold text-brand">Booking, invoice &amp; form link →</Link>
              </section>
            )}

            <section aria-label="Traveller sheet" className="overflow-hidden rounded-xl border border-line-strong bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-strong bg-[#F8F9FB] px-3.5 py-2.5 text-[13px] text-ink-2">
                <span><b>{rows.length} rows</b> · {waiting ? `${waiting} still waiting for the form` : "everyone has filled in"}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#16A34A]" />Updates every 15 seconds</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1400px] border-collapse text-[13px]">
                  <thead>
                    <tr className="bg-[#F1F3F5] text-left text-ink-2">
                      <th className="w-9 border border-line px-2.5 py-2 text-center font-semibold text-[#8A919C]">#</th>
                      {SHEET_COLUMNS.map(([h]) => <th key={h} className="border border-line px-2.5 py-2 font-semibold">{h}</th>)}
                      <th className="border border-line px-2.5 py-2 font-semibold">ID photo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((t, i) => {
                      const fresh = t.submittedAt && t.filledVia === "form" && now - new Date(t.submittedAt).getTime() < FRESH_MS;
                      const bg = !t.submittedAt ? "bg-[#FFFBEB]" : fresh ? "bg-[#F0FDF4]" : "";
                      return (
                        <tr key={t.id} className={bg}>
                          <td className="border border-line px-2.5 py-2 text-center text-[#8A919C]">{i + 1}</td>
                          {SHEET_COLUMNS.map(([h, v]) => {
                            const val = v(t);
                            if (h === "Full name (as on ID)") return <td key={h} className={`whitespace-nowrap border border-line px-2.5 py-2 font-semibold ${t.submittedAt ? "" : "text-warn"}`}>{t.submittedAt ? val : "Waiting for the form…"}{t.isContact && <span className="ml-1 font-normal text-muted">· contact</span>}</td>;
                            if (h === "Filled by") return <td key={h} className="whitespace-nowrap border border-line px-2.5 py-2"><span className={`rounded px-2 py-0.5 text-xs font-semibold ${!t.submittedAt ? "bg-warn-soft text-warn" : t.filledVia === "form" ? "bg-brand-soft text-brand" : "bg-nonac-soft text-nonac"}`}>{val}</span></td>;
                            if (h === "When") return <td key={h} className={`whitespace-nowrap border border-line px-2.5 py-2 ${fresh ? "font-bold text-ok" : ""}`}>{val}{fresh ? " · new" : ""}</td>;
                            return <td key={h} className="whitespace-nowrap border border-line px-2.5 py-2">{val}</td>;
                          })}
                          <td className="border border-line px-2.5 py-2">{t.idPhotoPath ? <a href={`/bookings/${t.bookingCode}/photo/${t.id}`} target="_blank" rel="noopener" className="font-semibold text-brand">View</a> : ""}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        );
      }}
    </Screen>
  );
}
