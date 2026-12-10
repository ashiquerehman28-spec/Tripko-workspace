#!/usr/bin/env bash
# Prepares local Supabase for the e2e scripts: empties app data and creates the
# test admin (username "admin", email admin@batchdesk.test, password
# test-pass-2026). Local only.
set -euo pipefail
cd "$(dirname "$0")/.."
eval "$(npx supabase status -o env 2>/dev/null | grep -E '^(API_URL|SECRET_KEY|DB_URL)=')"
psql "$DB_URL" -q -c "truncate public.activity, public.client_issues, public.client_touchpoints, public.ticket_bookings, public.tickets, public.invoices, public.payments, public.form_links, public.travellers, public.bookings, public.batch_itinerary_days, public.batch_route_stops, public.batches, public.packages, public.profiles cascade; delete from auth.users;"
ID=$(curl -s -X POST "$API_URL/auth/v1/admin/users" -H "apikey: $SECRET_KEY" -H "Authorization: Bearer $SECRET_KEY" -H "Content-Type: application/json" \
  -d '{"email":"admin@batchdesk.test","password":"test-pass-2026","email_confirm":true}' | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])")
psql "$DB_URL" -q -c "insert into public.profiles (id, username, full_name, email, role) values ('$ID','admin','Test Admin','admin@batchdesk.test','admin')"
echo "local data reset; admin created"
