import Link from "next/link";
import { Screen } from "@/components/screen";
import { dayMonth } from "@/lib/format";
import { relTime, todayIST } from "@/lib/sales";
import { departsIn, ticketBatches, urgency } from "@/lib/ticketing";
import { nowMs } from "@/lib/time";

export default function TicketingDashboard() {
  return (
    <Screen path="/ticketing">
      {async (me) => {
        const batches = await ticketBatches();
        const today = todayIST();
        const since = nowMs() - 2 * 86400000;
        const fresh = batches.flatMap((b) => b.bookings.filter((k) => !k.onward && new Date(k.createdAt).getTime() > since).map((k) => ({ k, b })))
          .sort((x, y) => y.k.createdAt.localeCompare(x.k.createdAt));
        const soon = batches.filter((b) => b.daysToGo <= 14);
        const tasks = [
          ...soon.filter((b) => b.onwardLeft > 0).map((b) => ({ b, leg: "onward" as const, n: b.onwardLeft, k: b.bookings.filter((k) => !k.onward).length })),
          ...soon.filter((b) => b.returnLeft > 0).map((b) => ({ b, leg: "return" as const, n: b.returnLeft, k: b.bookings.filter((k) => !k.ret).length })),
        ];
        const uploadedToday = batches.flatMap((b) => b.tickets).filter((t) => new Date(t.createdAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) === today);
        const onwardTotal = batches.reduce((a, b) => a + b.onwardLeft, 0);
        const returnTotal = batches.reduce((a, b) => a + b.returnLeft, 0);

        return (
          <>
            <header className="mb-6">
              <div className="text-[13px] font-medium text-muted">Ticketing dashboard · {new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</div>
              <h1 className="mt-1 font-display text-[32px] font-bold tracking-tight">Hi {me.fullName.split(" ")[0]}, here&apos;s today&apos;s work</h1>
            </header>

            <section aria-label="Today's work" className="mb-6 overflow-hidden rounded-2xl border border-line bg-white">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h2 className="text-lg font-bold">Today&apos;s work</h2>
                <span className="text-[13px] font-semibold text-muted">Batches leaving in the next 14 days</span>
              </div>
              {tasks.length === 0 && fresh.length === 0 && <p className="px-5 py-6 text-[15px] text-ok">Nothing urgent. Every batch leaving in the next 14 days has its tickets.</p>}
              {tasks.map((t, i) => {
                const u = urgency(t.b.daysToGo);
                return (
                  <div key={t.b.id + t.leg} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-[#EEF1F4] px-5 py-3.5 first:border-t-0">
                    <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand">{i + 1}</span>
                    <div className="min-w-0 flex-[1_1_260px]">
                      <div className="font-semibold">{t.b.packageName} {t.b.code} — book {t.n} {t.leg} {t.n === 1 ? "ticket" : "tickets"}</div>
                      <div className="text-[13px] text-muted">{t.k} {t.k === 1 ? "booking" : "bookings"} · {t.leg === "onward" ? `departs ${dayMonth(t.b.startDate)} from ${t.b.departFrom}` : `returns ${dayMonth(t.b.endDate)}`}</div>
                    </div>
                    <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${t.leg === "onward" ? u.cls : "bg-[#F3E8FF] text-[#6B21A8]"}`}>{t.leg === "onward" ? departsIn(t.b.daysToGo) : "Return"}</span>
                    <Link href={`/ticketing/batches/${t.b.code}?leg=${t.leg}`} className="inline-flex h-10 items-center rounded-[10px] bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark">Open batch</Link>
                  </div>
                );
              })}
              {fresh.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-[#EEF1F4] px-5 py-3.5">
                  <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand">{tasks.length + 1}</span>
                  <div className="min-w-0 flex-1"><div className="font-semibold">Check {fresh.length} new {fresh.length === 1 ? "booking" : "bookings"} from sales</div><div className="text-[13px] text-muted">Read their notes before booking (berths, children) — listed on the right</div></div>
                  <span className="rounded-full bg-[#F1F3F5] px-2.5 py-1 text-xs font-bold text-ink-2">New</span>
                </div>
              )}
            </section>

            <div className="flex flex-wrap items-start gap-6">
              <section aria-label="Tickets to book by batch" className="min-w-0 flex-[999_1_560px] overflow-hidden rounded-2xl border border-line bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                  <div><h2 className="font-semibold">Tickets to book — by batch</h2><div className="text-xs text-muted">Earliest departure first · click a batch to start</div></div>
                  <div className="flex gap-2 text-[13px] font-semibold"><span className="rounded-lg bg-bad-soft px-2.5 py-1.5 text-bad">Onward {onwardTotal}</span><span className="rounded-lg bg-[#F3E8FF] px-2.5 py-1.5 text-[#6B21A8]">Return {returnTotal}</span></div>
                </div>
                {batches.length === 0 && <p className="px-5 py-6 text-sm text-muted">No upcoming batches.</p>}
                {batches.map((b) => {
                  const u = urgency(b.daysToGo);
                  const total = b.onwardLeft + b.returnLeft;
                  return (
                    <Link key={b.id} href={`/ticketing/batches/${b.code}`} className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-[#EEF1F4] px-5 py-4 hover:bg-[#FAFBFC]">
                      <span className="min-w-0 flex-[1_1_220px]">
                        <span className="flex flex-wrap items-baseline gap-2"><span className="font-display text-lg font-semibold">{b.packageName}</span><span className="text-xs font-semibold text-muted">{b.code}</span></span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${u.cls}`}>{departsIn(b.daysToGo)}</span><span className="text-[13px] text-ink-2">{dayMonth(b.startDate)} · {b.travellers} travellers</span></span>
                      </span>
                      <span className="flex items-center gap-5">
                        <span className="text-right"><span className={`block font-display text-[28px] font-bold leading-none ${total ? u.tone : "text-ok"}`}>{total || "✓"}</span><span className="mt-0.5 block text-xs text-muted">{total ? "tickets to book" : "all booked"}</span></span>
                        <span className="min-w-[110px] text-[13px] leading-relaxed"><span className="block">Onward <b className={b.onwardLeft ? "text-bad" : "text-ok"}>{b.onwardLeft || "done"}</b></span><span className="block">Return <b className={b.returnLeft ? "text-[#6B21A8]" : "text-ok"}>{b.returnLeft || "done"}</b></span></span>
                        <span aria-hidden="true" className="text-xl text-[#8A919C]">›</span>
                      </span>
                    </Link>
                  );
                })}
              </section>

              <aside className="flex flex-[1_1_320px] flex-col gap-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-line bg-white px-4 py-3.5"><div className="text-xs font-semibold text-ok">Uploaded today</div><div className="mt-0.5 font-display text-[26px] font-bold">{uploadedToday.length}</div><div className="text-xs text-muted">{uploadedToday.filter((t) => t.uploadedBy === me.fullName).length} by you</div></div>
                  <div className="rounded-xl border border-line bg-white px-4 py-3.5"><div className="text-xs font-semibold text-warn">Leaving in 14 days</div><div className="mt-0.5 font-display text-[26px] font-bold">{soon.length}</div><div className="text-xs text-muted">{soon.length === 1 ? "batch" : "batches"}</div></div>
                </div>
                <div aria-label="New bookings waiting for tickets" className="overflow-hidden rounded-2xl border border-line bg-white">
                  <div className="border-b border-line px-5 py-3.5"><h2 className="font-semibold">New since yesterday <span className="ml-1.5 rounded-full bg-warn-soft px-2 py-0.5 text-xs font-bold text-warn">{fresh.length}</span></h2><div className="text-xs text-muted">Registered by sales — no ticket yet</div></div>
                  {fresh.length === 0 && <p className="px-5 py-4 text-sm text-muted">No new bookings.</p>}
                  {fresh.map(({ k, b }) => (
                    <Link key={k.id} href={`/ticketing/batches/${b.code}`} className="block border-t border-[#EEF1F4] px-5 py-3 first:border-t-0">
                      <span className="flex justify-between gap-2"><span className="text-sm font-semibold">{k.contactName} <span className="font-normal text-muted">· {k.pax} pax</span></span><span className="whitespace-nowrap text-xs text-muted">{relTime(k.createdAt)}</span></span>
                      <span className="mt-0.5 block text-[13px] text-ink-2">{b.code} {b.packageName} · {k.coach === "ac" ? "AC" : "Non-AC"} · by {k.salesPerson}</span>
                      {k.notes && <span className="mt-0.5 block text-xs text-warn">{k.notes}</span>}
                    </Link>
                  ))}
                </div>
              </aside>
            </div>
          </>
        );
      }}
    </Screen>
  );
}
