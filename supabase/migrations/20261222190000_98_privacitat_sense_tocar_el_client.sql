-- Privacitat que no demana cap canvi al client.
--
-- Tanca lectures que l'app no fa: telèfons de qui encara no ha acceptat el
-- cotxe, finestres lliures del rànquing, portades i proves abans d'hora, avisos
-- propis pendents de validar i fotos despenjades. Cap signatura no canvia.

-- ── cotxes ──────────────────────────────────────────────────────────────────
-- Qui és baixa conserva el cotxe a la taula, i sense mirar l'estat encara
-- podia convidar i llegir telèfons.
create or replace function private.is_ride_driver(p_ride_id uuid)
returns boolean
language sql
stable
parallel safe
security definer
set search_path = ''
as $$
  select private.is_active_member() and exists (
    select 1 from public.rides r
    where r.id = p_ride_id and r.driver_id = (select auth.uid())
  )
$$;

-- Només qui ha acceptat: el número se cedeix en pujar, no en ser convidat.
create or replace function public.ride_phones(p_ride_id uuid)
returns table (user_id uuid, nombre text, telefon text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.nombre, c.telefon
  from public.ride_seats s
  join public.profiles p on p.id = s.user_id
  left join public.profile_contact c on c.id = s.user_id
  where s.ride_id = p_ride_id
    and s.estat = 'a_dins'
    and private.is_ride_driver(p_ride_id)
  order by s.created_at
$$;

create or replace function public.invite_to_ride(p_ride_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride  public.rides%rowtype;
  v_taken int;
begin
  if not private.is_active_member() then
    raise exception 'nomes socis' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('ride:' || p_ride_id::text));

  select * into v_ride from public.rides where id = p_ride_id;
  if not found then
    return jsonb_build_object('estat', 'no_hi_es');
  end if;

  -- Només qui condueix, tampoc la junta: de qui és el cotxe ho decideix ell.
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

  -- Convidar algú de fora a una reunió de junta li diria que la reunió existeix.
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

  -- Qui ja va en un altre cotxe en aquest sentit no pot tenir dos seients.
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

-- ── rànquing ────────────────────────────────────────────────────────────────
-- Les finestres que el rànquing accepta, que són les que demana l'app:
--   · sense dates, o les d'un període de `ranking_periods`;
--   · la mateixa taula fa una setmana (`useBoard`), per a les fletxes;
--   · els últims set dies, només per escoles.
-- Les dues mòbils es fixen aquí a l'hora del servidor: si valgués la que envia
-- el mòbil, moure-la hora a hora tornaria a dir quan s'ha sancionat algú. El
-- marge és per als rellotges desviats i les consultes desades sense xarxa.
create or replace function private.finestra_del_ranquing(
  p_from timestamptz,
  p_to timestamptz,
  p_escoles boolean
)
returns table (des_de timestamptz, fins_a timestamptz, fa_una_setmana boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_marge   constant interval := interval '25 hours';
  v_setmana timestamptz := date_trunc('hour', now() - interval '7 days');
begin
  if (p_from is null and p_to is null) or exists (
    select 1 from public.ranking_periods rp
     where rp.starts_at is not distinct from p_from
       and rp.ends_at is not distinct from p_to
  ) then
    return query select p_from, p_to, false;
    return;
  end if;

  if p_escoles then
    if p_from between v_setmana - c_marge and v_setmana + c_marge
       and p_to between now() - c_marge and now() + c_marge then
      return query select v_setmana, date_trunc('hour', now()), false;
      return;
    end if;
  elsif p_to between v_setmana - c_marge and v_setmana + c_marge
     and (p_from is null
          or exists (select 1 from public.ranking_periods rp where rp.starts_at = p_from)) then
    return query select p_from, v_setmana, true;
    return;
  end if;

  raise exception 'aquesta finestra no es cap periode del ranquing' using errcode = '22023';
end $$;

revoke all on function private.finestra_del_ranquing(timestamptz, timestamptz, boolean)
  from public, anon, authenticated;

-- A la taula de fa una setmana `punts` va null: l'app només en llegeix la
-- posició, i restar els punts d'avui dels d'aleshores diria la sanció.
create or replace function public.ranking_period(
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns table (
  user_id uuid, nombre text, avatar_url text, escola text, punts int, posicio int
)
language sql
stable
security definer
set search_path = ''
as $$
  with f as (
    select * from private.finestra_del_ranquing(p_from, p_to, false)
  ),
  scored as (
    select pl.user_id, pl.puntos, coalesce(e.starts_at, pl.created_at) as moment
      from public.points_log pl
      left join public.events e on e.id = pl.event_id
  )
  select
    p.id,
    p.nombre,
    p.avatar_url,
    p.escola,
    case when not f.fa_una_setmana then coalesce(sum(s.puntos), 0)::int end,
    rank() over (order by coalesce(sum(s.puntos), 0) desc)::int
  from f
  cross join public.profiles p
  -- La finestra va al JOIN i no al WHERE: així qui no ha puntuat encara hi surt.
  left join scored s
    on s.user_id = p.id
   and (f.des_de is null or s.moment >= f.des_de)
   and (f.fins_a is null or s.moment <  f.fins_a)
  where p.estat = 'actiu'
    and p.hide_from_ranking = false
    and (select private.is_active_member())
  group by p.id, p.nombre, p.avatar_url, p.escola, f.fa_una_setmana
$$;

create or replace function public.ranking_escoles_period(
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns table (
  escola text, membres int, esdeveniments int, punts_totals int,
  punts_per_membre numeric, posicio int
)
language sql
stable
security definer
set search_path = ''
as $$
  with f as (
    select * from private.finestra_del_ranquing(p_from, p_to, true)
  ),
  scored as (
    select pl.user_id, pl.event_id, pl.puntos
      from f
      cross join public.points_log pl
      left join public.events e on e.id = pl.event_id
     where (f.des_de is null or coalesce(e.starts_at, pl.created_at) >= f.des_de)
       and (f.fins_a is null or coalesce(e.starts_at, pl.created_at) <  f.fins_a)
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
  -- Els punts a mà no tenen esdeveniment i no hi compten.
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

-- ── portades ────────────────────────────────────────────────────────────────
-- Per `cover_url` i no per la carpeta: el que es pot veure és la portada que
-- l'esdeveniment ensenya ara, i una de vella no és de ningú.
create or replace function private.portada_visible(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_details d
     where d.cover_url = p_name
       and private.event_is_revealed(d.event_id)
       and not private.event_is_junta_only(d.event_id)
  )
$$;

revoke all on function private.portada_visible(text) from public, anon;
grant execute on function private.portada_visible(text) to authenticated;

drop policy if exists "covers are readable by members" on storage.objects;
create policy "covers are readable by members" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'event-covers'
    and (select private.is_member_or_pending())
    and ((select private.is_admin()) or private.portada_visible(name))
  );

-- ── gimcana ─────────────────────────────────────────────────────────────────
-- L'app llegeix les proves per `gimcana_for_event`, que ja espera que obri; la
-- taula no ho feia. La junta té les seves polítiques i no hi passa.
create or replace function private.gimcana_revelada(p_gimcana_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.gimcanes g
     where g.id = p_gimcana_id
       and private.event_is_revealed(g.event_id)
       and private.event_is_visible_to_caller(g.event_id)
  )
$$;

-- `enviaments_select` buscava la gimcana a `gimcana_proves` amb els permisos de
-- qui mira: amb la prova tapada, l'equip deixaria de veure les seves fotos.
create or replace function private.gimcana_de_la_prova(p_prova_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.gimcana_id from public.gimcana_proves p where p.id = p_prova_id
$$;

revoke all on function private.gimcana_revelada(uuid) from public, anon;
revoke all on function private.gimcana_de_la_prova(uuid) from public, anon;
grant execute on function private.gimcana_revelada(uuid) to authenticated;
grant execute on function private.gimcana_de_la_prova(uuid) to authenticated;

drop policy if exists proves_select_member on public.gimcana_proves;
create policy proves_select_member on public.gimcana_proves
  for select to authenticated
  using (
    (select private.is_active_member())
    and private.gimcana_revelada(gimcana_id)
    and private.gimcana_is_open(gimcana_id)
  );

drop policy if exists gimcanes_select_member on public.gimcanes;
create policy gimcanes_select_member on public.gimcanes
  for select to authenticated
  using (
    (select private.is_active_member())
    and private.event_is_revealed(event_id)
    and private.event_is_visible_to_caller(event_id)
  );

drop policy if exists equips_select_member on public.gimcana_equips;
create policy equips_select_member on public.gimcana_equips
  for select to authenticated
  using ((select private.is_active_member()) and private.gimcana_revelada(gimcana_id));

drop policy if exists membres_select_member on public.gimcana_membres;
create policy membres_select_member on public.gimcana_membres
  for select to authenticated
  using ((select private.is_active_member()) and private.gimcana_revelada(gimcana_id));

drop policy if exists enviaments_select on public.gimcana_enviaments;
create policy enviaments_select on public.gimcana_enviaments
  for select to authenticated
  using (
    (select private.is_admin())
    or user_id = (select auth.uid())
    or equip_id = private.gimcana_team(
         private.gimcana_de_la_prova(prova_id), (select auth.uid()))
  );

-- ── registre i pendents propis ──────────────────────────────────────────────
-- `avisos` ja no ensenya a ningú un avís seu sense validar; el registre sí.
create or replace function private.avis_meu_sense_validar(p_avis_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.avisos a
     where a.id = p_avis_id
       and a.user_id = (select auth.uid())
       and a.validat_at is null
  )
$$;

-- El telèfon s'esborra quan el pendent s'enllaça, i des d'aleshores qui diu de
-- qui és és l'avís.
create or replace function private.pendent_meu(p_telefon_9 text, p_avis_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.avis_meu_sense_validar(p_avis_id) or exists (
    select 1 from public.profile_contact c
     where c.id = (select auth.uid())
       and private.darrers_9(c.telefon) = p_telefon_9
  )
$$;

-- Totes les files del registre que parlen d'un avís en porten l'`avis`.
create or replace function private.registre_d_un_avis_meu(p_detall jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.avis_meu_sense_validar(private.uuid_or_null(p_detall ->> 'avis'))
$$;

revoke all on function private.avis_meu_sense_validar(uuid) from public, anon, authenticated;
revoke all on function private.pendent_meu(text, uuid) from public, anon;
revoke all on function private.registre_d_un_avis_meu(jsonb) from public, anon;
grant execute on function private.pendent_meu(text, uuid) to authenticated;
grant execute on function private.registre_d_un_avis_meu(jsonb) to authenticated;

drop policy if exists audit_select_admin on public.audit_log;
create policy audit_select_admin on public.audit_log
  for select to authenticated
  using (
    (select private.is_admin())
    and case
          when target_id = (select auth.uid())
          then not private.registre_d_un_avis_meu(detall)
          else true
        end
  );

drop policy if exists avisos_pendents_select_admin on public.avisos_pendents;
create policy avisos_pendents_select_admin on public.avisos_pendents
  for select to authenticated
  using ((select private.is_admin()) and not private.pendent_meu(telefon_9, avis_id));

create or replace function public.retira_avis_pendent(p_id uuid, p_nota text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
  if private.pendent_meu(v_p.telefon_9, v_p.avis_id) then
    raise exception 'ningu no es pot tocar els seus propis avisos'
      using errcode = '42501', hint = 'avis_propi';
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

-- Enllaçar-lo a un altre també seria treure-se'l de sobre.
create or replace function public.enllaca_avis_pendent(p_id uuid, p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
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
  if private.pendent_meu(v_p.telefon_9, v_p.avis_id) then
    raise exception 'ningu no es pot tocar els seus propis avisos'
      using errcode = '42501', hint = 'avis_propi';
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

-- ── fotos de la galeria ─────────────────────────────────────────────────────
-- Una foto despenjada deixa de sortir també de Storage, i ningú no la torna a
-- penjar apuntant-hi una fila nova.
create index if not exists event_photos_thumb_path_idx on public.event_photos (thumb_path);

create or replace function private.foto_despenjada(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_photos f
     where f.path = p_name and f.hidden_at is not null
  ) or exists (
    select 1 from public.event_photos f
     where f.thumb_path = p_name and f.hidden_at is not null
  )
$$;

revoke all on function private.foto_despenjada(text) from public, anon;
grant execute on function private.foto_despenjada(text) to authenticated;

drop policy if exists "gallery photos are readable by members" on storage.objects;
create policy "gallery photos are readable by members" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'event-photos'
    and (select private.is_active_member())
    and private.event_is_published(private.event_photo_event(name))
    and private.event_is_visible_to_caller(private.event_photo_event(name))
    and ((select private.is_admin()) or not private.foto_despenjada(name))
  );

drop policy if exists "gallery photos are written by whoever was there" on storage.objects;
create policy "gallery photos are written by whoever was there" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'event-photos'
    and (select private.is_active_member())
    and private.event_photo_owner(name) = (select auth.uid())
    and private.was_at_event(private.event_photo_event(name))
  );

drop policy if exists photos_insert_own on public.event_photos;
create policy photos_insert_own on public.event_photos
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.is_active_member())
    and private.was_at_event(event_id)
    and private.event_is_visible_to_caller(event_id)
    and private.event_photo_event(path) = event_id
    and private.event_photo_owner(path) = user_id
    and private.event_photo_event(thumb_path) = event_id
    and private.event_photo_owner(thumb_path) = user_id
    and not private.foto_despenjada(path)
    and not private.foto_despenjada(thumb_path)
  );

revoke insert on public.event_photos from authenticated;
grant insert (id, event_id, user_id, path, thumb_path) on public.event_photos to authenticated;

-- ── mides i llistes ─────────────────────────────────────────────────────────
create or replace function public.meeting_roster(p_event_id uuid)
returns table (user_id uuid, nombre text, avatar_url text, estado text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.nombre, p.avatar_url, coalesce(a.estado, 'pendent')
    from public.events e
    join public.profiles p
      on p.estat = 'actiu'
     and (e.abast = 'comi' or p.role in ('admin', 'owner'))
    left join public.attendances a on a.event_id = e.id and a.user_id = p.id
   where e.id = p_event_id
     and e.tipo = 'reunio'
     -- La junta sempre; un soci, només d'una reunió de comi ja publicada.
     and ((select private.is_admin())
          or (e.published and e.abast = 'comi' and (select private.is_active_member())))
   order by p.nombre
$$;

create or replace function public.waitlist_size(p_event_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int
    from public.attendances a
    join public.events e on e.id = a.event_id
   where a.event_id = p_event_id
     and a.estado = 'espera'
     and ((select private.is_admin())
          or (e.published and e.abast <> 'junta' and (select private.is_active_member())))
$$;

create or replace function public.event_interest_size(p_event_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int
    from public.event_interest i
    join public.events e on e.id = i.event_id
   where i.event_id = p_event_id
     and ((select private.is_admin())
          or (e.published and e.abast <> 'junta' and (select private.is_active_member())))
$$;

-- ── contingut i avís de revelació ───────────────────────────────────────────
-- `visible_from` no es mou si la junta ajorna la revelació.
drop policy if exists econtent_select_member on public.event_content;
create policy econtent_select_member on public.event_content
  for select to authenticated
  using (
    (select private.is_active_member())
    and private.event_is_revealed(event_id)
    and private.event_is_visible_to_caller(event_id)
    and visible_from is not null
    and visible_from <= now()
  );

create or replace function private.reveal_push_payload(p_event_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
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
        -- Només qui ho ha demanat i encara és soci.
        join public.event_interest i on i.user_id = s.user_id and i.event_id = e.id
        join public.profiles p on p.id = s.user_id and p.estat = 'actiu'
      ),
      '[]'::jsonb
    )
  )
  from public.events e
  join public.event_title t on t.event_id = e.id
  where e.id = p_event_id
$$;
