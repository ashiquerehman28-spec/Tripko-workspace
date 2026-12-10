# Launch checklist

Steps to put the workspace online for the team. Allow about an hour. Steps
marked **(owner)** need the company's own accounts or details.

## 1. Accounts (owner)

| What | Why | Notes |
|---|---|---|
| **Supabase** (supabase.com) | Database, sign-in, files | Sign in with GitHub. Free plan works for trying it; for daily company use the paid plan adds daily backups and doesn't pause. |
| **Vercel** (vercel.com) | Runs the app | Sign in with GitHub. The free Hobby plan is for non-commercial use; a company should use Pro. |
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
2. Create the tables: **SQL Editor → New query**, paste the whole of
   `supabase/setup.sql` (on GitHub: open the file → "Copy raw file" button),
   press **Run**. It ends with `Setup complete: 15 tables`. Run it only once.
   Or, on a computer with this repository,
   ```bash
   npx supabase login
   npx supabase link --project-ref <project ref from the dashboard URL>
   npx supabase db push
   ```

3. **Authentication → Sign In / Providers → Email**: Email on, **Allow new
   users to sign up: off**, minimum password length **8**. (Staff sign in with
   email + password, so no email sender is needed.)
4. **Authentication → URL Configuration → Site URL**: the app address from
   step 4 below (e.g. `https://app.tripko.in`).
5. **Project Settings → API keys**: copy the **Project URL**, the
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

It prints a starting password; sign in and change it (sidebar → Change password).

Or without a computer: in Supabase **Authentication → Users → Add user →
Create new user** with the email and a password, "Auto Confirm User" on; then
in SQL Editor:

```sql
insert into public.profiles (id, username, full_name, email, role)
select id, 'admin', 'Your Name', email, 'admin' from auth.users where email = 'you@tripko.in';
```

Open the app and sign in with that email and password.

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

Give each person their email and starting password (Staff page or the import
result), and the team guide (`docs/TEAM-GUIDE.md`). They change the password
after first signing in. Forgotten password: admin → Staff → Set new password.
