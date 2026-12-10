# Launch checklist

Steps to put the workspace online for the team. Allow about two hours. Steps
marked **(owner)** need the company's own accounts or details.

## 1. Accounts (owner)

| What | Why | Notes |
|---|---|---|
| **Supabase** (supabase.com) | Database, sign-in, files | Sign in with GitHub. Free plan works for trying it; for daily company use the paid plan adds daily backups and doesn't pause. |
| **Vercel** (vercel.com) | Runs the app | Sign in with GitHub. The free Hobby plan is for non-commercial use; a company should use Pro. |
| **Email sender (SMTP)** | Sends the 6-digit sign-in codes | Supabase's built-in sender only allows a few emails an hour. Use Brevo, Resend or Zoho Mail; with Google Workspace, Gmail SMTP with an app password works too. |
| **Domain** (optional) | e.g. `app.tripko.in` | Customers see this in form and ticket links. |

Check current prices on each site before choosing a plan.

## 2. Company details (owner)

These go on invoices and itinerary PDFs:

- Company name as on the invoice
- Address and phone
- GSTIN (if registered) and the GST % included in prices (e.g. 5)

## 3. Supabase project

1. **New project** → name `tripko`, region **Mumbai (ap-south-1)**. Save the
   database password somewhere safe.
2. Create the tables: on a computer with this repository,
   ```bash
   npx supabase login
   npx supabase link --project-ref <project ref from the dashboard URL>
   npx supabase db push
   ```
   (Or open **SQL Editor** and run each file in `supabase/migrations/` in order,
   0001 to 0007.)
3. **Authentication → Sign In / Providers → Email**: Email on, **Allow new
   users to sign up: off**, Email OTP length **6**, expiry **600** seconds
   (10 minutes).
4. **Authentication → Email Templates → Magic Link**: subject
   `Your sign-in code`, body: paste `supabase/templates/sign-in-code.html` (it
   must contain `{{ .Token }}`).
5. **Authentication → Emails → SMTP settings**: enter the email sender's host,
   port, username and password; sender name `Tripko`.
6. **Authentication → URL Configuration → Site URL**: the app address from
   step 4 below (e.g. `https://app.tripko.in`).
7. **Project Settings → API keys**: copy the **Project URL**, the
   **publishable** key and a **secret** key for the next step. The secret key
   goes only into Vercel's settings, never into chat, email or code.

## 4. Vercel

1. **Add New → Project** → import the GitHub repository `Tripko-workspace`.
2. **Environment Variables** (all environments):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable key |
   | `SUPABASE_SECRET_KEY` | secret key |
   | `COMPANY_NAME` | `Tripko` |
   | `COMPANY_ADDRESS`, `COMPANY_PHONE`, `COMPANY_GSTIN` | from step 2 |
   | `GST_RATE` | e.g. `5`, or empty |
   | `SITE_URL` | e.g. `https://app.tripko.in` |

3. **Deploy**. Then **Settings → Functions → Region**: Mumbai (`bom1`), and
   redeploy, so the app sits next to the database.
4. Optional: **Settings → Domains** → add `app.tripko.in` and follow the DNS
   steps. Update `SITE_URL` and Supabase's Site URL to match.

## 5. First admin

With the live keys in `.env.local` on a computer with this repository:

```bash
npm install
npm run create-admin -- --name "Your Name" --username admin --email you@tripko.in
```

(Or in Supabase: **Authentication → Users → Add user** with the email, then in
SQL Editor:
`insert into public.profiles (id, username, full_name, email, role) values ('<user id>', 'admin', 'Your Name', 'you@tripko.in', 'admin');`)

Open the app, sign in with that username and email, and check the code email
arrives within a minute.

## 6. Bring in existing data

Admin → **Import**, in this order: 1. Staff → 2. Batches → 3. Existing
admissions. Download each template, fill it in Excel or Google Sheets, save as
CSV and upload. Nothing is saved until every row is right.

## 7. Test run before the team starts

Do this once with a test batch (status draft, so sales can't see it, then
open):

- [ ] Sales: register a booking, download the invoice, open the form link on a
      phone and fill it in
- [ ] Ticketing: add an onward ticket with a PDF
- [ ] Client relations: send on WhatsApp, open the customer's ticket link on a
      phone, log a call
- [ ] Admin: the booking moves along the Overview journey
- [ ] Turn off Wi-Fi on a phone: the red "No internet connection" bar shows

Then cancel the test booking and set the test batch to cancelled.

## 8. Team

Give each person their username, and the team guide (`docs/TEAM-GUIDE.md`).
They sign in with username + email; the code arrives by email.
