-- Phase 2: batch calendar helpers.

-- Seats booked per batch (cancelled bookings don't count).
create view public.batch_seats with (security_invoker = true) as
select
  b.id as batch_id,
  coalesce(sum(k.pax) filter (where k.cancelled_at is null), 0)::int as booked,
  coalesce(sum(k.pax) filter (where k.cancelled_at is null and k.coach = 'ac'), 0)::int as booked_ac,
  coalesce(sum(k.pax) filter (where k.cancelled_at is null and k.coach = 'non_ac'), 0)::int as booked_non_ac
from public.batches b
left join public.bookings k on k.batch_id = b.id
group by b.id;

-- Next free code for a package: KSH-01, KSH-02, … (highest number + 1).
create or replace function public.next_batch_code(p_package uuid)
returns text language sql stable set search_path = public as $$
  select pk.code_prefix || '-' || lpad((coalesce(max(nullif(regexp_replace(b.code, '^.*-', ''), '')::int), 0) + 1)::text, 2, '0')
  from public.packages pk
  left join public.batches b on b.package_id = pk.id and b.code ~ ('^' || pk.code_prefix || '-[0-9]+$')
  where pk.id = p_package
  group by pk.code_prefix
$$;

-- Create or update a batch with its route and day-by-day itinerary in one
-- transaction. Runs as the caller, so row level security applies (admin only).
-- p: { id?, package_id, start_date, end_date, departure_time?, depart_from,
--      transport?, ac_seats, non_ac_seats, price_ac?, price_non_ac?, status,
--      stops: [text], days: [{title, description?, stay?}] }
create or replace function public.save_batch(p jsonb)
returns text language plpgsql security invoker set search_path = public as $$
declare
  v_id   uuid := nullif(p->>'id', '')::uuid;
  v_code text;
  v_seats_needed int;
begin
  if not public.has_role('admin') then
    raise exception 'Only admin can change batches' using errcode = '42501';
  end if;
  if jsonb_array_length(coalesce(p->'stops', '[]')) < 2 then
    raise exception 'Add at least two route stops' using errcode = 'P0001';
  end if;
  if jsonb_array_length(coalesce(p->'days', '[]')) < 1 then
    raise exception 'Add at least one itinerary day' using errcode = 'P0001';
  end if;

  if v_id is null then
    v_code := public.next_batch_code((p->>'package_id')::uuid);
    insert into public.batches (package_id, code, start_date, end_date, departure_time, depart_from, transport,
                                ac_seats, non_ac_seats, price_ac, price_non_ac, status, created_by)
    values ((p->>'package_id')::uuid, v_code, (p->>'start_date')::date, (p->>'end_date')::date,
            nullif(p->>'departure_time', '')::time, p->>'depart_from', nullif(p->>'transport', ''),
            (p->>'ac_seats')::int, (p->>'non_ac_seats')::int,
            nullif(p->>'price_ac', '')::numeric, nullif(p->>'price_non_ac', '')::numeric,
            (p->>'status')::public.batch_status, auth.uid())
    returning id into v_id;
  else
    -- Seats can't drop below what is already booked.
    select booked into v_seats_needed from public.batch_seats where batch_id = v_id;
    if (p->>'ac_seats')::int + (p->>'non_ac_seats')::int < coalesce(v_seats_needed, 0) then
      raise exception '% seats are already booked in this batch', v_seats_needed using errcode = 'P0001';
    end if;
    update public.batches set
      start_date = (p->>'start_date')::date, end_date = (p->>'end_date')::date,
      departure_time = nullif(p->>'departure_time', '')::time, depart_from = p->>'depart_from',
      transport = nullif(p->>'transport', ''),
      ac_seats = (p->>'ac_seats')::int, non_ac_seats = (p->>'non_ac_seats')::int,
      price_ac = nullif(p->>'price_ac', '')::numeric, price_non_ac = nullif(p->>'price_non_ac', '')::numeric,
      status = (p->>'status')::public.batch_status
    where id = v_id
    returning code into v_code;
    if v_code is null then raise exception 'Batch not found' using errcode = 'P0002'; end if;
    delete from public.batch_route_stops where batch_id = v_id;
    delete from public.batch_itinerary_days where batch_id = v_id;
  end if;

  insert into public.batch_route_stops (batch_id, position, place)
  select v_id, s.ord, trim(s.place)
  from jsonb_array_elements_text(p->'stops') with ordinality as s(place, ord);

  insert into public.batch_itinerary_days (batch_id, day_number, title, description, stay)
  select v_id, d.ord, trim(d.val->>'title'), nullif(trim(d.val->>'description'), ''), nullif(trim(d.val->>'stay'), '')
  from jsonb_array_elements(p->'days') with ordinality as d(val, ord);

  return v_code;
end $$;
