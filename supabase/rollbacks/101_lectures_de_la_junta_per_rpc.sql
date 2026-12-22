-- Rollback de la migració 101. No és a `migrations/` a posta: un fitxer aquí
-- dins el desfaria el mateix `db push` que acaba d'aplicar-lo.
--
-- Primer es desfà la 103, i el client ha de tornar a ser el d'abans: el nou crida
-- `admin_attendees` i `event_inside`, i sense elles les pantalles de pagaments i
-- de «qui hi ha dins» fallen.

drop function if exists public.admin_attendees(uuid, text[]);
drop function if exists public.event_inside(uuid);
drop function if exists public.admin_checkins(uuid);

create or replace function public.admin_checkins(p_event_id uuid)
 RETURNS TABLE(user_id uuid, nombre text, avatar_url text, checked_in_at timestamp with time zone, checkin_via text, checkin_dist_m double precision, checkin_precisio_m double precision, was_registered boolean, pagado boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select a.user_id, p.nombre, p.avatar_url, a.checked_in_at, a.checkin_via,
         a.checkin_dist_m, a.checkin_precisio_m, a.was_registered, a.pagado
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
  'admin_undo_checkin, que ja existeix des de la migració 23.';
