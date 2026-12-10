import Link from "next/link";
import { Screen } from "@/components/screen";
import { Icon } from "@/components/icons";
import { MarkPaid } from "@/components/mark-paid";
import { whatsappLink } from "@/lib/bookings";
import { dateRange, rupees } from "@/lib/format";
import { bookings, relTime, todayIST, upcomingBatches, updatesFor } from "@/lib/sales";

const due = (d: string | null, today: string) => {
  if (!d) return { text: "No due date", cls: "bg-[#F1F3F5] text-ink-2", rank: 2 };
  const days = Math.round((new Date(d).getTime() - new Date(today).getTime()) / 86400000);
  const label = new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  if (days < 0) return { text: `Overdue ${-days} ${days === -1 ? "day" : "days"}`, cls: "bg-bad-soft text-bad", rank: 0 };
  if (days <= 7) return { text: `Due ${label}`, cls: "bg-warn-soft text-warn", rank: 1 };
  return { text: `Due ${label}`, cls: "bg-[#F1F3F5] text-ink-2", rank: 2 };
};

export default function MyDayPage() {
  return (
    <Screen path="/my-day">
      {async (me) => {
        const today = todayIST();
        const batches = await upcomingBatches();
        const byId = new Map(batches.map((b) => [b.id, b]));
        const mine = (await bookings({ salesPersonId: me.id })).filter((k) => byId.has(k.batchId));
        const all = await bookings({ batchIds: batches.map((b) => b.id) });
        const month = today.slice(0, 7);
        const thisMonth = mine.filter((k) => k.createdAt.slice(0, 7) === month);
        const dues = mine
          .filter((k) => k.balance > 0)
          .map((k) => ({ k, d: due(k.balanceDueDate, today) }))
          .sort((a, b) => a.d.rank - b.d.rank || (a.k.balanceDueDate ?? "9").localeCompare(b.k.balanceDueDate ?? "9"));
        const overdue = dues.filter((x) => x.d.rank === 0).length;
        const owed = dues.reduce((a, x) => a + x.k.balance, 0);
        const sell = batches
          .filter((b) => b.status === "open")
          .map((b) => ({ b, left: b.capacity - all.filter((k) => k.batchId === b.id).reduce((a, k) => a + k.pax, 0) }))
          .filter((x) => x.left > 0);
        const updates = await updatesFor(mine.map((k) => k.id), me.id, 8);
        const first = me.fullName.split(" ")[0];

        return (
          <>
            <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-[13px] font-medium text-muted">My day · {new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</div>
                <h1 className="mt-1 font-display text-[32px] font-bold tracking-tight">Good {greeting()}, {first}</h1>
                <p className="mt-1.5 text-[15px] text-ink-2">
                  {dues.length ? <><b className="text-bad">{dues.length} {dues.length === 1 ? "customer owes" : "customers owe"} a balance</b>{overdue ? ` — ${overdue} overdue.` : "."}</> : "No balances to collect. Nice."}
                </p>
              </div>
              <Link href="/bookings/new" className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark"><Icon name="plus" size={16} />New booking</Link>
            </header>

            <section aria-label="My numbers" className="mb-6 grid grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
              <Kpi label={`My bookings · ${new Date(today).toLocaleDateString("en-IN", { month: "long" })}`} value={String(thisMonth.length)} sub={`${thisMonth.reduce((a, k) => a + k.pax, 0)} travellers · ${thisMonth.filter((k) => k.status === "confirmed").length} confirmed`} />
              <Kpi label="Balance to collect" tone="text-bad" value={String(dues.length)} sub={`bookings · ${rupees(owed)} in all`} />
              <Kpi label="Waiting for tickets" tone="text-warn" value={String(mine.filter((k) => !k.onward).length)} sub="of my bookings" />
              <Kpi label="Seats to sell" tone="text-brand" value={String(sell.reduce((a, x) => a + x.left, 0))} sub={`across ${sell.length} open ${sell.length === 1 ? "batch" : "batches"}`} />
            </section>

            <div className="flex flex-wrap items-start gap-6">
              <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
                <section aria-label="Collect balance" className="overflow-hidden rounded-2xl border border-line bg-white">
                  <div className="border-b border-line px-5 py-3.5"><h2 className="font-semibold">Collect balance</h2><div className="text-xs text-muted">Oldest due date first</div></div>
                  {dues.length === 0 && <p className="px-5 py-6 text-sm text-ok">All balances collected.</p>}
                  {dues.map(({ k, d }) => {
                    const b = byId.get(k.batchId)!;
                    const msg = `Hi ${k.contactName.split(" ")[0]}, a reminder from your travel agent: the balance of ${rupees(k.balance)} for your ${b.packageName} trip (${dateRange(b.startDate, b.endDate)}) is ${k.balanceDueDate ? "due by " + new Date(k.balanceDueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "pending"}. Booking ${k.code}. Thank you!`;
                    return (
                      <div key={k.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-[#EEF1F4] px-5 py-3.5">
                        <div className="min-w-0 flex-[1_1_220px]">
                          <Link href={`/bookings/${k.code}`} className="font-semibold hover:underline">{k.contactName}</Link> <span className="text-muted">· {k.pax} pax</span>
                          <div className="text-[13px] text-ink-2">{b.code} {b.packageName} · {k.code} · {rupees(k.balance)}</div>
                        </div>
                        <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${d.cls}`}>{d.text}</span>
                        <div className="flex flex-wrap items-center gap-2">
                          <a href={whatsappLink(k.contactPhone, msg)} target="_blank" rel="noopener" className="flex h-[38px] items-center rounded-[9px] border border-line-strong px-3 text-[13px] font-semibold">Remind</a>
                          <MarkPaid bookingId={k.id} balance={k.balance} name={k.contactName} />
                        </div>
                      </div>
                    );
                  })}
                </section>

                <section aria-label="Seats to sell" className="overflow-hidden rounded-2xl border border-line bg-white">
                  <div className="flex items-center justify-between border-b border-line px-5 py-3.5"><h2 className="font-semibold">Seats to sell</h2><Link href="/calendar" className="text-[13px] font-semibold text-brand">Batch calendar</Link></div>
                  {sell.length === 0 && <p className="px-5 py-6 text-sm text-muted">No open batch has seats left.</p>}
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3 p-4">
                    {sell.map(({ b, left }) => (
                      <div key={b.id} className="flex flex-col gap-2 rounded-xl border border-line p-3.5">
                        <div className="flex justify-between text-xs font-bold"><span className="text-muted">{b.code}</span><span className={left <= 10 ? "text-bad" : "text-ink-2"}>{left} left</span></div>
                        <div className="font-display text-[17px] font-semibold">{b.packageName}</div>
                        <div className="text-[13px] text-ink-2">{dateRange(b.startDate, b.endDate)}</div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#EEF1F4]"><div className="h-full bg-brand" style={{ width: `${Math.round(((b.capacity - left) / b.capacity) * 100)}%` }} /></div>
                        <div className="flex gap-3 text-[13px] font-semibold"><a href={`/calendar/${b.code}/itinerary`} className="text-brand">Itinerary PDF</a><Link href="/bookings/new" className="text-brand">Book</Link></div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <aside aria-label="Updates on my bookings" className="flex-[1_1_320px] overflow-hidden rounded-2xl border border-line bg-white">
                <div className="border-b border-line px-5 py-3.5"><h2 className="font-semibold">Updates on my bookings</h2></div>
                {updates.length === 0 && <p className="px-5 py-6 text-sm text-muted">Nothing new yet. Ticketing, client relations and customers&apos; form answers show up here.</p>}
                {updates.map((u) => (
                  <div key={u.id} className="flex gap-3 border-t border-[#EEF1F4] px-5 py-3">
                    <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${u.kind.startsWith("ticket") ? "bg-ok" : u.kind === "traveller_form" ? "bg-brand" : "bg-[#2563EB]"}`} />
                    <div className="min-w-0"><div className="text-sm leading-snug">{u.message}</div><div className="mt-0.5 text-xs text-muted">{u.who} · {relTime(u.at)}</div></div>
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

function greeting() {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

function Kpi({ label, value, sub, tone = "text-muted" }: { label: string; value: string; sub: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-line bg-white px-4 py-4">
      <div className={`text-[13px] font-semibold ${tone}`}>{label}</div>
      <div className="mt-1 font-display text-[30px] font-bold">{value}</div>
      <div className="text-xs text-muted">{sub}</div>
    </div>
  );
}
