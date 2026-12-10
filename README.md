# BatchDesk

Batch bookings for a travel company: sales registers confirmed admissions,
ticketing books tickets per batch, client relations sends them to customers,
and admin plans the batch calendar.

Design: the "Travel Sales Workspace — Batch Booking UI" canvas.

## Stack

- **Next.js 16** (App Router, `src/`), Tailwind CSS 4
- **Supabase**: Postgres, email OTP sign-in, file storage, realtime
- Hosting: Vercel

Next.js 16 differs from older versions (for example `middleware.ts` is now
`src/proxy.ts`, and `cookies()` is async). Read `node_modules/next/dist/docs/`
before changing framework code.

## Set up

1. Create a Supabase project.
2. In the Supabase SQL editor, run every file in `supabase/migrations/` in
   order (or `supabase db push` with the Supabase CLI).
3. Copy `.env.example` to `.env.local` and fill in the project URL, publishable
   key and secret key (Project Settings → API), and `COMPANY_NAME` (shown on
   PDFs).
4. Create the first admin: `npm run create-admin -- --name "Your Name" --username admin --email you@company.com`,
   or add a user under Authentication → Users, then
   ```sql
   insert into public.profiles (id, username, full_name, email, role)
   values ('<user id>', 'admin', 'Your Name', 'you@company.com', 'admin');
   ```
5. Sign-in settings (Authentication in the Supabase dashboard):
   - **Sign In / Providers → Email**: on. **Allow new users to sign up**: off
     (only admin adds staff, from the Staff page).
   - **Email Templates → Magic Link**: replace the body so it sends the code,
     e.g. the contents of `supabase/templates/sign-in-code.html`
     (it must contain `{{ .Token }}`).
   - Set up your own SMTP (Authentication → Emails) before going live; the
     built-in sender is rate limited.
6. `npm install` and `npm run dev`.

Going live: follow [docs/LAUNCH.md](docs/LAUNCH.md). Staff training:
[docs/TEAM-GUIDE.md](docs/TEAM-GUIDE.md) (Malayalam).

### Local Supabase (optional)

With Docker running: `npx supabase start`. It applies `supabase/migrations`,
uses `supabase/config.jsonc` (code email, no self sign-up) and catches emails in
Mailpit at http://127.0.0.1:54324. `npx supabase status -o env` prints the keys
for `.env.local`.

## Bookings and the traveller form

Sales registers a booking (batch, contact person, AC/Non-AC, travellers,
payment); the database (`create_booking`) checks the seats left in that coach,
takes the price from the batch, records the payment and creates the invoice.
Sales then sends a **form link** (`/t/<token>`) on WhatsApp; everyone in the
booking, the contact person included, fills in their own details and ID photo
on their phone, without signing in (the form asks "Who are you?" so the
contact's row isn't taken by someone else). The token is random, expires the day after the trip ends, and only
opens `form_info` / `form_submit`. ID photos go to the private `id-proofs`
storage bucket; staff open them through 60-second signed links. Answers show
up in the traveller sheet (`/bookings/<code>/sheet`, refreshes every 15 s),
which exports to CSV for Excel or Google Sheets.

PDFs (invoice, itinerary) use Noto Sans from `src/assets/fonts` (SIL Open
Font License) so the ₹ sign prints.

## Tickets

Ticketing's dashboard lists today's work (batches leaving within 14 days with
tickets still to book, and new bookings from sales with their notes) and every
upcoming batch's onward and return tickets to book. On a batch, bookings
without tickets are on top; ticketing ticks the bookings one ticket covers,
enters the PNR and uploads the file (private `tickets` bucket). `add_ticket`
refuses a second ticket of the same leg for a booking and logs an update for
the sales person; the booking page lists its tickets with downloads.

## Client relations

**Today** lists calls due (open issues first, then pre-trip calls for batches
leaving within 10 days, then welcome calls for bookings under 2 days old),
clients with new tickets to send, open issues (status: open, waiting on sales,
waiting on ticketing, resolved) and batches leaving within 30 days.
**Send tickets** shows each batch's clients with a status (waiting for ticket,
ready to send, sent · call due, sent · called) and, per client, the documents,
a ready WhatsApp message, a checklist, call notes and issues. "Send on WhatsApp"
opens `wa.me` and records the send. The message links to
`/t/<token>/ticket/<id>` and `/t/<token>/itinerary`, which open that booking's
own tickets and the itinerary without signing in (5-minute signed links) until
the form link expires, the day after the trip ends. Each send, call and issue
shows up in the sales person's My day.

## Import

Admin → Import reads CSV files (from Excel or Google Sheets) in three steps:
staff, batches, existing admissions. Each has a template. "Check file" reads
Indian dates (DD/MM/YYYY), ₹ amounts with commas, "Non-AC"/"Client relations"
spellings, and checks every row against the database without saving. Import
saves all rows or none (`import_batches`, `import_bookings` in
`0007_import.sql`); imported bookings get an invoice and form link like new ones.

## Admin overview

`/overview` shows the booking journey across batches still to finish
(registered → fully paid → tickets booked → sent to client → pre-trip call),
each team's output per person for today, this week or this month (sales:
bookings and confirmed; ticketing: tickets and travellers covered; client
relations: tickets sent and calls), what each team still owes, progress of
every batch and the latest activity. Admin can open every desk.

When the connection drops, a red bar says "No internet connection"; links and
form buttons are held so nothing typed is lost, and a screen that failed to
load says so and loads again by itself once the connection is back.

The sidebar shows `COMPANY_NAME`. On a phone the menu is one scrollable row
above the screen.

## Sign in

Staff enter their **username and email**; if both match an active staff
account, Supabase emails a **6-digit code**. No passwords. The reply is the
same whether or not the details match, so the form doesn't reveal who is staff.
Each role lands on its own home screen and sees only its own menu
(`src/lib/roles.ts`); `src/proxy.ts` sends signed-out visitors to `/sign-in`, and
each screen checks the role again on the server (`<Screen path=…>`), on top of
row level security in the database.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the app locally |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types, then `tsc` |
| `e2e/setup-local.sh`, then `node e2e/sign-in-and-roles.js`, `node e2e/batches.js`, `node e2e/bookings.js`, `node e2e/sales-follow-up.js`, `node e2e/tickets.js`, `node e2e/client-relations.js`, `node e2e/overview.js`, `node e2e/import.js` | Browser end-to-end checks against local Supabase and `next start -p 3123`, in that order. The setup script empties local data. |
| `npm run test:db` | Apply migrations to a throwaway local Postgres and check every access rule (run as a Postgres superuser, e.g. `su postgres -c "npm run test:db"`) |

## Database

`supabase/migrations/0001_init.sql`:

| Area | Tables |
|---|---|
| Staff | `profiles` (role: admin, sales, ticketing, client_relations) |
| Batches | `packages`, `batches`, `batch_route_stops`, `batch_itinerary_days` |
| Bookings | `bookings`, `travellers`, `form_links`, `payments`, `invoices` |
| Tickets | `tickets`, `ticket_bookings` (one ticket can cover many bookings) |
| Client relations | `client_touchpoints`, `client_issues` |
| Feed | `activity` |
| Views | `booking_overview` (paid, balance, onward/return booked), `booking_status` |

Rules enforced in the database:

- Row level security on every table; staff only, nothing for anonymous users.
- Draft batches are visible to admin only; only admin edits batches.
- A sales person creates and edits only their own bookings; everyone can read them.
- Only ticketing and admin add tickets; only client relations and admin log calls.
- A booking cannot exceed the batch's seats.
- Each booking gets one traveller row per person (row 1 is the contact person);
  the rest fill in through the form link, whose token is random and expires
  the day after the trip ends.

## Build plan

0. Foundation — project, database, access rules ✅
1. Sign in (email OTP), roles, role-based menus ✅
2. Admin: batch calendar, create batch, itinerary PDF ✅
3. Sales: new booking, invoice PDF, group form link, traveller sheet ✅
4. Sales: batches, my admissions, My day (balances) ✅
5. Ticketing: dashboard, batch tickets ✅
6. Client relations: today, send tickets, calls and issues ✅
7. Admin overview, team updates, polish (phone layout, error pages) ✅
8. Import existing bookings, train the team, launch ✅ (import, launch guide, team guide; going live needs the owner's accounts)
