-- Rollback de la migració 102. No és a `migrations/` a posta: un fitxer aquí
-- dins el desfaria el mateix `db push` que acaba d'aplicar-lo.
--
-- Es pot aplicar amb la 103 posada o sense. Abans, el client ha de tornar a ser
-- el d'abans: el nou crida `waitlist_my_turn`, `admin_shared_phones`,
-- `admin_create_event` i `award_points` amb l'identificador de petició.
--
-- El que no torna: qui hagi entrat des de la cua conserva la plaça, els codis de
-- vuit caràcters continuen valent i les línies del registre es queden. Per això
-- el CHECK de `audit_log` es deixa amb les tres accions noves.

drop trigger if exists attendances_registre_directe on public.attendances;
drop trigger if exists events_registre_directe on public.events;
drop trigger if exists event_details_registre_directe on public.event_details;
drop trigger if exists event_content_registre_directe on public.event_content;
drop trigger if exists profiles_registre_directe on public.profiles;
drop function if exists private.registra_assistencia_directa();
drop function if exists private.registra_esdeveniment_directe();
drop function if exists private.registra_nom_directe();
drop function if exists public.admin_shared_phones();
drop function if exists public.waitlist_my_turn(uuid);
drop function if exists public.admin_create_event(
  uuid, text, text, timestamptz, int, int, int, text, timestamptz, boolean, text, text, timestamptz, text, text, boolean, boolean, text
);
drop table if exists private.event_peticions;
drop function if exists public.award_points(uuid, uuid, text, int, text, uuid);

drop policy if exists att_delete_self on public.attendances;
create policy att_delete_self on public.attendances
  for delete to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) AND (estado <> ALL (ARRAY['asistio'::text, 'cancelado'::text, 'rebutjat'::text]))));

drop policy if exists att_insert_self on public.attendances;
create policy att_insert_self on public.attendances
  for insert to authenticated
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND ( SELECT private.is_active_member() AS is_active_member) AND (estado = ANY (ARRAY['si'::text, 'potser'::text, 'no'::text, 'espera'::text, 'sollicitat'::text])) AND private.event_is_published(event_id) AND ((NOT private.event_is_junta_only(event_id)) OR ( SELECT private.is_admin() AS is_admin)) AND ((estado <> 'si'::text) OR (private.event_has_room(event_id) AND (NOT private.event_needs_confirming(event_id)))) AND ((estado <> 'espera'::text) OR (NOT private.event_has_room(event_id))) AND ((estado <> 'sollicitat'::text) OR private.event_needs_confirming(event_id))));

drop policy if exists att_select_public_si on public.attendances;
create policy att_select_public_si on public.attendances
  for select to authenticated
  using ((( SELECT private.is_active_member() AS is_active_member) AND (estado = ANY (ARRAY['si'::text, 'asistio'::text])) AND private.event_is_published(event_id) AND (NOT private.event_is_junta_only(event_id))));

drop policy if exists att_update_self on public.attendances;
create policy att_update_self on public.attendances
  for update to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) AND ( SELECT private.is_active_member() AS is_active_member) AND (estado <> ALL (ARRAY['asistio'::text, 'cancelado'::text, 'rebutjat'::text]))))
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND (estado = ANY (ARRAY['si'::text, 'potser'::text, 'no'::text, 'espera'::text, 'sollicitat'::text])) AND ((NOT private.event_is_junta_only(event_id)) OR ( SELECT private.is_admin() AS is_admin)) AND ((estado <> 'si'::text) OR (private.event_has_room(event_id) AND (NOT private.event_needs_confirming(event_id)))) AND ((estado <> 'espera'::text) OR (NOT private.event_has_room(event_id))) AND ((estado <> 'sollicitat'::text) OR private.event_needs_confirming(event_id))));
CREATE OR REPLACE FUNCTION private.attendances_ultima_placa()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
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

CREATE OR REPLACE FUNCTION public.set_attendance(p_event_id uuid, p_estado text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
declare
  v_estado  text := p_estado;
  v_full    boolean;
  v_confirm boolean;
begin
  if p_estado not in ('si', 'potser', 'no') then
    raise exception 'resposta invalida' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('attendance:' || p_event_id::text));

  v_full    := not private.event_has_room(p_event_id);
  v_confirm := private.event_needs_confirming(p_event_id);

  -- A retry must not compete for its own seat or undo a junta approval.
  -- This branch writes nothing, so check the same account and event eligibility
  -- as the INSERT policy before returning a confirmed answer.
  if p_estado = 'si'
      and private.is_active_member()
      and private.event_is_published(p_event_id)
      and (not private.event_is_junta_only(p_event_id) or private.is_admin())
      and exists (
        select 1
        from public.attendances a
        where a.user_id = (select auth.uid())
          and a.event_id = p_event_id
          and a.estado = 'si'
      ) then
    return jsonb_build_object(
      'estado', 'si',
      'ple', v_full,
      'cal_confirmacio', v_confirm,
      'posicio', null
    );
  end if;

  -- Order matters. On an event that needs deciding a yes is a request whether
  -- or not there is room: the waiting list answers "somebody else has the last
  -- place", and that is not the question here.
  if p_estado = 'si' and v_confirm then
    v_estado := 'sollicitat';
  elsif p_estado = 'si' and v_full then
    v_estado := 'espera';
  end if;

  insert into public.attendances (user_id, event_id, estado)
  values ((select auth.uid()), p_event_id, v_estado)
  on conflict (user_id, event_id) do update
    set estado = excluded.estado;

  return jsonb_build_object(
    'estado', v_estado,
    'ple', v_full,
    'cal_confirmacio', v_confirm,
    'posicio', case when v_estado = 'espera'
                    then public.waitlist_position(p_event_id) end
  );
end $$;

comment on function public.set_attendance(uuid,text) is
  'Records the caller''s answer under a per-event lock. A retry preserves an eligible caller''s confirmed place. RLS governs any change to an answer.';

CREATE OR REPLACE FUNCTION public.waitlist_position(p_event_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select posicio::int from (
    select a.user_id,
           row_number() over (order by a.created_at, a.id) as posicio
      from public.attendances a
     where a.event_id = p_event_id and a.estado = 'espera'
  ) q
  where q.user_id = (select auth.uid())
$$;

CREATE OR REPLACE FUNCTION public.waitlist_size(p_event_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select count(*)::int
    from public.attendances a
    join public.events e on e.id = a.event_id
   where a.event_id = p_event_id
     and a.estado = 'espera'
     and ((select private.is_admin())
          or (e.published and e.abast <> 'junta' and (select private.is_active_member())))
$$;

CREATE OR REPLACE FUNCTION public.resum_assistencies(p_event_ids uuid[], p_desde timestamp with time zone)
 RETURNS TABLE(event_id uuid, going integer, attended integer, mine text, mine_at timestamp with time zone, faces jsonb, recent_total integer, recent text[])
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $$
#variable_conflict use_column
begin
  if cardinality(p_event_ids) > 50 then
    raise exception 'massa esdeveniments: % (com a molt 50)', cardinality(p_event_ids)
      using errcode = '22023';
  end if;

  return query
  with ids as (
    select distinct unnest(p_event_ids) as event_id
  ),
  files as (
    select a.event_id,
           a.user_id,
           a.estado,
           a.created_at,
           p.nombre,
           p.avatar_url,
           a.user_id = (select auth.uid()) as meva,
           a.estado in ('si', 'asistio') as hi_va,
           a.estado in ('si', 'asistio')
             and a.user_id is distinct from (select auth.uid())
             and a.created_at >= p_desde
             and coalesce(p.nombre, '') <> '' as es_nou
      from public.attendances a
      left join public.profiles p on p.id = a.user_id
     where a.event_id = any (p_event_ids)
  ),
  numerades as (
    select f.*,
           row_number() over (
             partition by f.event_id, f.hi_va
             order by f.created_at desc, f.user_id
           ) as cara,
           row_number() over (
             partition by f.event_id, f.es_nou
             order by f.created_at desc, f.user_id
           ) as nou
      from files f
  )
  select ids.event_id,
         (count(n.user_id) filter (where n.hi_va))::int,
         (count(n.user_id) filter (where n.estado = 'asistio'))::int,
         (array_agg(n.estado) filter (where n.meva))[1],
         (array_agg(n.created_at) filter (where n.meva))[1],
         coalesce(
           jsonb_agg(
             jsonb_build_object(
               'user_id', n.user_id,
               'avatar_url', n.avatar_url,
               'created_at', n.created_at
             )
             order by n.created_at desc, n.user_id
           ) filter (where n.hi_va and n.cara <= 5),
           '[]'::jsonb
         ),
         (count(n.user_id) filter (where n.es_nou))::int,
         coalesce(
           array_agg(n.nombre order by n.created_at desc, n.user_id)
             filter (where n.es_nou and n.nou <= 2),
           '{}'::text[]
         )
    from ids
    left join numerades n on n.event_id = ids.event_id
   group by ids.event_id;
end $$;

comment on function public.resum_assistencies(uuid[],timestamp with time zone) is
  'Per esdeveniment: quants hi van, quants hi han fitxat, la meva resposta, les cinc últimes cares i quanta gent hi ha dit que sí des de p_desde, amb els dos noms més nous. Com a molt 50 esdeveniments. SECURITY INVOKER: les polítiques d''attendances i profiles decideixen què es compta, exactament com quan el client llegia les files.';

CREATE OR REPLACE FUNCTION public.award_points(p_user_id uuid, p_event_id uuid, p_motivo text, p_puntos integer, p_nota text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_id   uuid;
  v_nota text := private.nota_neta(coalesce(p_nota, ''));
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;
  -- Sense `conduir`: portar gent és l'únic motiu de cotxe que es pot donar.
  -- El CHECK de `points_log` sí que l'accepta encara, i és a posta: el que
  -- pot existir i el que es pot crear avui no són la mateixa llista.
  if p_motivo not in ('asistencia', 'montaje', 'trajo_gente', 'propuso', 'manual') then
    raise exception 'motiu invalid' using errcode = '22023';
  end if;
  if p_puntos = 0 or abs(p_puntos) > 500 then
    raise exception 'punts fora de rang' using errcode = '22023';
  end if;
  -- Un ajust a mà sense el per què és un número que ha aparegut. I un per què
  -- que no es veu és un per què que no s'hi ha escrit: ho decideix
  -- `private.nota_neta`, no `btrim`.
  if p_motivo = 'manual' and v_nota is null then
    raise exception 'un ajust a ma vol una nota' using errcode = '22023';
  end if;
  -- Restar per un dels motius de la porta continua sent cosa de l'owner: allà
  -- no hi ha cap lloc on escriure per què, i una resta muda no es pot
  -- respondre. Per `manual` hi ha nota obligatòria dues línies més amunt, i
  -- amb nota la junta sencera hi arriba.
  if p_puntos < 0 and p_motivo <> 'manual' and not private.is_owner() then
    raise exception 'nomes owner pot restar punts' using errcode = '42501';
  end if;

  insert into public.points_log (user_id, event_id, motivo, puntos, nota, granted_by)
  values (p_user_id, p_event_id, p_motivo, p_puntos, v_nota, (select auth.uid()))
  returning id into v_id;

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (
    (select auth.uid()),
    'award_points',
    p_user_id,
    jsonb_build_object(
      'motiu', p_motivo,
      'punts', p_puntos,
      'esdeveniment', p_event_id,
      'nota', v_nota
    )
  );

  return v_id;
end $$;

comment on function public.award_points(uuid,uuid,text,integer,text) is
  'Escriu una fila al llibre major. Cinc motius: `conduir` ja no es pot crear —el CHECK de points_log encara l''accepta, que l''historic no es reescriu—. `manual` exigeix nota —una nota que es vegi, no un blanc— i es l''unic motiu pel qual un admin pot restar; per als altres, restar continua sent de l''owner.';

revoke all on function public.award_points(uuid, uuid, text, int, text) from public, anon;
grant execute on function public.award_points(uuid, uuid, text, int, text) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_decide_proposal(p_id uuid, p_accepta boolean, p_nota text DEFAULT NULL::text, p_event_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_prop  public.proposals%rowtype;
  v_nota  text := nullif(btrim(p_nota), '');
  v_punts int;
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;

  -- Refused here rather than left to the screen, because the reason is the
  -- whole point of the column and a screen is one deploy away from forgetting.
  if not p_accepta and v_nota is null then
    raise exception 'cal dir per que no' using errcode = '22023';
  end if;

  if p_accepta then
    if p_event_id is null then
      raise exception 'cal l''esdeveniment en que es converteix' using errcode = '22023';
    end if;
    if not exists (select 1 from public.events where id = p_event_id) then
      raise exception 'esdeveniment inexistent' using errcode = '22023';
    end if;
  end if;

  select * into v_prop from public.proposals where id = p_id for update;
  if not found then
    raise exception 'proposta inexistent' using errcode = 'P0002';
  end if;

  -- Not an error: two admins looking at the same list on a Sunday evening.
  -- Returning what it already was is more use than a constraint violation,
  -- and it is what stops the points being paid twice.
  if v_prop.estat <> 'oberta' then
    return jsonb_build_object('estat', 'ja_decidida', 'era', v_prop.estat);
  end if;

  update public.proposals
     set estat      = case when p_accepta then 'acceptada' else 'descartada' end,
         event_id   = case when p_accepta then p_event_id end,
         nota_junta = v_nota,
         decided_by = (select auth.uid()),
         decided_at = now()
   where id = p_id;

  -- Read from the scale at the moment of deciding rather than written in here:
  -- the junta moves that number from /junta/barem and this has to follow it. A
  -- scale set to zero means no award, not a constraint violation from
  -- award_points, which refuses zero.
  if p_accepta then
    select punts into v_punts
      from public.point_values where mena = 'motiu' and clau = 'propuso';

    if coalesce(v_punts, 0) > 0 then
      perform public.award_points(
        v_prop.user_id, p_event_id, 'propuso', v_punts,
        'proposta: ' || v_prop.titol
      );
    end if;
  end if;

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (
    (select auth.uid()),
    'decide_proposal',
    p_id,
    jsonb_build_object(
      'titol', v_prop.titol,
      'autor', v_prop.user_id,
      'accepta', p_accepta,
      'esdeveniment', p_event_id,
      'punts', case when p_accepta then coalesce(v_punts, 0) else 0 end
    )
  );

  return jsonb_build_object(
    'estat', case when p_accepta then 'acceptada' else 'descartada' end,
    'punts', case when p_accepta then coalesce(v_punts, 0) else 0 end
  );
end $$;

comment on function public.admin_decide_proposal(uuid,boolean,text,uuid) is
  'Turns an idea into an event or turns it down. Refuses to turn one down without a reason. Awards whatever the barem says `propuso` is worth, read when deciding rather than hardcoded. Deciding an already-decided proposal returns what it was instead of paying again. Audited.';

CREATE OR REPLACE FUNCTION private.new_invite_code()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_code text;
  v_try  int := 0;
begin
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
      if i = 3 then v_code := v_code || '-'; end if;
    end loop;

    exit when not exists (select 1 from public.invites where codi = v_code);

    v_try := v_try + 1;
    if v_try > 20 then
      raise exception 'no s''ha pogut generar un codi lliure' using errcode = '55000';
    end if;
  end loop;

  return v_code;
end $$;

CREATE OR REPLACE FUNCTION public.admin_set_member_role(p_user_id uuid, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_actor uuid := (select auth.uid());
  v_old   text;
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;
  if p_role not in ('member', 'admin', 'owner') then
    raise exception 'rol invalid' using errcode = '22023';
  end if;
  if p_user_id = v_actor then
    raise exception 'no pots canviar el teu propi rol' using errcode = '42501';
  end if;

  select role into v_old from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'perfil inexistent' using errcode = '42501';
  end if;

  -- The one rank an admin cannot reach, in either direction.
  if (p_role = 'owner' or v_old = 'owner') and not private.is_owner() then
    raise exception 'nomes owner pot tocar el rol owner' using errcode = '42501';
  end if;

  update public.profiles set role = p_role where id = p_user_id;

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (v_actor, 'set_role', p_user_id, jsonb_build_object('de', v_old, 'a', p_role));
end $$;

comment on function public.admin_set_member_role(uuid,text) is
  'Any admin may name or unname another admin, so the June handover does not depend on reaching whoever set the project up. Only an owner may touch the owner role, and nobody may change their own. Audited.';

CREATE OR REPLACE FUNCTION public.admin_set_member_estat(p_user_id uuid, p_estat text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_actor uuid := (select auth.uid());
  v_old   text;
  v_role  text;
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;
  if p_estat not in ('pendent', 'actiu', 'baixa') then
    raise exception 'estat invalid' using errcode = '22023';
  end if;

  select estat, role into v_old, v_role
  from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'perfil inexistent' using errcode = '42501';
  end if;

  -- The handover happens every year and this is where it can go irrecoverably
  -- wrong. is_admin() is true for owners too, so without these two checks an
  -- admin could deactivate the only owner and leave the association with
  -- nobody able to appoint one — a state no one inside the app can undo.
  if v_role = 'owner' and not private.is_owner() then
    raise exception 'nomes un owner pot canviar l''estat d''un owner'
      using errcode = '42501';
  end if;

  if v_role = 'owner' and p_estat <> 'actiu'
     and (select count(*) from public.profiles
           where role = 'owner' and estat = 'actiu') <= 1
  then
    raise exception 'no pots deixar l''associacio sense owner' using errcode = '42501';
  end if;

  update public.profiles set estat = p_estat where id = p_user_id;

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (v_actor, 'set_estat', p_user_id, jsonb_build_object('de', v_old, 'a', p_estat));
end $$;

CREATE OR REPLACE FUNCTION public.admin_transfer_owner(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_actor uuid := (select auth.uid());
  v_role  text;
  v_estat text;
begin
  -- L'autorització, primera sentència del cos, i l'actor sempre de
  -- `auth.uid()` i no d'un paràmetre.
  if not private.is_owner() then
    raise exception 'nomes owner pot traspassar la propietat' using errcode = '42501';
  end if;
  if p_user_id = v_actor then
    raise exception 'ja la tens' using errcode = '42501';
  end if;

  -- Les dues files bloquejades abans de tocar-ne cap: dos owners traspassant a
  -- la vegada, o un traspàs contra una baixa, s'han de serialitzar o el
  -- recompte final depèn de qui arribi segon. En ordre d'id per no encreuar-se
  -- amb una altra transacció que faci el mateix a l'inrevés.
  perform 1 from public.profiles
   where id in (v_actor, p_user_id)
   order by id
     for update;

  select role, estat into v_role, v_estat
    from public.profiles where id = p_user_id;

  if not found then
    raise exception 'perfil inexistent' using errcode = '42501';
  end if;
  if v_estat <> 'actiu' then
    raise exception 'el desti no es un soci actiu' using errcode = '42501';
  end if;
  if v_role <> 'admin' then
    raise exception 'el desti ha de ser admin' using errcode = '42501';
  end if;

  update public.profiles set role = 'owner' where id = p_user_id;
  update public.profiles set role = 'admin' where id = v_actor;

  -- Una sola línia i no dues: és un acte, i el juny que ve la pregunta serà
  -- «qui la va donar i a qui», no «quantes files es van escriure».
  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (
    v_actor,
    'transfer_owner',
    p_user_id,
    jsonb_build_object('de', v_actor, 'a', p_user_id)
  );
end $$;

comment on function public.admin_transfer_owner(uuid) is
  'Puja un admin a owner i baixa el cridant a admin en una transacció. Dues crides separades deixarien l''associació amb dos owners o amb cap, i admin_set_member_role no ho pot fer perquè refusa canviar el propi rol. Només un owner, només cap a un admin actiu, i auditat.';

drop function if exists private.pot_tenir_placa(uuid, uuid);
drop function if exists private.cua(uuid);
drop function if exists private.event_has_ended(uuid);
drop function if exists private.queda_algun_altre_owner(uuid);
