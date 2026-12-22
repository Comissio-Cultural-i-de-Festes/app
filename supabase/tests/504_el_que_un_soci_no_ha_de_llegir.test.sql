-- El que un soci no ha de poder llegir (migració 98).
--
-- Per a cada lectura tancada hi ha també la bona: el que l'app demana de debò
-- ha de seguir arribant.
--
-- Persones i activitats inventades, com a tot el repo.

begin;
select plan(61);

reset role;

create temporary table qui as
select tests.uid('alfa') as alfa, tests.uid('golf') as golf, tests.uid('hotel') as hotel,
       tests.uid('india') as india, tests.uid('junta_alfa') as jalfa,
       tests.uid('junta_bravo') as jbravo, tests.uid('junta_charlie') as jcharlie,
       tests.uid('cap') as cap, tests.uid('pendent_alfa') as pendent,
       tests.uid('baixa_alfa') as baixa;
grant select on qui to authenticated;

create temporary table que as
select '00000000-0000-4000-8504-0000000000a1'::uuid as festa,      -- revelada, d'aquí a tres dies
       '00000000-0000-4000-8504-0000000000a2'::uuid as tapada,     -- publicada, per revelar
       '00000000-0000-4000-8504-0000000000a3'::uuid as esborrany,
       '00000000-0000-4000-8504-0000000000a4'::uuid as junta,      -- reunió de junta
       '00000000-0000-4000-8504-0000000000a5'::uuid as ara,        -- en marxa
       '00000000-0000-4000-8504-0000000000a6'::uuid as reunio,     -- reunió de comi en esborrany
       '00000000-0000-4000-8504-0000000000a7'::uuid as reunio_ok,
       '00000000-0000-4000-8504-0000000000c1'::uuid as cotxe,
       '00000000-0000-4000-8504-0000000000c2'::uuid as cotxe_baixa;
grant select on que to authenticated;

insert into public.events (id, tipo, abast, starts_at, reveal_at, puntos, published, te_cotxes)
select festa,     'fiesta',    'comi',  now() + interval '3 days',  null, 10, true,  true  from que union all
select tapada,    'fiesta',    'comi',  now() + interval '9 days',  now() + interval '5 days', 10, true, false from que union all
select esborrany, 'fiesta',    'comi',  now() + interval '9 days',  null, 10, false, false from que union all
select junta,     'reunio',    'junta', now() + interval '3 days',  null, 0,  true,  false from que union all
select ara,       'actividad', 'comi',  now() - interval '1 hour',  null, 10, true,  false from que union all
select reunio,    'reunio',    'comi',  now() + interval '3 days',  null, 5,  false, false from que union all
select reunio_ok, 'reunio',    'comi',  now() + interval '3 days',  null, 5,  true,  false from que;

insert into public.event_title (event_id, titulo)
select e.id, 'Activitat Inventada' from public.events e
 where e.id::text like '00000000-0000-4000-8504-%';

insert into public.event_details (event_id, ends_at, cover_url)
select e.id, e.starts_at + interval '4 hours', e.id::text || '/1.jpg'
  from public.events e where e.id::text like '00000000-0000-4000-8504-%';

update public.profile_contact set telefon = '600 000 107' where id = (select golf from qui);
update public.profile_contact set telefon = '600 000 108' where id = (select hotel from qui);
update public.profile_contact set telefon = '600 000 202' where id = (select jbravo from qui);

-- ── els telèfons del cotxe ──────────────────────────────────────────────────
insert into public.rides (id, event_id, driver_id, sentit, origen, places)
select cotxe, festa, (select alfa from qui), 'anada_tornada', 'Origen Alfa', 4 from que union all
select cotxe_baixa, festa, (select baixa from qui), 'anada_tornada', 'Origen Alfa', 4 from que;

insert into public.ride_seats (ride_id, user_id, estat)
select cotxe_baixa, (select hotel from qui), 'a_dins' from que;

select tests.authenticate_as('alfa');

select is(
  public.invite_to_ride((select cotxe from que), (select golf from qui)) ->> 'estat',
  'convidat', 'qui condueix pot guardar un seient a algú');

select is(
  (select count(*)::int from public.ride_phones((select cotxe from que))),
  0, 'i no li veu el telèfon mentre no hagi dit que sí');

reset role;
select tests.authenticate_as('golf');
select is(
  public.join_ride((select cotxe from que)) ->> 'estat', 'a_dins', 'el convidat hi puja');

reset role;
select tests.authenticate_as('alfa');
select results_eq(
  'select nombre, telefon from public.ride_phones((select cotxe from que))',
  $$ values ('Golf'::text, '600 000 107'::text) $$,
  'i llavors sí, que és el que diu la pantalla');

reset role;
select tests.authenticate_as('baixa_alfa');
select throws_ok(
  'select public.invite_to_ride((select cotxe_baixa from que), (select golf from qui))',
  '42501', null, 'qui és baixa no convida ningú al cotxe que tenia');
select is(
  (select count(*)::int from public.ride_phones((select cotxe_baixa from que))),
  0, 'ni en llegeix els telèfons');
select is(
  (select count(*)::int from public.ride_candidates((select cotxe_baixa from que))),
  0, 'ni la llista de socis');

-- ── les finestres del rànquing ──────────────────────────────────────────────
reset role;
delete from public.points_log;
delete from public.ranking_periods;
insert into public.ranking_periods (codi, mena, starts_at, ends_at, ordre) values
  ('curs', 'global', date_trunc('day', now()) - interval '60 days', null, 0),
  ('t1',   'tram',   date_trunc('day', now()) - interval '60 days',
                     date_trunc('day', now()) + interval '30 days', 1);

-- Vint punts de fa quinze dies i una sanció de fa dos.
insert into public.points_log (user_id, motivo, puntos, nota, created_at)
select golf, 'manual', 20, 'prova', now() - interval '15 days' from qui union all
select golf, 'manual', -35, 'prova', now() - interval '2 days' from qui union all
select hotel, 'manual', 5, 'prova', now() - interval '15 days' from qui;

create temporary table finestra as
select date_trunc('day', now()) - interval '60 days' as inici,
       date_trunc('day', now()) + interval '30 days' as final,
       date_trunc('hour', now()) - interval '7 days' as fa_7_dies,
       date_trunc('hour', now()) as ara;
grant select on finestra to authenticated;

select tests.authenticate_as('alfa');

select throws_ok(
  $$ select * from public.ranking_period(now() - interval '2 days 1 minute', now() - interval '2 days' + interval '1 minute') $$,
  '22023', null, 'una finestra estreta no diu a qui s''ha sancionat');
select throws_ok(
  $$ select * from public.ranking_escoles_period(now() - interval '3 days', now() - interval '1 day') $$,
  '22023', null, 'ni per l''escola');
select throws_ok(
  $$ select * from public.ranking_period((select inici from finestra), now() - interval '2 days') $$,
  '22023', null, 'ni un període tallat on es vulgui');

select is(
  (select punts from public.ranking_period(null, null) where user_id = (select golf from qui)),
  -15, 'sense dates, el rànquing de sempre');
select is(
  (select punts from public.ranking_period((select inici from finestra), null)
    where user_id = (select golf from qui)),
  -15, 'el curs, que no té final');
select is(
  (select punts from public.ranking_period((select inici from finestra), (select final from finestra))
    where user_id = (select golf from qui)),
  -15, 'i un trimestre');

-- El que demana `useBoard` per a les fletxes.
select is(
  (select posicio from public.ranking_period((select inici from finestra), (select fa_7_dies from finestra))
    where user_id = (select golf from qui)),
  1, 'la taula de fa una setmana porta la posició d''aleshores');
select is(
  (select punts from public.ranking_period((select inici from finestra), (select fa_7_dies from finestra))
    where user_id = (select golf from qui)),
  null::int, 'i no els punts, que restats dels d''avui dirien la sanció');
select is(
  (select posicio from public.ranking_period(null, (select fa_7_dies from finestra))
    where user_id = (select golf from qui)),
  1, 'també sense cap període configurat');
select is(
  (select posicio from public.ranking_period((select inici from finestra),
          (select fa_7_dies from finestra) - interval '5 hours')
    where user_id = (select golf from qui)),
  1, 'i un mòbil amb el rellotge desviat hi arriba igual');
select isnt_empty(
  'select * from public.ranking_escoles_period((select fa_7_dies from finestra), (select ara from finestra))',
  'les escoles en els últims set dies');
select isnt_empty(
  'select * from public.ranking_escoles_period((select inici from finestra), null)',
  'i en el curs');

-- ── les portades ────────────────────────────────────────────────────────────
reset role;
insert into storage.objects (bucket_id, name)
select 'event-covers', e.id::text || '/1.jpg' from public.events e
 where e.id::text like '00000000-0000-4000-8504-%';
insert into storage.objects (bucket_id, name)
select 'event-covers', festa::text || '/0.jpg' from que;

create function pg_temp.portades() returns text[] language sql as $$
  select array_agg(distinct right(split_part(name, '/', 1), 2) || '/' || split_part(name, '/', 2)
                   order by right(split_part(name, '/', 1), 2) || '/' || split_part(name, '/', 2))
    from storage.objects
   where bucket_id = 'event-covers' and name like '00000000-0000-4000-8504-%'
$$;
grant execute on function pg_temp.portades() to authenticated;

select tests.authenticate_as('pendent_alfa');
select is(pg_temp.portades(), array['a1/1.jpg', 'a5/1.jpg', 'a7/1.jpg'],
  'sense invitació només es veuen les portades que l''app ensenya');
reset role;
select tests.authenticate_as('alfa');
select is(pg_temp.portades(), array['a1/1.jpg', 'a5/1.jpg', 'a7/1.jpg'],
  'i un soci, igual: ni tapades, ni d''esborrany, ni de junta, ni una de substituïda');
reset role;
select tests.authenticate_as('junta_alfa');
select is(cardinality(pg_temp.portades()), 8, 'la junta les veu totes, també abans de desar');

-- ── la gimcana ──────────────────────────────────────────────────────────────
reset role;
insert into public.gimcanes (id, event_id, mena_equips)
select ('00000000-0000-4000-8504-0000000001' || right(e::text, 2))::uuid, e, 'sorteig'
  from que, unnest(array[festa, tapada, esborrany, ara]) as e;
insert into public.gimcana_equips (id, gimcana_id, nom, ordre)
select ('00000000-0000-4000-8504-0000000002' || right(g.id::text, 2))::uuid, g.id, 'Equip', 1
  from public.gimcanes g where g.id::text like '00000000-0000-4000-8504-%';
insert into public.gimcana_proves (id, gimcana_id, titol, punts, ordre)
select ('00000000-0000-4000-8504-0000000003' || right(g.id::text, 2))::uuid, g.id, 'Prova', 5, 1
  from public.gimcanes g where g.id::text like '00000000-0000-4000-8504-%';
insert into public.gimcana_membres (gimcana_id, user_id, equip_id)
select '00000000-0000-4000-8504-0000000001a5', u, '00000000-0000-4000-8504-0000000002a5'
  from qui, unnest(array[alfa, golf]) as u;
insert into public.gimcana_enviaments (prova_id, user_id, equip_id, path)
select '00000000-0000-4000-8504-0000000003a5', golf, '00000000-0000-4000-8504-0000000002a5', 'x' from qui;

select tests.authenticate_as('alfa');
select results_eq(
  $$ select right(id::text, 2) from public.gimcana_proves where id::text like '00000000-0000-4000-8504-%' $$,
  $$ values ('a5'::text) $$,
  'les proves només es llegeixen amb la gimcana oberta');
select results_eq(
  $$ select right(id::text, 2) from public.gimcanes where id::text like '00000000-0000-4000-8504-%' order by 1 $$,
  $$ values ('a1'::text), ('a5') $$,
  'i una gimcana no diu que hi ha un esborrany ni una activitat tapada');
select results_eq(
  $$ select right(id::text, 2) from public.gimcana_equips where id::text like '00000000-0000-4000-8504-%' order by 1 $$,
  $$ values ('a1'::text), ('a5') $$, 'ni els seus equips');
select is(
  jsonb_array_length(public.gimcana_for_event((select ara from que)) -> 'proves'), 1,
  'qui juga rep les proves com sempre');
select is(
  (select count(*)::int from public.gimcana_enviaments where path = 'x'), 1,
  'i veu el que ha enviat el seu equip');

reset role;
update public.events set starts_at = now() - interval '2 days' where id = (select ara from que);
update public.event_details set ends_at = now() - interval '1 day' where event_id = (select ara from que);
select tests.authenticate_as('alfa');
select is(
  (select count(*)::int from public.gimcana_enviaments where path = 'x'), 1,
  'també quan ja s''ha tancat');
reset role;
select tests.authenticate_as('junta_alfa');
select is(
  (select count(*)::int from public.gimcana_proves where id::text like '00000000-0000-4000-8504-%'), 4,
  'la junta les veu totes');

-- ── el registre i els pendents propis ───────────────────────────────────────
create temporary table avis as
select public.avisa((select jbravo from qui),
  (select clau from public.avis_tipus where actiu order by ordre, clau limit 1), 'una prova', 0) as id;
grant select on avis to authenticated;

reset role;
select tests.authenticate_as('junta_bravo');
select is(
  (select count(*)::int from public.audit_log where detall ->> 'avis' = (select id::text from avis)), 0,
  'el registre no diu a ningú que l''han proposat per a un avís');
reset role;
select tests.authenticate_as('junta_charlie');
select is(
  (select count(*)::int from public.audit_log where detall ->> 'avis' = (select id::text from avis)), 1,
  'la resta de la junta sí que ho veu');
select lives_ok('select public.valida_avis((select id from avis))', 'i el pot validar');
reset role;
select tests.authenticate_as('junta_bravo');
select is(
  (select count(*)::int from public.audit_log where detall ->> 'avis' = (select id::text from avis)), 2,
  'un cop validat, qui el rep ja en veu el rastre');

reset role;
insert into public.avisos_pendents (id, nom, telefon, tipus, gravetat, gravetat_suggerida, nota, falta_at, created_by)
select '00000000-0000-4000-8504-0000000000d1', 'Bravo', '600000202',
       (select clau from public.avis_tipus order by ordre, clau limit 1), 1, 1, 'una prova', now(), jalfa
  from qui;
-- Sense enllaçar-se sol: el cas que queda encallat.
update public.avisos_pendents
   set enllacat_at = null, enllacat_via = null, enllacat_by = null, avis_id = null,
       telefon = '600000202', motiu = 'avis_sostre'
 where id = '00000000-0000-4000-8504-0000000000d1';
insert into public.avisos_pendents (id, nom, telefon, tipus, gravetat, gravetat_suggerida, nota, falta_at, created_by)
select '00000000-0000-4000-8504-0000000000d2', 'Algú', '699999999',
       (select clau from public.avis_tipus order by ordre, clau limit 1), 1, 1, 'una prova', now(), jalfa
  from qui;

select tests.authenticate_as('junta_bravo');
select results_eq(
  $$ select nom from public.avisos_pendents where id::text like '00000000-0000-4000-8504-%' $$,
  $$ values ('Algú'::text) $$, 'un pendent amb el telèfon propi no es veu');
select throws_ok(
  $$ select public.retira_avis_pendent('00000000-0000-4000-8504-0000000000d1', 'fora') $$,
  '42501', null, 'ni es pot retirar');
select throws_ok(
  $$ select public.enllaca_avis_pendent('00000000-0000-4000-8504-0000000000d1', (select golf from qui)) $$,
  '42501', null, 'ni es pot passar a un altre');
select lives_ok(
  $$ select public.retira_avis_pendent('00000000-0000-4000-8504-0000000000d2', 'fora') $$,
  'el d''un altre es retira com sempre');
reset role;
select tests.authenticate_as('junta_charlie');
select is(
  (select nom from public.avisos_pendents where id = '00000000-0000-4000-8504-0000000000d1'),
  'Bravo', 'i qui no hi surt el veu');
select lives_ok(
  $$ select public.enllaca_avis_pendent('00000000-0000-4000-8504-0000000000d1', (select jbravo from qui)) $$,
  'i el pot enllaçar');
reset role;
select tests.authenticate_as('junta_bravo');
select is(
  (select count(*)::int from public.avisos_pendents where id = '00000000-0000-4000-8504-0000000000d1'),
  0, 'enllaçat i sense validar, continua sense veure''s');

-- ── les fotos de la galeria ─────────────────────────────────────────────────
reset role;
insert into public.attendances (user_id, event_id, estado)
select u, (select ara from que), 'asistio' from qui, unnest(array[golf, hotel, baixa]) as u;

create function pg_temp.cami(p_qui uuid, p_nom text) returns text language sql as $$
  select (select ara from que)::text || '/' || p_qui::text || '/' || p_nom
$$;
create function pg_temp.penja(p_qui uuid, p_path text, p_thumb text) returns void language sql as $$
  insert into public.event_photos (event_id, user_id, path, thumb_path)
  values ((select ara from que), p_qui, p_path, p_thumb)
$$;
grant execute on function pg_temp.cami(uuid, text), pg_temp.penja(uuid, text, text) to authenticated;

select tests.authenticate_as('golf');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     select 'event-photos', pg_temp.cami(golf, n) from qui, unnest(array['1.jpg', '1.thumb.jpg']) as n $$,
  'qui hi va ser puja la foto i la miniatura');
select lives_ok(
  $$ select pg_temp.penja(golf, pg_temp.cami(golf, '1.jpg'), pg_temp.cami(golf, '1.thumb.jpg')) from qui $$,
  'i la penja');
select throws_ok(
  $$ insert into public.event_photos (event_id, user_id, path, thumb_path, hidden_by)
     select (select ara from que), golf, pg_temp.cami(golf, '2.jpg'), pg_temp.cami(golf, '2.thumb.jpg'), cap from qui $$,
  '42501', null, 'sense poder dir que l''ha despenjada un altre');

reset role;
select tests.authenticate_as('hotel');
select is(
  (select count(*)::int from storage.objects where name = pg_temp.cami((select golf from qui), '1.jpg')),
  1, 'la foto la veu tothom');

reset role;
update public.event_photos set hidden_at = now(), hidden_by = (select jalfa from qui)
 where path = pg_temp.cami((select golf from qui), '1.jpg');

select tests.authenticate_as('hotel');
select is(
  (select count(*)::int from storage.objects
    where name in (pg_temp.cami((select golf from qui), '1.jpg'), pg_temp.cami((select golf from qui), '1.thumb.jpg'))),
  0, 'despenjada, deixa de sortir també de Storage');
select throws_ok(
  $$ select pg_temp.penja(hotel, pg_temp.cami(hotel, '1.jpg'), pg_temp.cami(golf, '1.thumb.jpg')) from qui $$,
  '42501', null, 'i ningú no la torna a penjar des de la seva fila');
reset role;
select tests.authenticate_as('golf');
select throws_ok(
  $$ select pg_temp.penja(golf, pg_temp.cami(golf, '3.jpg'), pg_temp.cami(golf, '1.thumb.jpg')) from qui $$,
  '42501', null, 'tampoc qui l''havia fet');
reset role;
select tests.authenticate_as('junta_alfa');
select is(
  (select count(*)::int from storage.objects where name = pg_temp.cami((select golf from qui), '1.jpg')),
  1, 'la junta la segueix veient, que l''ha de poder tornar a penjar');
reset role;
select tests.authenticate_as('baixa_alfa');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) select 'event-photos', pg_temp.cami(baixa, '1.jpg') from qui $$,
  '42501', null, 'qui és baixa no puja res encara que hi fos');
select throws_ok(
  $$ select pg_temp.penja(baixa, pg_temp.cami(baixa, '1.jpg'), pg_temp.cami(baixa, '1.thumb.jpg')) from qui $$,
  '42501', null, 'ni ho penja');

-- ── mides i llistes ─────────────────────────────────────────────────────────
reset role;
insert into public.attendances (user_id, event_id, estado)
select golf, tapada, 'espera' from qui, que union all
select golf, esborrany, 'espera' from qui, que;
insert into public.event_interest (event_id, user_id)
select tapada, golf from qui, que union all select esborrany, golf from qui, que union all
select tapada, baixa from qui, que;

select tests.authenticate_as('alfa');
select is_empty('select * from public.meeting_roster((select reunio from que))',
  'la llista d''una reunió en esborrany no la veu un soci');
select isnt_empty('select * from public.meeting_roster((select reunio_ok from que))',
  'la d''una de publicada, sí');
select is(public.waitlist_size((select tapada from que)), 1, 'un soci veu quants esperen');
select is(public.waitlist_size((select esborrany from que)), 0, 'però no en un esborrany');
select is(public.event_interest_size((select tapada from que)), 2, 'i quants volen que els avisin');
select is(public.event_interest_size((select esborrany from que)), 0, 'tampoc en un esborrany');
reset role;
select tests.authenticate_as('pendent_alfa');
select is(public.waitlist_size((select tapada from que)), 0, 'qui no és soci no rep la mida de la cua');
select is(public.event_interest_size((select tapada from que)), 0, 'ni la dels interessats');
reset role;
select tests.authenticate_as('junta_alfa');
select isnt_empty('select * from public.meeting_roster((select reunio from que))',
  'la junta la veu abans de publicar-la');

-- ── contingut i avís de revelació ───────────────────────────────────────────
reset role;
insert into public.event_content (event_id, tipus, cos, visible_from)
select tapada, 'text', '{"t": 1}'::jsonb, now() - interval '1 hour' from que union all
select festa, 'text', '{"t": 2}'::jsonb, now() - interval '1 hour' from que;
select tests.authenticate_as('alfa');
select results_eq(
  $$ select cos ->> 't' from public.event_content where event_id in (select tapada from que union select festa from que) $$,
  $$ values ('2'::text) $$, 'ajornar la revelació torna a tapar el contingut');

reset role;
insert into public.push_subscription (endpoint, user_id, p256dh, auth)
select 'https://fcm.googleapis.com/504-golf', golf, 'k', 'a' from qui union all
select 'https://fcm.googleapis.com/504-baixa', baixa, 'k', 'a' from qui;
select is(
  (select array_agg(s ->> 'endpoint')
     from jsonb_array_elements(private.reveal_push_payload((select tapada from que)) -> 'subscripcions') s),
  array['https://fcm.googleapis.com/504-golf'],
  'l''avís de revelació arriba a qui l''ha demanat i no a qui ja és baixa');

select * from finish();
rollback;
