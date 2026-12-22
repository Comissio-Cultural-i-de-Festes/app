-- Les decisions acceptades el 22 de desembre.
--
-- L'app vella continua funcionant. No toca cap fila: qui té plaça la conserva.
-- L'única signatura que canvia és la d'`award_points`, que guanya un paràmetre
-- opcional al final.

-- ── la cua ──────────────────────────────────────────────────────────────────
-- Una sola definició de l'ordre. Qui és baixa no pot entrar, i comptar-lo
-- deixaria la plaça parada al seu davant.
create or replace function private.cua(p_event_id uuid)
returns table (user_id uuid, posicio int)
language sql
stable
security definer
set search_path = ''
as $$
  select a.user_id, (row_number() over (order by a.created_at, a.id))::int
    from public.attendances a
    join public.profiles p on p.id = a.user_id
   where a.event_id = p_event_id
     and a.estado = 'espera'
     and p.estat = 'actiu'
$$;

revoke all on function private.cua(uuid) from public, anon, authenticated;

-- Hi cap qui ja té plaça i qui és entre els primers N de la cua, on N són les
-- places lliures. Qui no hi és compta com si s'hi posés ara, l'últim.
create or replace function private.pot_tenir_placa(p_event_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when e.plazas is null then true
    when exists (
      select 1 from public.attendances a
       where a.event_id = e.id and a.user_id = p_user_id
         and a.estado in ('si', 'asistio')
    ) then true
    else coalesce(
           (select c.posicio from private.cua(e.id) c where c.user_id = p_user_id),
           (select count(*) + 1 from private.cua(e.id))
         ) <= e.plazas - (
           select count(*) from public.attendances a
            where a.event_id = e.id and a.estado in ('si', 'asistio')
         )
  end
  from public.events e
  where e.id = p_event_id
$$;

revoke all on function private.pot_tenir_placa(uuid, uuid) from public, anon;
grant execute on function private.pot_tenir_placa(uuid, uuid) to authenticated;

-- El final és el de `private.checkin_open_at`, sense l'hora de marge.
create or replace function private.event_has_ended(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select now() >= coalesce(d.ends_at, e.starts_at + interval '6 hours')
    from public.events e
    left join public.event_details d on d.event_id = e.id
   where e.id = p_event_id
$$;

revoke all on function private.event_has_ended(uuid) from public, anon;
grant execute on function private.event_has_ended(uuid) to authenticated;

create or replace function public.waitlist_position(p_event_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select c.posicio from private.cua(p_event_id) c where c.user_id = (select auth.uid())
$$;

create or replace function public.waitlist_size(p_event_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int
    from private.cua(p_event_id) c
    join public.events e on e.id = p_event_id
   where (select private.is_admin())
      or (e.published and e.abast <> 'junta' and (select private.is_active_member()))
$$;

-- Si em toca: soc a la cua i, si ara dic que sí, hi entro. Només parla de qui
-- ho pregunta.
create or replace function public.waitlist_my_turn(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.cua(p_event_id) c where c.user_id = (select auth.uid()))
     and private.event_is_published(p_event_id)
     and not private.event_needs_confirming(p_event_id)
     and not private.event_has_ended(p_event_id)
     and private.pot_tenir_placa(p_event_id, (select auth.uid()))
$$;

revoke all on function public.waitlist_my_turn(uuid) from public, anon;
grant execute on function public.waitlist_my_turn(uuid) to authenticated, service_role;
comment on function public.waitlist_my_turn(uuid) is
  'Si qui crida és a la cua i ara mateix hi pot entrar dient que sí. No diu res de ningú més.';

create or replace function public.set_attendance(p_event_id uuid, p_estado text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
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

  -- Un reintent no competeix per la plaça que ja té ni desfà el sí de la junta.
  -- Aquí no s'escriu res, i per això es mira el mateix que la política.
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

  if private.event_has_ended(p_event_id) then
    raise exception 'aquesta activitat ja s''ha acabat'
      using errcode = '42501', hint = 'activitat_acabada';
  end if;

  -- L'ordre importa: on decideix la junta, un sí és una petició, hi hagi lloc o
  -- no. A la resta, hi entra qui li toca i els altres van o es queden a la cua.
  if p_estado = 'si' and v_confirm then
    v_estado := 'sollicitat';
  elsif p_estado = 'si'
      and not private.pot_tenir_placa(p_event_id, (select auth.uid())) then
    v_estado := 'espera';
  end if;

  -- Perquè el registre no prengui la resposta d'algú de la junta per un canvi
  -- fet a mà.
  perform set_config('comi.resposta_propia', 'si', true);

  insert into public.attendances (user_id, event_id, estado)
  values ((select auth.uid()), p_event_id, v_estado)
  on conflict (user_id, event_id) do update
    set estado = excluded.estado;

  perform set_config('comi.resposta_propia', '', true);

  return jsonb_build_object(
    'estado', v_estado,
    'ple', v_full,
    'cal_confirmacio', v_confirm,
    'posicio', case when v_estado = 'espera'
                    then public.waitlist_position(p_event_id) end
  );
end $$;

comment on function public.set_attendance(uuid, text) is
  'Desa la resposta de qui crida, amb un cadenat per activitat. Amb cua, només hi '
  'entra qui és entre els primers tants com places lliures; un sí nou va al final. '
  'Reintentar un sí confirmat no el perd. Un cop acabada l''activitat, no canvia res.';

-- La mateixa regla per a qui escriu a la taula sense passar per la funció, ara
-- amb el final de l'activitat.
drop policy if exists att_insert_self on public.attendances;
create policy att_insert_self on public.attendances
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.is_active_member())
    and estado = any (array['si', 'potser', 'no', 'espera', 'sollicitat'])
    and private.event_is_published(event_id)
    and not private.event_has_ended(event_id)
    and (
      not private.event_is_junta_only(event_id)
      or (select private.is_admin())
    )
    and (estado <> 'si' or (private.pot_tenir_placa(event_id, user_id)
                            and not private.event_needs_confirming(event_id)))
    and (estado <> 'espera' or not private.pot_tenir_placa(event_id, user_id))
    and (estado <> 'sollicitat' or private.event_needs_confirming(event_id))
  );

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
    and not private.event_has_ended(event_id)
    and (
      not private.event_is_junta_only(event_id)
      or (select private.is_admin())
    )
    and (estado <> 'si' or (private.pot_tenir_placa(event_id, user_id)
                            and not private.event_needs_confirming(event_id)))
    and (estado <> 'espera' or not private.pot_tenir_placa(event_id, user_id))
    and (estado <> 'sollicitat' or private.event_needs_confirming(event_id))
  );

-- Una fila pagada no l'esborra mai el soci: per desapuntar-se hi ha el «no».
drop policy if exists att_delete_self on public.attendances;
create policy att_delete_self on public.attendances
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and estado <> all (array['asistio', 'cancelado', 'rebutjat'])
    and not pagado
    and not private.event_has_ended(event_id)
  );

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

  if not private.pot_tenir_placa(new.event_id, new.user_id) then
    raise exception 'no queden places' using errcode = '42501';
  end if;

  return new;
end $$;

-- ── un cop acabada, qui hi va ser ───────────────────────────────────────────
-- Els «sí» dels altres deixen de llegir-se: comparats amb els fitxats dirien
-- qui no hi va anar.
drop policy if exists att_select_public_si on public.attendances;
create policy att_select_public_si on public.attendances
  for select to authenticated
  using (
    (select private.is_active_member())
    and estado in ('si', 'asistio')
    and private.event_is_published(event_id)
    and not private.event_is_junta_only(event_id)
    and (estado = 'asistio' or not private.event_has_ended(event_id))
  );

-- El mateix per al recompte, també per al meu «sí» i per a la junta: si no,
-- «hi van ser» comptaria qui només ho havia dit.
create or replace function public.resum_assistencies(p_event_ids uuid[], p_desde timestamptz)
returns table (
  event_id uuid, going int, attended int, mine text, mine_at timestamptz,
  faces jsonb, recent_total int, recent text[]
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
begin
  if cardinality(p_event_ids) > 50 then
    raise exception 'massa esdeveniments: % (com a molt 50)', cardinality(p_event_ids)
      using errcode = '22023';
  end if;

  return query
  with ids as materialized (
    select i.event_id, coalesce(private.event_has_ended(i.event_id), false) as acabat
      from (select distinct unnest(p_event_ids) as event_id) i
  ),
  files as (
    select a.event_id,
           a.user_id,
           a.estado,
           a.created_at,
           p.nombre,
           p.avatar_url,
           a.user_id = (select auth.uid()) as meva,
           (a.estado = 'asistio' or (a.estado = 'si' and not ids.acabat)) as hi_va,
           (a.estado = 'asistio' or (a.estado = 'si' and not ids.acabat))
             and a.user_id is distinct from (select auth.uid())
             and a.created_at >= p_desde
             and coalesce(p.nombre, '') <> '' as es_nou
      from public.attendances a
      join ids on ids.event_id = a.event_id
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

comment on function public.resum_assistencies(uuid[], timestamptz) is
  'Per esdeveniment: quants hi van, quants hi han fitxat, la meva resposta, les cinc '
  'últimes cares i quanta gent hi ha dit que sí des de p_desde, amb els dos noms més '
  'nous. Un cop acabat, només compten els fitxats. Com a molt 50 esdeveniments. '
  'SECURITY INVOKER: les polítiques d''attendances i profiles decideixen què es compta.';

-- ── punts ───────────────────────────────────────────────────────────────────
-- Ningú no es dona punts a si mateix. Fitxar-se a la porta i tancar una reunió
-- on un mateix hi era no passen per aquí.
--
-- `p_client_request_id` fa que un reintent no pagui dues vegades. S'esborra la
-- signatura vella perquè PostgREST no en trobi dues.
drop function if exists public.award_points(uuid, uuid, text, int, text);

create or replace function public.award_points(
  p_user_id uuid,
  p_event_id uuid,
  p_motivo text,
  p_puntos int,
  p_nota text default null,
  p_client_request_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id   uuid;
  v_fila public.points_log%rowtype;
  v_nota text := private.nota_neta(coalesce(p_nota, ''));
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'ningu no es dona punts a si mateix'
      using errcode = '42501', hint = 'punts_propis';
  end if;
  -- Sense `conduir`: portar gent és l'únic motiu de cotxe que es pot donar. El
  -- CHECK de `points_log` encara l'accepta, per a les files d'abans.
  if p_motivo not in ('asistencia', 'montaje', 'trajo_gente', 'propuso', 'manual') then
    raise exception 'motiu invalid' using errcode = '22023';
  end if;
  if p_puntos = 0 or abs(p_puntos) > 500 then
    raise exception 'punts fora de rang' using errcode = '22023';
  end if;
  if p_motivo = 'manual' and v_nota is null then
    raise exception 'un ajust a ma vol una nota' using errcode = '22023';
  end if;
  -- Restar sense nota és cosa de l'owner; amb nota, de tota la junta.
  if p_puntos < 0 and p_motivo <> 'manual' and not private.is_owner() then
    raise exception 'nomes owner pot restar punts' using errcode = '42501';
  end if;

  insert into public.points_log (
    user_id, event_id, motivo, puntos, nota, granted_by, client_request_id
  )
  values (
    p_user_id, p_event_id, p_motivo, p_puntos, v_nota, (select auth.uid()), p_client_request_id
  )
  on conflict (client_request_id) where client_request_id is not null do nothing
  returning id into v_id;

  -- Ja s'havia desat: es torna aquella fila i no s'escriu res, ni al registre.
  if v_id is null then
    select * into v_fila from public.points_log where client_request_id = p_client_request_id;
    if v_fila.user_id = p_user_id
       and v_fila.event_id is not distinct from p_event_id
       and v_fila.motivo = p_motivo
       and v_fila.puntos = p_puntos then
      return v_fila.id;
    end if;
    raise exception 'aquest identificador ja es d''uns altres punts' using errcode = '22023';
  end if;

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

revoke all on function public.award_points(uuid, uuid, text, int, text, uuid) from public, anon;
grant execute on function public.award_points(uuid, uuid, text, int, text, uuid)
  to authenticated, service_role;
comment on function public.award_points(uuid, uuid, text, int, text, uuid) is
  'Escriu una fila al llibre major, mai a favor de qui crida. `manual` exigeix una nota '
  'que es vegi i és l''únic motiu pel qual un admin pot restar. Amb el mateix '
  'p_client_request_id i les mateixes dades torna la fila que ja hi havia.';

create or replace function public.admin_decide_proposal(
  p_id uuid,
  p_accepta boolean,
  p_nota text default null,
  p_event_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prop  public.proposals%rowtype;
  v_nota  text := nullif(btrim(coalesce(p_nota, '')), '');
  v_punts int;
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;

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

  -- No és un error: dues persones de la junta mirant la mateixa llista. I és el
  -- que evita pagar-la dues vegades.
  if v_prop.estat <> 'oberta' then
    return jsonb_build_object('estat', 'ja_decidida', 'era', v_prop.estat);
  end if;

  -- Acceptar-la paga. La pròpia es pot descartar, però no acceptar, ni que el
  -- barem sigui a zero.
  if p_accepta and v_prop.user_id = (select auth.uid()) then
    raise exception 'la teva idea l''ha d''acceptar algu altre'
      using errcode = '42501', hint = 'idea_propia';
  end if;

  update public.proposals
     set estat      = case when p_accepta then 'acceptada' else 'descartada' end,
         event_id   = case when p_accepta then p_event_id end,
         nota_junta = v_nota,
         decided_by = (select auth.uid()),
         decided_at = now()
   where id = p_id;

  -- El barem es llegeix en decidir. A zero no paga, i `award_points` el
  -- refusaria.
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

-- ── el registre dels canvis a mà ────────────────────────────────────────────
-- La llista sencera, partint de la de la 93, i tres accions més.
alter table public.audit_log drop constraint if exists audit_log_accio_check;

alter table public.audit_log
  add constraint audit_log_accio_check check (accio in (
    'assistencia_directa',
    'avis',
    'avis_pendent',
    'award_points',
    'check_in_here',
    'close_meeting',
    'consulta_viatgers',
    'create_event',
    'create_invite',
    'decide_attendance',
    'decide_proposal',
    'delete_event',
    'delete_grau',
    'edit_event',
    'edita_mesura_presa',
    'enllaca_avis_pendent',
    'esdeveniment_directe',
    'hores_persona',
    'nom_directe',
    'rebutja_avis',
    'retira_avis',
    'retira_avis_pendent',
    'reveal_push',
    'revoke_invite',
    'save_grau',
    'save_periods',
    'set_avis_tipus',
    'set_demana_viatger',
    'set_estat',
    'set_hores',
    'set_paid',
    'set_point_value',
    'set_published',
    'set_role',
    'transfer_owner',
    'undo_checkin',
    'valida_avis',
    'visa_hores'
  ));

-- Els tres disparadors només salten quan qui escriu és `authenticated`, és a
-- dir, un client directament a la taula. Les RPC corren com a propietari i ja
-- deixen el seu rastre.
create or replace function private.registra_assistencia_directa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila public.attendances%rowtype;
begin
  if tg_op = 'DELETE' then v_fila := old; else v_fila := new; end if;

  if not private.is_admin()
     or (tg_op = 'UPDATE' and new.estado = old.estado)
     or (v_fila.user_id = (select auth.uid())
         and current_setting('comi.resposta_propia', true) = 'si') then
    return null;
  end if;

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (
    (select auth.uid()),
    'assistencia_directa',
    v_fila.user_id,
    jsonb_build_object(
      'esdeveniment', v_fila.event_id,
      'que', case tg_op when 'INSERT' then 'alta' when 'UPDATE' then 'canvi' else 'baixa' end,
      'de', case when tg_op <> 'INSERT' then old.estado end,
      'a', case when tg_op <> 'DELETE' then new.estado end,
      'pagat', v_fila.pagado
    )
  );
  return null;
end $$;

-- D'`events`, els valors. De la descripció, el lloc i el contingut, només quins
-- camps: són text lliure i hi pot haver un telèfon o un enllaç de mapa.
create or replace function private.registra_esdeveniment_directe()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_abans   jsonb := '{}';
  v_despres jsonb := '{}';
  v_fila    jsonb;
  v_camps   jsonb;
  v_valors  jsonb;
begin
  if not private.is_admin() then
    return null;
  end if;

  if tg_op <> 'INSERT' then v_abans := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_despres := to_jsonb(new); end if;
  v_fila := case when tg_op = 'DELETE' then v_abans else v_despres end;

  select jsonb_agg(k order by k),
         jsonb_object_agg(k, jsonb_build_object('de', v_abans -> k, 'a', v_despres -> k))
           filter (where k <> 'teaser')
    into v_camps, v_valors
    from jsonb_object_keys(v_abans || v_despres) as k
   where k not in ('id', 'event_id', 'created_at')
     and coalesce(v_abans -> k, 'null') <> coalesce(v_despres -> k, 'null');

  if v_camps is null and tg_op = 'UPDATE' then
    return null;
  end if;

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (
    (select auth.uid()),
    'esdeveniment_directe',
    coalesce(v_fila ->> 'event_id', v_fila ->> 'id')::uuid,
    jsonb_build_object(
      'taula', tg_table_name,
      'que', case tg_op when 'INSERT' then 'alta' when 'UPDATE' then 'canvi' else 'baixa' end,
      'camps', coalesce(v_camps, '[]')
    ) || case when tg_table_name = 'events'
              then jsonb_build_object('valors', coalesce(v_valors, '{}'))
              else '{}' end
  );
  return null;
end $$;

create or replace function private.registra_nom_directe()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- El nom propi se'l canvia cadascú.
  if new.id = (select auth.uid()) or not private.is_admin() then
    return null;
  end if;

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (
    (select auth.uid()), 'nom_directe', new.id,
    jsonb_build_object('de', old.nombre, 'a', new.nombre)
  );
  return null;
end $$;

revoke all on function private.registra_assistencia_directa() from public, anon, authenticated;
revoke all on function private.registra_esdeveniment_directe() from public, anon, authenticated;
revoke all on function private.registra_nom_directe() from public, anon, authenticated;

drop trigger if exists attendances_registre_directe on public.attendances;
create trigger attendances_registre_directe
  after insert or update or delete on public.attendances
  for each row when (current_user = 'authenticated')
  execute function private.registra_assistencia_directa();

drop trigger if exists events_registre_directe on public.events;
create trigger events_registre_directe
  after insert or update or delete on public.events
  for each row when (current_user = 'authenticated')
  execute function private.registra_esdeveniment_directe();

drop trigger if exists event_details_registre_directe on public.event_details;
create trigger event_details_registre_directe
  after insert or update or delete on public.event_details
  for each row when (current_user = 'authenticated')
  execute function private.registra_esdeveniment_directe();

drop trigger if exists event_content_registre_directe on public.event_content;
create trigger event_content_registre_directe
  after insert or update or delete on public.event_content
  for each row when (current_user = 'authenticated')
  execute function private.registra_esdeveniment_directe();

drop trigger if exists profiles_registre_directe on public.profiles;
create trigger profiles_registre_directe
  after update of nombre on public.profiles
  for each row
  when (current_user = 'authenticated' and old.nombre is distinct from new.nombre)
  execute function private.registra_nom_directe();

-- ── telèfons repetits ───────────────────────────────────────────────────────
-- Es comparen els nou últims dígits, com fan els avisos pendents. No es refusa
-- res: un número pot ser d'una casa.
create or replace function public.admin_shared_phones()
returns table (telefon_9 text, user_id uuid, nombre text, avatar_url text, estat text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;

  return query
  with numeros as (
    select c.id, private.darrers_9(c.telefon) as t9
      from public.profile_contact c
  ),
  comptats as (
    select n.id, n.t9, count(*) over (partition by n.t9) as quants
      from numeros n
     where n.t9 is not null
  )
  select k.t9, p.id, p.nombre, p.avatar_url, p.estat
    from comptats k
    join public.profiles p on p.id = k.id
   where k.quants > 1
   order by k.t9, p.nombre, p.id;
end $$;

revoke all on function public.admin_shared_phones() from public, anon;
grant execute on function public.admin_shared_phones() to authenticated, service_role;
comment on function public.admin_shared_phones() is
  'Per a la junta: els perfils que comparteixen telèfon, una fila per persona, '
  'agrupats pels nou últims dígits.';

-- ── codis d'invitació ───────────────────────────────────────────────────────
-- Vuit caràcters, sense 0, O, 1, I ni L. Els bytes de 248 a 255 es descarten:
-- 248 és 31 × 8, i amb ells els primers caràcters sortirien més sovint. Els
-- codis ja fets no es toquen.
create or replace function private.new_invite_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_code text;
  v_byte int;
  v_try  int := 0;
begin
  loop
    v_code := '';
    while length(v_code) < 8 loop
      v_byte := get_byte(extensions.gen_random_bytes(1), 0);
      if v_byte < 248 then
        v_code := v_code || substr(v_alphabet, 1 + v_byte % 31, 1);
      end if;
    end loop;
    v_code := left(v_code, 4) || '-' || right(v_code, 4);

    exit when not exists (select 1 from public.invites where codi = v_code);

    v_try := v_try + 1;
    if v_try > 20 then
      raise exception 'no s''ha pogut generar un codi lliure' using errcode = '55000';
    end if;
  end loop;

  return v_code;
end $$;

-- ── l'últim propietari ──────────────────────────────────────────────────────
-- Les tres funcions que en poden treure un agafen el mateix cadenat, i cadascuna
-- torna a mirar qui crida un cop el té: mentre s'esperava, pot haver deixat de
-- ser-ho.
create or replace function private.queda_algun_altre_owner(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
     where role = 'owner' and estat = 'actiu' and id <> p_user_id
  )
$$;

revoke all on function private.queda_algun_altre_owner(uuid) from public, anon, authenticated;

create or replace function public.admin_set_member_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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

  perform pg_advisory_xact_lock(hashtext('owners'));
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;

  select role into v_old from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'perfil inexistent' using errcode = '42501';
  end if;

  if (p_role = 'owner' or v_old = 'owner') and not private.is_owner() then
    raise exception 'nomes owner pot tocar el rol owner' using errcode = '42501';
  end if;

  if v_old = 'owner' and p_role <> 'owner'
     and not private.queda_algun_altre_owner(p_user_id) then
    raise exception 'no pots deixar l''associacio sense owner' using errcode = '42501';
  end if;

  update public.profiles set role = p_role where id = p_user_id;

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (v_actor, 'set_role', p_user_id, jsonb_build_object('de', v_old, 'a', p_role));
end $$;

create or replace function public.admin_set_member_estat(p_user_id uuid, p_estat text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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

  perform pg_advisory_xact_lock(hashtext('owners'));
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;

  select estat, role into v_old, v_role
  from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'perfil inexistent' using errcode = '42501';
  end if;

  if v_role = 'owner' and not private.is_owner() then
    raise exception 'nomes un owner pot canviar l''estat d''un owner'
      using errcode = '42501';
  end if;

  if v_role = 'owner' and p_estat <> 'actiu'
     and not private.queda_algun_altre_owner(p_user_id) then
    raise exception 'no pots deixar l''associacio sense owner' using errcode = '42501';
  end if;

  update public.profiles set estat = p_estat where id = p_user_id;

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (v_actor, 'set_estat', p_user_id, jsonb_build_object('de', v_old, 'a', p_estat));
end $$;

create or replace function public.admin_transfer_owner(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_role  text;
  v_estat text;
begin
  if not private.is_owner() then
    raise exception 'nomes owner pot traspassar la propietat' using errcode = '42501';
  end if;
  if p_user_id = v_actor then
    raise exception 'ja la tens' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('owners'));
  if not private.is_owner() then
    raise exception 'nomes owner pot traspassar la propietat' using errcode = '42501';
  end if;

  -- En ordre d'id, per no encreuar-se amb una altra transacció.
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

  insert into public.audit_log (actor_id, accio, target_id, detall)
  values (
    v_actor,
    'transfer_owner',
    p_user_id,
    jsonb_build_object('de', v_actor, 'a', p_user_id)
  );
end $$;

-- ── crear un esdeveniment un sol cop ────────────────────────────────────────
-- Si la resposta es perd, l'app torna a enviar la mateixa petició i ha de trobar
-- l'esdeveniment que ja hi ha. En una taula a part: `events` la llegeix tothom.
create table if not exists private.event_peticions (
  client_request_id uuid primary key,
  event_id uuid not null references public.events (id) on delete cascade,
  actor_id uuid not null,
  created_at timestamptz not null default now()
);

create index if not exists event_peticions_event_id_idx on private.event_peticions (event_id);

revoke all on private.event_peticions from public, anon, authenticated;

create or replace function public.admin_create_event(
  p_client_request_id uuid,
  p_titulo text,
  p_tipo text,
  p_starts_at timestamptz,
  p_plazas int default null,
  p_precio_cents int default 0,
  p_puntos int default null,
  p_teaser text default null,
  p_reveal_at timestamptz default null,
  p_published boolean default false,
  p_descripcion text default null,
  p_ubicacion text default null,
  p_ends_at timestamptz default null,
  p_cover_url text default null,
  p_transport_info text default null,
  p_cal_confirmacio boolean default false,
  p_te_cotxes boolean default false,
  p_abast text default 'comi'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_id    uuid;
  v_de    uuid;
begin
  if not private.is_admin() then
    raise exception 'nomes junta' using errcode = '42501';
  end if;
  if p_client_request_id is null then
    raise exception 'cal un identificador de peticio' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('create_event:' || p_client_request_id::text));

  select p.event_id, p.actor_id into v_id, v_de
    from private.event_peticions p
   where p.client_request_id = p_client_request_id;

  if v_de <> v_actor then
    raise exception 'aquest identificador ja s''ha fet servir' using errcode = '22023';
  end if;

  -- Amb `v_id` és una edició: qui reintenta pot haver tocat el formulari.
  v_id := public.admin_save_event(
    p_titulo => p_titulo,
    p_tipo => p_tipo,
    p_starts_at => p_starts_at,
    p_id => v_id,
    p_plazas => p_plazas,
    p_precio_cents => p_precio_cents,
    p_puntos => p_puntos,
    p_teaser => p_teaser,
    p_reveal_at => p_reveal_at,
    p_published => p_published,
    p_descripcion => p_descripcion,
    p_ubicacion => p_ubicacion,
    p_ends_at => p_ends_at,
    p_cover_url => p_cover_url,
    p_transport_info => p_transport_info,
    p_cal_confirmacio => p_cal_confirmacio,
    p_te_cotxes => p_te_cotxes,
    p_abast => p_abast
  );

  insert into private.event_peticions (client_request_id, event_id, actor_id)
  values (p_client_request_id, v_id, v_actor)
  on conflict (client_request_id) do nothing;

  return v_id;
end $$;

revoke all on function public.admin_create_event(
  uuid, text, text, timestamptz, int, int, int, text, timestamptz, boolean, text, text, timestamptz, text, text, boolean, boolean, text
) from public, anon;
grant execute on function public.admin_create_event(
  uuid, text, text, timestamptz, int, int, int, text, timestamptz, boolean, text, text, timestamptz, text, text, boolean, boolean, text
) to authenticated, service_role;
comment on function public.admin_create_event(
  uuid, text, text, timestamptz, int, int, int, text, timestamptz, boolean, text, text, timestamptz, text, text, boolean, boolean, text
) is
  'Com admin_save_event per a un de nou, però repetir la mateixa petició no en crea dos.';
