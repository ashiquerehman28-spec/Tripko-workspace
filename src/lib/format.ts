// Date and money formatting used across screens (India locale, IST).
const TZ = "Asia/Kolkata";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function d(iso: string) {
  return new Date(iso + (iso.length === 10 ? "T00:00:00+05:30" : ""));
}

export function dayMonth(iso: string) {
  return d(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: TZ });
}

// "8 – 15 Jan", or "29 Dec – 2 Jan" across months
export function dateRange(start: string, end: string) {
  const month = (iso: string) => d(iso).toLocaleDateString("en-IN", { month: "short", timeZone: TZ });
  if (month(start) !== month(end)) return `${dayMonth(start)} – ${dayMonth(end)}`;
  return `${d(start).toLocaleDateString("en-IN", { day: "numeric", timeZone: TZ })} – ${dayMonth(end)}`;
}

export function daysBetween(start: string, end: string) {
  return Math.round((d(end).getTime() - d(start).getTime()) / 86400000) + 1;
}

// "19:15:00" → "7:15 PM"
export function time12(t: string | null) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function rupees(n: number | null) {
  return n == null ? "—" : "₹ " + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}
