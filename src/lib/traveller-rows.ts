import type { Traveller } from "@/lib/bookings";

// Column order shared by the on-screen sheet and the CSV export.
export const SHEET_COLUMNS: [header: string, value: (t: Traveller) => string][] = [
  ["Booking", (t) => t.bookingCode ?? ""],
  ["Full name (as on ID)", (t) => t.fullName ?? ""],
  ["DOB", (t) => (t.dateOfBirth ? t.dateOfBirth.split("-").reverse().join("/") : "")],
  ["Gender", (t) => (t.gender ? t.gender[0].toUpperCase() + t.gender.slice(1) : "")],
  ["Mobile", (t) => t.mobile ?? ""],
  ["Email", (t) => t.email ?? ""],
  ["ID type", (t) => t.idType ?? ""],
  ["ID number", (t) => t.idNumber ?? ""],
  ["Boarding", (t) => t.boardingPoint ?? ""],
  ["Food", (t) => (t.food === "veg" ? "Veg" : t.food === "non_veg" ? "Non-veg" : "")],
  ["Medical", (t) => t.medicalNotes ?? ""],
  ["Emergency contact", (t) => [t.emergencyName, t.emergencyPhone].filter(Boolean).join(" · ")],
  ["Filled by", (t) => (!t.submittedAt ? "Not filled" : t.filledVia === "form" ? "Form link" : "Sales")],
  ["When", (t) => (t.submittedAt ? new Date(t.submittedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "")],
];
