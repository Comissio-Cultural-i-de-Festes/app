-- Publicar una festa a una hora programada.
--
-- Ja és a producció des del 23-12-2026: es va aplicar directament a la base, i aquí
-- hi ha el mateix text perquè la base es pugui refer sencera des del repositori.
--
-- Una fila a `private.event_embargo` impedeix publicar la festa abans de `release_at`,
-- i la tasca `publish-due-events` la publica quan toca si encara comença a l'hora
-- prevista. Sense cap fila, tot funciona com abans. L'app no hi escriu.

create table private.event_embargo (
 event_id uuid primary key references public.events(id) on delete cascade,
 release_at timestamptz not null, expected_start timestamptz not null
);
alter table private.event_embargo enable row level security;
revoke all on private.event_embargo from public, anon, authenticated, service_role;
create function private.guard_event_embargo() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from private.event_embargo where event_id=old.id and release_at>statement_timestamp()) then
 raise exception 'Publicació bloquejada fins a la data programada' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function private.guard_event_embargo() from public,anon,authenticated;
create trigger guard_event_embargo before update on public.events for each row when (new.published) execute function private.guard_event_embargo();
create or replace function private.checkin_open_at(p_event_id uuid) returns tsrange language sql stable security definer set search_path='' as $$
 select tsrange((e.starts_at - interval '1 hour') at time zone 'UTC',
 (coalesce(d.ends_at,e.starts_at + interval '6 hours') + interval '1 hour') at time zone 'UTC')
 from public.events e left join public.event_details d on d.event_id=e.id
 where e.id=p_event_id and (e.published or private.is_admin() or not exists(select from private.event_embargo b where b.event_id=e.id))
$$;
create function private.publish_due_events() returns void language sql security invoker set search_path='' as $$
 with released as (
 update public.events e set published=true from private.event_embargo b
 where e.id=b.event_id and b.release_at<=statement_timestamp() and e.starts_at=b.expected_start and e.starts_at>statement_timestamp()
 and not e.published and e.tipo='fiesta' and e.abast='comi'
 and (e.reveal_at is null or e.reveal_at<=statement_timestamp())
 and exists(select from public.event_title t where t.event_id=e.id)
 and exists(select from public.event_details d where d.event_id=e.id and d.ends_at>e.starts_at)
 returning e.id)
 delete from private.event_embargo b using released r where b.event_id=r.id
$$;
revoke all on function private.publish_due_events() from public,anon,authenticated,service_role;
select cron.schedule('publish-due-events','* * * * *','select private.publish_due_events()');
