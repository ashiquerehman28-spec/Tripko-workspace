-- Phase 6 checks. Runs after the other test files.
\set ON_ERROR_STOP 1
\o /dev/null
grant all on all tables in schema public to authenticated, anon;
create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', uid, false); end $$;
create or replace function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin if not cond then raise exception 'FAIL: %', what; end if; raise notice 'ok  %', what; end $$;
create temp table t_cr (k text primary key, v text);
grant all on t_cr to authenticated, anon;
set role authenticated;

-- A fresh booking in KSH-16 (ends 2027-03-22): its link lasts until 23 Mar
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into t_cr select 'tok', public.create_booking(('{"batch_id":"' || (select id from batches where code='KSH-16') || '","contact_name":"Faisal Ahmed","contact_phone":"9000","coach":"ac","pax":1,"collect":"link"}')::jsonb)->>'token';
reset role;
select pg_temp.ok((select (expires_at at time zone 'Asia/Kolkata')::date from form_links where token = (select v from t_cr where k='tok')) = '2027-03-23', 'link lasts until the day after the trip ends');
insert into t_cr select 'booking', booking_id::text from form_links where token = (select v from t_cr where k='tok');

-- Ticketing adds an onward ticket with a file for it
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
insert into t_cr select 'ticket', public.add_ticket(jsonb_build_object('batch_id',(select id from batches where code='KSH-16'),'leg','onward','pnr','111','file_path','KSH-16/x.pdf',
  'booking_ids', jsonb_build_array((select v from t_cr where k='booking')::uuid)))::text;

-- The customer (anonymous) can resolve their own ticket and itinerary, nothing else
reset role; set role anon; select pg_temp.as_user('');
select pg_temp.ok(public.form_ticket_path((select v from t_cr where k='tok'), (select v from t_cr where k='ticket')::uuid) = 'KSH-16/x.pdf', 'customer link opens their own ticket');
select pg_temp.ok(public.form_ticket_path((select v from t_cr where k='tok'), (select id from tickets where pnr='4609112410')) is null, 'customer link cannot open another booking''s ticket');
select pg_temp.ok(public.form_ticket_path('wrong', (select v from t_cr where k='ticket')::uuid) is null, 'a wrong link opens nothing');
select pg_temp.ok(public.form_batch_code((select v from t_cr where k='tok')) = 'KSH-16', 'customer link finds their itinerary');
reset role;

-- Client relations logs; others can raise and update issues
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into client_touchpoints (booking_id, kind, done_by, notes) values ((select v from t_cr where k='booking')::uuid, 'tickets_sent', '00000000-0000-0000-0000-0000000000c1', null);
insert into client_issues (booking_id, description, raised_by) values ((select v from t_cr where k='booking')::uuid, 'Wants a window seat', '00000000-0000-0000-0000-0000000000c1');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
update client_issues set status = 'resolved', resolved_at = now() where description = 'Wants a window seat';
select pg_temp.ok((select status from client_issues where description = 'Wants a window seat') = 'resolved', 'sales can resolve an issue client relations raised');
reset role;
\o
\echo ALL_CR_TESTS_PASSED
