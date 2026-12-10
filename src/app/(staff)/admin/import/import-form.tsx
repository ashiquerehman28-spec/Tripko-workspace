"use client";

import Link from "next/link";
import { useActionState } from "react";
import { IMPORTS, type ImportKind } from "@/lib/import-spec";
import { importStep, type ImportState } from "./actions";

export function ImportForm({ kind }: { kind: ImportKind }) {
  const [state, act, pending] = useActionState(importStep, {} as ImportState);
  const c = state.done ? undefined : state.checked;
  const cols = IMPORTS[kind].columns.slice(0, 6).map((x) => x.key);
  const bad = new Map<number, string[]>();
  c?.errors.forEach((e) => bad.set(e.row, [...(bad.get(e.row) ?? []), e.message]));
  const ready = c && !c.fileError && c.errors.length === 0;

  return (
    <div className="mt-5 border-t border-line pt-5">
      <form action={act} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="step" value="check" />
        <label className="min-w-0 flex-[1_1_260px] text-[13px] font-medium">CSV file
          <input type="file" name="file" accept=".csv,text/csv" required className="mt-1 block w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-brand-soft file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-brand" />
        </label>
        <button disabled={pending} className={`h-11 rounded-[10px] px-5 text-sm font-semibold disabled:opacity-60 ${ready ? "border border-line-strong text-brand" : "bg-brand text-white"}`}>{pending ? "Working…" : "Check file"}</button>
      </form>

      {state.error && <p role="alert" className="mt-4 rounded-lg bg-bad-soft px-4 py-3 text-sm font-medium text-bad">{state.error}</p>}
      {state.done && (
        <div role="status" className="mt-4 rounded-lg bg-ok-soft px-4 py-3 text-sm text-ok">
          <b>{state.done.message}</b>
          {state.done.codes.length > 0 && <div className="mt-1 flex flex-wrap gap-x-2">{state.done.codes.map((x) => <Link key={x} href={kind === "batches" ? `/admin/batches/${x}/edit` : `/bookings/${x}`} className="underline">{x}</Link>)}</div>}
          {kind === "staff" && <div className="mt-1"><Link href="/admin/staff" className="underline">See staff</Link></div>}
        </div>
      )}
      {state.done?.passwords && state.done.passwords.length > 0 && <Passwords list={state.done.passwords} />}

      {c && (
        <div className="mt-5">
          {c.fileError ? <p role="alert" className="rounded-lg bg-bad-soft px-4 py-3 text-sm font-medium text-bad">{c.fileError}</p> : (
            <>
              <p className={`text-sm font-semibold ${c.errors.length ? "text-bad" : "text-ok"}`}>
                {state.fileName} · {c.rows.length} {c.rows.length === 1 ? "row" : "rows"} · {c.errors.length ? `${bad.size} ${bad.size === 1 ? "row needs" : "rows need"} fixing` : "all rows are right"}
              </p>
              {c.warnings.length > 0 && <ul className="mt-2 list-disc pl-5 text-[13px] text-warn">{c.warnings.slice(0, 5).map((w) => <li key={w}>{w}</li>)}{c.warnings.length > 5 && <li>… and {c.warnings.length - 5} more</li>}</ul>}
              <div className="mt-3 max-h-[420px] overflow-auto rounded-xl border border-line">
                <table className="w-full min-w-[640px] border-collapse text-[13px]">
                  <thead className="sticky top-0 bg-[#F8F9FB] text-left text-xs text-muted">
                    <tr><th className="px-3 py-2">Row</th>{cols.map((k) => <th key={k} className="px-3 py-2 font-mono">{k}</th>)}<th className="px-3 py-2">Check</th></tr>
                  </thead>
                  <tbody>
                    {c.rows.map((r, i) => (
                      <tr key={i} className={`border-t border-[#EEF1F4] ${bad.has(i + 1) ? "bg-bad-soft/60" : ""}`}>
                        <td className="px-3 py-2 text-muted">{i + 1}</td>
                        {cols.map((k) => <td key={k} className="max-w-[180px] truncate px-3 py-2">{r[k]}</td>)}
                        <td className="px-3 py-2">{bad.has(i + 1) ? <span className="text-bad">{bad.get(i + 1)!.join("; ")}</span> : <span className="text-ok">✓</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {ready && (
            <form action={act} className="mt-4 flex flex-wrap items-center gap-3">
              <input type="hidden" name="kind" value={kind} />
              <input type="hidden" name="step" value="import" />
              <input type="hidden" name="csv" value={state.csv ?? ""} />
              <input type="hidden" name="file_name" value={state.fileName ?? ""} />
              <button disabled={pending} className="h-11 rounded-[10px] bg-brand px-5 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Importing…" : `Import ${c.rows.length} ${c.rows.length === 1 ? "row" : "rows"}`}</button>
              <span className="text-[13px] text-muted">Nothing is saved if any row fails.</span>
            </form>
          )}
          {c.errors.length > 0 && <p className="mt-3 text-[13px] text-ink-2">Fix the marked rows in your sheet, save it as CSV again and press <b>Check file</b>.</p>}
        </div>
      )}
    </div>
  );
}

// Starting passwords, shown once: copy them or download a CSV to hand out.
function Passwords({ list }: { list: { name: string; email: string; password: string }[] }) {
  const csv = "\uFEFF" + [["name", "email", "password"], ...list.map((p) => [p.name, p.email, p.password])].map((r) => r.map((x) => (/[",]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x)).join(",")).join("\r\n");
  return (
    <section aria-label="Starting passwords" className="mt-4 rounded-xl border border-warn/40 bg-warn-soft/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-warn">Starting passwords · shown only now</h3>
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`} download="tripko-staff-passwords.csv" className="rounded-lg border border-line-strong bg-white px-3 py-1.5 text-[13px] font-semibold text-brand">Download (CSV)</a>
      </div>
      <table className="mt-3 w-full text-[13px]">
        <tbody>
          {list.map((p) => (
            <tr key={p.email} className="border-t border-warn/20"><td className="py-1.5 pr-3 font-medium">{p.name}</td><td className="py-1.5 pr-3">{p.email}</td><td className="py-1.5 font-mono">{p.password}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-ink-2">Send each person only their own password. Delete the downloaded file once everyone has signed in.</p>
    </section>
  );
}
