import "server-only";

import { createClient } from "@/lib/supabase/server";
import { IMPORTS, MAX_ROWS, type ImportKind } from "@/lib/import-spec";
import { parseCsv } from "@/lib/csv";

export type Row = Record<string, string>;
export type Checked = { kind: ImportKind; rows: Row[]; errors: { row: number; message: string }[]; warnings: string[]; fileError?: string };

const key = (h: string) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

// Indian sheets: DD/MM/YYYY or DD-MM-YYYY (also YY), and YYYY-MM-DD.
export function normDate(v: string): string | null {
  const t = v.trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let y: number, mo: number, d: number;
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/))) [d, mo, y] = [+m[1], +m[2], m[3].length === 2 ? 2000 + +m[3] : +m[3]];
  else return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}
export function normNumber(v: string): string | null {
  const t = v.replace(/[₹,\s]|rs\.?|inr/gi, "");
  if (t === "") return "";
  return /^\d+(\.\d{1,2})?$/.test(t) ? t : null;
}
export function normTime(v: string): string | null {
  const m = v.trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/);
  if (!m) return null;
  let h = +m[1]; const min = m[2] ? +m[2] : 0;
  if (m[3]) { if (h < 1 || h > 12) return null; h = (h % 12) + (m[3] === "pm" ? 12 : 0); }
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
const flat = (v: string) => v.trim().toLowerCase().replace(/[\s_-]+/g, "");
const ROLE: Record<string, string> = { sales: "sales", ticketing: "ticketing", clientrelations: "client_relations", cr: "client_relations", clientrelation: "client_relations", admin: "admin" };
const COACH: Record<string, string> = { ac: "ac", nonac: "non_ac" };
const MODE: Record<string, string> = { upi: "upi", gpay: "upi", phonepe: "upi", banktransfer: "bank_transfer", bank: "bank_transfer", neft: "bank_transfer", imps: "bank_transfer", rtgs: "bank_transfer", cash: "cash", card: "card", other: "other" };
const STATUS = ["draft", "open", "full", "completed"];

// Reads a CSV and checks every row against the database, without saving.
export async function checkCsv(kind: ImportKind, text: string): Promise<Checked> {
  const spec = IMPORTS[kind];
  const out: Checked = { kind, rows: [], errors: [], warnings: [] };
  const grid = parseCsv(text);
  if (grid.length < 2) return { ...out, fileError: "The file has no rows under the header. Use the template." };
  const header = grid[0].map(key);
  const missing = spec.columns.filter((c) => c.required && !header.includes(c.key)).map((c) => c.key);
  if (missing.length) return { ...out, fileError: `Missing columns: ${missing.join(", ")}. Use the template's header row.` };
  const unknown = header.filter((h) => h && !spec.columns.some((c) => c.key === h));
  if (unknown.length) out.warnings.push(`Ignored columns: ${unknown.join(", ")}.`);
  if (grid.length - 1 > MAX_ROWS) return { ...out, fileError: `At most ${MAX_ROWS} rows at a time; this file has ${grid.length - 1}. Split it.` };

  out.rows = grid.slice(1).map((r) => Object.fromEntries(spec.columns.map((c) => [c.key, (r[header.indexOf(c.key)] ?? "").trim()])));
  const err = (i: number, message: string) => out.errors.push({ row: i + 1, message });
  const supabase = await createClient();

  out.rows.forEach((r, i) => {
    for (const c of spec.columns) if (c.required && !r[c.key]) err(i, `${c.key} is empty`);
  });

  if (kind === "staff") {
    const { data } = await supabase.from("profiles").select("username, email");
    const users = new Set((data ?? []).map((p) => p.username as string));
    const emails = new Set((data ?? []).map((p) => (p.email as string).toLowerCase()));
    const seenU = new Set<string>(), seenE = new Set<string>();
    out.rows.forEach((r, i) => {
      r.username = r.username.toLowerCase(); r.email = r.email.toLowerCase();
      if (r.username && !/^[a-z0-9._-]{3,32}$/.test(r.username)) err(i, `username "${r.username}": 3–32 lowercase letters, numbers, dot, dash or underscore`);
      if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) err(i, `email "${r.email}" doesn't look right`);
      const role = ROLE[flat(r.role)];
      if (r.role && !role) err(i, `role "${r.role}": use sales, ticketing, client relations or admin`); else if (role) r.role = role;
      if (users.has(r.username)) err(i, `username ${r.username} already exists`);
      if (emails.has(r.email)) err(i, `${r.email} already has an account`);
      if (seenU.has(r.username)) err(i, `username ${r.username} is twice in the file`);
      if (seenE.has(r.email)) err(i, `${r.email} is twice in the file`);
      seenU.add(r.username); seenE.add(r.email);
    });
  }

  if (kind === "batches") {
    const [{ data: pk }, { data: bs }] = await Promise.all([supabase.from("packages").select("name, code_prefix"), supabase.from("batches").select("code")]);
    const pkgs = new Set((pk ?? []).map((p) => (p.name as string).toLowerCase()));
    const prefixes = new Set((pk ?? []).map((p) => p.code_prefix as string));
    const codes = new Set((bs ?? []).map((b) => b.code as string));
    const newPkg = new Map<string, string>();
    out.rows.forEach((r, i) => {
      for (const f of ["start_date", "end_date"]) if (r[f]) { const d = normDate(r[f]); if (!d) err(i, `${f} "${r[f]}": use DD/MM/YYYY`); else r[f] = d; }
      if (r.start_date && r.end_date && r.end_date < r.start_date) err(i, "end_date is before start_date");
      if (r.departure_time) { const t = normTime(r.departure_time); if (!t) err(i, `departure_time "${r.departure_time}": e.g. 6:30 AM`); else r.departure_time = t; }
      for (const f of ["ac_seats", "non_ac_seats", "price_ac", "price_non_ac"]) { const n = normNumber(r[f]); if (n === null) err(i, `${f} "${r[f]}" is not a number`); else r[f] = n; }
      if (r.ac_seats.includes(".") || r.non_ac_seats.includes(".")) err(i, "seats must be whole numbers");
      if (!(+r.ac_seats + +r.non_ac_seats > 0)) err(i, "add ac_seats or non_ac_seats");
      if (+r.ac_seats > 0 && !r.price_ac) err(i, "AC seats need price_ac");
      if (+r.non_ac_seats > 0 && !r.price_non_ac) err(i, "Non-AC seats need price_non_ac");
      if (r.route && r.route.split(">").filter((x) => x.trim()).length < 2) err(i, "route needs at least two places separated by >");
      r.status = r.status.toLowerCase() || "open";
      if (!STATUS.includes(r.status)) err(i, `status "${r.status}": open, draft, full or completed`);
      r.code = r.code.toUpperCase(); r.code_prefix = r.code_prefix.toUpperCase();
      if (r.code && codes.has(r.code)) err(i, `batch ${r.code} already exists`);
      const name = r.package.toLowerCase();
      if (r.package && !pkgs.has(name)) {
        const prev = newPkg.get(name);
        if (!r.code_prefix && !prev) err(i, `"${r.package}" is a new package: add a code_prefix such as ${r.package.replace(/[^a-z]/gi, "").slice(0, 3).toUpperCase()}`);
        else if (r.code_prefix && !/^[A-Z]{2,5}$/.test(r.code_prefix)) err(i, "code_prefix: 2–5 letters");
        else if (r.code_prefix && prefixes.has(r.code_prefix) && prev !== r.code_prefix) err(i, `code_prefix ${r.code_prefix} is used by another package`);
        else newPkg.set(name, r.code_prefix || prev!);
      }
      if (!r.itinerary) out.warnings.push(`Row ${i + 1}: no itinerary; add the days later in Edit batch.`);
    });
  }

  if (kind === "bookings") {
    const [{ data: bs }, { data: ps }] = await Promise.all([
      supabase.from("batches").select("code, status, price_ac, price_non_ac"),
      supabase.from("profiles").select("username, role, active"),
    ]);
    const batches = new Map((bs ?? []).map((b) => [b.code as string, b as { status: string; price_ac: number | null; price_non_ac: number | null }]));
    const sales = new Set((ps ?? []).filter((p) => p.role === "sales" || p.role === "admin").map((p) => p.username as string));
    out.rows.forEach((r, i) => {
      r.batch_code = r.batch_code.toUpperCase(); r.sales_username = r.sales_username.toLowerCase();
      const b = batches.get(r.batch_code);
      if (r.batch_code && !b) err(i, `batch ${r.batch_code} not found (import batches first)`);
      else if (b?.status === "cancelled") err(i, `batch ${r.batch_code} is cancelled`);
      if (r.sales_username && !sales.has(r.sales_username)) err(i, `no sales person with username ${r.sales_username} (import staff first)`);
      const coach = COACH[flat(r.coach)];
      if (r.coach && !coach) err(i, `coach "${r.coach}": AC or Non-AC`); else if (coach) r.coach = coach;
      if (r.pax && (!/^\d+$/.test(r.pax) || +r.pax < 1 || +r.pax > 60)) err(i, `pax "${r.pax}": 1 to 60`);
      for (const f of ["price_per_head", "amount_paid"]) { const n = normNumber(r[f]); if (n === null) err(i, `${f} "${r[f]}" is not a number`); else r[f] = n; }
      if (b && coach && !r.price_per_head && (coach === "ac" ? b.price_ac : b.price_non_ac) == null) err(i, "no price: fill price_per_head");
      const price = +(r.price_per_head || (coach === "ac" ? b?.price_ac : b?.price_non_ac) || 0);
      if (price && +r.amount_paid > price * +r.pax) err(i, `amount_paid is more than the total (${price * +r.pax})`);
      if (r.payment_mode) { const m = MODE[flat(r.payment_mode)]; if (!m) err(i, `payment_mode "${r.payment_mode}": UPI, bank transfer, cash, card or other`); else r.payment_mode = m; }
      if (r.booked_on) { const d = normDate(r.booked_on); if (!d) err(i, `booked_on "${r.booked_on}": use DD/MM/YYYY`); else r.booked_on = d; }
    });
  }
  out.errors.sort((a, b) => a.row - b.row);
  return out;
}
