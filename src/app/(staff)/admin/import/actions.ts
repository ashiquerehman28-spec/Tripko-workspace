"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createStaffAccount } from "@/lib/staff";
import { generatePassword } from "@/lib/password";
import { checkCsv, type Checked } from "@/lib/import-check";
import { KINDS, type ImportKind } from "@/lib/import-spec";
import type { Role } from "@/lib/roles";

export type ImportState = { checked?: Checked; csv?: string; fileName?: string; done?: { message: string; codes: string[]; passwords?: { name: string; email: string; password: string }[] }; error?: string };

const kindOf = (v: FormDataEntryValue | null) => (KINDS.includes(v as ImportKind) ? (v as ImportKind) : null);

// One action, two steps: "check" reads the file and checks every row (nothing
// is saved); "import" checks again and saves, all or nothing.
export async function importStep(prev: ImportState, form: FormData): Promise<ImportState> {
  return form.get("step") === "import" ? runImport(form) : checkImport(form);
}

async function checkImport(form: FormData): Promise<ImportState> {
  await requireStaff("/admin/import");
  const kind = kindOf(form.get("kind"));
  const file = form.get("file");
  if (!kind) return { error: "Choose what to import." };
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file." };
  if (/\.xlsx?$/i.test(file.name)) return { error: "That is an Excel file. In Excel use File → Save As → CSV; in Google Sheets use File → Download → CSV." };
  if (file.size > 2_000_000) return { error: "The file is too large (2 MB at most)." };
  const csv = await file.text();
  return { checked: await checkCsv(kind, csv), csv, fileName: file.name };
}

async function runImport(form: FormData): Promise<ImportState> {
  const me = await requireStaff("/admin/import");
  const kind = kindOf(form.get("kind"));
  const csv = String(form.get("csv") ?? "");
  const fileName = String(form.get("file_name") ?? "");
  if (!kind || !csv) return { error: "Choose the file again." };
  const checked = await checkCsv(kind, csv);
  if (checked.fileError || checked.errors.length) return { checked, csv, fileName, error: "Fix the rows marked below, then check again." };
  const supabase = await createClient();

  if (kind === "staff") {
    const added: { name: string; email: string; password: string }[] = [];
    for (const [i, r] of checked.rows.entries()) {
      const password = generatePassword();
      const res = await createStaffAccount({ fullName: r.full_name, username: r.username, email: r.email, password, role: r.role as Role, team: r.team || null });
      if (res.error) {
        refresh();
        return {
          error: `Row ${i + 1} (${r.username}): ${res.error} ${added.length ? `Rows 1–${i} were added (passwords below); remove them from the file before importing again.` : ""}`,
          done: added.length ? { message: `${added.length} staff added before the error.`, codes: [], passwords: added } : undefined,
        };
      }
      added.push({ name: r.full_name, email: r.email, password });
    }
    await supabase.from("activity").insert({ actor_id: me.id, kind: "import", message: `${me.fullName} imported ${added.length} staff` });
    refresh();
    return { done: { message: `${added.length} staff added. Give each person their email and starting password; they can change it after signing in.`, codes: [], passwords: added } };
  }

  const { data, error } = await supabase.rpc(kind === "batches" ? "import_batches" : "import_bookings", { p: checked.rows });
  if (error) return { checked, csv, fileName, error: `Nothing was saved. ${error.message}` };
  const codes = (data ?? []) as string[];
  await supabase.from("activity").insert({ actor_id: me.id, kind: "import", message: `${me.fullName} imported ${codes.length} ${kind === "batches" ? "batches" : "bookings"}` });
  refresh();
  return { done: { message: `${codes.length} ${kind === "batches" ? (codes.length === 1 ? "batch" : "batches") : codes.length === 1 ? "booking" : "bookings"} imported.`, codes } };
}
