-- Rollback de la migració 99. No és a `migrations/` a posta: un fitxer aquí
-- dins el desfaria el mateix `db push` que acaba d'aplicar-lo.
--
-- Torna funcions i polítiques al cos que tenien abans. El que no torna: els
-- punts trets en tornar a tancar una reunió, el `created_at` de qui hagi entrat
-- a la cua mentrestant i les coordenades esborrades en desfer un fitxatge.
--
-- La 102 en torna a escriure una part (`attendances_ultima_placa` i les polítiques pròpies d'`attendances`): si hi és, s'ha de desfer abans.

drop trigger if exists attendances_torn_de_la_cua on public.attendances;
drop trigger if exists attendances_ultima_placa on public.attendances;
drop function if exists private.attendances_torn_de_la_cua();
drop function if exists private.attendances_ultima_placa();

create or replace function public.check_in_here(p_event_id uuid, p_lat double precision, p_lng double precision, p_precisio_m double precision DEFAULT NULL::double precision, p_client_request_id uuid DEFAULT NULL::uuid, p_taken_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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

  -- UNA REUNIÓ ES FITXA NOMÉS SI HI ETS CONVOCAT. Aquesta funció és `definer` i
  -- llegeix `events` sense passar per l'RLS, o sigui que la política que amaga
  -- les reunions de junta no la protegeix: la regla s'ha de dir aquí. És la de
  -- `meeting_roster` —de comi, tot soci actiu, que ja s'ha comprovat a dalt; de
  -- junta, només la junta— i per a qui no hi és convocat la resposta és la
  -- mateixa que si no existís. Vegeu la nota de dalt del fitxer.
  if v_event.tipo = 'reunio'
     and v_event.abast = 'junta'
     and not private.is_admin() then
    return jsonb_build_object('estat', 'no_hi_es');
  end if;

  -- L'hora que val. `p_taken_at` la posa el client per als fitxatges que van
  -- sortir de la cua sense cobertura, o sigui que no es creu: mai al futur, i
  -- ha de caure dins de la finestra igualment. L'hora de debò queda a
  -- l'audit_log, que l'escriu el servidor.
  v_at := least(coalesce(p_taken_at, now()), now());

  v_window := private.checkin_open_at(p_event_id);
  if not v_window @> (v_at at time zone 'UTC') then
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
  -- ho aixecaria, i la de comi els dóna qui la tanca. Vegeu la nota de dalt.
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

  -- SENSE `lat` NI `lng`: vegeu la migració 65. La distància i el marge d'error
  -- són el que la junta necessita per a jutjar un fitxatge, i no diuen on era
  -- ningú.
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
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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

  -- Only the attendance points. A "montaje" or a "conduir" awarded the same
  -- evening is a separate decision by a person, and undoing a scan is not a
  -- reason to reverse it.
  --
  -- It has to be a delete, not a compensating negative row: points_log has a
  -- partial unique index on (user_id, event_id) where motivo = 'asistencia',
  -- so the compensating row would collide with the row it compensates. And
  -- leaving anything behind that carries the original client_request_id would
  -- be worse than useless — check_in's `on conflict do nothing` has no target,
  -- so a re-scan would silently swallow the conflict and hand back a green
  -- verdict with zero points.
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

  -- A walk-in had no row before the scan, so putting it back means removing
  -- it. Anybody else keeps their row, and with it pagado, created_at — their
  -- place in the waiting-list order — and the id the payment trail points at.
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
         entry_photo_url = null
   where id = v_att.id;
end $$;

create or replace function public.set_exit_photo(p_event_id uuid, p_path text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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
     or (storage.foldername(p_path))[1] <> 'sortida'
     or (storage.foldername(p_path))[2] is distinct from p_event_id::text then
    raise exception 'cami que no et pertoca' using errcode = '42501';
  end if;

  update public.attendances
     set exit_photo_url = p_path,
         exit_photo_at = now()
   where user_id = v_me and event_id = p_event_id and estado = 'asistio';

  if not found then
    return jsonb_build_object('estat', 'no_hi_vas_ser');
  end if;

  return jsonb_build_object('estat', 'desada');
end $$;

create or replace function public.clear_exit_photo(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_me uuid := (select auth.uid());
  v_path text;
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

  update public.attendances
     set exit_photo_url = null,
         exit_photo_at = null
   where user_id = v_me and event_id = p_event_id;

  -- Handed back so the caller knows which object to remove. It is a path the
  -- caller could already read, and one they just stopped pointing at.
  return jsonb_build_object('estat', 'esborrada', 'cami', v_path);
end $$;

create or replace function public.set_entry_photo(p_event_id uuid, p_path text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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

  update public.attendances
     set entry_photo_url = p_path
   where user_id = v_me and event_id = p_event_id and estado = 'asistio';

  if not found then
    return jsonb_build_object('estat', 'no_hi_vas_ser');
  end if;

  return jsonb_build_object('estat', 'desada');
end $$;

create or replace function public.admin_close_meeting(p_event_id uuid, p_user_ids uuid[], p_acta text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_actor  uuid := (select auth.uid());
  v_event  public.events%rowtype;
  v_punts  int := 0;
  v_gent   int := 0;
  v_acta   text;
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

  -- Qui hi era. `on conflict` perquè la majoria ja hi tindran una fila del
  -- «hi seré», i el que canvia és l'estat.
  insert into public.attendances (user_id, event_id, estado)
  select u, p_event_id, 'asistio'
    from unnest(coalesce(p_user_ids, '{}'::uuid[])) as u
  on conflict (user_id, event_id) do update set estado = 'asistio';

  -- I qui NO hi era torna a 'no', perquè tancar-la dues vegades amb una llista
  -- diferent ha de deixar l'estat que diu la segona: sense això, treure algú de
  -- la llista el deixaria comptant com a assistent.
  update public.attendances
     set estado = 'no'
   where event_id = p_event_id
     and estado = 'asistio'
     and not (user_id = any (coalesce(p_user_ids, '{}'::uuid[])));

  select count(*)::int into v_gent
    from public.attendances
   where event_id = p_event_id and estado = 'asistio';

  -- Els punts, només si la reunió és de tota la comi. Una de junta no en
  -- reparteix: vegeu la nota de dalt del fitxer.
  if v_event.abast = 'comi' and v_event.puntos > 0 then
    insert into public.points_log (user_id, event_id, motivo, puntos, granted_by)
    select u, p_event_id, 'asistencia', v_event.puntos, v_actor
      from unnest(coalesce(p_user_ids, '{}'::uuid[])) as u
    on conflict do nothing;

    select count(*)::int * v_event.puntos into v_punts
      from public.points_log
     where event_id = p_event_id and motivo = 'asistencia';
  end if;

  -- L'acta. Els tres casos de la nota de dalt: absent no toca res, buida
  -- esborra, amb text desa.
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
      'punts_per_persona', case when v_event.abast = 'comi' then v_event.puntos else 0 end,
      -- Si al final HI HA acta, no si n'han enviat una en aquesta passada.
      'amb_acta', v_acta is not null
    )
  );

  return jsonb_build_object('hi_eren', v_gent, 'punts', v_punts);
end $$;

drop policy if exists att_update_self on public.attendances;
create policy att_update_self on public.attendances
  for update to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) AND ( SELECT private.is_active_member() AS is_active_member) AND (estado <> ALL (ARRAY['asistio'::text, 'cancelado'::text]))))
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND (estado = ANY (ARRAY['si'::text, 'potser'::text, 'no'::text, 'espera'::text, 'sollicitat'::text])) AND ((NOT private.event_is_junta_only(event_id)) OR ( SELECT private.is_admin() AS is_admin)) AND ((estado <> 'si'::text) OR (private.event_has_room(event_id) AND (NOT private.event_needs_confirming(event_id)))) AND ((estado <> 'espera'::text) OR (NOT private.event_has_room(event_id))) AND ((estado <> 'sollicitat'::text) OR private.event_needs_confirming(event_id))));

drop policy if exists att_delete_self on public.attendances;
create policy att_delete_self on public.attendances
  for delete to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) AND (estado <> ALL (ARRAY['asistio'::text, 'cancelado'::text]))));

drop policy if exists prop_update_self on public.proposals;
create policy prop_update_self on public.proposals
  for update to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) AND (estat = 'oberta'::text)))
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND (estat = 'oberta'::text)));

revoke insert on public.photo_reports from authenticated;
grant insert on public.photo_reports to authenticated;
