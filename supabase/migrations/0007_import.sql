-- Import from spreadsheets (admin only). Each call is one transaction: if any
-- row fails, nothing is saved and the error names the row.

-- Rows: package, code_prefix (only for a new package), code (optional),
-- start_date, end_date, departure_time, depart_from, transport, route
-- (places separated by ">"), itinerary (day titles separated by "|"),
-- ac_seats, non_ac_seats, price_ac, price_non_ac, status.
create or replace function public.import_batches(p jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  r jsonb; i int := 0; v_pkg uuid; v_id uuid; v_code text; codes jsonb := '[]';
begin
  if not public.has_role('admin') then
    raise exception 'Only admin can import' using errcode = '42501';
  end if;
  for r in select * from jsonb_array_elements(p) loop
    i := i + 1;
    begin
      select id into v_pkg from public.packages where lower(name) = lower(trim(r->>'package'));
      if v_pkg is null then
        if coalesce(r->>'code_prefix', '') = '' then
          raise exception 'New package "%": add a code_prefix such as KSH', trim(r->>'package');
        end if;
        insert into public.packages (name, code_prefix) values (trim(r->>'package'), upper(trim(r->>'code_prefix')))
        returning id into v_pkg;
      end if;
      v_code := coalesce(nullif(upper(trim(r->>'code')), ''), public.next_batch_code(v_pkg));
      insert into public.batches (package_id, code, start_date, end_date, departure_time, depart_from, transport,
                                  ac_seats, non_ac_seats, price_ac, price_non_ac, status, created_by)
      values (v_pkg, v_code, (r->>'start_date')::date, (r->>'end_date')::date, nullif(r->>'departure_time', '')::time,
              trim(r->>'depart_from'), nullif(trim(r->>'transport'), ''),
              coalesce(nullif(r->>'ac_seats', '')::int, 0), coalesce(nullif(r->>'non_ac_seats', '')::int, 0),
              nullif(r->>'price_ac', '')::numeric, nullif(r->>'price_non_ac', '')::numeric,
              coalesce(nullif(r->>'status', ''), 'open')::public.batch_status, auth.uid())
      returning id into v_id;
      insert into public.batch_route_stops (batch_id, position, place)
      select v_id, s.ord, trim(s.place)
      from unnest(string_to_array(coalesce(r->>'route', ''), '>')) with ordinality as s(place, ord)
      where trim(s.place) <> '';
      insert into public.batch_itinerary_days (batch_id, day_number, title)
      select v_id, d.ord, trim(d.title)
      from unnest(string_to_array(coalesce(r->>'itinerary', ''), '|')) with ordinality as d(title, ord)
      where trim(d.title) <> '';
      codes := codes || to_jsonb(v_code);
    exception when others then
      raise exception 'Row %: %', i, case when sqlstate = '23505' then 'batch code ' || v_code || ' already exists' else sqlerrm end
        using errcode = 'P0001';
    end;
  end loop;
  return codes;
end $$;

-- Admissions taken before the app. Rows: batch_code, sales_username,
-- contact_name, contact_phone, boarding_point, coach (ac / non_ac), pax,
-- price_per_head (optional: the batch price), amount_paid, payment_mode,
-- booked_on (date), notes.
create or replace function public.import_bookings(p jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  r jsonb; i int := 0; v_batch public.batches%rowtype; v_sales uuid; v_coach public.coach_type;
  v_price numeric; v_id uuid; v_code text; v_paid numeric; v_at timestamptz; codes jsonb := '[]';
begin
  if not public.has_role('admin') then
    raise exception 'Only admin can import' using errcode = '42501';
  end if;
  for r in select * from jsonb_array_elements(p) loop
    i := i + 1;
    begin
      select * into v_batch from public.batches where code = upper(trim(r->>'batch_code'));
      if not found then raise exception 'batch % not found', upper(trim(r->>'batch_code')); end if;
      if v_batch.status = 'cancelled' then raise exception 'batch % is cancelled', v_batch.code; end if;
      select id into v_sales from public.profiles
        where username = lower(trim(r->>'sales_username')) and role in ('sales', 'admin');
      if v_sales is null then raise exception 'no sales person with username %', lower(trim(r->>'sales_username')); end if;
      v_coach := (r->>'coach')::public.coach_type;
      v_price := coalesce(nullif(r->>'price_per_head', '')::numeric,
                          case when v_coach = 'ac' then v_batch.price_ac else v_batch.price_non_ac end);
      if v_price is null then raise exception 'no price: fill price_per_head or set the batch price'; end if;
      v_paid := coalesce(nullif(r->>'amount_paid', '')::numeric, 0);
      if v_paid > v_price * (r->>'pax')::int then raise exception 'amount paid is more than the total'; end if;
      v_at := coalesce(nullif(r->>'booked_on', '')::date::timestamp at time zone 'Asia/Kolkata', now());

      insert into public.bookings (batch_id, sales_person_id, contact_name, contact_phone, boarding_point, coach, pax,
                                   price_per_head, notes_for_ticketing, created_at)
      values (v_batch.id, v_sales, trim(r->>'contact_name'), trim(r->>'contact_phone'),
              coalesce(nullif(trim(r->>'boarding_point'), ''), v_batch.depart_from), v_coach, (r->>'pax')::int,
              v_price, nullif(trim(r->>'notes'), ''), v_at)
      returning id, code into v_id, v_code;
      if v_paid > 0 then
        insert into public.payments (booking_id, amount, mode, recorded_by, received_at, note)
        values (v_id, v_paid, coalesce(nullif(r->>'payment_mode', ''), 'other')::public.payment_mode, auth.uid(), v_at, 'Imported');
      end if;
      insert into public.invoices (booking_id) values (v_id);
      if (r->>'pax')::int > 1 then
        insert into public.form_links (booking_id, expires_at, created_by) values (v_id, now(), v_sales);
      end if;
      insert into public.activity (batch_id, booking_id, actor_id, kind, message)
      values (v_batch.id, v_id, auth.uid(), 'booking_imported',
              format('Imported %s (%s pax) in %s', trim(r->>'contact_name'), (r->>'pax')::int, v_batch.code));
      codes := codes || to_jsonb(v_code);
    exception when others then
      raise exception 'Row %: %', i, sqlerrm using errcode = 'P0001';
    end;
  end loop;
  return codes;
end $$;

revoke execute on function public.import_batches(jsonb) from public, anon;
revoke execute on function public.import_bookings(jsonb) from public, anon;
grant execute on function public.import_batches(jsonb) to authenticated;
grant execute on function public.import_bookings(jsonb) to authenticated;
