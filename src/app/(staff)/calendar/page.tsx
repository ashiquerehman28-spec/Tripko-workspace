import Link from "next/link";
import { PageHeader, Screen } from "@/components/screen";
import { Icon } from "@/components/icons";
import { batchesForYear, type Batch, type BatchStatus } from "@/lib/batches";
import { MONTHS, dateRange, daysBetween, time12 } from "@/lib/format";

const STATUS: Record<BatchStatus, { label: string; cls: string }> = {
  open: { label: "Open", cls: "bg-brand-soft text-brand" },
  full: { label: "Full", cls: "bg-[#F1F3F5] text-ink-2" },
  draft: { label: "Draft", cls: "bg-warn-soft text-warn" },
  completed: { label: "Completed", cls: "bg-[#F1F3F5] text-ink-2" },
  cancelled: { label: "Cancelled", cls: "bg-bad-soft text-bad" },
};

function todayIST() {
  const [y, m] = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).split("-").map(Number);
  return { year: y, month: m };
}

const href = (year: number, month: number, code?: string) => `/calendar?year=${year}&month=${month}${code ? `&batch=${code}` : ""}`;

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <Screen path="/calendar">
      {async (staff) => {
        const sp = await searchParams;
        const now = todayIST();
        const year = Number(sp.year) || now.year;
        const all = await batchesForYear(year);
        const byMonth = MONTHS.map((_, i) => all.filter((b) => Number(b.startDate.slice(5, 7)) === i + 1));
        const firstWithBatches = byMonth.findIndex((l) => l.length) + 1 || 1;
        const month = Math.min(12, Math.max(1, Number(sp.month) || (year === now.year ? now.month : firstWithBatches)));
        const list = byMonth[month - 1];
        const current = list.find((b) => b.code === sp.batch) ?? list[0];
        const isAdmin = staff.role === "admin";

        return (
          <>
            <PageHeader kicker={isAdmin ? "Planned by admin · visible to every team" : "Planned by admin · view only"} title={`Batch calendar ${year}`}>
              <div className="flex flex-wrap items-center gap-2.5">
                <Link href={href(year - 1, 1)} aria-label="Previous year" className="flex h-10 w-10 items-center justify-center rounded-lg border border-line-strong bg-white text-ink-2">‹</Link>
                <Link href={href(year + 1, 1)} aria-label="Next year" className="flex h-10 w-10 items-center justify-center rounded-lg border border-line-strong bg-white text-ink-2">›</Link>
                {isAdmin && (
                  <Link href={`/admin/batches/new?month=${year}-${String(month).padStart(2, "0")}`} className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark">
                    <Icon name="plus" size={16} />New batch
                  </Link>
                )}
              </div>
            </PageHeader>

            <section aria-label="Months" className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2.5">
              {MONTHS.map((name, i) => {
                const l = byMonth[i];
                const cap = l.reduce((a, b) => a + b.capacity, 0);
                const booked = l.reduce((a, b) => a + b.booked, 0);
                const on = i + 1 === month;
                return (
                  <Link key={name} href={href(year, i + 1)} aria-current={on ? "true" : undefined}
                    className={`rounded-xl bg-white px-3.5 py-3 ${on ? "border-2 border-brand bg-brand-soft" : "m-px border border-line hover:border-line-strong"}`}>
                    <span className="flex items-baseline justify-between"><span className="font-bold">{name.slice(0, 3)}</span><span className="text-xs font-semibold text-muted">{l.length} {l.length === 1 ? "batch" : "batches"}</span></span>
                    <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-[#EEF1F4]"><span className="block h-full bg-brand" style={{ width: `${cap ? Math.round((booked / cap) * 100) : 0}%` }} /></span>
                    <span className="mt-1.5 block text-xs text-muted">{booked} / {cap} seats booked</span>
                  </Link>
                );
              })}
            </section>

            <div className="mt-6 flex flex-wrap items-start gap-6">
              <section aria-label="Batches this month" className="min-w-0 flex-[999_1_460px] overflow-hidden rounded-2xl border border-line bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
                  <h2 className="font-semibold">{MONTHS[month - 1]} {year} · {list.length} {list.length === 1 ? "batch" : "batches"}</h2>
                  <span className="text-sm text-muted">{list.reduce((a, b) => a + b.booked, 0)} / {list.reduce((a, b) => a + b.capacity, 0)} customers booked</span>
                </div>
                {list.length === 0 && (
                  <p className="px-5 py-8 text-sm text-muted">No batches in {MONTHS[month - 1]} yet.{isAdmin ? " Use New batch to add one." : ""}</p>
                )}
                {list.map((b) => <BatchRow key={b.id} b={b} on={b.code === current?.code} link={href(year, month, b.code)} />)}
              </section>
              {current && <BatchDetail b={current} isAdmin={isAdmin} />}
            </div>
          </>
        );
      }}
    </Screen>
  );
}

function BatchRow({ b, on, link }: { b: Batch; on: boolean; link: string }) {
  const s = STATUS[b.status];
  return (
    <Link href={link} aria-current={on ? "true" : undefined}
      className={`block border-t border-[#EEF1F4] px-5 py-3.5 ${on ? "bg-brand-soft shadow-[inset_3px_0_0_var(--color-brand)]" : "hover:bg-[#FAFBFC]"}`}>
      <span className="flex items-start justify-between gap-2.5">
        <span>
          <span className="block text-xs font-bold tracking-wide text-muted">{b.code}</span>
          <span className="mt-0.5 block font-display text-lg font-semibold">{b.packageName}</span>
        </span>
        <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${s.cls}`}>{s.label}</span>
      </span>
      <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
        <span>{dateRange(b.startDate, b.endDate)} · {daysBetween(b.startDate, b.endDate)} days</span>
        <span>Departs {time12(b.departureTime) || "—"} from {b.departFrom}</span>
      </span>
      <span className="mt-1.5 block text-[13px] text-muted">{b.stops.join(" → ")}</span>
      <span className="mt-2.5 flex items-center gap-2.5">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EEF1F4]"><span className="block h-full bg-brand" style={{ width: `${b.capacity ? Math.round((b.booked / b.capacity) * 100) : 0}%` }} /></span>
        <span className="whitespace-nowrap text-[13px] font-semibold">{b.booked} / {b.capacity} customers</span>
      </span>
    </Link>
  );
}

function BatchDetail({ b, isAdmin }: { b: Batch; isAdmin: boolean }) {
  const pdf = `/calendar/${b.code}/itinerary`;
  return (
    <aside aria-label="Batch details" className="flex flex-[1_1_380px] flex-col gap-5 rounded-2xl border border-line bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-bold tracking-wide text-muted">{b.code}</div>
          <h2 className="mt-0.5 font-display text-2xl font-bold">{b.packageName}</h2>
          <div className="mt-1 text-sm text-ink-2">{dateRange(b.startDate, b.endDate)} · {daysBetween(b.startDate, b.endDate)} days</div>
        </div>
        {isAdmin && (
          <Link href={`/admin/batches/${b.code}/edit`} className="inline-flex h-10 items-center rounded-[10px] border border-line-strong px-3.5 text-sm font-semibold hover:bg-[#F8F9FB]">Edit</Link>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3.5 rounded-xl border border-line bg-[#FBFBFC] p-3.5">
        <div className="flex h-12 w-10 shrink-0 items-end justify-center rounded-md bg-bad-soft pb-1.5 text-[10px] font-extrabold text-bad">PDF</div>
        <div className="min-w-[160px] flex-1">
          <div className="text-sm font-bold">Itinerary PDF</div>
          <div className="text-xs text-muted">Made from the route and day plan below</div>
        </div>
        <a href={pdf} className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-brand px-3.5 text-sm font-semibold text-white hover:bg-brand-dark" download>Download</a>
        <a href={pdf} target="_blank" rel="noopener" className="inline-flex h-10 items-center rounded-[10px] border border-line-strong px-3 text-sm font-semibold">Open</a>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <Fact k="Departure" v={`${time12(b.departureTime) || "—"} · ${b.departFrom}`} />
        <Fact k="Customers needed" v={`${b.capacity} (${b.capacity - b.booked} seats left)`} />
        <Fact k="Coach split" v={`AC ${b.acSeats} · Non-AC ${b.nonAcSeats}`} />
        <Fact k="Transport" v={b.transport || "—"} />
      </dl>

      <div>
        <div className="mb-2 text-[13px] font-bold text-ink-2">Route</div>
        <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold">
          {b.stops.map((s, i) => (
            <span key={i} className="inline-flex items-center gap-1.5">
              <span className="rounded-md bg-brand-soft px-2.5 py-1 text-brand">{s}</span>
              {i < b.stops.length - 1 && <span aria-hidden="true" className="text-[#8A919C]">→</span>}
            </span>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-2 text-[13px] font-bold text-ink-2">Itinerary</div>
        <ol className="flex flex-col">
          {b.days.map((d) => (
            <li key={d.day} className="flex gap-3 border-t border-[#EEF1F4] py-2">
              <span className="w-[52px] shrink-0 pt-0.5 text-xs font-bold text-brand">DAY {d.day}</span>
              <span className="text-sm leading-snug">{d.title}{d.description && <span className="block text-[13px] text-muted">{d.description}</span>}</span>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-[10px] bg-ground px-3 py-2.5">
      <dt className="text-xs text-muted">{k}</dt>
      <dd className="mt-0.5 font-semibold">{v}</dd>
    </div>
  );
}
