-- Rollback de la publicació programada. No és a `migrations/` a posta: un fitxer allà
-- dins el desfaria el mateix `db push` que acaba d'aplicar-lo.
--
-- Les festes que encara esperin l'hora es queden en esborrany.

select cron.unschedule('publish-due-events');

drop trigger guard_event_embargo on public.events;
drop function private.guard_event_embargo();
drop function private.publish_due_events();

-- El cos de la migració 36.
create or replace function private.checkin_open_at(p_event_id uuid)
returns tsrange
language sql
stable
security definer
set search_path = ''
as $$
  select tsrange(
    (e.starts_at - interval '1 hour') at time zone 'UTC',
    (coalesce(d.ends_at, e.starts_at + interval '6 hours') + interval '1 hour') at time zone 'UTC'
  )
  from public.events e
  left join public.event_details d on d.event_id = e.id
  where e.id = p_event_id
$$;

drop table private.event_embargo;
