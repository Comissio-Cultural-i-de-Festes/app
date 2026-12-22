-- Repetir la petició de crear un esdeveniment no en fa dos (migració 102).

begin;
select plan(13);

reset role;

create function pg_temp.crea(p_peticio uuid, p_titol text, p_public boolean default true)
returns uuid language sql as $$
  select public.admin_create_event(
    p_client_request_id => p_peticio,
    p_titulo => p_titol,
    p_tipo => 'fiesta',
    p_starts_at => now() + interval '5 days',
    p_ends_at => now() + interval '5 days 4 hours',
    p_published => p_public
  )
$$;

create temporary table r (n int, id uuid);
grant select, insert on r to authenticated;

select tests.authenticate_as('junta_alfa');

insert into r values (1, pg_temp.crea('00000000-0000-4000-8511-0000000000a1', 'Sopar Alfa'));
insert into r values (2, pg_temp.crea('00000000-0000-4000-8511-0000000000a1', 'Sopar Alfa'));
insert into r values (3, pg_temp.crea('00000000-0000-4000-8511-0000000000a1', 'Sopar Bravo'));
insert into r values (4, pg_temp.crea('00000000-0000-4000-8511-0000000000a2', 'Sopar Bravo'));

select isnt((select id from r where n = 1), null, 'el crea');
select is((select id from r where n = 2), (select id from r where n = 1), 'la mateixa petició torna el mateix');
select is((select id from r where n = 3), (select id from r where n = 1), 'també si s''ha tocat el formulari');
select isnt((select id from r where n = 4), (select id from r where n = 1), 'una petició nova en fa un altre, encara que es digui igual');
select is(
  (select titulo from public.event_title where event_id = (select id from r where n = 1)),
  'Sopar Bravo', 'el reintent hi deixa l''últim que s''ha escrit');
select is(
  (select count(*)::int from public.event_title where titulo = 'Sopar Bravo'), 2,
  'n''hi ha dos en total: el corregit i l''altre');

select throws_ok(
  $$ select pg_temp.crea(null, 'Sense petició') $$, '22023', null, 'sense identificador, no');
select throws_ok(
  $$ select pg_temp.crea('00000000-0000-4000-8511-0000000000a3', ' ') $$, '22023', null,
  'les regles d''admin_save_event hi són totes');

reset role;
select tests.authenticate_as('junta_bravo');
select throws_ok(
  $$ select pg_temp.crea('00000000-0000-4000-8511-0000000000a1', 'D''un altre') $$, '22023', null,
  'l''identificador d''algú altre no serveix per editar-li l''esdeveniment');

reset role;
select tests.authenticate_as('alfa');
select throws_ok(
  $$ select pg_temp.crea('00000000-0000-4000-8511-0000000000a4', 'D''un soci') $$, '42501', null,
  'un soci no en crea');
select throws_ok(
  $$ select count(*) from private.event_peticions $$, '42501', null, 'ni llegeix les peticions');

reset role;
select is(
  (select count(*)::int from public.audit_log
    where accio = 'create_event' and target_id = (select id from r where n = 1)), 1,
  'al registre consta creat un sol cop');
select is(
  (select count(*)::int from public.audit_log
    where accio = 'edit_event' and target_id = (select id from r where n = 1)), 2,
  'i els reintents, com a edicions');

select * from finish();
rollback;
