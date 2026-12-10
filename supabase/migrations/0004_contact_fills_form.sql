-- The contact person fills in their own details through the form link too
-- (date of birth, ID, …). Sales only enters their name and phone.

-- Row 1 (the contact) starts with name, phone and boarding point, but waits
-- for the form like everyone else.
create or replace function public.create_traveller_slots() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.travellers (booking_id, position, is_contact, full_name, mobile, boarding_point)
  values (new.id, 1, true, new.contact_name, new.contact_phone, new.boarding_point);
  insert into public.travellers (booking_id, position)
  select new.id, g from generate_series(2, new.pax) g;
  return new;
end $$;

-- What the form needs to ask "Who are you?".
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
    'contact_filled', exists (select 1 from public.travellers t where t.booking_id = k.id and t.is_contact and t.submitted_at is not null),
    'others_left', (select count(*) from public.travellers t where t.booking_id = k.id and not t.is_contact and t.submitted_at is null),
    'filled_names', (select coalesce(jsonb_agg(split_part(t.full_name, ' ', 1) order by t.position), '[]')
                     from public.travellers t where t.booking_id = k.id and t.submitted_at is not null)
  )
  from public.form_links f
  join public.bookings k on k.id = f.booking_id and k.cancelled_at is null
  join public.batches b on b.id = k.batch_id
  join public.packages pk on pk.id = b.package_id
  where f.token = p_token and f.revoked_at is null and f.expires_at > now()
$$;

-- p.as_contact = true fills the contact's row; otherwise the next other row.
create or replace function public.form_submit(p_token text, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_booking uuid;
  v_contact text;
  v_slot    uuid;
  v_name    text := trim(coalesce(p->>'full_name', ''));
  v_as_contact boolean := coalesce((p->>'as_contact')::boolean, false);
begin
  select f.booking_id, k.contact_name into v_booking, v_contact
  from public.form_links f join public.bookings k on k.id = f.booking_id and k.cancelled_at is null
  where f.token = p_token and f.revoked_at is null and f.expires_at > now();
  if v_booking is null then raise exception 'This link has expired' using errcode = 'P0001'; end if;
  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception 'Enter your full name as on your ID' using errcode = 'P0001';
  end if;

  if v_as_contact then
    select id into v_slot from public.travellers
    where booking_id = v_booking and is_contact and submitted_at is null for update skip locked;
    if v_slot is null then
      raise exception '% has already filled in. Choose "Someone else in the group".', v_contact using errcode = 'P0001';
    end if;
  else
    select id into v_slot from public.travellers
    where booking_id = v_booking and not is_contact and submitted_at is null
    order by position limit 1 for update skip locked;
    if v_slot is null then
      if exists (select 1 from public.travellers where booking_id = v_booking and is_contact and submitted_at is null) then
        raise exception 'Only % is left to fill in. Choose "I am %".', v_contact, v_contact using errcode = 'P0001';
      end if;
      raise exception 'Everyone in this group has already filled in' using errcode = 'P0001';
    end if;
  end if;

  update public.travellers set
    full_name       = v_name,
    date_of_birth   = nullif(p->>'date_of_birth', '')::date,
    gender          = nullif(p->>'gender', '')::public.gender,
    mobile          = coalesce(left(nullif(trim(p->>'mobile'), ''), 20), mobile),
    email           = left(nullif(trim(p->>'email'), ''), 120),
    id_type         = left(nullif(trim(p->>'id_type'), ''), 40),
    id_number       = left(nullif(trim(p->>'id_number'), ''), 40),
    id_photo_path   = nullif(p->>'id_photo_path', ''),
    boarding_point  = coalesce(left(nullif(trim(p->>'boarding_point'), ''), 80), boarding_point),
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
