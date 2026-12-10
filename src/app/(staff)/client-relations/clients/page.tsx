import Link from "next/link";
import { headers } from "next/headers";
import { Screen } from "@/components/screen";
import { crBatches, CR_STATUS, type Client, type CrBatch } from "@/lib/client-relations";
import { company, siteUrl } from "@/lib/company";
import { whatsappLink } from "@/lib/bookings";
import { dateRange, dayMonth } from "@/lib/format";
import { departsIn, urgency } from "@/lib/ticketing";
import { relTime } from "@/lib/sales";
import { AddIssue, CallDone, IssueStatus, MarkDone, SendWhatsApp } from "./client-actions";

const TABS = [
  { key: "all", label: "All" },
  { key: "ready", label: "Ready to send" },
  { key: "sent", label: "Call due" },
  { key: "wait", label: "Waiting for ticket" },
  { key: "done", label: "Done" },
] as const;

export default function ClientsPage({ searchParams }: PageProps<"/client-relations/clients">) {
  return (
    <Screen path="/client-relations/clients">
      {async () => {
        const sp = await searchParams;
        const all = await crBatches();
        const want = typeof sp.batch === "string" ? sp.batch : undefined;
        let batch: CrBatch | undefined = want ? all.find((b) => b.code === want) : all.find((b) => b.daysToGo >= 0) ?? all[0];
        if (want && !batch) batch = (await crBatches(want))[0];
        if (!batch) {
          return (
            <>
              <Header />
              <p className="rounded-2xl border border-line bg-white p-8 text-ink-2">No upcoming batches yet.</p>
            </>
          );
        }
        const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as (typeof TABS)[number]["key"]) : "all";
        const shown = batch.clients.filter((c) => tab === "all" || c.status === tab);
        const pick = typeof sp.b === "string" ? batch.clients.find((c) => c.code === sp.b) : undefined;
        const sel = pick ?? shown.find((c) => c.status === "ready") ?? shown[0];
        const base = `/client-relations/clients?batch=${batch.code}`;
        const site = siteUrl((await headers()).get("host"));
        const u = urgency(batch.daysToGo);
        const count = (k: string) => (k === "all" ? batch.clients.length : batch.clients.filter((c) => c.status === k).length);

        return (
          <>
            <Header>
              <nav aria-label="Batches" className="flex flex-wrap gap-2">
                {all.map((b) => (
                  <Link key={b.id} href={`/client-relations/clients?batch=${b.code}`} aria-current={b.id === batch.id ? "page" : undefined}
                    className={`rounded-lg border px-3 py-2 text-[13px] font-semibold ${b.id === batch.id ? "border-brand bg-brand-soft text-brand" : "border-line bg-white text-ink-2 hover:border-line-strong"}`}>
                    {b.code} <span className="font-normal">· {dayMonth(b.startDate)}</span>
                  </Link>
                ))}
              </nav>
            </Header>

            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2 className="font-display text-xl font-bold">{batch.packageName} · {batch.code}</h2>
              {batch.daysToGo >= 0 ? <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${u.cls}`}>{departsIn(batch.daysToGo)}</span> : <span className="rounded-full bg-[#F1F3F5] px-2.5 py-1 text-xs font-bold text-ink-2">On trip</span>}
              <span className="text-sm text-muted">{dateRange(batch.startDate, batch.endDate)} · from {batch.departFrom} · {batch.clients.reduce((a, c) => a + c.pax, 0)} travellers</span>
            </div>

            <nav aria-label="Filter clients" className="mb-4 flex flex-wrap gap-1.5">
              {TABS.map((t) => (
                <Link key={t.key} href={`${base}&tab=${t.key}`} aria-current={tab === t.key ? "page" : undefined}
                  className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${tab === t.key ? "bg-ink text-white" : "bg-white text-ink-2 ring-1 ring-line"}`}>
                  {t.label} <span className="opacity-70">{count(t.key)}</span>
                </Link>
              ))}
            </nav>

            <div className="flex flex-wrap items-start gap-6">
              <section aria-label="Clients" className="min-w-0 flex-[1_1_340px] overflow-hidden rounded-2xl border border-line bg-white">
                {shown.length === 0 && <p className="px-5 py-6 text-sm text-muted">No clients here.</p>}
                {shown.map((c) => (
                  <Link key={c.id} href={`${base}&tab=${tab}&b=${c.code}`} aria-current={sel?.id === c.id ? "true" : undefined}
                    className={`flex items-center gap-3 border-t border-[#EEF1F4] px-4 py-3 first:border-t-0 ${sel?.id === c.id ? "bg-brand-soft/60 shadow-[inset_3px_0_0_var(--color-brand)]" : "hover:bg-[#FAFBFC]"}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{c.contactName}</span>
                      <span className="block text-[13px] text-muted">{c.code} · {c.pax} pax · {c.coach === "ac" ? "AC" : "Non-AC"}{c.issues.length ? " · ⚑ issue" : ""}</span>
                    </span>
                    <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${CR_STATUS[c.status].cls}`}>{CR_STATUS[c.status].label}</span>
                  </Link>
                ))}
              </section>

              {sel && <Detail c={sel} batch={batch} site={site} />}
            </div>
          </>
        );
      }}
    </Screen>
  );
}

function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <Link href="/client-relations" className="text-[13px] font-semibold text-brand">← Today</Link>
        <h1 className="mt-1 font-display text-[32px] font-bold tracking-tight">Send tickets</h1>
      </div>
      {children}
    </header>
  );
}

function Detail({ c, batch, site }: { c: Client; batch: CrBatch; site: string }) {
  const first = c.contactName.split(" ")[0];
  const links = c.token
    ? [...c.tickets.filter((t) => t.hasFile).map((t) => `${t.leg === "onward" ? "Onward" : "Return"} ticket (PNR ${t.pnr}): ${site}/t/${c.token}/ticket/${t.id}`), `Itinerary: ${site}/t/${c.token}/itinerary`]
    : [];
  const pnrs = c.tickets.map((t) => `${t.leg === "onward" ? "Onward" : "Return"}: PNR ${t.pnr}${t.carrierNumber ? ` · ${t.carrierNumber}` : ""}${t.travelDate ? ` · ${dayMonth(t.travelDate)}` : ""}`);
  const message = [
    `Hi ${first}, greetings from ${company().name}!`,
    `Your ${batch.packageName} trip (${batch.code}) starts ${dayMonth(batch.startDate)} from ${batch.departFrom}.`,
    "",
    ...(pnrs.length ? ["Your tickets:", ...pnrs, ""] : []),
    ...(links.length ? ["Download here:", ...links, ""] : []),
    "Please carry a photo ID for every traveller. We will call you before the trip. Happy travels!",
  ].join("\n");
  const hasOnward = c.tickets.some((t) => t.leg === "onward");
  const checks = [
    { label: "Onward ticket received from ticketing", done: hasOnward },
    { label: "Return ticket received", done: c.tickets.some((t) => t.leg === "return") },
    { label: c.sentAt ? `Tickets sent on WhatsApp · ${relTime(c.sentAt)}` : "Tickets sent on WhatsApp", done: Boolean(c.sentAt) && !c.hasNewTicket },
    { label: "Welcome call", done: c.welcomed },
    { label: "Pre-trip call", done: c.called },
    { label: "Added to the batch WhatsApp group", done: c.inGroup, action: c.inGroup ? undefined : ("added_to_group" as const) },
  ];

  return (
    <section aria-label={`Client ${c.contactName}`} className="flex min-w-0 flex-[999_1_480px] flex-col gap-5">
      <div className="rounded-2xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold">{c.contactName}</h2>
            <p className="text-sm text-ink-2">{c.code} · {c.pax} pax · {c.coach === "ac" ? "AC" : "Non-AC"} · sold by {c.salesPerson} · {c.filled}/{c.pax} forms filled</p>
          </div>
          <div className="flex gap-2">
            <a href={`tel:${c.contactPhone.replace(/\s/g, "")}`} className="flex h-10 items-center rounded-[9px] border border-line-strong px-3 text-sm font-semibold text-brand">Call {c.contactPhone}</a>
          </div>
        </div>

        <h3 className="mt-5 text-sm font-semibold">Documents</h3>
        <ul className="mt-2 flex flex-wrap gap-2 text-[13px]">
          {c.tickets.map((t) => (
            <li key={t.id}>
              {t.hasFile
                ? <a href={`/files/tickets/${t.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 font-semibold hover:border-line-strong">{t.leg === "onward" ? "Onward" : "Return"} ticket · PNR {t.pnr}</a>
                : <span className="inline-flex rounded-lg border border-dashed border-line-strong px-3 py-2 text-ink-2">{t.leg === "onward" ? "Onward" : "Return"} · PNR {t.pnr} (no file)</span>}
            </li>
          ))}
          <li><a href={`/calendar/${batch.code}/itinerary`} target="_blank" rel="noreferrer" className="inline-flex rounded-lg border border-line px-3 py-2 font-semibold hover:border-line-strong">Itinerary PDF</a></li>
          {!hasOnward && <li className="rounded-lg bg-[#F1F3F5] px-3 py-2 text-ink-2">Waiting for ticketing to book the onward ticket</li>}
        </ul>

        <h3 className="mt-5 text-sm font-semibold">WhatsApp message</h3>
        {!c.token && <p className="mt-1 text-[13px] text-warn">The customer link has expired, so the message has PNRs but no download links.</p>}
        <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-[#F6F8F7] p-4 font-sans text-[13px] leading-relaxed text-ink-2">{message}</pre>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <SendWhatsApp bookingId={c.id} href={whatsappLink(c.contactPhone, message)} disabled={!hasOnward} again={Boolean(c.sentAt) && !c.hasNewTicket} />
          {c.hasNewTicket && c.sentAt && <span className="text-[13px] font-semibold text-warn">A new ticket arrived after the last send.</span>}
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex-[1_1_260px] rounded-2xl border border-line bg-white p-5">
          <h3 className="font-semibold">Checklist</h3>
          <ul className="mt-3 flex flex-col gap-2.5">
            {checks.map((k) => (
              <li key={k.label} className="flex items-center gap-2.5 text-sm">
                <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${k.done ? "bg-ok text-white" : "border border-line-strong"}`}>{k.done ? "✓" : ""}</span>
                <span className={k.done ? "" : "text-ink-2"}>{k.label}<span className="sr-only">{k.done ? " — done" : " — to do"}</span></span>
                {k.action && <MarkDone bookingId={c.id} kind={k.action} />}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex-[1_1_260px] rounded-2xl border border-line bg-white p-5">
          <h3 className="font-semibold">Log a call</h3>
          <CallDone key={`${c.id}-${c.notes.length}`} bookingId={c.id} defaultKind={c.called ? "follow_up_call" : !c.welcomed && batch.daysToGo > 10 ? "welcome_call" : "pre_trip_call"} />
          {c.notes.length > 0 && (
            <ul className="mt-4 flex flex-col gap-2.5 border-t border-line pt-3">
              {c.notes.map((n, i) => (
                <li key={i} className="text-[13px]"><span className="text-muted">{relTime(n.at)} · {n.who}</span><p className="text-ink-2">{n.text}</p></li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-white p-5">
        <h3 className="font-semibold">Issues</h3>
        {c.issues.length === 0 && <p className="mt-1 text-sm text-muted">No open issues.</p>}
        <ul className="mt-2 flex flex-col gap-3">
          {c.issues.map((i) => (
            <li key={i.id} className="rounded-xl border border-line p-3">
              <p className="text-sm">{i.description}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                <IssueStatus id={i.id} status={i.status} label={`Status of issue: ${i.description}`} />
                <span>logged by {i.raisedBy} · {relTime(i.createdAt)}</span>
              </div>
            </li>
          ))}
        </ul>
        <AddIssue key={`${c.id}-${c.issues.length}`} bookingId={c.id} />
      </div>
    </section>
  );
}
