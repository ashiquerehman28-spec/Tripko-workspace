// What each import expects: columns (in template order) with an example row.
export type ImportKind = "staff" | "batches" | "bookings";
export type Column = { key: string; required?: boolean; help: string; example: string[] };

export const IMPORTS: Record<ImportKind, { title: string; what: string; order: string; columns: Column[] }> = {
  staff: {
    title: "Staff",
    what: "Everyone who will sign in. Each person gets a starting password, shown after the import; they sign in with email + password.",
    order: "Import staff first, so bookings can name their sales person.",
    columns: [
      { key: "full_name", required: true, help: "Name as shown in the app", example: ["Arjun R.", "Meera J."] },
      { key: "username", required: true, help: "Short name used in the app and in imports, e.g. arjun.r", example: ["arjun.r", "meera.j"] },
      { key: "email", required: true, help: "They sign in with this", example: ["arjun@tripko.in", "meera@tripko.in"] },
      { key: "role", required: true, help: "sales, ticketing, client relations or admin", example: ["sales", "ticketing"] },
      { key: "team", help: "Optional, e.g. Team A", example: ["Team A", ""] },
    ],
  },
  batches: {
    title: "Batches",
    what: "Trips with dates, route, seats and prices. A new package also needs a 2–5 letter code_prefix (KSH → KSH-01, KSH-02 …).",
    order: "Import batches before bookings.",
    columns: [
      { key: "package", required: true, help: "Package name, e.g. Kashmir", example: ["Kashmir", "Goa New Year"] },
      { key: "code_prefix", help: "Only for a new package: 2–5 letters", example: ["KSH", "GOA"] },
      { key: "code", help: "Optional; left empty, the next free code is used", example: ["", ""] },
      { key: "start_date", required: true, help: "DD/MM/YYYY or YYYY-MM-DD", example: ["08/01/2027", "29/12/2026"] },
      { key: "end_date", required: true, help: "DD/MM/YYYY or YYYY-MM-DD", example: ["15/01/2027", "02/01/2027"] },
      { key: "departure_time", help: "e.g. 6:30 AM or 18:30", example: ["6:30 AM", "9:00 PM"] },
      { key: "depart_from", required: true, help: "Starting point", example: ["Kochi (Ernakulam Jn)", "Kozhikode"] },
      { key: "transport", help: "Optional, e.g. Train + Flight", example: ["Train", "Bus"] },
      { key: "route", required: true, help: "Places in order, separated by >", example: ["Kochi > Delhi > Srinagar > Gulmarg", "Kozhikode > Goa"] },
      { key: "itinerary", help: "Day titles in order, separated by |", example: ["Depart Kochi | Delhi | Srinagar | Gulmarg | Pahalgam | Srinagar | Return | Arrive Kochi", "Depart | Beaches | New Year party | Return"] },
      { key: "ac_seats", help: "Number", example: ["20", "0"] },
      { key: "non_ac_seats", help: "Number", example: ["25", "40"] },
      { key: "price_ac", help: "Per person, needed if there are AC seats", example: ["32500", ""] },
      { key: "price_non_ac", help: "Per person, needed if there are Non-AC seats", example: ["28000", "14500"] },
      { key: "status", help: "open (default), draft, full or completed", example: ["open", "open"] },
    ],
  },
  bookings: {
    title: "Existing admissions",
    what: "Bookings taken before the app. Each gets an invoice and a form link like a new booking.",
    order: "Import after staff and batches.",
    columns: [
      { key: "batch_code", required: true, help: "e.g. KSH-01", example: ["KSH-01", "KSH-01"] },
      { key: "sales_username", required: true, help: "Username of the sales person", example: ["arjun.r", "arjun.r"] },
      { key: "contact_name", required: true, help: "Contact person", example: ["Meenakshi P.", "Divya Nair"] },
      { key: "contact_phone", required: true, help: "Phone", example: ["98950 12345", "94470 22222"] },
      { key: "boarding_point", help: "Optional; default is the batch start", example: ["", "Thrissur"] },
      { key: "coach", required: true, help: "AC or Non-AC", example: ["AC", "Non-AC"] },
      { key: "pax", required: true, help: "Number of travellers", example: ["3", "2"] },
      { key: "price_per_head", help: "Optional; default is the batch price", example: ["", "27000"] },
      { key: "amount_paid", help: "Total received so far", example: ["97500", "10000"] },
      { key: "payment_mode", help: "UPI, bank transfer, cash, card or other", example: ["UPI", "Cash"] },
      { key: "booked_on", help: "DD/MM/YYYY", example: ["02/11/2026", "15/11/2026"] },
      { key: "notes", help: "Optional note for ticketing", example: ["Keep the 3 seats together", ""] },
    ],
  },
};

export const KINDS = Object.keys(IMPORTS) as ImportKind[];
export const MAX_ROWS = 500;
