-- Phase 3: registering bookings, the group form link, ID photos.

-- Form-link tokens: 18 random bytes, URL-safe base64 (24 characters).
-- ('base64url' needs a newer Postgres than every Supabase project runs.)
alter table public.form_links
  alter column token set default translate(encode(gen_random_bytes(18), 'base64'), '+/', '-_');

-- ---------------------------------------------------------------------------
-- Register a booking in one transaction (sales, or admin).
-- p: { batch_id, contact_name, contact_phone, boarding_point?, coach ('ac'|'non_ac'),
--      pax, collect ('link'|'typed'), travellers?: [{full_name, mobile?, id_number?}]
--      (people 2..pax when typed), amount_received?, payment_mode?, balance_due_date?,
--      notes? }
-- Returns { code, token } — token is null when no link was made.
-- ---------------------------------------------------------------------------
create or replace function public.create_booking(p jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  v_batch   public.batches%rowtype;
  v_coach   public.coach_type := (p->>'coach')::public.coach_type;
  v_pax     int := (p->>'pax')::int;
  v_left    int;
  v_price   numeric;
  v_id      uuid;
  v_code    text;
  v_token   text;
  v_amount  numeric := coalesce(nullif(p->>'amount_received', '')::numeric, 0);
  t         jsonb;
  i         int := 1;
begin
  if not public.has_role('admin', 'sales') then
    raise exception 'Only sales can register bookings' using errcode = '42501';
  end if;
  if coalesce(trim(p->>'contact_name'), '') = '' or coalesce(trim(p->>'contact_phone'), '') = '' then
    raise exception 'Enter the contact person''s name and phone' using errcode = 'P0001';
  end if;
  if v_pax is null or v_pax < 1 then
    raise exception 'At least one traveller' using errcode = 'P0001';
  end if;

  -- No FOR UPDATE: sales may read batches but not lock them; the seats trigger
  -- (check_seats) takes the lock and re-checks the total.
  select * into v_batch from public.batches where id = (p->>'batch_id')::uuid;
  if not found then raise exception 'Batch not found' using errcode = 'P0001'; end if;
  if v_batch.status <> 'open' then
    raise exception 'Batch % is not open for booking', v_batch.code using errcode = 'P0001';
  end if;

  select case when v_coach = 'ac' then v_batch.ac_seats - s.booked_ac else v_batch.non_ac_seats - s.booked_non_ac end
    into v_left from public.batch_seats s where s.batch_id = v_batch.id;
  if v_pax > v_left then
    raise exception 'Only % % seats left in %', v_left, case when v_coach = 'ac' then 'AC' else 'Non-AC' end, v_batch.code
      using errcode = 'P0001';
  end if;

  v_price := case when v_coach = 'ac' then v_batch.price_ac else v_batch.price_non_ac end;
  if v_price is null then
    raise exception 'Admin has not set the % price for %', case when v_coach = 'ac' then 'AC' else 'Non-AC' end, v_batch.code
      using errcode = 'P0001';
  end if;
  if v_amount > v_price * v_pax then
    raise exception 'Amount received is more than the total' using errcode = 'P0001';
  end if;

  insert into public.bookings (batch_id, sales_person_id, contact_name, contact_phone, boarding_point, coach, pax,
                               price_per_head, balance_due_date, notes_for_ticketing)
  values (v_batch.id, auth.uid(), trim(p->>'contact_name'), trim(p->>'contact_phone'),
          coalesce(nullif(trim(p->>'boarding_point'), ''), v_batch.depart_from), v_coach, v_pax, v_price,
          nullif(p->>'balance_due_date', '')::date, nullif(trim(p->>'notes'), ''))
  returning id, code into v_id, v_code;

  -- People 2..pax typed in by sales
  if p->>'collect' = 'typed' then
    for t in select * from jsonb_array_elements(coalesce(p->'travellers', '[]')) loop
      i := i + 1;
      exit when i > v_pax;
      if coalesce(trim(t->>'full_name'), '') <> '' then
        update public.travellers set
          full_name = trim(t->>'full_name'), mobile = nullif(trim(t->>'mobile'), ''),
          id_number = nullif(trim(t->>'id_number'), ''), boarding_point = (select boarding_point from public.bookings where id = v_id),
          filled_via = 'sales', submitted_at = now()
        where booking_id = v_id and position = i;
      end if;
    end loop;
  end if;

  if v_amount > 0 then
    insert into public.payments (booking_id, amount, mode, recorded_by)
    values (v_id, v_amount, coalesce(nullif(p->>'payment_mode', ''), 'upi')::public.payment_mode, auth.uid());
  end if;

  insert into public.invoices (booking_id) values (v_id);

  -- A link for everyone still to fill in; it stops working the day after departure.
  if exists (select 1 from public.travellers where booking_id = v_id and submitted_at is null) then
    insert into public.form_links (booking_id, expires_at, created_by)
    values (v_id, (v_batch.start_date + 1)::timestamp at time zone 'Asia/Kolkata', auth.uid())
    returning token into v_token;
  end if;

  insert into public.activity (batch_id, booking_id, actor_id, kind, message)
  values (v_batch.id, v_id, auth.uid(), 'booking_registered',
          format('%s registered %s (%s pax) in %s', (select full_name from public.profiles where id = auth.uid()),
                 trim(p->>'contact_name'), v_pax, v_batch.code));

  return jsonb_build_object('code', v_code, 'token', v_token);
end $$;

-- ---------------------------------------------------------------------------
-- Customer form (no sign-in). Only these two functions are open to anonymous
-- visitors, and only with a valid, unexpired token. They return the least
-- needed: trip, group size, first names of who has filled in.
-- ---------------------------------------------------------------------------
create or replace function public.form_info(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'booking_code', k.code,
    'contact_name', k.contact_name,
    'pax', k.pax,
    'package', pk.name,
    'batch_code', b.code,
    'start_date', b.start_date,
    'end_date', b.end_date,
    'depart_from', b.depart_from,
    'boarding_point', k.boarding_point,
    'filled', (select count(*) from public.travellers t where t.booking_id = k.id and t.submitted_at is not null),
    'filled_names', (select coalesce(jsonb_agg(split_part(t.full_name, ' ', 1) order by t.position), '[]')
                     from public.travellers t where t.booking_id = k.id and t.submitted_at is not null)
  )
  from public.form_links f
  join public.bookings k on k.id = f.booking_id and k.cancelled_at is null
  join public.batches b on b.id = k.batch_id
  join public.packages pk on pk.id = b.package_id
  where f.token = p_token and f.revoked_at is null and f.expires_at > now()
$$;

-- Fills the next empty traveller slot of the booking.
-- p: { full_name, date_of_birth?, gender?, mobile?, email?, id_type?, id_number?,
--      id_photo_path?, boarding_point?, food?, medical_notes?, emergency_name?, emergency_phone? }
create or replace function public.form_submit(p_token text, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_booking uuid;
  v_slot    uuid;
  v_name    text := trim(coalesce(p->>'full_name', ''));
begin
  select f.booking_id into v_booking
  from public.form_links f join public.bookings k on k.id = f.booking_id and k.cancelled_at is null
  where f.token = p_token and f.revoked_at is null and f.expires_at > now();
  if v_booking is null then raise exception 'This link has expired' using errcode = 'P0001'; end if;
  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception 'Enter your full name as on your ID' using errcode = 'P0001';
  end if;

  select id into v_slot from public.travellers
  where booking_id = v_booking and submitted_at is null
  order by position limit 1 for update skip locked;
  if v_slot is null then raise exception 'Everyone in this group has already filled in' using errcode = 'P0001'; end if;

  update public.travellers set
    full_name       = v_name,
    date_of_birth   = nullif(p->>'date_of_birth', '')::date,
    gender          = nullif(p->>'gender', '')::public.gender,
    mobile          = left(nullif(trim(p->>'mobile'), ''), 20),
    email           = left(nullif(trim(p->>'email'), ''), 120),
    id_type         = left(nullif(trim(p->>'id_type'), ''), 40),
    id_number       = left(nullif(trim(p->>'id_number'), ''), 40),
    id_photo_path   = nullif(p->>'id_photo_path', ''),
    boarding_point  = left(nullif(trim(p->>'boarding_point'), ''), 80),
    food            = nullif(p->>'food', '')::public.food_pref,
    medical_notes   = left(nullif(trim(p->>'medical_notes'), ''), 300),
    emergency_name  = left(nullif(trim(p->>'emergency_name'), ''), 80),
    emergency_phone = left(nullif(trim(p->>'emergency_phone'), ''), 20),
    filled_via      = 'form',
    submitted_at    = now()
  where id = v_slot;

  insert into public.activity (booking_id, batch_id, kind, message)
  select v_booking, k.batch_id, 'traveller_form', format('%s filled in the traveller form for %s', v_name, k.code)
  from public.bookings k where k.id = v_booking;

  return public.form_info(p_token);
end $$;

revoke all on function public.form_info(text) from public;
revoke all on function public.form_submit(text, jsonb) from public;
grant execute on function public.form_info(text) to anon, authenticated;
grant execute on function public.form_submit(text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- ID photos: private bucket. Uploaded by the server (after checking the form
-- token); staff read them through short-lived signed links.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('id-proofs', 'id-proofs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
    on conflict (id) do nothing;
    execute $p$create policy "staff read id proofs" on storage.objects for select to authenticated
             using (bucket_id = 'id-proofs' and public.is_staff())$p$;
  end if;
end $$;
