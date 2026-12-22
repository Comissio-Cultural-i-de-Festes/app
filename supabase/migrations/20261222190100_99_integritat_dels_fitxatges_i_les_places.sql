-- Integritat: fitxatges, hores, places i reunions.
--
-- Cap canvi de punts ni de signatura. Els estats nous que pot rebre un client
-- vell són dels que ja coneix: `tancat` i `no_hi_es`.

-- ── fitxar per ubicació ─────────────────────────────────────────────────────
create or replace function public.check_in_here(
  p_event_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_precisio_m double precision default null,
  p_client_request_id uuid default null,
  p_taken_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me      uuid := (select auth.uid());
  v_event   public.events%rowtype;
  v_geo     private.event_geo%rowtype;
  v_att     public.attendances%rowtype;
  v_window  tsrange;
  v_at      timestamptz;
  v_dist    double precision;
  v_margin  double precision;
  v_was_reg boolean;
  v_points  int := 0;
  v_new_id  uuid;
begin
  if not private.is_active_member() then
    raise exception 'nomes socis' using errcode = '42501';
  end if;

  if p_lat is null or p_lng is null then
    raise exception 'calen coordenades' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('checkin:' || p_event_id::text));

  select * into v_event from public.events where id = p_event_id;
  if not found or not v_event.published then
    return jsonb_build_object('estat', 'no_hi_es');
  end if;

  -- Aquesta funció no passa per l'RLS: qui no és convocat a una reunió de junta
  -- ha de rebre el mateix que si no existís.
  if v_event.tipo = 'reunio'
     and v_event.abast = 'junta'
     and not private.is_admin() then
    return jsonb_build_object('estat', 'no_hi_es');
  end if;

  -- L'hora que val. `p_taken_at` la posa el client per als fitxatges que van
  -- sortir de la cua sense cobertura, o sigui que no es creu: mai al futur, ha
  -- de caure dins de la finestra i ha d'arribar com a molt un dia després que
  -- es tanqui. L'hora de debò queda a l'audit_log, que l'escriu el servidor.
  v_at := least(coalesce(p_taken_at, now()), now());

  v_window := private.checkin_open_at(p_event_id);
  if not v_window @> (v_at at time zone 'UTC')
     or now() at time zone 'UTC' > upper(v_window) + interval '24 hours' then
    return jsonb_build_object(
      'estat', 'tancat',
      'obre', lower(v_window),
      'tanca', upper(v_window)
    );
  end if;

  select * into v_geo from private.event_geo where event_id = p_event_id;
  if not found then
    return jsonb_build_object('estat', 'sense_lloc');
  end if;

  -- El marge d'error del propi mòbil compta. Dins d'un edifici el GPS dóna
  -- entre vint i cent metres, i sense això hi hauria gent dreta a la sala a
  -- qui l'app li diria que no hi és. Amb un topall, perquè un mòbil no es
  -- guanyi el fitxatge declarant una precisió absurda.
  v_margin := least(greatest(coalesce(p_precisio_m, 0), 0), 250);
  v_dist := private.distance_m(p_lat, p_lng, v_geo.lat, v_geo.lng);

  if v_dist > v_geo.radi_m + v_margin then
    return jsonb_build_object(
      'estat', 'lluny',
      'metres', round(v_dist)::int,
      'radi', v_geo.radi_m
    );
  end if;

  select * into v_att
  from public.attendances
  where user_id = v_me and event_id = p_event_id
  for update;

  if found and v_att.checked_in_at is not null then
    return jsonb_build_object('estat', 'ja_hi_ets', 'quan', v_att.checked_in_at);
  end if;

  -- Si la junta li ha dit que no, el fitxa la junta a la porta o ningú.
  if found and v_att.estado in ('rebutjat', 'cancelado') then
    return jsonb_build_object('estat', 'no_hi_es');
  end if;

  -- `was_registered` fals marca un walk-in, que és el que fa que la junta
  -- pugui reconciliar. No es refusa per capacitat: qui és dret a la sala hi
  -- és, i dir-li que no hi cap és discutir amb la realitat.
  v_was_reg := found and v_att.estado in ('si', 'potser', 'espera');

  if found then
    update public.attendances
       set estado = 'asistio',
           prev_estado = v_att.estado,
           checked_in_at = coalesce(checked_in_at, v_at),
           checked_in_by = coalesce(checked_in_by, v_me),
           was_registered = v_was_reg,
           checkin_via = 'ubicacio',
           checkin_lat = p_lat,
           checkin_lng = p_lng,
           checkin_precisio_m = p_precisio_m,
           checkin_dist_m = v_dist
     where user_id = v_me and event_id = p_event_id
    returning id into v_new_id;
  else
    insert into public.attendances (
      user_id, event_id, estado, checked_in_at, checked_in_by, was_registered,
      checkin_via, checkin_lat, checkin_lng, checkin_precisio_m, checkin_dist_m
    )
    values (
      v_me, p_event_id, 'asistio', v_at, v_me, false,
      'ubicacio', p_lat, p_lng, p_precisio_m, v_dist
    )
    returning id into v_new_id;
  end if;

  -- Idempotent pel mateix motiu que `check_in()`: la cua d'IndexedDB pot
  -- reenviar el mateix fitxatge i ha de pagar una sola vegada.
  --
  -- I una reunió no paga aquí: la de junta no reparteix punts i el disparador
  -- ho aixecaria, i la de comi els dóna qui la tanca.
  if v_event.tipo <> 'reunio' then
    insert into public.points_log (
      user_id, event_id, motivo, puntos, granted_by, client_request_id
    )
    values (
      v_me, p_event_id, 'asistencia', v_event.puntos, v_me, p_client_request_id
    )
    on conflict do nothing
    returning puntos into v_points;
  end if;

  -- Sense `lat` ni `lng` (migració 65): la distància i el marge d'error basten
  -- per a jutjar un fitxatge i no diuen on era ningú.
  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (
    v_me,
    'check_in_here',
    p_event_id,
    jsonb_build_object(
      'precisio_m', p_precisio_m,
      'dist_m', round(v_dist)::int,
      'declarada', v_at,
      'walkin', not v_was_reg
    )
  );

  return jsonb_build_object(
    'estat', 'fet',
    'punts', coalesce(v_points, 0),
    'metres', round(v_dist)::int,
    'walkin', not v_was_reg
  );
end $$;

create or replace function public.admin_undo_checkin(p_event_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_att public.attendances%rowtype;
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;

  select * into v_att
  from public.attendances
  where user_id = p_user_id and event_id = p_event_id
  for update;

  if not found or v_att.checked_in_at is null then
    raise exception 'aquesta persona no esta fitxada' using errcode = 'P0002';
  end if;

  -- Només els punts d'assistència: un «muntatge» de la mateixa nit és una altra
  -- decisió. I s'esborren en comptes de compensar-se perquè l'índex únic
  -- d'assistència no admet una segona fila, i perquè tornar a escanejar ha de
  -- poder tornar a pagar.
  delete from public.points_log
   where user_id = p_user_id and event_id = p_event_id and motivo = 'asistencia';

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (
    (select auth.uid()),
    'undo_checkin',
    v_att.id,
    jsonb_build_object(
      'esdeveniment', p_event_id,
      'soci', p_user_id,
      'era', coalesce(v_att.prev_estado, 'cap fila'),
      'fitxat_a', v_att.checked_in_at
    )
  );

  -- Qui va entrar sense apuntar-se no tenia fila: desfer-ho és treure-la. La
  -- resta la conserva, amb el pagament i el lloc a la cua.
  if coalesce(v_att.was_registered, false) = false and v_att.prev_estado is null then
    delete from public.attendances where id = v_att.id;
    return;
  end if;

  update public.attendances
     set estado = coalesce(v_att.prev_estado, 'si'),
         prev_estado = null,
         checked_in_at = null,
         checked_in_by = null,
         was_registered = null,
         entry_photo_url = null,
         checkin_via = null,
         checkin_lat = null,
         checkin_lng = null,
         checkin_precisio_m = null,
         checkin_dist_m = null
   where id = v_att.id;
end $$;

-- ── fotos de porta i hores ──────────────────────────────────────────────────
create or replace function public.set_exit_photo(p_event_id uuid, p_path text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me    uuid := (select auth.uid());
  v_visat boolean;
  v_tanca timestamptz;
begin
  if not private.is_active_member() then
    raise exception 'nomes socis' using errcode = '42501';
  end if;

  if p_path is null or p_path = '' then
    raise exception 'cal un cami' using errcode = '22023';
  end if;

  if private.door_photo_owner(p_path) is distinct from v_me
     or (storage.foldername(p_path))[1] <> 'sortida'
     or (storage.foldername(p_path))[2] is distinct from p_event_id::text then
    raise exception 'cami que no et pertoca' using errcode = '42501';
  end if;

  if not exists (
    select 1 from storage.objects o
     where o.bucket_id = 'door-photos' and o.name = p_path
  ) then
    raise exception 'foto inexistent' using errcode = '22023';
  end if;

  select e.hores_verificat_at is not null,
         upper(private.checkin_open_at(e.id)) at time zone 'UTC'
    into v_visat, v_tanca
    from public.events e
   where e.id = p_event_id;

  -- La foto es desa sempre; l'hora, que compta per a la memòria, no. Un cop
  -- visada no es mou, i passada l'activitat no pot anar més enllà del final.
  update public.attendances
     set exit_photo_url = p_path,
         exit_photo_at = case
           when v_visat then exit_photo_at
           when now() > v_tanca then coalesce(exit_photo_at, v_tanca)
           else now()
         end
   where user_id = v_me and event_id = p_event_id and estado = 'asistio';

  if not found then
    return jsonb_build_object('estat', 'no_hi_vas_ser');
  end if;

  return jsonb_build_object('estat', 'desada');
end $$;

create or replace function public.clear_exit_photo(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me    uuid := (select auth.uid());
  v_path  text;
  v_visat boolean;
begin
  if not private.is_active_member() then
    raise exception 'nomes socis' using errcode = '42501';
  end if;

  select exit_photo_url into v_path
  from public.attendances
  where user_id = v_me and event_id = p_event_id
  for update;

  if not found or v_path is null then
    return jsonb_build_object('estat', 'no_en_tens');
  end if;

  select e.hores_verificat_at is not null into v_visat
    from public.events e where e.id = p_event_id;

  -- La foto se'n va; l'hora d'unes hores ja visades es queda.
  update public.attendances
     set exit_photo_url = null,
         exit_photo_at = case when v_visat then exit_photo_at end
   where user_id = v_me and event_id = p_event_id;

  -- El camí torna perquè qui crida sàpiga quin objecte ha d'esborrar.
  return jsonb_build_object('estat', 'esborrada', 'cami', v_path);
end $$;

create or replace function public.set_entry_photo(p_event_id uuid, p_path text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
begin
  if not private.is_active_member() then
    raise exception 'nomes socis' using errcode = '42501';
  end if;

  if p_path is null or p_path = '' then
    raise exception 'cal un cami' using errcode = '22023';
  end if;

  if private.door_photo_owner(p_path) is distinct from v_me
     or (storage.foldername(p_path))[1] <> 'entrada'
     or (storage.foldername(p_path))[2] is distinct from p_event_id::text then
    raise exception 'cami que no et pertoca' using errcode = '42501';
  end if;

  if not exists (
    select 1 from storage.objects o
     where o.bucket_id = 'door-photos' and o.name = p_path
  ) then
    raise exception 'foto inexistent' using errcode = '22023';
  end if;

  update public.attendances
     set entry_photo_url = p_path
   where user_id = v_me and event_id = p_event_id and estado = 'asistio';

  if not found then
    return jsonb_build_object('estat', 'no_hi_vas_ser');
  end if;

  return jsonb_build_object('estat', 'desada');
end $$;

-- ── respostes ───────────────────────────────────────────────────────────────
-- Un «rebutjat» només el desfà la junta.
drop policy if exists att_update_self on public.attendances;
create policy att_update_self on public.attendances
  for update to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_active_member())
    and estado <> all (array['asistio', 'cancelado', 'rebutjat'])
  )
  with check (
    user_id = (select auth.uid())
    and estado = any (array['si', 'potser', 'no', 'espera', 'sollicitat'])
    and (
      not private.event_is_junta_only(event_id)
      or (select private.is_admin())
    )
    and (estado <> 'si' or (private.event_has_room(event_id)
                            and not private.event_needs_confirming(event_id)))
    and (estado <> 'espera' or not private.event_has_room(event_id))
    and (estado <> 'sollicitat' or private.event_needs_confirming(event_id))
  );

drop policy if exists att_delete_self on public.attendances;
create policy att_delete_self on public.attendances
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and estado <> all (array['asistio', 'cancelado', 'rebutjat'])
  );

-- La cua s'ordena per `created_at`, aquí i a la llista de la junta. Entrar-hi
-- la posa al dia; tornar-hi perquè la junta desfà un fitxatge, no.
create or replace function private.attendances_torn_de_la_cua()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  return new;
end $$;

revoke all on function private.attendances_torn_de_la_cua() from public, anon, authenticated;

drop trigger if exists attendances_torn_de_la_cua on public.attendances;
create trigger attendances_torn_de_la_cua
  before update of estado on public.attendances
  for each row
  when (new.estado = 'espera' and old.estado not in ('espera', 'asistio'))
  execute function private.attendances_torn_de_la_cua();

-- L'última plaça. La política compta sense esperar ningú, i dues peticions
-- directes alhora hi cabien totes dues. Aquí es torna a comptar amb el cadenat
-- de `set_attendance`. La junta pot passar-se del límit, i les RPC que fitxen
-- o decideixen, que corren com a propietari, ja fan el seu recompte.
create or replace function private.attendances_ultima_placa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.estado = 'si' or (select private.is_admin()) then
      return new;
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext('attendance:' || new.event_id::text));

  if not private.event_has_room(new.event_id) then
    raise exception 'no queden places' using errcode = '42501';
  end if;

  return new;
end $$;

revoke all on function private.attendances_ultima_placa() from public, anon, authenticated;

drop trigger if exists attendances_ultima_placa on public.attendances;
create trigger attendances_ultima_placa
  before insert or update of estado on public.attendances
  for each row
  when (new.estado = 'si')
  execute function private.attendances_ultima_placa();

-- ── reunions ────────────────────────────────────────────────────────────────
create or replace function public.admin_close_meeting(
  p_event_id uuid,
  p_user_ids uuid[],
  p_acta text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor  uuid := (select auth.uid());
  v_event  public.events%rowtype;
  v_punts  int := 0;
  v_gent   int := 0;
  v_acta   text;
  v_llista  uuid[];
  v_hi_eren uuid[];
  v_trets   int := 0;
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    raise exception 'esdeveniment inexistent' using errcode = 'P0002';
  end if;
  if v_event.tipo <> 'reunio' then
    raise exception 'nomes es tanquen reunions' using errcode = '22023';
  end if;

  -- Qui surt a la llista que ensenya la pantalla (`meeting_roster`). Una persona
  -- que ja no és activa no hi surt: ni entra ara ni perd el que tenia.
  select coalesce(array_agg(p.id), '{}'::uuid[]) into v_llista
    from public.profiles p
   where p.estat = 'actiu'
     and (v_event.abast = 'comi' or p.role in ('admin', 'owner'));

  select coalesce(array_agg(distinct u), '{}'::uuid[]) into v_hi_eren
    from unnest(coalesce(p_user_ids, '{}'::uuid[])) as u
   where u = any (v_llista);

  insert into public.attendances (user_id, event_id, estado)
  select u, p_event_id, 'asistio' from unnest(v_hi_eren) as u
  on conflict (user_id, event_id) do update set estado = 'asistio';

  -- Tancar-la un altre cop corregeix la llista: qui en surt torna a 'no' i es
  -- queda sense els punts que li havia donat la primera vegada.
  update public.attendances
     set estado = 'no'
   where event_id = p_event_id
     and estado = 'asistio'
     and user_id = any (v_llista)
     and not (user_id = any (v_hi_eren));

  delete from public.points_log
   where event_id = p_event_id
     and motivo = 'asistencia'
     and user_id = any (v_llista)
     and not (user_id = any (v_hi_eren));
  get diagnostics v_trets = row_count;

  select count(*)::int into v_gent
    from public.attendances
   where event_id = p_event_id and estado = 'asistio';

  -- Una reunió de junta no reparteix punts.
  if v_event.abast = 'comi' and v_event.puntos > 0 then
    insert into public.points_log (user_id, event_id, motivo, puntos, granted_by)
    select u, p_event_id, 'asistencia', v_event.puntos, v_actor
      from unnest(v_hi_eren) as u
    on conflict do nothing;

    select count(*)::int * v_event.puntos into v_punts
      from public.points_log
     where event_id = p_event_id and motivo = 'asistencia';
  end if;

  -- L'acta: absent no toca res, buida esborra, amb text desa.
  insert into public.event_details as d (event_id, acta)
  values (p_event_id, nullif(btrim(coalesce(p_acta, '')), ''))
  on conflict (event_id) do update
     set acta = case when p_acta is null then d.acta
                     else nullif(btrim(p_acta), '') end
  returning d.acta into v_acta;

  update public.events set tancada_at = now() where id = p_event_id;

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (
    v_actor,
    'close_meeting',
    p_event_id,
    jsonb_build_object(
      'abast', v_event.abast,
      'hi_eren', v_gent,
      'punts_trets', v_trets,
      'punts_per_persona', case when v_event.abast = 'comi' then v_event.puntos else 0 end,
      -- Si al final HI HA acta, no si n'han enviat una en aquesta passada.
      'amb_acta', v_acta is not null
    )
  );

  return jsonb_build_object('hi_eren', v_gent, 'punts', v_punts);
end $$;

-- ── idees i denúncies ───────────────────────────────────────────────────────
-- Amb un vot el text ja és el que algú ha avalat, com a `prop_delete_self`.
drop policy if exists prop_update_self on public.proposals;
create policy prop_update_self on public.proposals
  for update to authenticated
  using (user_id = (select auth.uid()) and estat = 'oberta' and vots = 0)
  with check (user_id = (select auth.uid()) and estat = 'oberta');

revoke insert on public.photo_reports from authenticated;
grant insert (photo_id, user_id, motiu) on public.photo_reports to authenticated;
