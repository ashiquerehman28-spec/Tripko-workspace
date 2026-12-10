import Link from "next/link";
import { PageHeader, Screen } from "@/components/screen";
import { BookingTable } from "@/components/booking-table";
import { bookings, upcomingBatches, type BookingRow } from "@/lib/sales";

const FILTERS: [string, string, (r: BookingRow) => boolean][] = [
  ["all", "All", () => true],
  ["due", "Balance due", (r) => r.balance > 0],
  ["tickets", "Waiting for tickets", (r) => !r.onward],
  ["forms", "Forms not filled", (r) => r.filled < r.pax],
  ["confirmed", "Confirmed", (r) => r.status === "confirmed"],
];

export default function MyBookingsPage({ searchParams }: PageProps<"/bookings">) {
  return (
    <Screen path="/bookings">
      {async (me) => {
        const sp = await searchParams;
        const mineAll = await bookings({ salesPersonId: me.id });
        const batches = await upcomingBatches([...new Set(mineAll.map((r) => r.batchId))]);
        const byId = new Map(batches.map((b) => [b.id, b]));
        const showPast = sp.past === "1";
        const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
        const mine = mineAll
          .filter((r) => byId.has(r.batchId) && (showPast || byId.get(r.batchId)!.endDate >= today))
          .sort((a, b) => byId.get(a.batchId)!.startDate.localeCompare(byId.get(b.batchId)!.startDate) || a.createdAt.localeCompare(b.createdAt));
        const f = FILTERS.find(([v]) => v === sp.f) ?? FILTERS[0];
        const rows = mine.filter(f[2]);
        return (
          <>
            <PageHeader kicker={me.role === "sales" ? "Sales" : "All my bookings"} title="My bookings" />
            <section className="overflow-hidden rounded-2xl border border-line bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                <nav aria-label="Filter bookings" className="flex flex-wrap gap-1 rounded-[10px] bg-[#EEF1F4] p-1">
                  {FILTERS.map(([v, l]) => (
                    <Link key={v} href={`/bookings?f=${v}${showPast ? "&past=1" : ""}`} aria-current={f[0] === v ? "page" : undefined}
                      className={`rounded-md px-3.5 py-2 text-[13px] ${f[0] === v ? "bg-white font-semibold shadow-sm" : "text-ink-2"}`}>
                      {l} <span className="text-muted">({mine.filter(FILTERS.find((x) => x[0] === v)![2]).length})</span>
                    </Link>
                  ))}
                </nav>
                <Link href={`/bookings?f=${f[0]}${showPast ? "" : "&past=1"}`} className="text-[13px] font-semibold text-brand">{showPast ? "Hide finished trips" : "Show finished trips"}</Link>
              </div>
              <BookingTable rows={rows} batchCode={(r) => { const b = byId.get(r.batchId)!; return `${b.code} ${b.packageName}`; }} />
            </section>
          </>
        );
      }}
    </Screen>
  );
}
