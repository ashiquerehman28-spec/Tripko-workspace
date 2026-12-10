-- Phase 3 checks. Runs after rls_test.sql and batches_test.sql.
\set ON_ERROR_STOP 1
\o /dev/null
grant all on all tables in schema public to authenticated, anon;
create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', uid, false); end $$;
create or replace function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin if not cond then raise exception 'FAIL: %', what; end if; raise notice 'ok  %', what; end $$;
create temp table t_tok (name text primary key, token text);
grant all on t_tok to authenticated, anon;
set role authenticated;

-- KSH-07 has 3 AC (all booked in rls_test) and 2 Non-AC seats.
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
do $$ begin
  perform public.create_booking('{"batch_id":"20000000-0000-0000-0000-000000000001","contact_name":"X","contact_phone":"1","coach":"ac","pax":1,"collect":"link"}');
  raise exception 'FAIL: booked a full coach';
exception when sqlstate 'P0001' then raise notice 'ok  AC full is refused (%)', sqlerrm; end $$;

-- Typed: 2 Non-AC travellers; sales types person 2, the contact still gets the link
select pg_temp.ok((public.create_booking('{"batch_id":"20000000-0000-0000-0000-000000000001","contact_name":"Divya Nair","contact_phone":"9446","coach":"non_ac","pax":2,"collect":"typed","travellers":[{"full_name":"Latha Nair","mobile":"9447"}],"amount_received":"600","payment_mode":"upi","balance_due_date":"2026-12-15"}')->>'token') is not null,
  'typed booking still gets a link for the contact');
select pg_temp.ok((select count(*) from travellers t join bookings k on k.id = t.booking_id where k.contact_name = 'Divya Nair' and t.submitted_at is not null) = 1, 'person 2 saved by sales; the contact waits for the form');
select pg_temp.ok((select balance_amount from booking_overview where contact_name = 'Divya Nair') = 1000, 'price from batch: 2 × 800 − 600 = 1000 balance');
select pg_temp.ok((select count(*) from invoices i join bookings k on k.id = i.booking_id where k.contact_name = 'Divya Nair') = 1, 'invoice created');

-- Now Non-AC is full too
do $$ begin
  perform public.create_booking('{"batch_id":"20000000-0000-0000-0000-000000000001","contact_name":"Y","contact_phone":"2","coach":"non_ac","pax":1,"collect":"link"}');
  raise exception 'FAIL: overbooked non-ac';
exception when sqlstate 'P0001' then raise notice 'ok  Non-AC full is refused'; end $$;

-- Link: group of 3 in KSH-16 (10 AC seats, price not set → refused first)
do $$ begin
  perform public.create_booking(('{"batch_id":"' || (select id from batches where code='KSH-16') || '","contact_name":"Meenakshi P.","contact_phone":"9895","coach":"ac","pax":3,"collect":"link"}')::jsonb);
  raise exception 'FAIL: booked without price';
exception when sqlstate 'P0001' then raise notice 'ok  no price set → refused (%)', sqlerrm; end $$;
reset role;
update batches set price_ac = 1000 where code = 'KSH-16';
set role authenticated;
insert into t_tok select 'g', public.create_booking(('{"batch_id":"' || (select id from batches where code='KSH-16') || '","contact_name":"Meenakshi P.","contact_phone":"9895","coach":"ac","pax":3,"collect":"link"}')::jsonb)->>'token';
select pg_temp.ok((select length(token) >= 20 from t_tok where name = 'g'), 'group booking gets a long random link token');

-- Another sales person cannot record a payment on Arjun's booking
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
do $$ begin
  insert into payments (booking_id, amount, mode, recorded_by) values ('30000000-0000-0000-0000-000000000001', 1, 'cash', '00000000-0000-0000-0000-0000000000a2');
  raise exception 'FAIL: other sales recorded a payment';
exception when insufficient_privilege then raise notice 'ok  another sales person cannot record payments on my booking'; end $$;

-- Ticketing cannot register bookings
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
do $$ begin
  perform public.create_booking('{"batch_id":"20000000-0000-0000-0000-000000000001","contact_name":"Z","contact_phone":"3","coach":"non_ac","pax":1,"collect":"link"}');
  raise exception 'FAIL: ticketing booked';
exception when insufficient_privilege then raise notice 'ok  ticketing cannot register bookings'; end $$;

-- The customer, not signed in
reset role; set role anon; select pg_temp.as_user('');
select pg_temp.ok((public.form_info((select token from t_tok where name='g'))->>'filled')::int = 0 and not (public.form_info((select token from t_tok where name='g'))->>'contact_filled')::boolean, 'form shows 0 of 3 filled, contact not yet');
select pg_temp.ok(public.form_info('not-a-real-token') is null, 'a wrong token shows nothing');
select pg_temp.ok((public.form_submit((select token from t_tok where name='g'), '{"full_name":"Ravi P.","gender":"male","food":"non_veg","id_type":"Aadhaar","id_number":"1907"}')->>'filled')::int = 1, 'a group member fills in: 1 of 3');
select pg_temp.ok((public.form_submit((select token from t_tok where name='g'), '{"full_name":"Anu Ravi","date_of_birth":"2015-06-21"}')->>'filled')::int = 2, 'second member: 2 of 3');
do $$ begin
  perform public.form_submit((select token from t_tok where name='g'), '{"full_name":"Someone Else"}');
  raise exception 'FAIL: took the contact row';
exception when sqlstate 'P0001' then raise notice 'ok  a non-contact cannot take the contact''s row (%)', sqlerrm; end $$;
select pg_temp.ok((public.form_submit((select token from t_tok where name='g'), '{"full_name":"Meenakshi Prakash","as_contact":true,"id_number":"4821"}')->>'filled')::int = 3, 'the contact fills in their own details: 3 of 3');
do $$ begin
  perform public.form_submit((select token from t_tok where name='g'), '{"full_name":"Extra Person"}');
  raise exception 'FAIL: overfilled';
exception when sqlstate 'P0001' then raise notice 'ok  a 4th person is refused (%)', sqlerrm; end $$;
do $$ begin
  perform 1 from travellers;
  if found then raise exception 'FAIL: anon read travellers'; end if;
  raise notice 'ok  the customer still cannot read the travellers table';
end $$;

-- Expired link
reset role;
update form_links set expires_at = now() - interval '1 minute' where token = (select token from t_tok where name='g');
set role anon;
select pg_temp.ok(public.form_info((select token from t_tok where name='g')) is null, 'expired link shows nothing');
reset role;
select pg_temp.ok((select filled_via from travellers t join form_links f on f.booking_id = t.booking_id where f.token = (select token from t_tok where name='g') and t.position = 2) = 'form', 'sheet records the row came from the form');
select pg_temp.ok((select full_name || '|' || mobile || '|' || id_number from travellers t join form_links f on f.booking_id = t.booking_id where f.token = (select token from t_tok where name='g') and t.is_contact) = 'Meenakshi Prakash|9895|4821', 'contact row: their ID added, phone from sales kept');
\o
\echo ALL_BOOKING_TESTS_PASSED
