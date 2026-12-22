-- Les lectures que passen a RPC (migració 101).

begin;
select plan(19);

reset role;
create temporary table qui as
select tests.uid('alfa') as alfa, tests.uid('golf') as golf, tests.uid('hotel') as hotel,
       tests.uid('india') as india, tests.uid('junta_alfa') as jalfa;
grant select on qui to authenticated;
create temporary table que as
select '00000000-0000-4000-8507-0000000000a1'::uuid as festa,
       '00000000-0000-4000-8507-0000000000a2'::uuid as junta,
       '00000000-0000-4000-8507-0000000000a3'::uuid as esborrany;
grant select on que to authenticated;

insert into public.events (id, tipo, abast, starts_at, precio_cents, plazas, puntos, published)
select festa, 'fiesta', 'comi', now() - interval '2 hours', 500, 3, 10, true from que union all
select junta, 'reunio', 'junta', now() - interval '2 hours', 0, null, 0, true from que union all
select esborrany, 'fiesta', 'comi', now() - interval '2 hours', 0, null, 10, false from que;
insert into private.event_geo (event_id, lat, lng, radi_m) select festa, 40.0, 1.0, 150 from que;

insert into public.attendances (user_id, event_id, estado, pagado, checked_in_at, created_at)
select alfa,  festa, 'asistio',    true,  now() - interval '90 minutes', now() - interval '5 days' from qui, que union all
select golf,  festa, 'si',         false, null,                          now() - interval '6 days' from qui, que union all
select hotel, festa, 'espera',     false, null,                          now() - interval '3 days' from qui, que union all
select india, festa, 'sollicitat', false, null,                          now() - interval '3 days' from qui, que union all
select jalfa, junta, 'asistio',    false, now(), now() from qui, que union all
select alfa, esborrany, 'asistio', false, now(), now() from qui, que;

-- ── admin_attendees ─────────────────────────────────────────────────────────
select tests.authenticate_as('junta_alfa');
select results_eq(
  $$ select nombre, pagado, estado from public.admin_attendees((select festa from que), array['si', 'asistio']) $$,
  $$ values ('Golf'::text, false, 'si'::text), ('Alfa', true, 'asistio') $$,
  'la junta veu qui va i si ha pagat, per ordre d''arribada');
select results_eq(
  $$ select nombre from public.admin_attendees((select festa from que), array['espera']) $$,
  $$ values ('Hotel'::text) $$, 'la cua');
select results_eq(
  $$ select nombre from public.admin_attendees((select festa from que), array['sollicitat']) $$,
  $$ values ('India'::text) $$, 'i les sol·licituds');
select lives_ok(
  $$ select public.admin_set_paid((select id from public.admin_attendees((select festa from que), array['si'])), true) $$,
  'l''identificador que torna és el que demana marcar un pagament');
reset role;
select tests.authenticate_as('alfa');
select throws_ok(
  $$ select * from public.admin_attendees((select festa from que), array['si']) $$,
  '42501', null, 'un soci no la pot cridar');
reset role;
select tests.authenticate_as_anon();
select throws_ok(
  $$ select * from public.admin_attendees('00000000-0000-4000-8507-0000000000a1', array['si']) $$,
  '42501', null, 'ni sense sessió');

-- ── event_inside ────────────────────────────────────────────────────────────
reset role;
select tests.authenticate_as('golf');
select lives_ok($$ select public.check_in_here((select festa from que), 40.0, 1.0, null, null, now() - interval '30 minutes') $$,
  'algú fitxa sense cobertura, amb l''hora de fa mitja hora');
reset role;
select tests.authenticate_as('hotel');
select results_eq(
  $$ select nombre from public.event_inside((select festa from que)) $$,
  $$ values ('Golf'::text), ('Alfa') $$, 'un soci veu qui hi ha dins, del més nou al més antic');
select is_empty($$ select * from public.event_inside((select junta from que)) $$, 'però no a una reunió de junta');
select is_empty($$ select * from public.event_inside((select esborrany from que)) $$, 'ni a un esborrany');
select is(
  (select array_agg(p order by p) from unnest((select proargnames from pg_proc where oid = 'public.event_inside(uuid)'::regprocedure)) p),
  array['avatar_url', 'nombre', 'p_event_id', 'user_id'], 'i no se li diu a quina hora va entrar ningú');
reset role;
select tests.authenticate_as('pendent_alfa');
select is_empty($$ select * from public.event_inside((select festa from que)) $$, 'qui no és soci no hi veu ningú');
reset role;
select tests.authenticate_as('baixa_alfa');
select is_empty($$ select * from public.event_inside((select festa from que)) $$, 'ni qui és baixa');
reset role;
select tests.authenticate_as_anon();
select throws_ok($$ select * from public.event_inside('00000000-0000-4000-8507-0000000000a1') $$,
  '42501', null, 'ni sense sessió');

-- ── admin_checkins ──────────────────────────────────────────────────────────
reset role;
select tests.authenticate_as('junta_alfa');
select is(
  (select arribat_at - checked_in_at from public.admin_checkins((select festa from que))
    where user_id = (select golf from qui)),
  interval '30 minutes', 'la junta veu quan va arribar de debò el fitxatge');
select is(
  (select arribat_at from public.admin_checkins((select festa from que)) where user_id = (select alfa from qui)),
  null, 'i res on no hi va haver ubicació');
select is(
  (select count(*)::int from public.admin_checkins((select festa from que))), 2, 'amb les files de sempre');
reset role;
select tests.authenticate_as('alfa');
select is_empty($$ select * from public.admin_checkins((select festa from que)) $$, 'que un soci no veu');
reset role;
select tests.authenticate_as_anon();
select throws_ok($$ select * from public.admin_checkins('00000000-0000-4000-8507-0000000000a1') $$,
  '42501', null, 'ni ningú sense sessió, després de refer-la');

reset role;
select * from finish();
rollback;
