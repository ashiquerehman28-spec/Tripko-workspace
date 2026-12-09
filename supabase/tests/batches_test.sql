-- Phase 2 checks. Runs after rls_test.sql (reuses its users, package and batches).
\set ON_ERROR_STOP 1
\o /dev/null
grant all on all tables in schema public to authenticated, anon;
create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', uid, false); end $$;
create or replace function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin if not cond then raise exception 'FAIL: %', what; end if; raise notice 'ok  %', what; end $$;
set role authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok(public.next_batch_code('10000000-0000-0000-0000-000000000001') = 'KSH-16', 'next code after KSH-07 and KSH-15 is KSH-16');

select pg_temp.ok(public.save_batch('{"package_id":"10000000-0000-0000-0000-000000000001","start_date":"2027-03-15","end_date":"2027-03-22",
  "departure_time":"19:15","depart_from":"Kochi","ac_seats":25,"non_ac_seats":20,"status":"open",
  "stops":["Kochi","Delhi","Srinagar","Kochi"],"days":[{"title":"Board train"},{"title":"Delhi","stay":"train"}]}'::jsonb) = 'KSH-16', 'admin creates a batch with route and itinerary');
select pg_temp.ok((select count(*) from batch_route_stops s join batches b on b.id = s.batch_id where b.code = 'KSH-16') = 4, '4 route stops saved in order');
select pg_temp.ok((select title from batch_itinerary_days d join batches b on b.id = d.batch_id where b.code = 'KSH-16' and day_number = 2) = 'Delhi', 'day 2 saved');

-- Edit: replace route, shrink seats but not below booked
select pg_temp.ok(public.save_batch(('{"id":"' || (select id from batches where code='KSH-16') || '","start_date":"2027-03-15","end_date":"2027-03-22","depart_from":"Kochi","ac_seats":10,"non_ac_seats":5,"status":"open","stops":["Kochi","Srinagar"],"days":[{"title":"Only day"}]}')::jsonb) = 'KSH-16', 'admin edits the batch');
select pg_temp.ok((select count(*) from batch_route_stops s join batches b on b.id = s.batch_id where b.code = 'KSH-16') = 2, 'route replaced');
do $$ begin
  perform public.save_batch('{"id":"20000000-0000-0000-0000-000000000001","start_date":"2026-12-18","end_date":"2026-12-25","depart_from":"Kochi","ac_seats":1,"non_ac_seats":0,"status":"open","stops":["A","B"],"days":[{"title":"x"}]}'::jsonb);
  raise exception 'FAIL: seats below booked';
exception when sqlstate 'P0001' then raise notice 'ok  seats cannot drop below booked (%)', sqlerrm; end $$;
select pg_temp.ok((select booked from batch_seats where batch_id = '20000000-0000-0000-0000-000000000001') = 3, 'batch_seats counts booked travellers');

-- Sales cannot save batches
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
do $$ begin
  perform public.save_batch('{"package_id":"10000000-0000-0000-0000-000000000001","start_date":"2027-04-01","end_date":"2027-04-05","depart_from":"Kochi","ac_seats":1,"non_ac_seats":1,"status":"open","stops":["A","B"],"days":[{"title":"x"}]}'::jsonb);
  raise exception 'FAIL: sales saved a batch';
exception when insufficient_privilege then raise notice 'ok  sales cannot create batches'; end $$;
select pg_temp.ok((select count(*) from batch_route_stops s join batches b on b.id = s.batch_id where b.code = 'KSH-16') = 2, 'sales can read the published batch route');
reset role;
\o
\echo ALL_BATCH_TESTS_PASSED
