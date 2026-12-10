import Link from "next/link";
import { Screen } from "@/components/screen";
import { dayMonth, rupees } from "@/lib/format";
import { overview, PERIODS, periodStart, type Period } from "@/lib/overview";
import { departsIn } from "@/lib/ticketing";
import { relTime } from "@/lib/sales";

export const metadata = { title: "Overview" };

const SALES = { fg: "text-[#9A3412]", bg: "bg-[#FFF1E6]", bar: "bg-[#C2410C]" };
const TICK = { fg: "text-[#1D4ED8]", bg: "bg-[#E8EFFE]", bar: "bg-[#2563EB]" };
const CR = { fg: "text-brand", bg: "bg-brand-soft", bar: "bg-brand" };
const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0);
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export default function OverviewPage({ searchParams }: PageProps<"/overview">) {
  return (
    <Screen path="/overview">
      {async () => {
        const sp = await searchParams;
        const period: Period = PERIODS.some((p) => p.key === sp.period) ? (sp.period as Period) : "month";
        const o = await overview(periodStart(period));
        const j = o.journey;
        const stages = [
          { ...SALES, n: 1, team: "SALES", label: "Registered", value: j.registered, of: j.registered, sub: plural(o.travellers, "traveller") },
          { ...SALES, n: 2, team: "SALES", label: "Fully paid", value: j.paid, of: j.registered, sub: `${j.balanceDue} with balance due` },
          { ...TICK, n: 3, team: "TICKETING", label: "Tickets booked", value: j.ticketed, of: j.registered, sub: `${j.waiting} waiting for tickets` },
          { ...CR, n: 4, team: "CLIENT RELATIONS", label: "Tickets sent to client", value: j.sent, of: j.registered, sub: `${j.ready} ready to send` },
          { ...CR, n: 5, team: "CLIENT RELATIONS", label: "Pre-trip call done", value: j.called, of: j.registered, sub: `${plural(j.callsDue, "call")} due (10 days)` },
        ];
        const periodLabel = PERIODS.find((p) => p.key === period)!.label.toLowerCase();
        const teams = [
          { title: "Sales", sub: `Bookings registered ${periodLabel}`, href: "/batches", colA: "Bookings", colB: "Confirmed", people: o.sales,
            alert: o.journey.balanceDue ? `${plural(o.journey.balanceDue, "booking")} with balance due · ${rupees(o.balanceDueAmount)}` : "No balances due", warn: o.journey.balanceDue > 0 },
          { title: "Ticketing", sub: `Tickets uploaded ${periodLabel}`, href: "/ticketing", colA: "Tickets", colB: "Travellers", people: o.ticketing,
            alert: o.travellersNoOnward ? `${plural(o.travellersNoOnward, "traveller")} still need onward tickets` : "Every traveller has an onward ticket", warn: o.travellersNoOnward > 0 },
          { title: "Client relations", sub: `Tickets sent & calls ${periodLabel}`, href: "/client-relations", colA: "Sent", colB: "Calls", people: o.cr,
            alert: o.openIssues ? `${plural(o.openIssues, "open client issue")}` : "No open client issues", warn: o.openIssues > 0 },
        ];

        return (
          <>
            <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-[13px] font-medium text-muted">Admin · all teams</div>
                <h1 className="mt-1 font-display text-[32px] font-bold tracking-tight">Overview</h1>
              </div>
              <nav aria-label="Period" className="flex gap-1 rounded-[10px] bg-[#EEF1F4] p-1">
                {PERIODS.map((p) => (
                  <Link key={p.key} href={`/overview?period=${p.key}`} aria-current={p.key === period ? "page" : undefined}
                    className={`flex h-9 items-center rounded-[7px] px-3.5 text-[13px] ${p.key === period ? "bg-white font-semibold text-ink shadow-[0_1px_2px_rgba(0,0,0,.08)]" : "font-medium text-ink-2"}`}>
                    {p.label}
                  </Link>
                ))}
              </nav>
            </header>

            <section aria-label="Booking journey" className="mb-6 rounded-2xl border border-line bg-white px-5 py-5">
              <div className="mb-4 flex flex-wrap justify-between gap-2">
                <h2 className="font-semibold">Booking journey · all open batches</h2>
                <span className="text-[13px] text-muted">{plural(o.bookings, "booking")} · {plural(o.travellers, "traveller")}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
                {stages.map((s) => (
                  <div key={s.n} className="rounded-xl border border-line px-4 py-3.5">
                    <div className={`flex items-center gap-2 text-xs font-bold tracking-[.3px] ${s.fg}`}><span className={`flex size-[22px] items-center justify-center rounded-full ${s.bg}`}>{s.n}</span>{s.team}</div>
                    <div className="mt-2 text-sm font-semibold">{s.label}</div>
                    <div className="mt-0.5 font-display text-[28px] font-bold">{s.value}</div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#EEF1F4]"><div className={`h-full ${s.bar}`} style={{ width: `${pct(s.value, s.of)}%` }} /></div>
                    <div className="mt-1.5 text-xs text-muted">{s.sub}</div>
                  </div>
                ))}
              </div>
            </section>

            <div className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] items-start gap-5">
              {teams.map((t) => (
                <section key={t.title} aria-label={`${t.title} team`} className="overflow-hidden rounded-2xl border border-line bg-white">
                  <div className="flex items-center justify-between gap-2 border-b border-line px-[18px] py-3.5">
                    <div><h2 className="font-semibold">{t.title}</h2><div className="mt-0.5 text-xs text-muted">{t.sub}</div></div>
                    <Link href={t.href} className="whitespace-nowrap text-[13px] font-semibold text-brand">Open desk</Link>
                  </div>
                  <div className="grid grid-cols-[1fr_64px_64px] gap-x-3.5 px-[18px] pb-1 pt-2 text-[11px] font-bold uppercase tracking-[.4px] text-muted">
                    <span>Staff</span><span className="text-right">{t.colA}</span><span className="text-right">{t.colB}</span>
                  </div>
                  {t.people.length === 0 && <p className="border-t border-[#EEF1F4] px-[18px] py-3 text-sm text-muted">No staff in this team yet.</p>}
                  {t.people.map((m) => (
                    <div key={m.id} className="grid grid-cols-[1fr_64px_64px] items-center gap-x-3.5 border-t border-[#EEF1F4] px-[18px] py-2.5 text-sm">
                      <span className="flex min-w-0 items-center gap-2.5"><span aria-hidden className="flex size-[30px] flex-none items-center justify-center rounded-full bg-[#EEF1F4] text-[11px] font-bold text-ink-2">{m.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}</span><span className="truncate font-medium">{m.name}</span></span>
                      <span className="text-right font-bold">{m.a}</span>
                      <span className="text-right font-semibold text-ok">{m.b}</span>
                    </div>
                  ))}
                  <div className={`border-t border-line bg-[#F8F9FB] px-[18px] py-3 text-[13px] font-semibold ${t.warn ? "text-warn" : "text-ok"}`}>{t.alert}</div>
                </section>
              ))}
            </div>

            <section aria-label="Batch progress" className="mb-6 overflow-hidden rounded-2xl border border-line bg-white">
              <div className="border-b border-line px-[18px] py-3.5"><h2 className="font-semibold">Batch progress</h2></div>
              {o.batches.length === 0 ? <p className="px-[18px] py-6 text-sm text-muted">No open batches.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#F8F9FB] text-left text-xs uppercase tracking-[.4px] text-muted">
                        <th className="px-[18px] py-3 font-bold">Batch</th>
                        <th className="p-3 font-bold">Departs</th>
                        <th className="p-3 font-bold">Seats (sales)</th>
                        <th className="p-3 font-bold">Tickets (ticketing)</th>
                        <th className="p-3 font-bold">Sent to client (CR)</th>
                        <th className="px-[18px] py-3 font-bold">Pre-trip calls (CR)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {o.batches.map((b) => (
                        <tr key={b.code} className="border-t border-[#EEF1F4]">
                          <td className="px-[18px] py-3"><Link href={`/batches/${b.code}`} className="font-semibold hover:underline">{b.name}</Link><div className="text-xs text-muted">{b.code}</div></td>
                          <td className="p-3 text-ink-2">{dayMonth(b.startDate)}<div className="text-xs text-muted">{b.daysToGo >= 0 ? departsIn(b.daysToGo) : "On trip"}</div></td>
                          <Cell n={b.booked} of={b.capacity} bar={SALES.bar} />
                          <Cell n={b.ticketed} of={b.booked} bar={TICK.bar} />
                          <Cell n={b.sent} of={b.booked} bar={CR.bar} />
                          <Cell n={b.called} of={b.booked} bar={CR.bar} />
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section aria-label="Latest activity" className="overflow-hidden rounded-2xl border border-line bg-white">
              <div className="border-b border-line px-[18px] py-3.5"><h2 className="font-semibold">Latest activity</h2></div>
              {o.activity.length === 0 && <p className="px-[18px] py-5 text-sm text-muted">Nothing yet.</p>}
              <ul>
                {o.activity.map((a) => (
                  <li key={a.id} className="flex justify-between gap-4 border-t border-[#EEF1F4] px-[18px] py-2.5 text-sm first:border-t-0">
                    <span className="text-ink-2">{a.message}</span><span className="whitespace-nowrap text-xs text-muted">{relTime(a.at)}</span>
                  </li>
                ))}
              </ul>
            </section>
          </>
        );
      }}
    </Screen>
  );
}

function Cell({ n, of, bar }: { n: number; of: number; bar: string }) {
  return (
    <td className="p-3">
      <div className="flex w-[150px] justify-between text-[13px] font-semibold"><span>{n} / {of}</span><span className="font-medium text-muted">{pct(n, of)}%</span></div>
      <div className="mt-1.5 h-1.5 w-[150px] overflow-hidden rounded-full bg-[#EEF1F4]"><div className={`h-full ${bar}`} style={{ width: `${pct(n, of)}%` }} /></div>
    </td>
  );
}
