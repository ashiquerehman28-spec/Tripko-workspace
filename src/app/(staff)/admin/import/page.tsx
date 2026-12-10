import Link from "next/link";
import { Screen } from "@/components/screen";
import { IMPORTS, KINDS, MAX_ROWS, type ImportKind } from "@/lib/import-spec";
import { ImportForm } from "./import-form";

export const metadata = { title: "Import" };

export default function ImportPage({ searchParams }: PageProps<"/admin/import">) {
  return (
    <Screen path="/admin/import">
      {async () => {
        const k = (await searchParams).kind;
        const kind: ImportKind = KINDS.includes(k as ImportKind) ? (k as ImportKind) : "staff";
        const spec = IMPORTS[kind];
        return (
          <>
            <header className="mb-6">
              <div className="text-[13px] font-medium text-muted">Admin · from Excel or Google Sheets</div>
              <h1 className="mt-1 font-display text-[32px] font-bold tracking-tight">Import</h1>
              <p className="mt-1.5 max-w-2xl text-[15px] text-ink-2">Bring in what you already have, in this order: <b>1. Staff</b> → <b>2. Batches</b> → <b>3. Existing admissions</b>. Download the template, fill it in, save it as CSV and upload it. Nothing is saved until every row is right.</p>
            </header>

            <nav aria-label="What to import" className="mb-5 flex flex-wrap gap-2">
              {KINDS.map((x, i) => (
                <Link key={x} href={`/admin/import?kind=${x}`} aria-current={x === kind ? "page" : undefined}
                  className={`rounded-lg border px-4 py-2.5 text-sm font-semibold ${x === kind ? "border-brand bg-brand-soft text-brand" : "border-line bg-white text-ink-2 hover:border-line-strong"}`}>
                  {i + 1}. {IMPORTS[x].title}
                </Link>
              ))}
            </nav>

            <div className="flex flex-wrap items-start gap-6">
              <section aria-label={`Import ${spec.title}`} className="min-w-0 flex-[999_1_520px] rounded-2xl border border-line bg-white p-5">
                <h2 className="font-display text-xl font-bold">{spec.title}</h2>
                <p className="mt-1 text-sm text-ink-2">{spec.what} {spec.order}</p>
                <a href={`/admin/import/template/${kind}`} download className="mt-4 inline-flex h-10 items-center rounded-[9px] border border-line-strong px-4 text-sm font-semibold text-brand">Download template (CSV)</a>
                <ImportForm key={kind} kind={kind} />
              </section>

              <aside aria-label="Columns" className="flex-[1_1_300px] overflow-hidden rounded-2xl border border-line bg-white">
                <div className="border-b border-line px-5 py-3.5"><h2 className="font-semibold">Columns</h2><div className="text-xs text-muted">Bold ones are required · up to {MAX_ROWS} rows per file</div></div>
                <dl className="divide-y divide-[#EEF1F4]">
                  {spec.columns.map((c) => (
                    <div key={c.key} className="px-5 py-2.5 text-[13px]">
                      <dt className={`font-mono ${c.required ? "font-bold text-ink" : "text-ink-2"}`}>{c.key}</dt>
                      <dd className="text-muted">{c.help}</dd>
                    </div>
                  ))}
                </dl>
              </aside>
            </div>
          </>
        );
      }}
    </Screen>
  );
}
