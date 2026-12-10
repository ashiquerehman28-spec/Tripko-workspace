-- Run after supabase_stub.sql + migrations. Fails loudly (ON_ERROR_STOP) if a rule is wrong.
\set ON_ERROR_STOP 1
\o /dev/null
grant usage on schema public to authenticated, anon;
grant all on all tables in schema public to authenticated, anon;
grant all on all sequences in schema public to authenticated, anon;

insert into auth.users values
 ('00000000-0000-0000-0000-00000000000a','admin@x.in'),
 ('00000000-0000-0000-0000-0000000000a1','arjun@x.in'),
 ('00000000-0000-0000-0000-0000000000a2','fathima@x.in'),
 ('00000000-0000-0000-0000-0000000000b1','meera@x.in'),
 ('00000000-0000-0000-0000-0000000000c1','ashna@x.in');
insert into public.profiles (id, username, full_name, email, role) values
 ('00000000-0000-0000-0000-00000000000a','admin','Admin','admin@x.in','admin'),
 ('00000000-0000-0000-0000-0000000000a1','arjun.r','Arjun R.','arjun@x.in','sales'),
 ('00000000-0000-0000-0000-0000000000a2','fathima.s','Fathima S.','fathima@x.in','sales'),
 ('00000000-0000-0000-0000-0000000000b1','meera.j','Meera J.','meera@x.in','ticketing'),
 ('00000000-0000-0000-0000-0000000000c1','ashna.v','Ashna V.','ashna@x.in','client_relations');
insert into public.packages (id, name, code_prefix) values ('10000000-0000-0000-0000-000000000001','Kashmir','KSH');
insert into public.batches (id, package_id, code, start_date, end_date, depart_from, ac_seats, non_ac_seats, price_ac, price_non_ac, status) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','KSH-07','2026-12-18','2026-12-25','Kochi',3,2,1000,800,'open'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','KSH-15','2027-02-14','2027-02-21','Kochi',25,20,1000,800,'draft');

create function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', uid, false); end $$;
create function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin if not cond then raise exception 'FAIL: %', what; end if; raise notice 'ok  %', what; end $$;

set role authenticated;

-- Sales: sees open batch only
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok((select count(*) from batches) = 1, 'sales sees only the published batch, not the draft');

-- Sales registers own booking; 3 traveller rows appear, contact first
insert into bookings (id, batch_id, sales_person_id, contact_name, contact_phone, coach, pax, price_per_head)
values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','Meenakshi P.','9895000000','ac',3,1000);
select pg_temp.ok((select count(*) from travellers where booking_id='30000000-0000-0000-0000-000000000001') = 3, 'booking of 3 creates 3 traveller rows');
select pg_temp.ok((select count(*) from travellers where booking_id='30000000-0000-0000-0000-000000000001' and submitted_at is null) = 3, 'all 3 rows (contact too) wait for the form');

-- Sales cannot book under another sales person
do $$ begin
  insert into bookings (batch_id, sales_person_id, contact_name, contact_phone, coach, pax, price_per_head)
  values ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a2','X','1','ac',1,1000);
  raise exception 'FAIL: sales booked for someone else';
exception when insufficient_privilege then raise notice 'ok  sales cannot book under another sales person'; end $$;

-- Seat limit: 5 seats, 3 used → booking 3 more must fail
do $$ begin
  insert into bookings (batch_id, sales_person_id, contact_name, contact_phone, coach, pax, price_per_head)
  values ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','Y','2','ac',3,1000);
  raise exception 'FAIL: overbooked';
exception when sqlstate 'P0001' then raise notice 'ok  batch cannot be overbooked (%)', sqlerrm; end $$;

-- Advance payment
insert into payments (booking_id, amount, mode, recorded_by) values ('30000000-0000-0000-0000-000000000001', 1000, 'upi', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok((select balance_amount from booking_overview where id='30000000-0000-0000-0000-000000000001') = 2000, 'balance after advance is 2000');
select pg_temp.ok((select status from booking_status where booking_id='30000000-0000-0000-0000-000000000001') = 'advance_paid', 'status advance_paid');

-- Sales cannot add tickets
do $$ begin
  insert into tickets (batch_id, leg, mode, pnr, uploaded_by) values ('20000000-0000-0000-0000-000000000001','onward','train','1','00000000-0000-0000-0000-0000000000a1');
  raise exception 'FAIL: sales added a ticket';
exception when insufficient_privilege then raise notice 'ok  sales cannot add tickets'; end $$;

-- Another sales person cannot edit Arjun's booking
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
update bookings set contact_name = 'hacked' where id='30000000-0000-0000-0000-000000000001';
select pg_temp.ok((select contact_name from bookings where id='30000000-0000-0000-0000-000000000001') = 'Meenakshi P.', 'other sales cannot edit the booking (but can read it)');

-- Ticketing: one ticket covering the booking
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
insert into tickets (id, batch_id, leg, mode, pnr, uploaded_by) values ('40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','onward','train','4521887109','00000000-0000-0000-0000-0000000000b1');
insert into ticket_bookings values ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001');
select pg_temp.ok((select onward_booked and not return_booked from booking_overview where id='30000000-0000-0000-0000-000000000001'), 'onward booked, return not yet');
do $$ begin
  insert into bookings (batch_id, sales_person_id, contact_name, contact_phone, coach, pax, price_per_head)
  values ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000b1','Z','3','ac',1,1000);
  raise exception 'FAIL: ticketing created a booking';
exception when insufficient_privilege then raise notice 'ok  ticketing cannot create bookings'; end $$;

-- Balance paid → confirmed
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into payments (booking_id, amount, mode, recorded_by) values ('30000000-0000-0000-0000-000000000001', 2000, 'cash', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok((select status from booking_status where booking_id='30000000-0000-0000-0000-000000000001') = 'confirmed', 'paid in full + onward ticket = confirmed');

-- Client relations logs a touchpoint; sales cannot
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into client_touchpoints (booking_id, kind, done_by) values ('30000000-0000-0000-0000-000000000001','tickets_sent','00000000-0000-0000-0000-0000000000c1');
select pg_temp.ok(true, 'client relations logs tickets sent');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
do $$ begin
  insert into client_touchpoints (booking_id, kind, done_by) values ('30000000-0000-0000-0000-000000000001','pre_trip_call','00000000-0000-0000-0000-0000000000a1');
  raise exception 'FAIL: sales logged a CR touchpoint';
exception when insufficient_privilege then raise notice 'ok  sales cannot log client-relations calls'; end $$;

-- Admin sees the draft batch
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select count(*) from batches) = 2, 'admin sees drafts too');

-- Not signed in: nothing
reset role; set role anon;
select pg_temp.as_user('');
select pg_temp.ok((select count(*) from bookings) = 0 and (select count(*) from travellers) = 0, 'anonymous sees no bookings or traveller data');
reset role;
\o
\echo ALL_RLS_TESTS_PASSED
