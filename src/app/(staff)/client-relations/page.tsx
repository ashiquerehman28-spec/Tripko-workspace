import Link from "next/link";
import { Screen } from "@/components/screen";
import { crBatches, type Client } from "@/lib/client-relations";
import { departsIn, urgency } from "@/lib/ticketing";
import { relTime } from "@/lib/sales";
import { nowMs } from "@/lib/time";
import { setIssueStatus } from "./actions";

const ISSUE: Record<string, string> = { open: "Open", waiting_on_sales: "Waiting on sales", waiting_on_ticketing: "Waiting on ticketing" };

export default function CrToday() {
  return (
    <Screen path="/client-relations">
      {async (me) => {
        const batches = await crBatches();
        const since = nowMs() - 2 * 86400000;
        type Call = { c: Client; b: (typeof batches)[number]; why: string; tag: string; cls: string; rank: number };
        const calls: Call[] = [];
        for (const b of batches) {
          if (b.daysToGo < 0) continue; // already travelling
          for (const c of b.clients) {
            if (c.issues.length) calls.push({ c, b, why: c.issues[0].description, tag: "Issue follow-up", cls: "bg-warn-soft text-warn", rank: 0 });
            else if (b.daysToGo <= 10 && !c.called) calls.push({ c, b, why: c.sentAt ? "Pre-trip call — tickets already sent" : "Pre-trip call — confirm boarding and documents", tag: departsIn(b.daysToGo), cls: urgency(b.daysToGo).cls, rank: 1 });
            else if (!c.welcomed && new Date(c.createdAt).getTime() > since) calls.push({ c, b, why: "Welcome call — booking just registered", tag: "New booking", cls: "bg-ac-soft text-ac", rank: 2 });
          }
        }
        calls.sort((x, y) => x.rank - y.rank || x.b.daysToGo - y.b.daysToGo);
        const ready = batches.flatMap((b) => b.clients.filter((c) => c.status === "ready").map((c) => ({ c, b })));
        const issues = batches.flatMap((b) => b.clients.flatMap((c) => c.issues.map((i) => ({ i, c, b }))));
        const upcoming = batches.filter((b) => b.daysToGo >= 0 && b.daysToGo <= 30);
        const first = me.fullName.split(" ")[0];
        const lead = batches.find((b) => b.daysToGo >= 0);

        return (
          <>
            <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-[13px] font-medium text-muted">Client relations · {new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</div>
                <h1 className="mt-1 font-display text-[32px] font-bold tracking-tight">Today, {first}</h1>
                <p className="mt-1.5 text-[15px] text-ink-2"><b className="text-bad">{calls.length} {calls.length === 1 ? "call" : "calls"}</b> and <b className="text-warn">{ready.length} {ready.length === 1 ? "client" : "clients"} with tickets to send</b>{lead ? ` — ${lead.packageName} ${lead.code} ${departsIn(lead.daysToGo).toLowerCase()}.` : "."}</p>
              </div>
              <Link href="/client-relations/clients" className="inline-flex h-11 items-center rounded-[10px] bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark">Send tickets →</Link>
            </header>

            <section aria-label="Today in numbers" className="mb-6 grid grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
              <Kpi label="Calls due today" tone="text-bad" value={calls.length} sub="pre-trip, welcome, follow-up" />
              <Kpi label="Tickets to send" tone="text-warn" value={ready.length} sub={ready.length === 1 ? "client, from ticketing" : "clients, from ticketing"} />
              <Kpi label="Open client issues" tone="text-nonac" value={issues.length} sub={`${issues.filter((x) => x.i.status === "waiting_on_sales").length} waiting on sales`} />
              <Kpi label="Departing in 30 days" tone="text-ok" value={upcoming.length} sub={upcoming.length === 1 ? "batch" : "batches"} />
            </section>

            <div className="flex flex-wrap items-start gap-6">
              <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
                <section aria-label="Call today" className="overflow-hidden rounded-2xl border border-line bg-white">
                  <div className="border-b border-line px-5 py-3.5"><h2 className="font-semibold">Call today</h2><div className="text-xs text-muted">Issues first, then soonest departure</div></div>
                  {calls.length === 0 && <p className="px-5 py-6 text-sm text-ok">No calls due today.</p>}
                  {calls.map(({ c, b, why, tag, cls }) => (
                    <div key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-[#EEF1F4] px-5 py-3.5 first:border-t-0">
                      <div className="min-w-0 flex-[1_1_240px]">
                        <div className="font-semibold">{c.contactName} <span className="font-normal text-muted">· {c.pax} pax · {b.code}</span></div>
                        <div className="text-[13px] text-ink-2">{why}</div>
                      </div>
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${cls}`}>{tag}</span>
                      <a href={`tel:${c.contactPhone.replace(/\s/g, "")}`} aria-label={`Call ${c.contactName}`} className="flex h-[38px] items-center rounded-[9px] border border-line-strong px-3 text-[13px] font-semibold text-brand">Call</a>
                      <Link href={`/client-relations/clients?batch=${b.code}&b=${c.code}`} className="flex h-[38px] items-center rounded-[9px] bg-brand px-3 text-[13px] font-semibold text-white">Open</Link>
                    </div>
                  ))}
                </section>

                <section aria-label="Upcoming departures" className="overflow-hidden rounded-2xl border border-line bg-white">
                  <div className="border-b border-line px-5 py-3.5"><h2 className="font-semibold">Upcoming departures</h2><div className="text-xs text-muted">Next 30 days</div></div>
                  {upcoming.length === 0 && <p className="px-5 py-6 text-sm text-muted">No batch leaves in the next 30 days.</p>}
                  {upcoming.map((b) => {
                    const pax = b.clients.reduce((a, c) => a + c.pax, 0) || 1;
                    const sent = b.clients.filter((c) => c.sentAt).reduce((a, c) => a + c.pax, 0);
                    const called = b.clients.filter((c) => c.called).reduce((a, c) => a + c.pax, 0);
                    return (
                      <Link key={b.id} href={`/client-relations/clients?batch=${b.code}`} className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-[#EEF1F4] px-5 py-3.5 first:border-t-0 hover:bg-[#FAFBFC]">
                        <span className="min-w-0 flex-[1_1_180px]"><span className="block font-semibold">{b.packageName}</span><span className="block text-[13px] text-muted">{b.code} · {departsIn(b.daysToGo)} · {b.clients.reduce((a, c) => a + c.pax, 0)} travellers</span></span>
                        <Bar label="Tickets sent" n={sent} of={pax} color="bg-brand" />
                        <Bar label="Called" n={called} of={pax} color="bg-[#2563EB]" />
                      </Link>
                    );
                  })}
                </section>
              </div>

              <aside aria-label="Open client issues" className="flex-[1_1_320px] overflow-hidden rounded-2xl border border-line bg-white">
                <div className="border-b border-line px-5 py-3.5"><h2 className="font-semibold">Open client issues</h2></div>
                {issues.length === 0 && <p className="px-5 py-5 text-sm text-muted">No open issues.</p>}
                {issues.map(({ i, c, b }) => (
                  <div key={i.id} className="border-t border-[#EEF1F4] px-5 py-3.5 first:border-t-0">
                    <div className="flex justify-between gap-2"><Link href={`/client-relations/clients?batch=${b.code}&b=${c.code}`} className="text-sm font-semibold hover:underline">{c.contactName}</Link><span className="text-xs text-muted">{relTime(i.createdAt)}</span></div>
                    <p className="mt-1 text-[13px] leading-snug text-ink-2">{i.description}</p>
                    <form action={setIssueStatus} className="mt-2 flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={i.id} />
                      <select name="status" defaultValue={i.status} aria-label={`Status of ${c.contactName}'s issue`} className="h-8 rounded-md border border-line-strong bg-white px-1.5 text-xs">
                        {Object.entries(ISSUE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        <option value="resolved">Resolved</option>
                      </select>
                      <button className="h-8 rounded-md border border-line-strong px-2.5 text-xs font-semibold">Update</button>
                      <span className="text-xs text-muted">{b.code} · sold by {c.salesPerson}</span>
                    </form>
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

function Kpi({ label, value, sub, tone }: { label: string; value: number; sub: string; tone: string }) {
  return (
    <div className="rounded-xl border border-line bg-white px-4 py-4">
      <div className={`text-[13px] font-semibold ${tone}`}>{label}</div>
      <div className="mt-1 font-display text-[30px] font-bold">{value}</div>
      <div className="text-xs text-muted">{sub}</div>
    </div>
  );
}

function Bar({ label, n, of, color }: { label: string; n: number; of: number; color: string }) {
  return (
    <span className="min-w-[130px] flex-[1_1_140px]">
      <span className="flex justify-between text-[13px]"><span>{label}</span><b>{n}/{of}</b></span>
      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[#EEF1F4]"><span className={`block h-full ${color}`} style={{ width: `${Math.round((n / of) * 100)}%` }} /></span>
    </span>
  );
}
