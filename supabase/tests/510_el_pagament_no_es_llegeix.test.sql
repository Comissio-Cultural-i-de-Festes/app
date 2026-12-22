-- El pagament i el fitxatge dels altres no es llegeixen (migració 103).

begin;
select plan(17);

select ok(not has_column_privilege('authenticated', 'public.attendances', c, 'SELECT'),
  c || ' no es llegeix de la taula')
from unnest(array['pagado', 'prev_estado', 'checked_in_at', 'checked_in_by', 'was_registered']) as c;

select ok(has_column_privilege('authenticated', 'public.attendances', c, 'SELECT'),
  c || ' sí, que és el que demanen les pantalles')
from unnest(array['id', 'user_id', 'event_id', 'estado', 'created_at']) as c;

select tests.authenticate_as('alfa');
select throws_ok('select pagado from public.attendances', '42501', null, 'un soci no sap qui ha pagat');
select throws_ok('select 1 from public.attendances where prev_estado = ''no''', '42501', null,
  'ni filtrant per la columna');
select isnt_empty(
  $$ select user_id, estado, created_at from public.attendances where estado in ('si', 'asistio') $$,
  'qui va continua sent públic');
select isnt_empty(
  $$ select * from public.resum_assistencies(array['00000000-0000-4000-8000-0000000000e1']::uuid[], now() - interval '1 day') $$,
  'i el resum de l''inici també');
select is(
  public.set_attendance('00000000-0000-4000-8000-0000000000e1', 'si') ->> 'estado', 'si', 'contestar va com sempre');

reset role;
select tests.authenticate_as('junta_alfa');
select throws_ok('select pagado from public.attendances', '42501', null,
  'el permís és el mateix per a la junta, que ho té per RPC');
select lives_ok(
  $$ update public.attendances set estado = 'si'
      where event_id = '00000000-0000-4000-8000-0000000000e1' and estado = 'espera' $$,
  'i encara pot deixar entrar algú de la cua');

select * from finish();
rollback;
