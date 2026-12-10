import Link from "next/link";
import type { BookingRow } from "@/lib/sales";
import { STATUS_LABEL } from "@/lib/sales";
import { rupees } from "@/lib/format";

const STATUS_CLS = { confirmed: "bg-ok-soft text-ok", fully_paid: "bg-ac-soft text-ac", advance_paid: "bg-warn-soft text-warn" } as const;
const leg = (ok: boolean, l: string) => (
  <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${ok ? "bg-ok-soft text-ok" : "bg-[#F1F3F5] text-ink-2"}`}>{l}{ok ? " ✓ issued" : " · pending"}</span>
);

// Bookings table used on a batch screen and on My bookings.
export function BookingTable({ rows, batchCode }: { rows: (BookingRow & { batchLabel?: string })[]; batchCode?: (r: BookingRow) => string }) {
  if (!rows.length) return <p className="px-5 py-8 text-sm text-muted">No bookings here yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1000px] text-sm">
        <thead>
          <tr className="bg-[#F8F9FB] text-left text-xs uppercase tracking-wide text-muted">
            <th className="px-5 py-3 font-semibold">Contact</th>
            {batchCode && <th className="px-3 py-3 font-semibold">Batch</th>}
            <th className="px-3 py-3 font-semibold">Pax</th>
            <th className="px-3 py-3 font-semibold">Coach</th>
            <th className="px-3 py-3 font-semibold">Sales person</th>
            <th className="px-3 py-3 font-semibold">Status</th>
            <th className="px-3 py-3 font-semibold">Tickets</th>
            <th className="px-3 py-3 font-semibold">Travellers</th>
            <th className="px-5 py-3 font-semibold">Invoice</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-[#EEF1F4]">
              <td className="px-5 py-3"><Link href={`/bookings/${r.code}`} className="font-semibold hover:underline">{r.contactName}</Link><div className="text-xs text-muted">{r.code} · {r.contactPhone}</div></td>
              {batchCode && <td className="px-3 py-3 whitespace-nowrap">{batchCode(r)}</td>}
              <td className="px-3 py-3 font-semibold">{r.pax}</td>
              <td className="px-3 py-3"><span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${r.coach === "ac" ? "bg-ac-soft text-ac" : "bg-nonac-soft text-nonac"}`}>{r.coach === "ac" ? "AC" : "Non-AC"}</span></td>
              <td className="px-3 py-3">{r.salesPerson}</td>
              <td className="px-3 py-3">
                <span className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold ${STATUS_CLS[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                <div className="mt-1 text-xs text-muted">{r.balance > 0 ? `${rupees(r.balance)} due${r.balanceDueDate ? " " + new Date(r.balanceDueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""}` : "Paid in full"}</div>
              </td>
              <td className="px-3 py-3"><div className="flex flex-col items-start gap-1">{leg(r.onward, "Onward")}{leg(r.ret, "Return")}</div></td>
              <td className="px-3 py-3"><Link href={`/bookings/${r.code}/sheet`} className={`text-[13px] font-semibold ${r.filled < r.pax ? "text-warn" : "text-ok"}`}>{r.filled} / {r.pax} filled</Link></td>
              <td className="px-5 py-3"><a href={`/bookings/${r.code}/invoice`} className="inline-flex h-[34px] items-center rounded-lg border border-line-strong px-2.5 text-[13px] font-semibold text-brand">Download</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
