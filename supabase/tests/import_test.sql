-- Phase 8 checks (import). Runs after the other test files.
\set ON_ERROR_STOP 1
\o /dev/null
create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', uid, false); end $$;
create or replace function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin if not cond then raise exception 'FAIL: %', what; end if; raise notice 'ok  %', what; end $$;
create or replace function pg_temp.fails(q text, msg text, what text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm not like '%' || msg || '%' then raise exception 'FAIL: % (got: %)', what, sqlerrm; end if;
    raise notice 'ok  %', what; return;
  end;
  raise exception 'FAIL: % (no error)', what;
end $$;
set role authenticated;

-- Only admin
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.fails($$select public.import_batches('[]')$$, 'Only admin', 'sales cannot import batches');
select pg_temp.fails($$select public.import_bookings('[]')$$, 'Only admin', 'sales cannot import bookings');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
-- A new package needs a code prefix; a bad row saves nothing
select pg_temp.fails($$select public.import_batches('[{"package":"Kashmir","start_date":"2027-05-01","end_date":"2027-05-07","depart_from":"Kochi","route":"Kochi > Srinagar","ac_seats":"20","non_ac_seats":"20","price_ac":"30000"},
  {"package":"Goa","start_date":"2027-05-01","end_date":"2027-05-04","depart_from":"Kochi"}]')$$, 'Row 2: New package "Goa"', 'new package without prefix: row 2 named');
select pg_temp.ok(not exists (select 1 from batches where start_date = '2027-05-01'), 'all or nothing: row 1 was not saved');

reset role; create temp table t_imp (v jsonb); grant all on t_imp to authenticated; set role authenticated;
insert into t_imp select public.import_batches('[{"package":"Kashmir","start_date":"2027-05-01","end_date":"2027-05-07","depart_from":"Kochi","route":"Kochi > Delhi > Srinagar","itinerary":"Arrive | Gulmarg | Return","ac_seats":"20","non_ac_seats":"20","price_ac":"30000","price_non_ac":"25000"},
  {"package":"Goa","code_prefix":"goa","start_date":"2027-05-01","end_date":"2027-05-04","depart_from":"Kochi","route":"Kochi > Goa","non_ac_seats":"3","price_non_ac":"12000"}]');
select pg_temp.ok(jsonb_array_length((select v from t_imp)) = 2 and (select v->>1 from t_imp) = 'GOA-01', 'two batches imported; new package Goa gets GOA-01');
select pg_temp.ok((select count(*) from batch_route_stops s join batches b on b.id = s.batch_id where b.code = (select v->>0 from t_imp)) = 3
  and (select title from batch_itinerary_days d join batches b on b.id = d.batch_id where b.code = (select v->>0 from t_imp) and day_number = 2) = 'Gulmarg', 'route and itinerary days saved');

-- Bookings
select pg_temp.fails($$select public.import_bookings('[{"batch_code":"GOA-01","sales_username":"nobody","contact_name":"A","contact_phone":"1","coach":"non_ac","pax":"1"}]')$$, 'no sales person with username nobody', 'unknown sales username is named');
select pg_temp.fails($$select public.import_bookings('[{"batch_code":"GOA-01","sales_username":"arjun.r","contact_name":"A","contact_phone":"1","coach":"non_ac","pax":"2"},
  {"batch_code":"GOA-01","sales_username":"arjun.r","contact_name":"B","contact_phone":"2","coach":"non_ac","pax":"2"}]')$$, 'Row 2: Only 1 seats left', 'seats still checked: row 2 named');
select pg_temp.ok(not exists (select 1 from bookings b join batches x on x.id = b.batch_id where x.code = 'GOA-01'), 'all or nothing: no Goa booking saved');
select public.import_bookings('[{"batch_code":"goa-01","sales_username":"Fathima.S","contact_name":"Rahim K","contact_phone":"98470 11111","coach":"non_ac","pax":"3","amount_paid":"20000","payment_mode":"upi","booked_on":"2026-11-02"}]');
reset role;
select pg_temp.ok((select o.sales_person_id = '00000000-0000-0000-0000-0000000000a2' and o.total_amount = 36000 and o.paid_amount = 20000 and o.balance_amount = 16000
  and (o.created_at at time zone 'Asia/Kolkata')::date = '2026-11-02' from booking_overview o where contact_name = 'Rahim K'), 'imported booking: sales person, batch price, payment, booked date');
select pg_temp.ok((select count(*) from travellers t join bookings b on b.id = t.booking_id where b.contact_name = 'Rahim K') = 3
  and exists (select 1 from form_links f join bookings b on b.id = f.booking_id where b.contact_name = 'Rahim K')
  and exists (select 1 from invoices i join bookings b on b.id = i.booking_id where b.contact_name = 'Rahim K'), 'traveller slots, form link and invoice created');
\o
\echo ALL_IMPORT_TESTS_PASSED
