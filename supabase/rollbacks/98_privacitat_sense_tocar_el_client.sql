-- Rollback de la migració 98. No és a `migrations/` a posta: un fitxer aquí
-- dins el desfaria el mateix `db push` que acaba d'aplicar-lo.
--
-- Torna funcions i polítiques al cos que tenien abans. No toca cap dada, i el
-- client no ho nota.
--
-- Què torna a obrir: telèfons de convidats al cotxe, finestres lliures del
-- rànquing, portades i proves abans d'hora, avisos propis sense validar al
-- registre i fotos despenjades.
--
-- Ordre: les polítiques abans que les funcions que feien servir.
--
-- La 102 en torna a escriure una part (`waitlist_size`): si hi és, s'ha de desfer abans.

create or replace function private.is_ride_driver(p_ride_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE PARALLEL SAFE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select exists (
    select 1 from public.rides r
    where r.id = p_ride_id and r.driver_id = (select auth.uid())
  )
$$;

create or replace function public.ride_phones(p_ride_id uuid)
 RETURNS TABLE(user_id uuid, nombre text, telefon text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select p.id, p.nombre, c.telefon
  from public.ride_seats s
  join public.profiles p on p.id = s.user_id
  left join public.profile_contact c on c.id = s.user_id
  where s.ride_id = p_ride_id
    and private.is_ride_driver(p_ride_id)
  order by s.created_at
$$;

create or replace function public.invite_to_ride(p_ride_id uuid, p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_ride  public.rides%rowtype;
  v_taken int;
begin
  perform pg_advisory_xact_lock(hashtext('ride:' || p_ride_id::text));

  select * into v_ride from public.rides where id = p_ride_id;
  if not found then
    return jsonb_build_object('estat', 'no_hi_es');
  end if;

  -- Only the driver of this car, and only a car that still exists. An admin is
  -- not allowed either: whose car it is is the driver's business.
  if v_ride.driver_id <> (select auth.uid()) then
    raise exception 'nomes el conductor' using errcode = '42501';
  end if;

  if p_user_id = v_ride.driver_id then
    return jsonb_build_object('estat', 'ets_el_conductor');
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_user_id and estat = 'actiu'
  ) then
    return jsonb_build_object('estat', 'no_hi_es');
  end if;

  -- A una reunió de junta només s'hi pot guardar seient a algú de la junta.
  -- Guardar-l'hi a un soci de fora li diria que la reunió existeix, que és
  -- justament el que l'àmbit tapa a tota la resta de l'app.
  if private.event_is_junta_only(v_ride.event_id)
     and not exists (
       select 1 from public.profiles
        where id = p_user_id and role in ('admin', 'owner')
     ) then
    return jsonb_build_object('estat', 'no_hi_es');
  end if;

  if exists (
    select 1 from public.ride_seats s
    where s.ride_id = p_ride_id and s.user_id = p_user_id
  ) then
    return jsonb_build_object('estat', 'ja_hi_ets');
  end if;

  -- Somebody already travelling that way is not free to be held a second seat.
  if exists (
    select 1
    from public.ride_seats s
    join public.rides r on r.id = s.ride_id
    where s.user_id = p_user_id
      and r.event_id = v_ride.event_id
      and r.sentit = v_ride.sentit
  ) then
    return jsonb_build_object('estat', 'altre_cotxe');
  end if;

  select count(*) into v_taken from public.ride_seats where ride_id = p_ride_id;
  if v_taken >= v_ride.places then
    return jsonb_build_object('estat', 'sense_places');
  end if;

  insert into public.ride_seats (ride_id, user_id, estat, convidat_per)
  values (p_ride_id, p_user_id, 'convidat', (select auth.uid()));

  return jsonb_build_object('estat', 'convidat', 'lliures', v_ride.places - v_taken - 1);
end $$;

create or replace function public.ranking_period(p_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_to timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(user_id uuid, nombre text, avatar_url text, escola text, punts integer, posicio integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  with scored as (
    select pl.user_id, pl.puntos, coalesce(e.starts_at, pl.created_at) as moment
      from public.points_log pl
      left join public.events e on e.id = pl.event_id
  )
  select
    p.id,
    p.nombre,
    p.avatar_url,
    p.escola,
    coalesce(sum(s.puntos), 0)::int,
    rank() over (order by coalesce(sum(s.puntos), 0) desc)::int
  from public.profiles p
  -- The window goes in the JOIN, never the WHERE. In the WHERE it would drop
  -- everyone who scored nothing this term out of the table altogether, so the
  -- newcomer this whole feature exists for would not appear in it.
  left join scored s
    on s.user_id = p.id
   and (p_from is null or s.moment >= p_from)
   and (p_to   is null or s.moment <  p_to)
  where p.estat = 'actiu'
    and p.hide_from_ranking = false
    and (select private.is_active_member())
  group by p.id, p.nombre, p.avatar_url, p.escola
$$;

create or replace function public.ranking_escoles_period(p_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_to timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(escola text, membres integer, esdeveniments integer, punts_totals integer, punts_per_membre numeric, posicio integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  with scored as (
    select pl.user_id, pl.event_id, pl.puntos
      from public.points_log pl
      left join public.events e on e.id = pl.event_id
     where (p_from is null or coalesce(e.starts_at, pl.created_at) >= p_from)
       and (p_to   is null or coalesce(e.starts_at, pl.created_at) <  p_to)
  ),
  membres as (
    select p.id, p.escola
      from public.profiles p
     where p.estat = 'actiu' and p.escola is not null
  ),
  per_soci as (
    select s.user_id, sum(s.puntos)::int as punts
      from scored s
     group by s.user_id
  ),
  per_escola as (
    select
      m.escola,
      count(*)::int as membres,
      coalesce(sum(ps.punts), 0)::int as punts_totals
    from membres m
    left join per_soci ps on ps.user_id = m.id
    group by m.escola
  ),
  -- How many different events a school actually turned up to, which is the
  -- number that says whether a total came from one big night or from showing
  -- up all term. Manual points have no event and are correctly not counted.
  esdeveniments_escola as (
    select m.escola, count(distinct s.event_id)::int as esdeveniments
      from membres m
      join scored s on s.user_id = m.id
     where s.event_id is not null
     group by m.escola
  )
  select
    pe.escola,
    pe.membres,
    coalesce(ee.esdeveniments, 0),
    pe.punts_totals,
    round(pe.punts_totals::numeric / nullif(pe.membres, 0), 2),
    rank() over (
      order by pe.punts_totals::numeric / nullif(pe.membres, 0) desc nulls last
    )::int
  from per_escola pe
  left join esdeveniments_escola ee on ee.escola = pe.escola
  where pe.membres >= 3
    and (select private.is_active_member())
$$;

create or replace function public.retira_avis_pendent(p_id uuid, p_nota text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_p    public.avisos_pendents%rowtype;
  v_nota text := private.nota_neta(coalesce(p_nota, ''));
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;

  if v_nota is null then
    raise exception 'retirar un avis tambe demana un motiu escrit' using errcode = '22023';
  end if;
  if length(v_nota) > 500 then
    raise exception 'la nota es massa llarga' using errcode = '22023';
  end if;

  select * into v_p from public.avisos_pendents where id = p_id for update;
  if not found then
    raise exception 'aquest pendent no existeix' using errcode = '22023';
  end if;
  if v_p.enllacat_at is not null or v_p.retirat_at is not null then
    raise exception 'aquest pendent ja esta resolt' using errcode = '22023';
  end if;

  update public.avisos_pendents
     set retirat_at = now(),
         retirat_by = (select auth.uid()),
         retirat_nota = v_nota,
         telefon = null
   where id = p_id;

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values ((select auth.uid()), 'retira_avis_pendent', null, jsonb_build_object('pendent', p_id));
end $$;

create or replace function public.enllaca_avis_pendent(p_id uuid, p_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_p    public.avisos_pendents%rowtype;
  v_avis uuid;
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;

  if p_user_id = (select auth.uid()) then
    raise exception 'ningu no es pot tocar els seus propis avisos'
      using errcode = '42501', hint = 'avis_propi';
  end if;

  select * into v_p from public.avisos_pendents where id = p_id for update;
  if not found then
    raise exception 'aquest pendent no existeix' using errcode = '22023';
  end if;
  if v_p.enllacat_at is not null or v_p.retirat_at is not null then
    raise exception 'aquest pendent ja esta resolt' using errcode = '22023';
  end if;

  v_avis := private.enganxa_pendent(p_id, p_user_id, 'ma', (select auth.uid()));

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (
    (select auth.uid()),
    'enllaca_avis_pendent',
    p_user_id,
    jsonb_build_object('pendent', p_id, 'avis', v_avis)
  );

  return v_avis;
end $$;

create or replace function public.meeting_roster(p_event_id uuid)
 RETURNS TABLE(user_id uuid, nombre text, avatar_url text, estado text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select p.id, p.nombre, p.avatar_url, coalesce(a.estado, 'pendent')
    from public.events e
    join public.profiles p
      on p.estat = 'actiu'
     and (e.abast = 'comi' or p.role in ('admin', 'owner'))
    left join public.attendances a on a.event_id = e.id and a.user_id = p.id
   where e.id = p_event_id
     and e.tipo = 'reunio'
     -- Qui pot preguntar-ho: la junta sempre, i un soci només d'una reunió de
     -- comi. Sense això, un soci sabria qui hi ha a la junta i qui hi va.
     and ((select private.is_admin()) or (e.abast = 'comi' and (select private.is_active_member())))
   order by p.nombre
$$;

create or replace function public.waitlist_size(p_event_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select count(*)::int from public.attendances
   where event_id = p_event_id and estado = 'espera'
$$;

create or replace function public.event_interest_size(p_event_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select count(*)::int from public.event_interest where event_id = p_event_id
$$;

create or replace function private.reveal_push_payload(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select jsonb_build_object(
    'event_id', e.id,
    'titol', t.titulo,
    'quan', e.starts_at,
    'url', '/esdeveniment/' || e.id::text,
    'subscripcions', coalesce(
      (
        select jsonb_agg(jsonb_build_object(
          'endpoint', s.endpoint,
          'p256dh', s.p256dh,
          'auth', s.auth
        ))
        from public.push_subscription s
        -- Només qui ho ha demanat. «Avisa'm» és una acció explícita i això és
        -- l'única cosa que la fa servir: ningú no rep un avís per ser soci.
        where s.user_id in (
          select i.user_id from public.event_interest i where i.event_id = e.id
        )
      ),
      '[]'::jsonb
    )
  )
  from public.events e
  join public.event_title t on t.event_id = e.id
  where e.id = p_event_id
$$;

drop policy if exists "covers are readable by members" on storage.objects;
create policy "covers are readable by members" on storage.objects
  for select to authenticated
  using (((bucket_id = 'event-covers'::text) AND ( SELECT private.is_member_or_pending() AS is_member_or_pending)));

drop policy if exists proves_select_member on public.gimcana_proves;
create policy proves_select_member on public.gimcana_proves
  for select to authenticated
  using (( SELECT private.is_active_member() AS is_active_member));

drop policy if exists gimcanes_select_member on public.gimcanes;
create policy gimcanes_select_member on public.gimcanes
  for select to authenticated
  using (( SELECT private.is_active_member() AS is_active_member));

drop policy if exists equips_select_member on public.gimcana_equips;
create policy equips_select_member on public.gimcana_equips
  for select to authenticated
  using (( SELECT private.is_active_member() AS is_active_member));

drop policy if exists membres_select_member on public.gimcana_membres;
create policy membres_select_member on public.gimcana_membres
  for select to authenticated
  using (( SELECT private.is_active_member() AS is_active_member));

drop policy if exists enviaments_select on public.gimcana_enviaments;
create policy enviaments_select on public.gimcana_enviaments
  for select to authenticated
  using ((( SELECT private.is_admin() AS is_admin) OR (user_id = ( SELECT auth.uid() AS uid)) OR (equip_id = ( SELECT private.gimcana_team(( SELECT p.gimcana_id
           FROM gimcana_proves p
          WHERE (p.id = gimcana_enviaments.prova_id)), ( SELECT auth.uid() AS uid)) AS gimcana_team))));

drop policy if exists audit_select_admin on public.audit_log;
create policy audit_select_admin on public.audit_log
  for select to authenticated
  using (( SELECT private.is_admin() AS is_admin));

drop policy if exists avisos_pendents_select_admin on public.avisos_pendents;
create policy avisos_pendents_select_admin on public.avisos_pendents
  for select to authenticated
  using (( SELECT private.is_admin() AS is_admin));

drop policy if exists "gallery photos are readable by members" on storage.objects;
create policy "gallery photos are readable by members" on storage.objects
  for select to authenticated
  using (((bucket_id = 'event-photos'::text) AND ( SELECT private.is_active_member() AS is_active_member) AND ( SELECT private.event_is_published(private.event_photo_event(objects.name)) AS event_is_published) AND private.event_is_visible_to_caller(private.event_photo_event(name))));

drop policy if exists "gallery photos are written by whoever was there" on storage.objects;
create policy "gallery photos are written by whoever was there" on storage.objects
  for insert to authenticated
  with check (((bucket_id = 'event-photos'::text) AND (private.event_photo_owner(name) = ( SELECT auth.uid() AS uid)) AND ( SELECT private.was_at_event(private.event_photo_event(objects.name)) AS was_at_event)));

drop policy if exists photos_insert_own on public.event_photos;
create policy photos_insert_own on public.event_photos
  for insert to authenticated
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND ( SELECT private.was_at_event(event_photos.event_id) AS was_at_event) AND private.event_is_visible_to_caller(event_id)));

drop policy if exists econtent_select_member on public.event_content;
create policy econtent_select_member on public.event_content
  for select to authenticated
  using ((( SELECT private.is_active_member() AS is_active_member) AND private.event_is_published(event_id) AND private.event_is_visible_to_caller(event_id) AND (visible_from IS NOT NULL) AND (visible_from <= now())));

revoke insert on public.event_photos from authenticated;
grant insert on public.event_photos to authenticated;
drop index if exists public.event_photos_thumb_path_idx;

drop function if exists private.finestra_del_ranquing(timestamptz, timestamptz, boolean);
drop function if exists private.portada_visible(text);
drop function if exists private.gimcana_revelada(uuid);
drop function if exists private.gimcana_de_la_prova(uuid);
drop function if exists private.registre_d_un_avis_meu(jsonb);
drop function if exists private.pendent_meu(text, uuid);
drop function if exists private.avis_meu_sense_validar(uuid);
drop function if exists private.foto_despenjada(text);
