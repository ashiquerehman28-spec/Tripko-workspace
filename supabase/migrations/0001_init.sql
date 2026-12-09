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
