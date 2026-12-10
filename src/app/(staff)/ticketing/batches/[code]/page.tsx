import Link from "next/link";
import { notFound } from "next/navigation";
import { Screen } from "@/components/screen";
import { dateRange } from "@/lib/format";
import { departsIn, ticketBatches, urgency } from "@/lib/ticketing";
import { BatchTickets } from "./batch-tickets";

export default function BatchTicketsPage({ params, searchParams }: PageProps<"/ticketing/batches/[code]">) {
  return (
    <Screen path="/ticketing">
      {async () => {
        const { code } = await params;
        const leg = (await searchParams).leg === "return" ? "return" : "onward";
        const [b] = await ticketBatches(code);
        if (!b) notFound();
        const u = urgency(b.daysToGo);
        return (
          <>
            <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <Link href="/ticketing" className="text-[13px] font-semibold text-brand">← Dashboard</Link>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <h1 className="font-display text-[32px] font-bold tracking-tight">{b.packageName} · {b.code}</h1>
                  {b.daysToGo >= 0 && <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${u.cls}`}>{departsIn(b.daysToGo)}</span>}
                </div>
                <p className="mt-1.5 text-sm text-ink-2">{dateRange(b.startDate, b.endDate)} · from {b.departFrom} · {b.travellers} travellers</p>
              </div>
              <div className="flex flex-wrap gap-2 text-[13px] font-semibold">
                <span className="rounded-lg bg-brand-soft px-3 py-2 text-brand">Onward booked {b.travellers - b.onwardLeft} / {b.travellers}</span>
                <span className="rounded-lg bg-[#F3E8FF] px-3 py-2 text-[#6B21A8]">Return booked {b.travellers - b.returnLeft} / {b.travellers}</span>
              </div>
            </header>
            <BatchTickets batch={b} initialLeg={leg} />
          </>
        );
      }}
    </Screen>
  );
}
