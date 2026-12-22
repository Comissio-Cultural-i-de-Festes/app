-- Pagaments, cua i «qui hi ha dins», per RPC. Només afegeix.

-- Qui va, qui espera i qui ho ha demanat, amb el pagament.
create or replace function public.admin_attendees(p_event_id uuid, p_estados text[])
returns table (
  id uuid, user_id uuid, pagado boolean, estado text,
  nombre text, avatar_url text, escola text, extern boolean, curs int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;

  return query
  select a.id, a.user_id, a.pagado, a.estado,
         p.nombre, p.avatar_url, p.escola, p.extern, p.curs
    from public.attendances a
    join public.profiles p on p.id = a.user_id
   where a.event_id = p_event_id
     and a.estado = any (p_estados)
   order by a.created_at, a.id;
end $$;

revoke all on function public.admin_attendees(uuid, text[]) from public, anon;
grant execute on function public.admin_attendees(uuid, text[]) to authenticated;

-- Qui hi ha dins, del més nou al més antic i sense dir a quina hora va entrar.
-- Les mateixes files que deixa llegir `att_select_public_si`.
create or replace function public.event_inside(p_event_id uuid)
returns table (user_id uuid, nombre text, avatar_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.user_id, p.nombre, p.avatar_url
    from public.attendances a
    join public.profiles p on p.id = a.user_id
   where a.event_id = p_event_id
     and a.estado = 'asistio'
     and a.checked_in_at is not null
     and ((select private.is_admin())
          or (p.estat = 'actiu'
              and (select private.is_active_member())
              and private.event_is_published(p_event_id)
              and not private.event_is_junta_only(p_event_id)))
   order by a.checked_in_at desc, a.id
$$;

revoke all on function public.event_inside(uuid) from public, anon;
grant execute on function public.event_inside(uuid) to authenticated;

-- `arribat_at` és quan el fitxatge va arribar al servidor. La que es mostrava,
-- `checked_in_at`, la declara el mòbil. Afegir una columna obliga a refer la
-- funció; un client vell no la mira.
drop function if exists public.admin_checkins(uuid);
create function public.admin_checkins(p_event_id uuid)
returns table (
  user_id uuid, nombre text, avatar_url text, checked_in_at timestamptz,
  checkin_via text, checkin_dist_m double precision,
  checkin_precisio_m double precision, was_registered boolean, pagado boolean,
  arribat_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.user_id, p.nombre, p.avatar_url, a.checked_in_at, a.checkin_via,
         a.checkin_dist_m, a.checkin_precisio_m, a.was_registered, a.pagado,
         case when a.checkin_via = 'ubicacio' then (
           select max(l.created_at) from public.audit_log l
            where l.accio = 'check_in_here'
              and l.actor_id = a.user_id
              and l.target_id = a.event_id
         ) end
  from public.attendances a
  join public.profiles p on p.id = a.user_id
  where a.event_id = p_event_id
    and a.checked_in_at is not null
    and private.is_admin()
  order by a.checkin_dist_m desc nulls last, a.checked_in_at desc
$$;

revoke all on function public.admin_checkins(uuid) from public, anon;
grant execute on function public.admin_checkins(uuid) to authenticated;
comment on function public.admin_checkins(uuid) is
  'Qui ha fitxat, per quina via i a quants metres. Ordenat per distància perquè '
  'el que s''ha de mirar primer és el que és més lluny. Treure''n un és '
  'admin_undo_checkin, que ja existeix des de la migració 23. arribat_at és quan va arribar al servidor.';
