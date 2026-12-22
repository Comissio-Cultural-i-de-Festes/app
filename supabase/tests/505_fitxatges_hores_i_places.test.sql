-- Fitxatges, hores visades, places i reunions (migració 99).
--
-- Al costat de cada cas tancat hi ha el camí de qui ho fa bé: fitxar sense
-- cobertura, fer-se la foto de sortida, tornar a contestar, corregir una llista.
--
-- Coordenades mar endins i gent inventada, com a tot el repo.

begin;
select plan(56);

reset role;

create temporary table qui as
select tests.uid('alfa') as alfa, tests.uid('bravo') as bravo, tests.uid('charlie') as charlie,
       tests.uid('golf') as golf, tests.uid('hotel') as hotel, tests.uid('echo') as echo,
       tests.uid('junta_alfa') as jalfa, tests.uid('pendent_alfa') as pendent,
       tests.uid('baixa_alfa') as baixa;
grant select on qui to authenticated;

create temporary table que as
select '00000000-0000-4000-8505-0000000000a1'::uuid as vella,    -- va tancar fa vuit dies
       '00000000-0000-4000-8505-0000000000a2'::uuid as ahir,     -- va tancar fa vint hores
       '00000000-0000-4000-8505-0000000000a3'::uuid as casa,     -- tot el cap de setmana, en marxa
       '00000000-0000-4000-8505-0000000000a4'::uuid as taller,   -- a la uni, en marxa
       '00000000-0000-4000-8505-0000000000a5'::uuid as visat,    -- a la uni, visat
       '00000000-0000-4000-8505-0000000000a6'::uuid as plena,    -- dues places
       '00000000-0000-4000-8505-0000000000a7'::uuid as confirma, -- cal confirmació
       '00000000-0000-4000-8505-0000000000a8'::uuid as reunio;
grant select on que to authenticated;

insert into public.events (id, tipo, starts_at, puntos, plazas, cal_confirmacio, published, a_la_uni, minuts_memoria)
select vella,    'fiesta',     now() - interval '8 days 6 hours',  15, null::int, false, true, false, 0   from que union all
select ahir,     'fiesta',     now() - interval '25 hours',        15, null, false, true, false, 0   from que union all
select casa,     'casa_rural', now() - interval '40 hours',        15, null, false, true, false, 0   from que union all
select taller,   'actividad',  now() - interval '3 hours',         10, null, false, true, true,  240 from que union all
select visat,    'actividad',  now() - interval '10 days',         10, null, false, true, true,  240 from que union all
select plena,    'actividad',  now() + interval '5 days',          10, 2,    false, true, false, 0   from que union all
select confirma, 'actividad',  now() + interval '5 days',          10, 9,    true,  true, false, 0   from que union all
select reunio,   'reunio',     now() - interval '2 hours',         5,  null, false, true, false, 0   from que;

insert into public.event_title (event_id, titulo)
select e.id, 'Activitat Inventada' from public.events e where e.id::text like '00000000-0000-4000-8505-%';

insert into public.event_details (event_id, ends_at)
select vella,  now() - interval '8 days 1 hour' from que union all
select ahir,   now() - interval '21 hours'      from que union all
select casa,   now() + interval '10 hours'      from que union all
select taller, now() + interval '1 hour'        from que union all
select visat,  now() - interval '9 days 20 hours' from que;

insert into private.event_geo (event_id, lat, lng, radi_m)
select e, 40.0, 1.0, 150 from que, unnest(array[vella, ahir, casa, taller, confirma]) as e;

-- ── fitxar per ubicació ─────────────────────────────────────────────────────
select tests.authenticate_as('golf');

select is(
  public.check_in_here((select vella from que), 40.0, 1.0, null, null, now() - interval '8 days 4 hours') ->> 'estat',
  'tancat', 'una festa de fa vuit dies no es fitxa declarant l''hora d''aleshores');
select is(
  (select count(*)::int from public.points_log where event_id = (select vella from que)),
  0, 'ni en surten punts');
select is(
  public.check_in_here((select ahir from que), 40.0, 1.0, null, null, now() - interval '23 hours') ->> 'estat',
  'fet', 'el fitxatge sense cobertura que arriba l''endemà val');
select is(
  public.check_in_here((select ahir from que), 40.0, 1.0, null, null, now() - interval '23 hours') ->> 'estat',
  'ja_hi_ets', 'i reenviar-lo no el repeteix');
select is(
  public.check_in_here((select casa from que), 40.0, 1.0, null, null, now() - interval '39 hours') ->> 'estat',
  'fet', 'el de divendres d''una casa rural sense cobertura val diumenge');

reset role;
insert into public.attendances (user_id, event_id, estado)
select hotel, casa, 'rebutjat' from qui, que union all select bravo, casa, 'cancelado' from qui, que;
select tests.authenticate_as('hotel');
select is(
  public.check_in_here((select casa from que), 40.0, 1.0) ->> 'estat',
  'no_hi_es', 'a qui la junta ha dit que no, no es fitxa sol');
reset role;
select tests.authenticate_as('bravo');
select is(
  public.check_in_here((select casa from que), 40.0, 1.0) ->> 'estat', 'no_hi_es', 'ni un de cancel·lat');
reset role;
select is(
  (select array_agg(estado order by estado) from public.attendances
    where event_id = (select casa from que) and user_id in (select hotel from qui union select bravo from qui)),
  array['cancelado', 'rebutjat'], 'i la fila es queda com era');

select tests.authenticate_as('charlie');
select is(
  public.check_in_here((select casa from que), 40.0, 1.0) ->> 'estat', 'fet',
  'qui no s''havia apuntat encara pot fitxar en arribar');
reset role;
select tests.authenticate_as('junta_alfa');
select is(
  public.check_in((select casa from que), null, (select hotel from qui)) ->> 'status',
  'ok_walkin', 'i un rebutjat el pot deixar entrar la junta a la porta');

-- ── desfer un fitxatge ──────────────────────────────────────────────────────
reset role;
insert into public.attendances (user_id, event_id, estado)
select alfa, casa, 'si' from qui, que;
select tests.authenticate_as('alfa');
select is(public.check_in_here((select casa from que), 40.0, 1.0, 12) ->> 'estat', 'fet', 'un fitxatge');
reset role;
select tests.authenticate_as('junta_alfa');
select lives_ok('select public.admin_undo_checkin((select casa from que), (select alfa from qui))', 'que es desfà');
reset role;
select results_eq(
  $$ select estado, checkin_via, checkin_lat, checkin_lng, checkin_precisio_m, checkin_dist_m
       from public.attendances where event_id = (select casa from que) and user_id = (select alfa from qui) $$,
  $$ values ('si'::text, null::text, null::float8, null::float8, null::float8, null::float8) $$,
  'no deixa enrere on era');
select tests.authenticate_as('alfa');
select is(public.check_in_here((select casa from que), 40.0, 1.0) ->> 'estat', 'fet', 'i es pot tornar a fitxar');

-- ── les hores i la foto de sortida ──────────────────────────────────────────
reset role;
insert into public.attendances (user_id, event_id, estado, checked_in_at, exit_photo_at)
select alfa,  visat,  'asistio', now() - interval '10 days', now() - interval '9 days 20 hours' from qui, que union all
select golf,  visat,  'asistio', now() - interval '10 days', null from qui, que union all
select alfa,  taller, 'asistio', now() - interval '3 hours', null from qui, que;
update public.events set hores_verificat_at = now() - interval '5 days', hores_verificat_per = (select jalfa from qui)
 where id = (select visat from que);

create function pg_temp.cami(p_meitat text, p_event uuid, p_qui uuid) returns text language sql as $$
  select p_meitat || '/' || p_event::text || '/' || p_qui::text || '/1.jpg'
$$;
grant execute on function pg_temp.cami(text, uuid, uuid) to authenticated;

select tests.authenticate_as('alfa');
select throws_ok(
  $$ select public.set_exit_photo(taller, pg_temp.cami('sortida', taller, alfa)) from qui, que $$,
  '22023', null, 'una foto de sortida que no és al bucket no es desa');
select throws_ok(
  $$ select public.set_entry_photo(taller, pg_temp.cami('entrada', taller, alfa)) from qui, que $$,
  '22023', null, 'ni una d''entrada');

select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     select 'door-photos', pg_temp.cami(m, e, alfa) from qui, que,
            unnest(array['entrada', 'sortida']) as m, unnest(array[taller, visat, ahir]) as e $$,
  'pujar-les, sí');
select is(
  (select public.set_exit_photo(taller, pg_temp.cami('sortida', taller, alfa)) ->> 'estat' from qui, que),
  'desada', 'i llavors es desa');
select is(
  (select public.set_entry_photo(taller, pg_temp.cami('entrada', taller, alfa)) ->> 'estat' from qui, que),
  'desada', 'la d''entrada també');
select is(
  (select (f ->> 'minuts')::int from jsonb_array_elements(public.my_hores() -> 'files') f
    where f ->> 'event_id' = (select taller::text from que)),
  180, 'en acabar, les hores són les de debò');

select is(
  (select public.set_exit_photo(visat, pg_temp.cami('sortida', visat, alfa)) ->> 'estat' from qui, que),
  'desada', 'en una activitat visada la foto es desa igual');
select is(
  (select (f ->> 'minuts')::int from jsonb_array_elements(public.my_hores() -> 'files') f
    where f ->> 'event_id' = (select visat::text from que)),
  240, 'i les hores visades no es mouen');
select is(
  public.clear_exit_photo((select visat from que)) ->> 'estat', 'esborrada', 'treure-la tampoc');
select is(
  (select (f ->> 'minuts')::int from jsonb_array_elements(public.my_hores() -> 'files') f
    where f ->> 'event_id' = (select visat::text from que)),
  240, 'les hores es queden');

reset role;
insert into storage.objects (bucket_id, name) select 'door-photos', pg_temp.cami('sortida', visat, golf) from qui, que;
update public.events set hores_verificat_at = null, hores_verificat_per = null where id = (select visat from que);
select tests.authenticate_as('golf');
select is(
  (select public.set_exit_photo(visat, pg_temp.cami('sortida', visat, golf)) ->> 'estat' from qui, que),
  'desada', 'dies després i sense visar, la foto es desa');
select is(
  (select (f ->> 'minuts')::int from jsonb_array_elements(public.my_hores() -> 'files') f
    where f ->> 'event_id' = (select visat::text from que)),
  300, 'però l''hora no passa del final de l''activitat');

-- ── un «rebutjat» ───────────────────────────────────────────────────────────
reset role;
insert into public.attendances (user_id, event_id, estado)
select hotel, confirma, 'rebutjat' from qui, que union all select echo, confirma, 'sollicitat' from qui, que;
select tests.authenticate_as('hotel');
select throws_ok(
  $$ select public.set_attendance((select confirma from que), 'si') $$,
  '42501', null, 'un rebutjat no torna a demanar plaça');
select lives_ok(
  $$ delete from public.attendances where event_id = (select confirma from que) and user_id = (select hotel from qui) $$,
  'ni esborrant la fila');
reset role;
select is(
  (select estado from public.attendances
    where event_id = (select confirma from que) and user_id = (select hotel from qui)),
  'rebutjat', 'que segueix dient que no');
select tests.authenticate_as('echo');
select is(
  public.set_attendance((select confirma from que), 'no') ->> 'estado', 'no',
  'qui encara espera resposta sí que se''n pot desdir');
select is(
  public.set_attendance((select confirma from que), 'si') ->> 'estado', 'sollicitat', 'i tornar-hi');

-- ── l'ordre de la cua ───────────────────────────────────────────────────────
reset role;
insert into public.attendances (user_id, event_id, estado, created_at)
select bravo,   plena, 'si',     now() - interval '30 days' from qui, que union all
select charlie, plena, 'si',     now() - interval '30 days' from qui, que union all
select golf,    plena, 'espera', now() - interval '2 days'  from qui, que union all
select echo,    plena, 'potser', now() - interval '30 days' from qui, que;

select tests.authenticate_as('echo');
select is(
  (public.set_attendance((select plena from que), 'si') ->> 'posicio')::int, 2,
  'qui va contestar fa un mes i s''hi posa ara és el segon');
reset role;
select tests.authenticate_as('golf');
select is(public.waitlist_position((select plena from que)), 1, 'i qui ja s''esperava, el primer');
select is(
  (public.set_attendance((select plena from que), 'si') ->> 'posicio')::int, 1,
  'tornar a prémer no li fa perdre el lloc');
reset role;
select tests.authenticate_as('junta_alfa');
select results_eq(
  $$ select p.nombre from public.attendances a join public.profiles p on p.id = a.user_id
      where a.event_id = (select plena from que) and a.estado = 'espera' order by a.created_at $$,
  $$ values ('Golf'::text), ('Echo') $$,
  'la junta la veu en el mateix ordre');
select lives_ok('select public.check_in((select plena from que), null, (select golf from qui))', 'fitxar qui és a la cua');
select lives_ok('select public.admin_undo_checkin((select plena from que), (select golf from qui))', 'i desfer-ho');
reset role;
select tests.authenticate_as('golf');
select is(public.waitlist_position((select plena from que)), 1, 'el torna al lloc que tenia');

-- ── l'última plaça ──────────────────────────────────────────────────────────
-- La cursa entre dues connexions és a `proves/cursa.py`; aquí, que el recompte
-- hi és i que no destorba ningú.
reset role;
select has_trigger('public', 'attendances', 'attendances_ultima_placa', 'el recompte de la plaça es fa en escriure');
select tests.authenticate_as('hotel');
select throws_ok(
  $$ insert into public.attendances (user_id, event_id, estado) select hotel, plena, 'si' from qui, que $$,
  '42501', null, 'plena, una petició directa no hi entra');
reset role;
select tests.authenticate_as('charlie');
select is(
  public.set_attendance((select plena from que), 'si') ->> 'estado', 'si', 'qui ja en té la conserva');
select is(
  public.set_attendance((select plena from que), 'no') ->> 'estado', 'no', 'i la pot deixar');
reset role;
select tests.authenticate_as('golf');
select is(
  public.set_attendance((select plena from que), 'si') ->> 'estado', 'si', 'la que queda lliure l''agafa el primer de la cua');
reset role;
select tests.authenticate_as('junta_alfa');
select lives_ok(
  $$ update public.attendances set estado = 'si'
      where event_id = (select plena from que) and user_id = (select echo from qui) $$,
  'i la junta deixa entrar algú de la cua encara que sigui plena');
reset role;
select is(
  (select estado from public.attendances where event_id = (select plena from que) and user_id = (select echo from qui)),
  'si', 'com fins ara');

-- ── tornar a tancar una reunió ──────────────────────────────────────────────
select tests.authenticate_as('junta_alfa');
select is(
  public.admin_close_meeting((select reunio from que), (select array[golf, hotel, echo] from qui), 'acta') ->> 'punts',
  '15', 'es tanca amb tres persones');
reset role;
update public.profiles set estat = 'baixa' where id = (select echo from qui);
select tests.authenticate_as('junta_alfa');
select lives_ok(
  $$ select public.admin_close_meeting((select reunio from que), (select array[hotel, pendent, baixa] from qui)) $$,
  'i es torna a tancar sense una d''elles');
reset role;
create temporary table reunio_final as
select p.nombre, a.estado, (select coalesce(sum(l.puntos), 0)::int from public.points_log l
                             where l.event_id = a.event_id and l.user_id = a.user_id) as punts
  from public.attendances a join public.profiles p on p.id = a.user_id
 where a.event_id = (select reunio from que);
select results_eq(
  $$ select estado, punts from reunio_final where nombre = 'Golf' $$,
  $$ values ('no'::text, 0) $$, 'qui en surt es queda sense els punts');
select results_eq(
  $$ select estado, punts from reunio_final where nombre = 'Hotel' $$,
  $$ values ('asistio'::text, 5) $$, 'qui hi segueix els conserva, una sola vegada');
select results_eq(
  $$ select estado, punts from reunio_final where nombre = 'Echo' $$,
  $$ values ('asistio'::text, 5) $$, 'qui hi va ser i ja és baixa, que la llista no ensenya, no perd res');
select is(
  (select count(*)::int from public.points_log where event_id = (select reunio from que)
     and user_id in (select pendent from qui union select baixa from qui)),
  0, 'i no es paga a qui no és soci');
select is(
  (select acta from public.event_details where event_id = (select reunio from que)), 'acta', 'l''acta hi és');

-- ── idees i denúncies ───────────────────────────────────────────────────────
insert into public.proposals (id, user_id, titol)
select '00000000-0000-4000-8505-0000000000b1', golf, 'Una cursa de sacs' from qui;
select tests.authenticate_as('golf');
update public.proposals set titol = 'Una cursa de sacs!' where id = '00000000-0000-4000-8505-0000000000b1';
select is(
  (select titol from public.proposals where id = '00000000-0000-4000-8505-0000000000b1'),
  'Una cursa de sacs!', 'sense vots, l''autor en corregeix el text');
reset role;
select tests.authenticate_as('hotel');
insert into public.proposal_votes (proposal_id, user_id) select '00000000-0000-4000-8505-0000000000b1', hotel from qui;
reset role;
select tests.authenticate_as('golf');
update public.proposals set titol = 'Una altra cosa' where id = '00000000-0000-4000-8505-0000000000b1';
select is(
  (select titol from public.proposals where id = '00000000-0000-4000-8505-0000000000b1'),
  'Una cursa de sacs!', 'amb vots, ja no');

reset role;
insert into public.event_photos (id, event_id, user_id, path, thumb_path)
select '00000000-0000-4000-8505-0000000000f1', casa, golf, 'x/1', 'x/1t' from qui, que;
select tests.authenticate_as('hotel');
select throws_ok(
  $$ insert into public.photo_reports (photo_id, user_id, motiu, resolt_at, resolt_per)
     select '00000000-0000-4000-8505-0000000000f1', hotel, 'altra', now(), jalfa from qui $$,
  '42501', null, 'una denúncia no neix resolta');
select is(
  public.report_photo('00000000-0000-4000-8505-0000000000f1', 'hi_surto') ->> 'estat',
  'rebuda', 'i denunciar des de l''app va com sempre');

select * from finish();
rollback;
