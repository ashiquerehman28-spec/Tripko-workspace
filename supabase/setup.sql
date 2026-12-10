-- Tripko workspace: full database setup for a NEW, EMPTY Supabase project.
-- Paste all of it into SQL Editor → New query → Run. Run it only once.
-- Generated from supabase/migrations by scripts/make-setup-sql.sh; do not edit.

-- ===== 0001_init.sql =====
-- BatchDesk — initial schema
-- Staff roles: admin, sales, ticketing, client_relations.
-- Every table has row level security on. Customers never log in: the public
-- traveller form is served by a server route that checks the form-link token
-- and writes with the service role.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.staff_role as enum ('admin', 'sales', 'ticketing', 'client_relations');
create type public.batch_status as enum ('draft', 'open', 'full', 'completed', 'cancelled');
create type public.coach_type as enum ('ac', 'non_ac');
create type public.payment_mode as enum ('upi', 'bank_transfer', 'cash', 'card', 'other');
create type public.ticket_leg as enum ('onward', 'return');
create type public.travel_mode as enum ('train', 'flight', 'bus', 'other');
create type public.filled_via as enum ('sales', 'form');
create type public.gender as enum ('male', 'female', 'other');
create type public.food_pref as enum ('veg', 'non_veg');
create type public.itinerary_pdf_mode as enum ('generated', 'uploaded');
create type public.touchpoint_kind as enum (
  'tickets_sent', 'itinerary_sent', 'welcome_call', 'pre_trip_call', 'follow_up_call', 'added_to_group'
);
create type public.issue_status as enum ('open', 'waiting_on_sales', 'waiting_on_ticketing', 'resolved');

-- ---------------------------------------------------------------------------
-- Staff
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text not null unique check (username ~ '^[a-z0-9._-]{3,32}$'),
  full_name   text not null,
  email       text not null unique,
  role        public.staff_role not null,
  team        text,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Role of the signed-in staff member; null for anyone else (or inactive staff).
create or replace function public.current_role_name()
returns public.staff_role
language sql stable security definer set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public
as $$ select public.current_role_name() is not null $$;

create or replace function public.has_role(variadic roles public.staff_role[])
returns boolean language sql stable security definer set search_path = public
as $$ select public.current_role_name() = any (roles) $$;

-- ---------------------------------------------------------------------------
-- Batches (planned by admin, visible to every team once not a draft)
-- ---------------------------------------------------------------------------
create table public.packages (
  id           uuid primary key default gen_random_uuid(),
  name         text not null unique,          -- e.g. Kashmir
  code_prefix  text not null unique check (code_prefix ~ '^[A-Z]{2,5}$'), -- e.g. KSH
  created_at   timestamptz not null default now()
);

create table public.batches (
  id                  uuid primary key default gen_random_uuid(),
  package_id          uuid not null references public.packages (id),
  code                text not null unique,   -- e.g. KSH-07
  start_date          date not null,
  end_date            date not null,
  departure_time      time,
  depart_from         text not null,
  transport           text,
  ac_seats            int  not null default 0 check (ac_seats >= 0),
  non_ac_seats        int  not null default 0 check (non_ac_seats >= 0),
  capacity            int  generated always as (ac_seats + non_ac_seats) stored,
  price_ac            numeric(12,2),
  price_non_ac        numeric(12,2),
  status              public.batch_status not null default 'draft',
  itinerary_pdf_mode  public.itinerary_pdf_mode not null default 'generated',
  itinerary_pdf_path  text,                   -- storage path when uploaded
  created_by          uuid references public.profiles (id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (end_date >= start_date)
);
create index on public.batches (start_date);

create table public.batch_route_stops (
  batch_id  uuid not null references public.batches (id) on delete cascade,
  position  int  not null check (position >= 1),
  place     text not null,
  primary key (batch_id, position)
);

create table public.batch_itinerary_days (
  batch_id     uuid not null references public.batches (id) on delete cascade,
  day_number   int  not null check (day_number >= 1),
  title        text not null,
  description  text,
  stay         text,
  primary key (batch_id, day_number)
);

-- ---------------------------------------------------------------------------
-- Bookings (registered by sales only once the admission is confirmed)
-- ---------------------------------------------------------------------------
create sequence public.booking_number_seq start 2001;
create sequence public.invoice_number_seq start 1;

create table public.bookings (
  id                   uuid primary key default gen_random_uuid(),
  code                 text not null unique default ('BK-' || nextval('public.booking_number_seq')),
  batch_id             uuid not null references public.batches (id),
  sales_person_id      uuid not null references public.profiles (id),
  contact_name         text not null,
  contact_phone        text not null,
  boarding_point       text,
  coach                public.coach_type not null,
  pax                  int  not null check (pax between 1 and 60),
  price_per_head       numeric(12,2) not null check (price_per_head >= 0),
  total_amount         numeric(12,2) generated always as (price_per_head * pax) stored,
  balance_due_date     date,
  notes_for_ticketing  text,
  cancelled_at         timestamptz,
  created_at           timestamptz not null default now()
);
create index on public.bookings (batch_id);
create index on public.bookings (sales_person_id);

create table public.travellers (
  id               uuid primary key default gen_random_uuid(),
  booking_id       uuid not null references public.bookings (id) on delete cascade,
  position         int  not null check (position >= 1),
  is_contact       boolean not null default false,
  full_name        text,
  date_of_birth    date,
  gender           public.gender,
  mobile           text,
  email            text,
  id_type          text,
  id_number        text,
  id_photo_path    text,                     -- private storage path
  boarding_point   text,
  food             public.food_pref,
  medical_notes    text,
  emergency_name   text,
  emergency_phone  text,
  filled_via       public.filled_via,
  submitted_at     timestamptz,              -- null = still waiting for the form
  unique (booking_id, position)
);

-- One link per booking, sent to the group. The token is random and unguessable;
-- it stops working once revoked or after it expires (default: trip start date).
create table public.form_links (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null unique references public.bookings (id) on delete cascade,
  token       text not null unique default encode(gen_random_bytes(18), 'base64url'),
  expires_at  timestamptz not null,
  revoked_at  timestamptz,
  created_by  uuid references public.profiles (id),
  created_at  timestamptz not null default now()
);

create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references public.bookings (id) on delete cascade,
  amount       numeric(12,2) not null check (amount > 0),
  mode         public.payment_mode not null,
  received_at  timestamptz not null default now(),
  recorded_by  uuid not null references public.profiles (id),
  note         text
);
create index on public.payments (booking_id);

create table public.invoices (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null unique references public.bookings (id) on delete cascade,
  number      text not null unique
              default ('INV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.invoice_number_seq')::text, 4, '0')),
  issued_at   timestamptz not null default now(),
  pdf_path    text
);

-- ---------------------------------------------------------------------------
-- Tickets (a batch can have many; one ticket can cover several bookings)
-- ---------------------------------------------------------------------------
create table public.tickets (
  id             uuid primary key default gen_random_uuid(),
  batch_id       uuid not null references public.batches (id) on delete cascade,
  leg            public.ticket_leg not null,
  mode           public.travel_mode not null,
  pnr            text not null,
  carrier_number text,                      -- train / flight number
  travel_date    date,
  file_path      text,                      -- private storage path
  uploaded_by    uuid not null references public.profiles (id),
  created_at     timestamptz not null default now()
);
create index on public.tickets (batch_id);

create table public.ticket_bookings (
  ticket_id   uuid not null references public.tickets (id) on delete cascade,
  booking_id  uuid not null references public.bookings (id) on delete cascade,
  primary key (ticket_id, booking_id)
);
create index on public.ticket_bookings (booking_id);

-- ---------------------------------------------------------------------------
-- Client relations
-- ---------------------------------------------------------------------------
create table public.client_touchpoints (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null references public.bookings (id) on delete cascade,
  kind        public.touchpoint_kind not null,
  done_by     uuid not null references public.profiles (id),
  done_at     timestamptz not null default now(),
  notes       text
);
create index on public.client_touchpoints (booking_id);

create table public.client_issues (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references public.bookings (id) on delete cascade,
  description  text not null,
  status       public.issue_status not null default 'open',
  raised_by    uuid not null references public.profiles (id),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);

-- Feed of what happened, for "Updates on my bookings" and notifications.
create table public.activity (
  id          bigint generated always as identity primary key,
  batch_id    uuid references public.batches (id) on delete cascade,
  booking_id  uuid references public.bookings (id) on delete cascade,
  actor_id    uuid references public.profiles (id),
  kind        text not null,
  message     text not null,
  created_at  timestamptz not null default now()
);
create index on public.activity (booking_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Derived numbers used across the dashboards
-- ---------------------------------------------------------------------------
create view public.booking_overview with (security_invoker = true) as
select
  b.*,
  coalesce(p.paid, 0)                                         as paid_amount,
  b.total_amount - coalesce(p.paid, 0)                        as balance_amount,
  exists (select 1 from public.ticket_bookings tb join public.tickets t on t.id = tb.ticket_id
          where tb.booking_id = b.id and t.leg = 'onward')     as onward_booked,
  exists (select 1 from public.ticket_bookings tb join public.tickets t on t.id = tb.ticket_id
          where tb.booking_id = b.id and t.leg = 'return')     as return_booked,
  (select count(*) from public.travellers tr
     where tr.booking_id = b.id and tr.submitted_at is not null) as travellers_filled
from public.bookings b
left join (select booking_id, sum(amount) as paid from public.payments group by booking_id) p
  on p.booking_id = b.id
where b.cancelled_at is null;

-- confirmed = paid in full and onward ticket issued
create view public.booking_status as
select
  o.id as booking_id,
  case
    when o.balance_amount <= 0 and o.onward_booked then 'confirmed'
    when o.balance_amount <= 0 then 'fully_paid'
    else 'advance_paid'
  end as status
from public.booking_overview o;
alter view public.booking_status set (security_invoker = true);

-- ---------------------------------------------------------------------------
-- Housekeeping triggers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create trigger batches_touch before update on public.batches
  for each row execute function public.touch_updated_at();

-- A booking always gets one traveller row per person; row 1 is the contact.
create or replace function public.create_traveller_slots() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.travellers (booking_id, position, is_contact, full_name, mobile, boarding_point, filled_via, submitted_at)
  values (new.id, 1, true, new.contact_name, new.contact_phone, new.boarding_point, 'sales', now());
  insert into public.travellers (booking_id, position)
  select new.id, g from generate_series(2, new.pax) g;
  return new;
end $$;
create trigger bookings_traveller_slots after insert on public.bookings
  for each row execute function public.create_traveller_slots();

-- Stop a booking from going over the batch's seats.
create or replace function public.check_seats() returns trigger
language plpgsql security definer set search_path = public as $$
declare used int; cap int;
begin
  select capacity into cap from public.batches where id = new.batch_id for update;
  select coalesce(sum(pax), 0) into used from public.bookings
    where batch_id = new.batch_id and cancelled_at is null and id <> new.id;
  if used + new.pax > cap then
    raise exception 'Only % seats left in this batch', cap - used using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger bookings_check_seats before insert or update of pax, batch_id on public.bookings
  for each row execute function public.check_seats();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles             enable row level security;
alter table public.packages             enable row level security;
alter table public.batches              enable row level security;
alter table public.batch_route_stops    enable row level security;
alter table public.batch_itinerary_days enable row level security;
alter table public.bookings             enable row level security;
alter table public.travellers           enable row level security;
alter table public.form_links           enable row level security;
alter table public.payments             enable row level security;
alter table public.invoices             enable row level security;
alter table public.tickets              enable row level security;
alter table public.ticket_bookings      enable row level security;
alter table public.client_touchpoints   enable row level security;
alter table public.client_issues        enable row level security;
alter table public.activity             enable row level security;

-- Staff list: every staff member can see colleagues; only admin manages them.
create policy profiles_read  on public.profiles for select to authenticated using (public.is_staff());
create policy profiles_admin on public.profiles for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));

-- Packages and batches: everyone reads (drafts: admin only); admin writes.
create policy packages_read  on public.packages for select to authenticated using (public.is_staff());
create policy packages_admin on public.packages for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));

create policy batches_read on public.batches for select to authenticated
  using (public.has_role('admin') or (public.is_staff() and status <> 'draft'));
create policy batches_admin on public.batches for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));

create policy stops_read on public.batch_route_stops for select to authenticated
  using (exists (select 1 from public.batches b where b.id = batch_id));
create policy stops_admin on public.batch_route_stops for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));

create policy days_read on public.batch_itinerary_days for select to authenticated
  using (exists (select 1 from public.batches b where b.id = batch_id));
create policy days_admin on public.batch_itinerary_days for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));

-- Bookings: all staff read (sales sees "All bookings" in a batch);
-- a sales person creates and edits their own; admin everything.
create policy bookings_read on public.bookings for select to authenticated using (public.is_staff());
create policy bookings_insert on public.bookings for insert to authenticated
  with check (public.has_role('admin') or (public.has_role('sales') and sales_person_id = auth.uid()));
create policy bookings_update on public.bookings for update to authenticated
  using (public.has_role('admin') or (public.has_role('sales') and sales_person_id = auth.uid()))
  with check (public.has_role('admin') or (public.has_role('sales') and sales_person_id = auth.uid()));

-- Helper: may the signed-in user edit this booking's details?
create or replace function public.owns_booking(bid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role('admin')
      or (public.has_role('sales') and exists (select 1 from public.bookings where id = bid and sales_person_id = auth.uid()))
$$;

create policy travellers_read  on public.travellers for select to authenticated using (public.is_staff());
create policy travellers_write on public.travellers for all to authenticated
  using (public.owns_booking(booking_id)) with check (public.owns_booking(booking_id));

create policy form_links_read  on public.form_links for select to authenticated using (public.owns_booking(booking_id) or public.has_role('client_relations'));
create policy form_links_write on public.form_links for all to authenticated
  using (public.owns_booking(booking_id)) with check (public.owns_booking(booking_id));

create policy payments_read  on public.payments for select to authenticated using (public.is_staff());
create policy payments_write on public.payments for insert to authenticated
  with check (public.owns_booking(booking_id) and recorded_by = auth.uid());

create policy invoices_read  on public.invoices for select to authenticated using (public.is_staff());
create policy invoices_write on public.invoices for insert to authenticated with check (public.owns_booking(booking_id));

-- Tickets: everyone reads; ticketing and admin write.
create policy tickets_read  on public.tickets for select to authenticated using (public.is_staff());
create policy tickets_write on public.tickets for all to authenticated
  using (public.has_role('admin', 'ticketing')) with check (public.has_role('admin', 'ticketing'));
create policy ticket_bookings_read  on public.ticket_bookings for select to authenticated using (public.is_staff());
create policy ticket_bookings_write on public.ticket_bookings for all to authenticated
  using (public.has_role('admin', 'ticketing')) with check (public.has_role('admin', 'ticketing'));

-- Client relations: everyone reads; CR and admin log touchpoints; any staff can raise an issue.
create policy touch_read  on public.client_touchpoints for select to authenticated using (public.is_staff());
create policy touch_write on public.client_touchpoints for insert to authenticated
  with check (public.has_role('admin', 'client_relations') and done_by = auth.uid());

create policy issues_read   on public.client_issues for select to authenticated using (public.is_staff());
create policy issues_insert on public.client_issues for insert to authenticated
  with check (public.is_staff() and raised_by = auth.uid());
create policy issues_update on public.client_issues for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy activity_read on public.activity for select to authenticated using (public.is_staff());
create policy activity_insert on public.activity for insert to authenticated
  with check (public.is_staff() and actor_id = auth.uid());

-- ===== 0002_batches.sql =====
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

-- ===== 0003_bookings.sql =====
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

-- ===== 0004_contact_fills_form.sql =====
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

-- ===== 0005_tickets.sql =====
-- Phase 5: ticketing. One ticket (PNR) can cover several bookings of a batch;
-- each booking needs an onward and a return ticket.

-- Register a ticket and the bookings it covers, in one transaction.
-- Runs as the caller (row level security: ticketing and admin only).
-- p: { batch_id, leg ('onward'|'return'), mode, pnr, carrier_number?, travel_date?,
--      file_path?, booking_ids: [uuid] }
create or replace function public.add_ticket(p jsonb)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_ticket uuid;
  v_leg    public.ticket_leg := (p->>'leg')::public.ticket_leg;
  v_batch  uuid := (p->>'batch_id')::uuid;
  v_ids    uuid[] := array(select jsonb_array_elements_text(coalesce(p->'booking_ids', '[]'))::uuid);
  v_dupe   text;
  v_me     text := (select full_name from public.profiles where id = auth.uid());
begin
  if not public.has_role('admin', 'ticketing') then
    raise exception 'Only ticketing can add tickets' using errcode = '42501';
  end if;
  if coalesce(trim(p->>'pnr'), '') = '' then raise exception 'Enter the PNR or booking reference' using errcode = 'P0001'; end if;
  if cardinality(v_ids) = 0 then raise exception 'Tick the bookings this ticket covers' using errcode = 'P0001'; end if;
  if exists (select 1 from unnest(v_ids) i left join public.bookings k on k.id = i
             where k.id is null or k.batch_id <> v_batch or k.cancelled_at is not null) then
    raise exception 'Some bookings are not in this batch' using errcode = 'P0001';
  end if;
  select string_agg(k.contact_name, ', ') into v_dupe
  from public.bookings k
  where k.id = any (v_ids)
    and exists (select 1 from public.ticket_bookings tb join public.tickets t on t.id = tb.ticket_id
                where tb.booking_id = k.id and t.leg = v_leg);
  if v_dupe is not null then
    raise exception 'Already has a % ticket: %', v_leg, v_dupe using errcode = 'P0001';
  end if;

  insert into public.tickets (batch_id, leg, mode, pnr, carrier_number, travel_date, file_path, uploaded_by)
  values (v_batch, v_leg, coalesce(nullif(p->>'mode', ''), 'train')::public.travel_mode, trim(p->>'pnr'),
          nullif(trim(p->>'carrier_number'), ''), nullif(p->>'travel_date', '')::date, nullif(p->>'file_path', ''), auth.uid())
  returning id into v_ticket;

  insert into public.ticket_bookings (ticket_id, booking_id) select v_ticket, unnest(v_ids);

  insert into public.activity (batch_id, booking_id, actor_id, kind, message)
  select v_batch, k.id, auth.uid(), 'ticket_' || v_leg,
         format('%s ticket issued for %s (%s) · PNR %s', initcap(v_leg::text), k.contact_name, k.code, trim(p->>'pnr'))
  from public.bookings k where k.id = any (v_ids);

  return v_ticket;
end $$;

-- Ticket files: private bucket, uploaded by the server for ticketing staff;
-- every staff member can open them through short-lived signed links.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('tickets', 'tickets', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
    execute $p$create policy "staff read tickets" on storage.objects for select to authenticated
             using (bucket_id = 'tickets' and public.is_staff())$p$;
  end if;
end $$;

-- ===== 0006_client_relations.sql =====
-- Phase 6: client relations.

-- Customers keep their booking link until the day after the trip ends, so they
-- can open their return ticket and itinerary during the trip.
update public.form_links f set expires_at = (b.end_date + 1)::timestamp at time zone 'Asia/Kolkata'
from public.bookings k join public.batches b on b.id = k.batch_id
where k.id = f.booking_id and f.revoked_at is null;

create or replace function public.set_form_link_expiry() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select (b.end_date + 1)::timestamp at time zone 'Asia/Kolkata' into new.expires_at
  from public.bookings k join public.batches b on b.id = k.batch_id where k.id = new.booking_id;
  return new;
end $$;
create trigger form_links_expiry before insert on public.form_links
  for each row execute function public.set_form_link_expiry();

-- For the customer's ticket links: the storage path of a ticket, only if it
-- belongs to the booking of a valid link. Called by the server, which then
-- signs a short-lived URL.
create or replace function public.form_ticket_path(p_token text, p_ticket uuid)
returns text language sql stable security definer set search_path = public as $$
  select t.file_path
  from public.form_links f
  join public.bookings k on k.id = f.booking_id and k.cancelled_at is null
  join public.ticket_bookings tb on tb.booking_id = k.id and tb.ticket_id = p_ticket
  join public.tickets t on t.id = tb.ticket_id
  where f.token = p_token and f.revoked_at is null and f.expires_at > now()
$$;

-- For the customer's itinerary link: the batch code of a valid link.
create or replace function public.form_batch_code(p_token text)
returns text language sql stable security definer set search_path = public as $$
  select b.code
  from public.form_links f
  join public.bookings k on k.id = f.booking_id and k.cancelled_at is null
  join public.batches b on b.id = k.batch_id
  where f.token = p_token and f.revoked_at is null and f.expires_at > now()
$$;

revoke all on function public.form_ticket_path(text, uuid) from public;
revoke all on function public.form_batch_code(text) from public;
grant execute on function public.form_ticket_path(text, uuid) to anon, authenticated;
grant execute on function public.form_batch_code(text) to anon, authenticated;

create index if not exists client_issues_open on public.client_issues (status) where status <> 'resolved';

-- ===== 0007_import.sql =====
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

-- ===== 0008_grants.sql =====
-- Table permissions for the API roles. Newer Supabase projects don't grant
-- these by default to tables made in SQL. Row level security (0001) still
-- decides which rows each staff member can see or change.
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
-- anon (customers without sign-in) gets no tables: only the form functions
-- granted in 0003 / 0004 / 0006.

alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema public grant execute on functions to authenticated, service_role;

select 'Setup complete: ' || count(*) || ' tables' as result from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE';
