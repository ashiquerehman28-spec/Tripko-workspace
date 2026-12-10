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
