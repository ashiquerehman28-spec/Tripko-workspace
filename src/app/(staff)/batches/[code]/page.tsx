import Link from "next/link";
import { notFound } from "next/navigation";
import { Screen } from "@/components/screen";
import { Icon } from "@/components/icons";
import { BookingTable } from "@/components/booking-table";
import { dateRange, rupees } from "@/lib/format";
import { batchRowByCode, bookings, type BookingRow } from "@/lib/sales";

const FILTERS: [string, string, (r: BookingRow) => boolean][] = [
  ["all", "All", () => true],
  ["confirmed", "Confirmed", (r) => r.status === "confirmed"],
  ["not", "Not confirmed", (r) => r.status !== "confirmed"],
  ["ac", "AC", (r) => r.coach === "ac"],
  ["non", "Non-AC", (r) => r.coach === "non_ac"],
];

export default function BatchPage({ params, searchParams }: PageProps<"/batches/[code]">) {
  return (
    <Screen path="/batches">
      {async (me) => {
        const { code } = await params;
        const sp = await searchParams;
        const b = await batchRowByCode(code);
        if (!b) notFound();
        const everyone = await bookings({ batchIds: [b.id] });
        const view = sp.view === "all" || me.role !== "sales" ? "all" : "mine";
        const base = view === "mine" ? everyone.filter((r) => r.salesPersonId === me.id) : everyone;
        const f = FILTERS.find(([v]) => v === sp.f) ?? FILTERS[0];
        const rows = base.filter(f[2]);
        const booked = everyone.reduce((a, r) => a + r.pax, 0);
        const ac = everyone.filter((r) => r.coach === "ac").reduce((a, r) => a + r.pax, 0);
        const mine = everyone.filter((r) => r.salesPersonId === me.id);
        const count = (s: string) => mine.filter((r) => r.status === s).length;
        const followUps = mine.filter((r) => r.status !== "confirmed").slice(0, 5);
        const link = (o: Record<string, string>) => `/batches/${b.code}?${new URLSearchParams({ view, f: f[0], ...o })}`;
        const pill = (on: boolean) => `rounded-md px-3.5 py-2 text-[13px] ${on ? "bg-white font-semibold shadow-sm" : "text-ink-2"}`;

        return (
          <>
            <nav aria-label="Breadcrumb" className="mb-1 flex gap-2 text-[13px] text-muted"><Link href="/batches" className="font-medium text-brand">Batches</Link><span aria-hidden="true">/</span><span>{b.code}</span></nav>
            <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-[32px] font-bold tracking-tight">{b.packageName} · {b.code}</h1>
                <p className="mt-1.5 text-sm text-ink-2">{dateRange(b.startDate, b.endDate)} · {booked} / {b.capacity} seats · AC {ac} / {b.acSeats} · Non-AC {booked - ac} / {b.nonAcSeats}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {me.role === "sales" && (
                  <nav aria-label="Whose bookings" className="flex gap-1 rounded-[10px] bg-[#EEF1F4] p-1">
                    <Link href={link({ view: "mine" })} aria-current={view === "mine" ? "page" : undefined} className={pill(view === "mine")}>My admissions</Link>
                    <Link href={link({ view: "all" })} aria-current={view === "all" ? "page" : undefined} className={pill(view === "all")}>All bookings</Link>
                  </nav>
                )}
                <a href={`/calendar/${b.code}/itinerary`} className="inline-flex h-11 items-center rounded-[10px] border border-line-strong bg-white px-3.5 text-sm font-semibold">Itinerary PDF</a>
                <Link href="/bookings/new" className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-brand px-4 text-sm font-semibold text-white"><Icon name="plus" size={16} />Add booking</Link>
              </div>
            </header>

            {view === "mine" && (
              <section aria-label="Your admissions in this batch" className="mb-6 flex flex-wrap gap-7 rounded-2xl border border-line bg-white px-6 py-5">
                <div className="flex min-w-0 flex-[2_1_420px] flex-col gap-3.5">
                  <div>
                    <div className="text-[13px] font-semibold text-muted">Your admissions in this batch</div>
                    <div className="mt-1 font-display text-3xl font-bold">{mine.length} {mine.length === 1 ? "booking" : "bookings"} <span className="text-xl font-medium text-muted">· {mine.reduce((a, r) => a + r.pax, 0)} travellers</span></div>
                  </div>
                  {mine.length > 0 && (
                    <div className="flex h-3.5 gap-[3px] overflow-hidden rounded-full" aria-hidden="true">
                      <div className="bg-ok" style={{ flex: count("confirmed") }} /><div className="bg-[#2563EB]" style={{ flex: count("fully_paid") }} /><div className="bg-[#F59E0B]" style={{ flex: count("advance_paid") }} />
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-3">
                    <Seg color="bg-ok" label="Confirmed" n={count("confirmed")} sub="Paid in full + ticket" />
                    <Seg color="bg-[#2563EB]" label="Fully paid" n={count("fully_paid")} sub="Waiting for ticket" />
                    <Seg color="bg-[#F59E0B]" label="Advance paid" n={count("advance_paid")} sub="Balance to collect" />
                  </div>
                </div>
                <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-2.5 rounded-xl bg-ground px-4 py-4">
                  <div className="text-[13px] font-bold text-ink-2">To follow up</div>
                  {followUps.length === 0 && <div className="text-sm text-ok">Nothing to follow up.</div>}
                  {followUps.map((r) => (
                    <Link key={r.id} href={`/bookings/${r.code}`} className="flex justify-between gap-2.5 text-sm">
                      <span><b>{r.contactName}</b> · {r.pax} pax</span>
                      <span className={`font-semibold ${r.balance > 0 ? "text-warn" : "text-ac"}`}>{r.balance > 0 ? `${rupees(r.balance)} due` : "Waiting for ticket"}</span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            <section className="overflow-hidden rounded-2xl border border-line bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                <h2 className="font-semibold">{view === "mine" ? "Your bookings" : "All bookings"} <span className="font-medium text-muted">({rows.length})</span></h2>
                <nav aria-label="Filter bookings" className="flex flex-wrap gap-1 rounded-[10px] bg-[#EEF1F4] p-1">
                  {FILTERS.map(([v, l]) => <Link key={v} href={link({ f: v })} aria-current={f[0] === v ? "page" : undefined} className={pill(f[0] === v)}>{l}</Link>)}
                </nav>
              </div>
              <BookingTable rows={rows} />
            </section>
            <p className="mt-3 text-[13px]"><Link href={everyone[0] ? `/bookings/${everyone[0].code}/sheet?all=1` : "#"} className="font-semibold text-brand">Traveller sheet for the whole batch →</Link></p>
          </>
        );
      }}
    </Screen>
  );
}

function Seg({ color, label, n, sub }: { color: string; label: string; n: number; sub: string }) {
  return (
    <div>
      <div className="flex items-center gap-2 text-[13px] text-ink-2"><span className={`h-2.5 w-2.5 rounded-sm ${color}`} />{label}</div>
      <div className="mt-0.5 text-[22px] font-bold">{n}</div>
      <div className="text-xs text-muted">{sub}</div>
    </div>
  );
}
