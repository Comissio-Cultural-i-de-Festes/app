-- Límits de llargada i de nombre (migració 100).
--
-- Els màxims del client hi han de cabre sempre; el que no hi cap és el que cap
-- pantalla no escriu.

begin;
select plan(35);

reset role;
create temporary table qui as
select tests.uid('alfa') as alfa, tests.uid('golf') as golf, tests.uid('pendent_alfa') as pendent;
grant select on qui to authenticated;

insert into public.events (id, tipo, starts_at, puntos, published, te_cotxes)
values ('00000000-0000-4000-8506-0000000000a1', 'fiesta', now() + interval '3 days', 10, true, true);

-- ── textos ──────────────────────────────────────────────────────────────────
select tests.authenticate_as('alfa');

select throws_ok($$ update public.profiles set nombre = repeat('a', 5000000) where id = (select alfa from qui) $$,
  '23514', null, 'un nom de cinc milions de lletres no entra');
select throws_ok($$ update public.profiles set nombre = E' \t ' where id = (select alfa from qui) $$,
  '23514', null, 'ni un de blanc');
select throws_ok($$ update public.profiles set grau = repeat('a', 201) where id = (select alfa from qui) $$,
  '23514', null, 'ni un grau sense fi');
select throws_ok($$ update public.profile_contact set telefon = repeat('6', 61) where id = (select alfa from qui) $$,
  '23514', null, 'ni un telèfon');
select throws_ok($$ insert into public.proposals (user_id, titol) select alfa, repeat('a', 201) from qui $$,
  '23514', null, 'ni el títol d''una idea');
select throws_ok($$ insert into public.proposals (user_id, titol, descripcio) select alfa, 'Una idea', repeat('a', 4001) from qui $$,
  '23514', null, 'ni la descripció');
select throws_ok($$ insert into public.rides (event_id, driver_id, sentit, origen, places)
    select '00000000-0000-4000-8506-0000000000a1', alfa, 'anada', repeat('a', 201), 3 from qui $$,
  '23514', null, 'ni l''origen d''un cotxe');
select throws_ok($$ insert into public.rides (event_id, driver_id, sentit, origen, places, notes)
    select '00000000-0000-4000-8506-0000000000a1', alfa, 'anada', 'Origen Alfa', 3, repeat('a', 1001) from qui $$,
  '23514', null, 'ni les notes');

select lives_ok($$ update public.profiles
    set nombre = 'Maria Antònia de la Santíssima Trinitat Puigdollers i Casademont', grau = repeat('a', 120),
        escola = 'salut', curs = 2 where id = (select alfa from qui) $$,
  'un nom llarg de debò i el grau més llarg del catàleg hi caben');
select lives_ok($$ update public.profile_contact set telefon = '+34 (600) 00-00-01' where id = (select alfa from qui) $$,
  'un telèfon amb signes i espais també');
select lives_ok($$ update public.profile_contact set telefon = null where id = (select alfa from qui) $$,
  'i no tenir-ne');
select lives_ok($$ insert into public.proposals (user_id, titol, descripcio)
    select alfa, repeat('à', 120), repeat('à', 2000) from qui $$,
  'el màxim que deixa escriure la pantalla d''idees');
select lives_ok($$ insert into public.rides (event_id, driver_id, sentit, origen, places, notes)
    select '00000000-0000-4000-8506-0000000000a1', alfa, 'anada', repeat('à', 120), 3, repeat('à', 500) from qui $$,
  'i la d''oferir cotxe');

reset role;
select is(
  (select count(*)::int from pg_constraint where conname like '%\_llargada' and not convalidated),
  0, 'tots els límits estan validats també per a les files velles');

-- ── una alta ────────────────────────────────────────────────────────────────
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8506-0000000000b1', 'authenticated',
   'authenticated', 'llarg@example.test', jsonb_build_object('full_name', repeat('b', 5000))),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8506-0000000000b2', 'authenticated',
   'authenticated', 'normal@example.test', jsonb_build_object('full_name', ' Núria Inventada ')),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8506-0000000000b3', 'authenticated',
   'authenticated', 'blanc@example.test', jsonb_build_object('full_name', E'\t', 'name', '')),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8506-0000000000b4', 'authenticated',
   'authenticated', null, '{}'::jsonb);
select is((select length(nombre) from public.profiles where id = '00000000-0000-4000-8506-0000000000b1'),
  120, 'un nom massa llarg de Google es retalla i no impedeix l''alta');
select is((select nombre from public.profiles where id = '00000000-0000-4000-8506-0000000000b2'),
  'Núria Inventada', 'un de normal arriba sencer');
select is((select nombre from public.profiles where id = '00000000-0000-4000-8506-0000000000b3'),
  'blanc', 'sense nom, el del correu');
select is((select nombre from public.profiles where id = '00000000-0000-4000-8506-0000000000b4'),
  'Membre', 'i sense res, el de sempre');
select results_eq(
  $$ select estat, role from public.profiles where id = '00000000-0000-4000-8506-0000000000b2' $$,
  $$ values ('pendent'::text, 'member'::text) $$, 'tothom entra pendent i com a soci ras');

-- ── nombre d'idees ──────────────────────────────────────────────────────────
delete from public.proposals where user_id = (select golf from qui);
create function pg_temp.idees(p_quantes int) returns int language plpgsql as $$
declare i int; n int := 0;
begin
  for i in 1..p_quantes loop
    begin
      insert into public.proposals (user_id, titol) select golf, 'Idea ' || i from qui;
      n := n + 1;
    exception when insufficient_privilege then null;
    end;
  end loop;
  return n;
end $$;
grant execute on function pg_temp.idees(int) to authenticated;
select tests.authenticate_as('golf');
select is(pg_temp.idees(10), 10, 'deu idees el mateix dia hi caben');
select is(pg_temp.idees(500), 20, 'cinc-centes, no');
reset role;
update public.proposals set created_at = now() - interval '2 days' where user_id = (select golf from qui);
select tests.authenticate_as('golf');
select is(pg_temp.idees(1), 1, 'i un altre dia se''n poden proposar més');

-- ── subscripcions ───────────────────────────────────────────────────────────
reset role;
delete from public.push_subscription where user_id = (select golf from qui);
insert into public.push_subscription (endpoint, user_id, p256dh, auth, created_at)
select 'https://fcm.googleapis.com/506-' || g, golf, 'k', 'a', now() - make_interval(days => g)
  from qui, generate_series(1, 40) g;
insert into public.push_subscription (endpoint, user_id, p256dh, auth)
select 'https://fcm.googleapis.com/506-alfa', alfa, 'k', 'a' from qui;
select tests.authenticate_as('golf');
select lives_ok($$ select public.save_push_subscription('https://fcm.googleapis.com/506-nova', 'k', 'a') $$,
  'un navegador nou es desa sempre');
select throws_ok($$ select public.save_push_subscription('https://fcm.googleapis.com/506-x', repeat('k', 501), 'a') $$,
  '22023', null, 'una clau sense fi, no');
reset role;
select is((select count(*)::int from public.push_subscription where user_id = (select golf from qui)),
  10, 'se''n queden deu per persona');
select is((select count(*)::int from public.push_subscription
            where endpoint in ('https://fcm.googleapis.com/506-nova', 'https://fcm.googleapis.com/506-1')),
  2, 'les més noves');
select is((select count(*)::int from public.push_subscription where endpoint = 'https://fcm.googleapis.com/506-alfa'),
  1, 'i les dels altres no es toquen');

-- ── pujades ─────────────────────────────────────────────────────────────────
create function pg_temp.puja(p_bucket text, p_prefix text, p_quantes int) returns int language plpgsql as $$
declare i int; n int := 0;
begin
  for i in 1..p_quantes loop
    begin
      insert into storage.objects (bucket_id, name) values (p_bucket, p_prefix || '/' || gen_random_uuid() || '.jpg');
      n := n + 1;
    exception when insufficient_privilege then null;
    end;
  end loop;
  return n;
end $$;
grant execute on function pg_temp.puja(text, text, int) to authenticated;
select tests.authenticate_as('golf');
select is((select pg_temp.puja('avatars', golf::text, 200) from qui), 50, 'cinquanta fotos de perfil al dia i prou');
select is((select pg_temp.puja('gimcana-photos', 'no-existeix/' || golf::text, 5) from qui), 0,
  'a la gimcana, només a la carpeta d''una prova');
select is((select pg_temp.puja('gimcana-photos', '00000000-0000-4000-8506-0000000000c1/' || golf::text, 40) from qui), 40,
  'quaranta fotos de proves hi caben');
select is((select pg_temp.puja('gimcana-photos', '00000000-0000-4000-8506-0000000000c2/' || golf::text, 400) from qui), 260,
  'i més de tres-centes, no');
select is((select pg_temp.puja('door-photos', 'sortida/00000000-0000-4000-8506-0000000000a1/' || golf::text, 60) from qui), 60,
  'les de porta compten a part');
select is((select pg_temp.puja('door-photos', 'entrada/00000000-0000-4000-8506-0000000000a1/' || golf::text, 60) from qui), 40,
  'amb les dues meitats juntes');
reset role;
select tests.authenticate_as('alfa');
select is((select pg_temp.puja('avatars', alfa::text, 1) from qui), 1, 'el límit d''un no frena els altres');
reset role;
update storage.objects set created_at = now() - interval '2 days'
 where bucket_id = 'avatars' and name like (select golf::text || '/%' from qui);
select tests.authenticate_as('golf');
select is((select pg_temp.puja('avatars', golf::text, 1) from qui), 1, 'i l''endemà torna a començar');

select * from finish();
rollback;
