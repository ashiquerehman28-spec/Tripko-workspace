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
