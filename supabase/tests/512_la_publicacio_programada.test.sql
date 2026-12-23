-- Una festa amb hora de publicació no surt abans, i surt sola quan toca.

begin;
select plan(9);

reset role;

create function pg_temp.festa(p_id uuid, p_titol text) returns void language sql as $$
  insert into public.events (id, tipo, starts_at, published)
  values (p_id, 'fiesta', date_trunc('minute', now()) + interval '5 days', false);
  insert into public.event_title (event_id, titulo) values (p_id, p_titol);
  insert into public.event_details (event_id, ends_at)
  values (p_id, date_trunc('minute', now()) + interval '5 days 4 hours');
$$;

select pg_temp.festa('00000000-0000-4000-8512-0000000000a1', 'Festa Alfa');
select pg_temp.festa('00000000-0000-4000-8512-0000000000a2', 'Festa Bravo');
select pg_temp.festa('00000000-0000-4000-8512-0000000000a3', 'Festa Charlie');

insert into private.event_embargo (event_id, release_at, expected_start)
select id, now() + interval '1 day', starts_at from public.events
 where id = '00000000-0000-4000-8512-0000000000a1';

select throws_ok(
  $$ update public.events set published = true
      where id = '00000000-0000-4000-8512-0000000000a1' $$,
  '23514', null, 'no es pot publicar abans d''hora'
);
select lives_ok(
  $$ update public.events set puntos = 12
      where id = '00000000-0000-4000-8512-0000000000a1' $$,
  'però l''esborrany es pot editar'
);

select private.publish_due_events();
select is(
  (select published from public.events where id = '00000000-0000-4000-8512-0000000000a1'),
  false, 'la tasca tampoc no la publica abans d''hora'
);

update private.event_embargo set release_at = now() - interval '1 minute';
insert into private.event_embargo (event_id, release_at, expected_start)
select id, now() - interval '1 minute', starts_at - interval '1 day' from public.events
 where id = '00000000-0000-4000-8512-0000000000a2';
select private.publish_due_events();

select is(
  (select published from public.events where id = '00000000-0000-4000-8512-0000000000a1'),
  true, 'quan arriba l''hora, surt sola'
);
select is(
  (select count(*) from private.event_embargo
    where event_id = '00000000-0000-4000-8512-0000000000a1'),
  0::bigint, 'i deixa d''estar programada'
);
select is(
  (select published from public.events where id = '00000000-0000-4000-8512-0000000000a2'),
  false, 'si ha canviat la data de la festa, no es publica'
);
select lives_ok(
  $$ update public.events set published = true
      where id = '00000000-0000-4000-8512-0000000000a3' $$,
  'sense hora programada es publica com sempre'
);

select ok(
  not has_table_privilege('authenticated', 'private.event_embargo', 'select'),
  'cap soci no llegeix què hi ha programat'
);
select ok(
  not has_function_privilege('authenticated', 'private.publish_due_events()', 'execute'),
  'ni pot fer córrer la tasca'
);

select * from finish();
rollback;
