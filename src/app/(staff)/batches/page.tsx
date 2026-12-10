import Link from "next/link";
import { Screen } from "@/components/screen";
import { Icon } from "@/components/icons";
import { dateRange } from "@/lib/format";
import { bookings, upcomingBatches } from "@/lib/sales";

const BADGE: Record<string, { label: string; cls: string }> = {
  open: { label: "Open", cls: "bg-brand-soft text-brand" },
  full: { label: "Full", cls: "bg-[#F1F3F5] text-ink-2" },
  draft: { label: "Draft", cls: "bg-warn-soft text-warn" },
  completed: { label: "Completed", cls: "bg-[#F1F3F5] text-ink-2" },
};

export default function BatchesPage({ searchParams }: PageProps<"/batches">) {
  return (
    <Screen path="/batches">
      {async (me) => {
        const tab = ((await searchParams).tab as string) || "open";
        const batches = await upcomingBatches();
        const rows = await bookings({ batchIds: batches.map((b) => b.id) });
        const cards = batches.map((b) => {
          const k = rows.filter((r) => r.batchId === b.id);
          const booked = k.reduce((a, r) => a + r.pax, 0);
          return {
            b, booked, left: b.capacity - booked,
            ac: k.filter((r) => r.coach === "ac").reduce((a, r) => a + r.pax, 0),
            non: k.filter((r) => r.coach === "non_ac").reduce((a, r) => a + r.pax, 0),
            tickets: k.filter((r) => r.onward).reduce((a, r) => a + r.pax, 0),
            mine: k.filter((r) => r.salesPersonId === me.id).reduce((a, r) => a + r.pax, 0),
          };
        });
        const shown = cards.filter((c) => (tab === "full" ? c.left <= 0 || c.b.status === "full" : c.left > 0 && c.b.status !== "full"));
        const travellers = rows.reduce((a, r) => a + r.pax, 0);
        const ac = rows.filter((r) => r.coach === "ac").reduce((a, r) => a + r.pax, 0);
        const waitingTickets = rows.filter((r) => !r.onward).reduce((a, r) => a + r.pax, 0);
        const bySales = new Map<string, number>();
        rows.forEach((r) => bySales.set(r.salesPerson, (bySales.get(r.salesPerson) ?? 0) + r.pax));
        const team = [...bySales.entries()].sort((a, b) => b[1] - a[1]);
        const top = team[0]?.[1] ?? 1;

        return (
          <>
            <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div><div className="text-[13px] font-medium text-muted">Upcoming and running</div><h1 className="mt-1 font-display text-[32px] font-bold tracking-tight">Batches</h1></div>
              <Link href="/bookings/new" className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark"><Icon name="plus" size={16} />New booking</Link>
            </header>

            <section aria-label="Summary" className="mb-7 grid grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
              <Stat label="Open batches" value={String(cards.filter((c) => c.b.status === "open" && c.left > 0).length)} sub={`${cards.length} upcoming in all`} />
              <Stat label="Travellers booked" value={String(travellers)} sub={`${rows.length} bookings`} />
              <Stat label="AC / Non-AC" value={`${ac} / ${travellers - ac}`} sub="travellers" />
              <Stat label="Waiting for tickets" value={String(waitingTickets)} sub="travellers, onward" />
            </section>

            <div className="flex flex-wrap items-start gap-6">
              <section className="flex min-w-0 flex-[999_1_560px] flex-col gap-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold">Upcoming batches</h2>
                  <nav aria-label="Filter batches" className="flex gap-1 rounded-[10px] bg-[#EEF1F4] p-1">
                    {[["open", "Seats left"], ["full", "Full"]].map(([v, l]) => (
                      <Link key={v} href={`/batches?tab=${v}`} aria-current={tab === v ? "page" : undefined} className={`rounded-md px-3.5 py-2 text-[13px] ${tab === v ? "bg-white font-semibold shadow-sm" : "text-ink-2"}`}>{l}</Link>
                    ))}
                  </nav>
                </div>
                {shown.length === 0 && <p className="rounded-2xl border border-line bg-white p-6 text-sm text-muted">No batches here.</p>}
                <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
                  {shown.map((c) => {
                    const badge = c.left <= 0 ? BADGE.full : c.left <= Math.max(5, c.b.capacity * 0.2) ? { label: "Filling fast", cls: "bg-nonac-soft text-nonac" } : BADGE[c.b.status] ?? BADGE.open;
                    return (
                      <Link key={c.b.id} href={`/batches/${c.b.code}`} className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white p-4 hover:border-line-strong">
                        <span className="flex items-start justify-between gap-2">
                          <span><span className="block text-xs font-semibold tracking-wide text-muted">{c.b.code}</span><span className="mt-0.5 block font-display text-[19px] font-semibold">{c.b.packageName}</span></span>
                          <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${badge.cls}`}>{badge.label}</span>
                        </span>
                        <span className="text-[13px] text-ink-2">{dateRange(c.b.startDate, c.b.endDate)}</span>
                        <span>
                          <span className="mb-1.5 flex justify-between text-[13px]"><b>{c.booked} / {c.b.capacity} seats</b><span className="text-muted">{Math.max(0, c.left)} left</span></span>
                          <span className="block h-2 overflow-hidden rounded-full bg-[#EEF1F4]"><span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(100, Math.round((c.booked / c.b.capacity) * 100))}%` }} /></span>
                        </span>
                        <span className="flex flex-wrap gap-2 text-xs font-semibold">
                          <span className="rounded-md bg-ac-soft px-2.5 py-1 text-ac">AC {c.ac}</span>
                          <span className="rounded-md bg-nonac-soft px-2.5 py-1 text-nonac">Non-AC {c.non}</span>
                          <span className="rounded-md bg-[#F1F3F5] px-2.5 py-1 text-ink-2">Tickets {c.tickets}/{c.booked}</span>
                          <span className="rounded-md bg-brand-soft px-2.5 py-1 text-brand">Mine {c.mine}</span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </section>

              <aside aria-label="Travellers by sales person" className="flex flex-[1_1_280px] flex-col gap-3.5 rounded-2xl border border-line bg-white p-5">
                <div><h2 className="font-semibold">Travellers by sales person</h2><div className="text-xs text-muted">Upcoming batches</div></div>
                {team.length === 0 && <p className="text-sm text-muted">No bookings yet.</p>}
                {team.map(([name, n]) => (
                  <div key={name}>
                    <div className="flex justify-between text-sm"><span className="font-medium">{name}{name === me.fullName ? " (you)" : ""}</span><b>{n}</b></div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#EEF1F4]"><div className="h-full rounded-full bg-[#C2410C]" style={{ width: `${Math.round((n / top) * 100)}%` }} /></div>
                  </div>
                ))}
              </aside>
            </div>
          </>
        );
      }}
    </Screen>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-line bg-white px-5 py-4">
      <div className="text-[13px] font-medium text-muted">{label}</div>
      <div className="mt-1.5 font-display text-[30px] font-bold">{value}</div>
      <div className="text-xs text-muted">{sub}</div>
    </div>
  );
}
