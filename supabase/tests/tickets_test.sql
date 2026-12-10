-- Phase 5 checks. Runs after the other test files.
\set ON_ERROR_STOP 1
\o /dev/null
grant all on all tables in schema public to authenticated, anon;
create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', uid, false); end $$;
create or replace function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin if not cond then raise exception 'FAIL: %', what; end if; raise notice 'ok  %', what; end $$;
set role authenticated;

-- Ticketing: one return ticket for two bookings in KSH-07
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select pg_temp.ok(public.add_ticket(jsonb_build_object('batch_id','20000000-0000-0000-0000-000000000001','leg','return','mode','train','pnr','4609112410',
  'booking_ids', (select jsonb_agg(id) from bookings where batch_id='20000000-0000-0000-0000-000000000001'))) is not null, 'ticketing adds one return ticket for all bookings in the batch');
select pg_temp.ok((select bool_and(return_booked) from booking_overview where batch_id='20000000-0000-0000-0000-000000000001'), 'every booking in KSH-07 now has its return ticket');
select pg_temp.ok((select count(*) from activity where kind='ticket_return') = (select count(*) from bookings where batch_id='20000000-0000-0000-0000-000000000001'), 'one update per booking for the sales feed');

do $$ begin
  perform public.add_ticket('{"batch_id":"20000000-0000-0000-0000-000000000001","leg":"return","pnr":"X","booking_ids":["30000000-0000-0000-0000-000000000001"]}');
  raise exception 'FAIL: second return ticket';
exception when sqlstate 'P0001' then raise notice 'ok  a second return ticket for the same booking is refused (%)', sqlerrm; end $$;

do $$ begin
  perform public.add_ticket(('{"batch_id":"' || (select id from batches where code='KSH-16') || '","leg":"onward","pnr":"Y","booking_ids":["30000000-0000-0000-0000-000000000001"]}')::jsonb);
  raise exception 'FAIL: ticket across batches';
exception when sqlstate 'P0001' then raise notice 'ok  a ticket can''t cover a booking from another batch'; end $$;

do $$ begin
  perform public.add_ticket('{"batch_id":"20000000-0000-0000-0000-000000000001","leg":"onward","pnr":"","booking_ids":[]}');
  raise exception 'FAIL: empty ticket';
exception when sqlstate 'P0001' then raise notice 'ok  PNR and bookings are required'; end $$;

-- Sales cannot add tickets
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
do $$ begin
  perform public.add_ticket('{"batch_id":"20000000-0000-0000-0000-000000000001","leg":"onward","pnr":"Z","booking_ids":["30000000-0000-0000-0000-000000000001"]}');
  raise exception 'FAIL: sales added ticket';
exception when insufficient_privilege then raise notice 'ok  sales cannot add tickets (function)'; end $$;
reset role;
\o
\echo ALL_TICKET_TESTS_PASSED
