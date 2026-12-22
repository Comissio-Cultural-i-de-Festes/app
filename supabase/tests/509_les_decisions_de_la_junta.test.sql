-- Les altres decisions de la migració 102: punts propis, reintents, activitats
-- acabades, registre, telèfons, codis i propietaris.
--
-- Al costat de cada cosa que es refusa hi ha el camí de qui ho fa bé. Gent i
-- números inventats, com a tot el repo.

begin;
select plan(91);

reset role;

-- El codi de l'error i la pista, o «bé».
create function pg_temp.prova(p_sql text) returns text language plpgsql as $$
declare v_codi text; v_pista text;
begin
  execute p_sql;
  return 'bé';
exception when others then
  get stacked diagnostics v_codi = returned_sqlstate, v_pista = pg_exception_hint;
  return concat_ws(' ', v_codi, nullif(v_pista, ''));
end $$;

create temporary table qui as
select tests.uid('alfa') as alfa, tests.uid('bravo') as bravo, tests.uid('charlie') as charlie,
       tests.uid('delta') as delta, tests.uid('golf') as golf, tests.uid('hotel') as hotel,
       tests.uid('junta_alfa') as jalfa, tests.uid('junta_bravo') as jbravo, tests.uid('cap') as cap;
grant select on qui to authenticated;

create temporary table que as
select '00000000-0000-4000-8509-0000000000b1'::uuid as ve,        -- d'aquí a cinc dies
       '00000000-0000-4000-8509-0000000000b2'::uuid as acabada,   -- amb hora de final, ahir
       '00000000-0000-4000-8509-0000000000b3'::uuid as sense_fi,  -- fa set hores, sense hora de final
       '00000000-0000-4000-8509-0000000000b4'::uuid as en_marxa,  -- fa cinc hores, sense hora de final
       '00000000-0000-4000-8509-0000000000b5'::uuid as buida,     -- acabada i ningú no va fitxar
       '00000000-0000-4000-8509-0000000000b6'::uuid as reunio;
grant select on que to authenticated;

insert into public.events (id, tipo, starts_at, puntos, published)
select ve,       'actividad', now() + interval '5 days',  10, true from que union all
select acabada,  'fiesta',    now() - interval '1 day',   10, true from que union all
select sense_fi, 'fiesta',    now() - interval '7 hours', 10, true from que union all
select en_marxa, 'fiesta',    now() - interval '5 hours', 10, true from que union all
select buida,    'actividad', now() - interval '3 days',  10, true from que union all
select reunio,   'reunio',    now() - interval '1 hour',  5,  true from que;
insert into public.event_title (event_id, titulo)
select e.id, 'Activitat Inventada' from public.events e where e.id::text like '00000000-0000-4000-8509-%';
insert into public.event_details (event_id, ends_at)
select acabada, now() - interval '20 hours' from que union all
select buida,   now() - interval '70 hours' from que;

insert into public.attendances (user_id, event_id, estado, pagado)
select alfa,    acabada,  'si',      true  from qui, que union all
select bravo,   acabada,  'si',      false from qui, que union all
select charlie, acabada,  'asistio', false from qui, que union all
select jbravo,  acabada,  'si',      false from qui, que union all
select alfa,    sense_fi, 'si',      false from qui, que union all
select alfa,    en_marxa, 'si',      false from qui, que union all
select bravo,   en_marxa, 'si',      false from qui, que union all
select alfa,    buida,    'si',      false from qui, que union all
select bravo,   buida,    'si',      false from qui, que union all
select alfa,    ve,       'si',      true  from qui, que union all
select bravo,   ve,       'si',      false from qui, que;

insert into public.proposals (id, user_id, titol, estat)
select '00000000-0000-4000-8509-0000000000c1'::uuid, jalfa, 'Idea de la junta', 'oberta' from qui union all
select '00000000-0000-4000-8509-0000000000c2', jalfa, 'Una altra de la junta', 'oberta' from qui;

-- ── punts a un mateix ───────────────────────────────────────────────────────
select tests.authenticate_as('junta_alfa');
select is(pg_temp.prova('select public.award_points((select jalfa from qui), null, ''manual'', 20, ''per mi'')'),
  '42501 punts_propis', 'ningú de la junta no es dona punts');
select is(pg_temp.prova('select public.award_points((select jalfa from qui), (select ve from que), ''montaje'', 5)'),
  '42501 punts_propis', 'ni per un motiu de la porta');
select is(pg_temp.prova('select public.admin_decide_proposal(''00000000-0000-4000-8509-0000000000c1'', true, null, (select ve from que))'),
  '42501 idea_propia', 'ni accepta la seva idea');
select is((select estat from public.proposals where id = '00000000-0000-4000-8509-0000000000c1'), 'oberta',
  'que continua oberta');
select is(pg_temp.prova('select public.admin_decide_proposal(''00000000-0000-4000-8509-0000000000c2'', false, ''ja no em convenç'')'),
  'bé', 'però sí que la pot descartar');
select is(pg_temp.prova('select public.award_points((select golf from qui), (select ve from que), ''montaje'', 5)'),
  'bé', 'a un altre, com sempre, i amb la crida d''abans');
select is(public.check_in((select en_marxa from que), null, (select jalfa from qui)) ->> 'points_awarded', '10',
  'fitxar-se a la porta sí, i paga');
select is((public.admin_close_meeting((select reunio from que), array[(select jalfa from qui)]) ->> 'punts')::int, 5,
  'i tancar una reunió on hi eres, també');
reset role;
select tests.authenticate_as('cap');
select is(pg_temp.prova('select public.award_points((select cap from qui), null, ''manual'', 20, ''per mi'')'),
  '42501 punts_propis', 'l''owner tampoc');
reset role;
select tests.authenticate_as('junta_bravo');
select is(public.admin_decide_proposal('00000000-0000-4000-8509-0000000000c1', true, null, (select ve from que)) ->> 'estat',
  'acceptada', 'la idea l''accepta algú altre');
reset role;
select is((select count(*)::int from public.points_log where user_id = (select jalfa from qui) and motivo = 'propuso' and event_id = (select ve from que)),
  1, 'i qui la va proposar cobra');
select tests.authenticate_as('junta_alfa');
select is(public.admin_decide_proposal('00000000-0000-4000-8509-0000000000c1', true, null, (select ve from que)) ->> 'estat',
  'ja_decidida', 'si ja està decidida, es diu això');

-- ── el reintent no paga dues vegades ────────────────────────────────────────
reset role;
delete from public.audit_log;
create temporary table fetes (n int, id uuid);
grant select, insert on fetes to authenticated;
select tests.authenticate_as('junta_alfa');
select is(pg_temp.prova($$ insert into fetes select 1, public.award_points(
    p_user_id => (select hotel from qui), p_event_id => (select ve from que), p_motivo => 'montaje', p_puntos => 7,
    p_client_request_id => '00000000-0000-4000-8509-0000000000d1') $$), 'bé', 'amb identificador, paga');
select is(pg_temp.prova($$ insert into fetes select 2, public.award_points(
    p_user_id => (select hotel from qui), p_event_id => (select ve from que), p_motivo => 'montaje', p_puntos => 7,
    p_client_request_id => '00000000-0000-4000-8509-0000000000d1') $$), 'bé', 'repetir-la no és cap error');
select is((select count(distinct id)::int from fetes), 1, 'torna la mateixa fila');
select is((select count(*)::int from public.points_log where user_id = (select hotel from qui) and puntos = 7), 1, 'i només ha pagat un cop');
select is((select count(*)::int from public.audit_log where accio = 'award_points'), 1, 'amb una sola línia al registre');
select is(pg_temp.prova($$ select public.award_points(
    p_user_id => (select golf from qui), p_event_id => (select ve from que), p_motivo => 'montaje', p_puntos => 7,
    p_client_request_id => '00000000-0000-4000-8509-0000000000d1') $$), '22023', 'el mateix identificador per a una altra persona, no');
select is(pg_temp.prova($$ select public.award_points(
    p_user_id => (select hotel from qui), p_event_id => (select ve from que), p_motivo => 'montaje', p_puntos => 8,
    p_client_request_id => '00000000-0000-4000-8509-0000000000d1') $$), '22023', 'ni per a uns altres punts');
select is(pg_temp.prova($$ select public.award_points((select hotel from qui), (select ve from que), 'trajo_gente', 3),
                                  public.award_points((select hotel from qui), (select ve from que), 'trajo_gente', 3) $$),
  'bé', 'sense identificador, com fins ara');
select is((select count(*)::int from public.points_log where user_id = (select hotel from qui) and puntos = 3), 2, 'cada crida és una fila');
reset role;
select is((select count(*)::int from pg_proc where proname = 'award_points' and pronamespace = 'public'::regnamespace), 1,
  'només n''hi ha una: PostgREST no ha de triar');
select ok(not has_function_privilege('anon', (select oid from pg_proc where proname = 'award_points'), 'execute'),
  'i sense sessió no es pot cridar');

-- ── quan s'ha acabat ────────────────────────────────────────────────────────
select is_empty(
  $$ select e.id from public.events e
      where private.event_has_ended(e.id)
        is distinct from ((now() at time zone 'UTC') >= upper(private.checkin_open_at(e.id)) - interval '1 hour') $$,
  'el final és el mateix que fa servir la finestra de fitxar');

select tests.authenticate_as('alfa');
select is(pg_temp.prova('select public.set_attendance((select acabada from que), ''no'')'), '42501 activitat_acabada',
  'acabada, no es canvia la resposta');
select is(pg_temp.prova('select public.set_attendance((select sense_fi from que), ''no'')'), '42501 activitat_acabada',
  'sense hora de final, sis hores després de començar');
select is(pg_temp.prova('update public.attendances set estado = ''no'' where user_id = (select alfa from qui) and event_id = (select acabada from que)'),
  '42501', 'ni directament');
select is(public.set_attendance((select acabada from que), 'si') ->> 'estado', 'si', 'repetir un sí que ja hi era no és cap canvi');
select is(pg_temp.prova('delete from public.attendances where user_id = (select alfa from qui) and event_id in ((select acabada from que), (select sense_fi from que))'),
  'bé', 'esborrar-la no dona error');
select is((select count(*)::int from public.attendances where user_id = (select alfa from qui) and event_id in ((select acabada from que), (select sense_fi from que))),
  2, 'però no esborra res');
select is(public.set_attendance((select en_marxa from que), 'no') ->> 'estado', 'no', 'mentre dura encara es pot canviar');
reset role;
select tests.authenticate_as('delta');
select is(pg_temp.prova('select public.set_attendance((select acabada from que), ''si'')'), '42501 activitat_acabada',
  'qui no havia contestat no s''hi apunta després');
select is(pg_temp.prova('insert into public.attendances (user_id, event_id, estado) select delta, acabada, ''si'' from qui, que'),
  '42501', 'ni directament');

-- ── desapuntar-se abans, i les files pagades ────────────────────────────────
reset role;
select tests.authenticate_as('alfa');
select is(pg_temp.prova('delete from public.attendances where user_id = (select alfa from qui) and event_id = (select ve from que)'),
  'bé', 'una fila pagada tampoc no dona error');
select is((select estado from public.attendances where user_id = (select alfa from qui) and event_id = (select ve from que)),
  'si', 'però no s''esborra');
select is(public.set_attendance((select ve from que), 'no') ->> 'estado', 'no', 'desapuntar-se abans, sí');
reset role;
select is((select pagado from public.attendances where user_id = (select alfa from qui) and event_id = (select ve from que)),
  true, 'i queda escrit que havia pagat');
select tests.authenticate_as('bravo');
select is(pg_temp.prova('delete from public.attendances where user_id = (select bravo from qui) and event_id = (select ve from que)'),
  'bé', 'sense pagar, es pot esborrar');
select is((select count(*)::int from public.attendances where user_id = (select bravo from qui) and event_id = (select ve from que)),
  0, 'i s''esborra');

-- ── un cop acabada, només qui hi va ser ─────────────────────────────────────
reset role;
select tests.authenticate_as('golf');
select results_eq(
  $$ select user_id, estado from public.attendances where event_id = (select acabada from que) $$,
  $$ select charlie, 'asistio'::text from qui $$, 'un soci no llegeix qui havia dit que sí');
select results_eq(
  $$ select going, attended, jsonb_array_length(faces) from public.resum_assistencies(array[(select acabada from que)], now()) $$,
  $$ values (1, 1, 1) $$, 'i el recompte és el dels fitxats');
select results_eq(
  $$ select going, attended, jsonb_array_length(faces) from public.resum_assistencies(array[(select buida from que)], now()) $$,
  $$ values (0, 0, 0) $$, 'si no va fitxar ningú, no hi ha número');
select isnt_empty(
  $$ select 1 from public.attendances where event_id = (select en_marxa from que) and estado = 'si' $$,
  'mentre dura, qui hi va es veu');
reset role;
select tests.authenticate_as('alfa');
select is((select estado from public.attendances where event_id = (select acabada from que) and user_id = (select alfa from qui)),
  'si', 'la resposta pròpia es llegeix sempre');
select results_eq(
  $$ select going, mine from public.resum_assistencies(array[(select buida from que)], now()) $$,
  $$ values (0, 'si'::text) $$, 'però no compta com haver-hi anat');
reset role;
select tests.authenticate_as('junta_alfa');
select is((select count(*)::int from public.attendances where event_id = (select acabada from que)), 4,
  'la junta ho llegeix tot');
select results_eq(
  $$ select going from public.resum_assistencies(array[(select acabada from que)], now()) $$,
  $$ values (1) $$, 'i a «hi van ser» veu el mateix número que els altres');

-- ── el registre ─────────────────────────────────────────────────────────────
reset role;
delete from public.audit_log;
select tests.authenticate_as('junta_alfa');
select is(pg_temp.prova('update public.attendances set estado = ''asistio'' where user_id = (select bravo from qui) and event_id = (select acabada from que)'),
  'bé', 'la junta corregeix una assistència a mà, també acabada');
select results_eq(
  $$ select actor_id, target_id, detall ->> 'de', detall ->> 'a', detall ->> 'que', (detall ->> 'esdeveniment')::uuid
       from public.audit_log where accio = 'assistencia_directa' $$,
  $$ select jalfa, bravo, 'si', 'asistio', 'canvi', acabada from qui, que $$, 'i queda qui, a qui, on i què');
select is(pg_temp.prova('update public.attendances set estado = estado where user_id = (select bravo from qui) and event_id = (select acabada from que)'),
  'bé', 'escriure el mateix');
select is((select count(*)::int from public.audit_log), 1, 'no és un canvi');
select is(pg_temp.prova('delete from public.attendances where user_id = (select alfa from qui) and event_id = (select acabada from que)'),
  'bé', 'la junta sí que pot esborrar una fila pagada');
select results_eq(
  $$ select detall ->> 'de', detall ->> 'pagat' from public.audit_log where detall ->> 'que' = 'baixa' $$,
  $$ values ('si'::text, 'true'::text) $$, 'i queda que era pagada');
select is(public.set_attendance((select ve from que), 'potser') ->> 'estado', 'potser', 'contestar per a un mateix');
select is((select count(*)::int from public.audit_log), 2, 'no és un acte de la junta');
select is(pg_temp.prova('update public.attendances set estado = ''asistio'' where user_id = (select jalfa from qui) and event_id = (select ve from que)'),
  'bé', 'posar-se com a fitxat a mà');
select is((select count(*)::int from public.audit_log where accio = 'assistencia_directa' and target_id = (select jalfa from qui)),
  1, 'sí que hi queda');
reset role;
select tests.authenticate_as('golf');
select is(public.set_attendance((select ve from que), 'si') ->> 'estado', 'si', 'un soci contesta');
reset role;
select is((select count(*)::int from public.audit_log), 3, 'i el registre no se n''omple');

-- Les RPC que ja en deixen rastre no hi surten dues vegades.
delete from public.audit_log;
select tests.authenticate_as('junta_alfa');
select is(pg_temp.prova('select public.admin_set_paid((select id from public.attendances where user_id = (select golf from qui) and event_id = (select ve from que)), true)'), 'bé', 'marcar un pagament');
select is(pg_temp.prova('select public.admin_save_event(p_id => (select ve from que), p_titulo => ''Activitat Inventada'', p_tipo => ''actividad'', p_starts_at => now() + interval ''5 days'', p_ends_at => now() + interval ''6 days'', p_published => true)'), 'bé', 'desar el formulari');
select is(public.check_in((select en_marxa from que), null, (select hotel from qui)) ->> 'status', 'ok_walkin', 'fitxar');
select is_empty($$ select accio from public.audit_log where accio like '%\_direct_' $$, 'cap de les tres no és un canvi a mà');

-- Text lliure: quin camp, i prou.
select is(pg_temp.prova($$ update public.event_details
     set descripcion = 'Truqueu al 000 111 222', ubicacion = 'https://mapa.example.test/@40.0,1.0', ends_at = now() + interval '7 days'
   where event_id = (select ve from que) $$), 'bé', 'canviar la descripció a mà');
select results_eq(
  $$ select target_id, detall ->> 'taula', detall -> 'camps' from public.audit_log where accio = 'esdeveniment_directe' $$,
  $$ select ve, 'event_details'::text, '["descripcion", "ends_at", "ubicacion"]'::jsonb from que $$, 'hi queda quins camps');
select is_empty($$ select 1 from public.audit_log where detall::text ~ '111 222|mapa|40\.0' $$, 'però ni el telèfon ni les coordenades');
select is(pg_temp.prova($$ insert into public.event_content (event_id, tipus, titol, cos) select ve, 'text', 'Títol', '{"text":"000 111 222"}' from que $$),
  'bé', 'afegir contingut a mà');
select is(pg_temp.prova($$ insert into public.events (id, tipo, starts_at, puntos, published, teaser, created_by)
    select '00000000-0000-4000-8509-0000000000b9'::uuid, 'fiesta', now() + interval '9 days', 9999, true, '000 111 222', jalfa from qui $$),
  'bé', 'crear un esdeveniment a mà');
select is((select detall #>> '{valors,puntos,a}' from public.audit_log where target_id = '00000000-0000-4000-8509-0000000000b9'),
  '9999', 'hi queden els valors, que aquí no són text lliure');
select is_empty($$ select 1 from public.audit_log where detall::text ~ '111 222' $$, 'tret de l''avançament');
select is((select count(*)::int from public.audit_log where accio = 'esdeveniment_directe'), 3, 'una línia per canvi');

select is(pg_temp.prova('update public.profiles set nombre = ''Golf Dos'' where id = (select golf from qui)'), 'bé', 'canviar el nom d''algú');
select results_eq(
  $$ select target_id, detall ->> 'de', detall ->> 'a' from public.audit_log where accio = 'nom_directe' $$,
  $$ select golf, 'Golf'::text, 'Golf Dos'::text from qui $$, 'hi queda qui era i com es diu ara');
select is(pg_temp.prova('update public.profiles set nombre = ''Junta Alfa Dos'' where id = (select jalfa from qui)'), 'bé', 'canviar-se el propi');
reset role;
select tests.authenticate_as('hotel');
select is(pg_temp.prova('update public.profiles set nombre = ''Hotel Dos'' where id = (select hotel from qui)'), 'bé', 'o un soci el seu');
reset role;
select is((select count(*)::int from public.audit_log where accio = 'nom_directe'), 1, 'no hi queda');
select has_trigger('public', 'attendances', 'attendances_registre_directe', 'el disparador hi és');

-- ── telèfons repetits ───────────────────────────────────────────────────────
update public.profile_contact set telefon = null;
update public.profile_contact set telefon = '000 111 222' where id = (select alfa from qui);
update public.profile_contact set telefon = '+00 000-111-222' where id = (select hotel from qui);
update public.profile_contact set telefon = '000 111 333' where id = (select golf from qui);
update public.profile_contact set telefon = '112' where id in ((select bravo from qui), (select charlie from qui));
select tests.authenticate_as('alfa');
select is(pg_temp.prova('select * from public.admin_shared_phones()'), '42501', 'un soci no els pot demanar');
reset role;
select tests.authenticate_as('junta_alfa');
select is(pg_temp.prova('create temp table repetits as select * from public.admin_shared_phones()'), 'bé', 'la junta sí');
select results_eq(
  'select user_id, telefon_9 from public.admin_shared_phones()',
  $$ select alfa, '000111222'::text from qui union all select hotel, '000111222' from qui $$,
  'surten els dos que el comparteixen, escrit com sigui, i ningú més');

-- ── codis d'invitació ───────────────────────────────────────────────────────
select matches((select (public.admin_create_invite()).codi), '^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$',
  'un codi nou té vuit caràcters que no es confonen');
reset role;
select is(
  (select count(distinct c)::int from (select private.new_invite_code() as c from generate_series(1, 300)) x),
  300, 'i no se''n repeteixen');
select is(
  (select count(distinct l)::int from (
     select regexp_split_to_table(replace(private.new_invite_code(), '-', ''), '') as l from generate_series(1, 300)) x),
  31, 'surten tots els caràcters de l''alfabet');
insert into public.invites (codi, created_by) select 'ABC-234', jalfa from qui;
select tests.authenticate_as('pendent_alfa');
select is(public.invite_preview('ABC-234') ->> 'valid', 'true', 'un codi vell de sis continua valent');
select is(public.redeem_invite('ABC-234') ->> 'ok', 'true', 'i hi fa entrar');

-- ── propietaris ─────────────────────────────────────────────────────────────
-- Els dos que es treuen l'un a l'altre alhora són a `proves/cursa_cua.py`.
reset role;
update public.profiles set role = 'owner' where id = (select jbravo from qui);
select tests.authenticate_as('cap');
select is(pg_temp.prova('select public.admin_set_member_role((select jbravo from qui), ''admin'')'), 'bé',
  'amb dos propietaris, se''n pot treure un');
select is((select count(*)::int from pg_locks where locktype = 'advisory' and pid = pg_backend_pid()
    and objid::bigint = (hashtext('owners')::bigint & 4294967295)), 1, 'amb el cadenat comú agafat');
select is(pg_temp.prova('select public.admin_set_member_estat((select cap from qui), ''baixa'')'), '42501',
  'l''últim no es pot donar de baixa');
select is(pg_temp.prova('select public.admin_transfer_owner((select jbravo from qui))'), 'bé', 'però sí traspassar-la');
reset role;
select is((select count(*)::int from public.profiles where role = 'owner' and estat = 'actiu'), 1, 'i n''hi continua havent un');
select ok(not private.queda_algun_altre_owner((select jbravo from qui)), 'que ara és l''últim');

select * from finish();
rollback;
