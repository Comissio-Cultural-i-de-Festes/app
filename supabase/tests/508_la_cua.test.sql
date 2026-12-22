-- La cua, cas per cas (migració 102).
--
-- N són les places lliures. La regla: hi entra qui és entre els N primers de la
-- cua; qui no hi és compta com l'últim. Cada fila de la taula és una prova amb el
-- mateix número.
--
--  #   N    cua       qui             diu que sí i…
--  1   0    buida     nou             a la cua, 1r
--  2   0    1         nou             a la cua, 2n
--  3   0    3         nou             a la cua, 4t
--  4   0    3         primer          s'hi queda, 1r, i encara no li toca
--  5   0    3         segon           s'hi queda, 2n
--  6   0    3         últim           s'hi queda, 3r
--  7   1    buida     nou             hi entra
--  8   1    1         primer          hi entra
--  9   1    1         nou             a la cua, 2n: la plaça és del que s'espera
-- 10   1    3         primer          hi entra
-- 11   1    3         segon           s'hi queda, 2n
-- 12   1    3         últim           s'hi queda, 3r
-- 13   1    3         nou             a la cua, 4t
-- 14   2    buida     nou             hi entra
-- 15   2    1         primer          hi entra
-- 16   2    1         nou             hi entra: n'hi ha una per a cadascun
-- 17   2    3         primer          hi entra
-- 18   2    3         segon           hi entra, i al primer encara li toca
-- 19   2    3         últim           s'hi queda, 3r
-- 20   2    3         nou             a la cua, 4t
-- 21   cap límit      nou             hi entra
-- 22   cap límit, 3   l'últim         hi entra (han tret el límit amb cua)
-- 23   cal confirmar  nou, amb places   ho demana
-- 24   cal confirmar  nou, plena        ho demana
-- 25   cal confirmar  el primer d'una cua d'abans: ho demana, i no li «toca»
-- 26   cal confirmar  acceptat per la junta, plena: conserva el sí
-- 27   reunió de comi, sense límit      hi entra
-- 28   reunió de comi, 1 plaça i cua d'1: nou, a la cua, 2n
-- 29   reunió de junta: un soci no hi pot respondre; un de la junta, sí
-- 30   qui té plaça, plena              la conserva
-- 31   qui té plaça, amb places i cua   la conserva
-- 32   qui té plaça, per sobre del límit   la conserva
-- 33   el primer se'n va, 1 plaça       el segon passa a primer i li toca
-- 34   el del mig se'n va               el tercer passa a segon
-- 35   se'n va i hi torna               va al final
-- 36   qui deixa la plaça amb cua       la plaça és del primer; si hi torna, al final
-- 37   el primer és baixa               no fa parar els altres
-- 38   rebutjat per la junta            no pot respondre
-- 39   la junta fa entrar el tercer, plena    hi entra
-- 40   directe a la taula, 1 plaça i cua: el segon i un nou, no; el primer, sí
-- 41   directe a la cua quan hi podria entrar    no
-- 42   acabada, 1 plaça i cua           a ningú no li toca
--
-- Dues peticions alhora demanen dues connexions: `proves/cursa_cua.py`.

begin;
select plan(68);

reset role;

create function pg_temp.escenari(
  p_lliures int, p_cua text[] default '{}', p_confirma boolean default false,
  p_tipo text default 'actividad', p_abast text default 'comi'
) returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid(); v_qui text; i int := 0;
begin
  insert into public.events (id, tipo, abast, starts_at, plazas, puntos, cal_confirmacio, published)
  values (v_id, p_tipo, p_abast, now() + interval '5 days', 2 + p_lliures, 0, p_confirma, true);
  -- Dues persones que ja hi van.
  insert into public.attendances (user_id, event_id, estado)
  values (tests.uid('november'), v_id, 'si'), (tests.uid('oscar'), v_id, 'si');
  foreach v_qui in array p_cua loop
    i := i + 1;
    insert into public.attendances (user_id, event_id, estado, created_at)
    values (tests.uid(v_qui), v_id, 'espera', now() - interval '1 day' + i * interval '1 minute');
  end loop;
  return v_id;
end $$;

-- El que contesta l'app: l'estat i el lloc, o el codi de l'error.
create function pg_temp.diu(p_event uuid, p_qui text, p_estado text default 'si')
returns text language plpgsql as $$
declare v jsonb; v_codi text;
begin
  perform tests.authenticate_as(p_qui);
  begin
    v := public.set_attendance(p_event, p_estado);
  exception when others then
    get stacked diagnostics v_codi = returned_sqlstate;
  end;
  perform set_config('role', 'none', true);
  return coalesce(v_codi, concat_ws(' ', v ->> 'estado', v ->> 'posicio'));
end $$;

create function pg_temp.toca(p_event uuid, p_qui text) returns boolean language plpgsql as $$
declare v boolean;
begin
  perform tests.authenticate_as(p_qui);
  begin
    execute 'select public.waitlist_my_turn($1)' into v using p_event;
  exception when others then v := null;
  end;
  perform set_config('role', 'none', true);
  return v;
end $$;

-- Una escriptura directa a la taula, com la que podria fer un client a mà.
create function pg_temp.directe(p_event uuid, p_qui text, p_sql text) returns text language plpgsql as $$
declare v_codi text := 'bé';
begin
  perform tests.authenticate_as(p_qui);
  begin
    execute p_sql using p_event, (select auth.uid());
  exception when others then
    get stacked diagnostics v_codi = returned_sqlstate;
  end;
  perform set_config('role', 'none', true);
  return v_codi;
end $$;

create function pg_temp.estat(p_event uuid, p_qui text) returns text language sql as $$
  select estado from public.attendances where event_id = p_event and user_id = tests.uid(p_qui)
$$;

create temporary table e (cas int primary key, id uuid);
insert into e values
  (4,  pg_temp.escenari(0, '{alfa,bravo,charlie}')),
  (9,  pg_temp.escenari(1, '{alfa}')),
  (11, pg_temp.escenari(1, '{alfa,bravo,charlie}')),
  (10, pg_temp.escenari(1, '{alfa,bravo,charlie}')),
  (18, pg_temp.escenari(2, '{alfa,bravo,charlie}')),
  (22, pg_temp.escenari(null, '{alfa,bravo,charlie}')),
  (25, pg_temp.escenari(1, '{alfa}', true)),
  (26, pg_temp.escenari(0, '{}', true)),
  (29, pg_temp.escenari(null, '{}', false, 'reunio', 'junta')),
  (30, pg_temp.escenari(0, '{alfa}')),
  (31, pg_temp.escenari(1, '{alfa,bravo}')),
  (32, pg_temp.escenari(-1, '{alfa}')),
  (33, pg_temp.escenari(1, '{alfa,bravo,charlie}')),
  (34, pg_temp.escenari(0, '{alfa,bravo,charlie}')),
  (35, pg_temp.escenari(0, '{alfa,bravo,charlie}')),
  (36, pg_temp.escenari(0, '{alfa,bravo}')),
  (37, pg_temp.escenari(1, '{baixa_alfa,bravo}')),
  (38, pg_temp.escenari(1)),
  (39, pg_temp.escenari(0, '{alfa,bravo,charlie}')),
  (40, pg_temp.escenari(1, '{alfa,bravo}')),
  (41, pg_temp.escenari(1)),
  (42, pg_temp.escenari(1, '{alfa}'));
create function pg_temp.cas(int) returns uuid language sql as 'select id from e where cas = $1';

-- ── cap plaça ───────────────────────────────────────────────────────────────
select is(pg_temp.diu(pg_temp.escenari(0), 'delta'), 'espera 1', '1. plena i sense cua: 1r de la cua');
select is(pg_temp.diu(pg_temp.escenari(0, '{alfa}'), 'delta'), 'espera 2', '2. plena i amb un que s''espera: 2n');
select is(pg_temp.diu(pg_temp.escenari(0, '{alfa,bravo,charlie}'), 'delta'), 'espera 4', '3. plena i amb tres: 4t');
select is(pg_temp.diu(pg_temp.cas(4), 'alfa'), 'espera 1', '4. el primer hi torna a prémer: s''hi queda');
select is(pg_temp.toca(pg_temp.cas(4), 'alfa'), false, '4. i encara no li toca');
select is(pg_temp.diu(pg_temp.cas(4), 'bravo'), 'espera 2', '5. el segon, igual');
select is(pg_temp.diu(pg_temp.cas(4), 'charlie'), 'espera 3', '6. i l''últim');

-- ── una plaça ───────────────────────────────────────────────────────────────
select is(pg_temp.diu(pg_temp.escenari(1), 'delta'), 'si', '7. una plaça i ningú esperant: hi entra');
select is(pg_temp.diu(pg_temp.escenari(1, '{alfa}'), 'alfa'), 'si', '8. l''únic que s''espera hi entra');
select is(pg_temp.diu(pg_temp.cas(9), 'delta'), 'espera 2', '9. un nou no passa davant de qui s''espera');
select is(pg_temp.toca(pg_temp.cas(9), 'alfa'), true, '9. i a qui s''esperava li continua tocant');
select is(pg_temp.toca(pg_temp.cas(9), 'delta'), false, '9. al nou, no');
select is(pg_temp.toca(pg_temp.cas(11), 'bravo'), false, '11. el segon sap que no li toca');
select is(pg_temp.diu(pg_temp.cas(11), 'bravo'), 'espera 2', '11. i si prem, s''hi queda');
select is(pg_temp.diu(pg_temp.cas(11), 'charlie'), 'espera 3', '12. l''últim també');
select is(pg_temp.diu(pg_temp.cas(11), 'delta'), 'espera 4', '13. i un nou va al final');
select is(pg_temp.diu(pg_temp.cas(10), 'alfa'), 'si', '10. el primer de tres hi entra');
select is(pg_temp.toca(pg_temp.cas(10), 'bravo'), false, '10. i el que passa a primer ja no té plaça');

-- ── dues places ─────────────────────────────────────────────────────────────
select is(pg_temp.diu(pg_temp.escenari(2), 'delta'), 'si', '14. dues places i ningú: hi entra');
select is(pg_temp.diu(pg_temp.escenari(2, '{alfa}'), 'alfa'), 'si', '15. dues i un que s''espera: hi entra');
select is(pg_temp.diu(pg_temp.escenari(2, '{alfa}'), 'delta'), 'si', '16. i un nou també, que en sobra una');
select is(pg_temp.diu(pg_temp.escenari(2, '{alfa,bravo,charlie}'), 'alfa'), 'si', '17. dues i tres esperant: el primer');
select is(pg_temp.diu(pg_temp.cas(18), 'charlie'), 'espera 3', '19. el tercer no');
select is(pg_temp.diu(pg_temp.cas(18), 'delta'), 'espera 4', '20. ni un nou');
select is(pg_temp.toca(pg_temp.cas(18), 'bravo'), true, '18. al segon també li toca');
select is(pg_temp.diu(pg_temp.cas(18), 'bravo'), 'si', '18. i hi entra encara que el primer no hagi dit res');
select is(pg_temp.toca(pg_temp.cas(18), 'alfa'), true, '18. sense prendre la del primer');

-- ── sense límit ─────────────────────────────────────────────────────────────
select is(pg_temp.diu(pg_temp.escenari(null), 'delta'), 'si', '21. sense límit hi entra tothom');
select is(pg_temp.toca(pg_temp.cas(22), 'charlie'), true, '22. si es treu el límit, li toca a tota la cua');
select is(pg_temp.diu(pg_temp.cas(22), 'charlie'), 'si', '22. també a l''últim');

-- ── on decideix la junta ────────────────────────────────────────────────────
select is(pg_temp.diu(pg_temp.escenari(1, '{}', true), 'delta'), 'sollicitat', '23. amb places, ho demana');
select is(pg_temp.diu(pg_temp.escenari(0, '{}', true), 'delta'), 'sollicitat', '24. plena, també');
select is(pg_temp.toca(pg_temp.cas(25), 'alfa'), false, '25. una cua d''abans de demanar confirmació no dona plaça');
select is(pg_temp.diu(pg_temp.cas(25), 'alfa'), 'sollicitat', '25. ho demana, com els altres');
select is(pg_temp.diu(pg_temp.cas(26), 'oscar'), 'si', '26. a qui la junta ha acceptat no se li torna a preguntar');

-- ── reunions ────────────────────────────────────────────────────────────────
select is(pg_temp.diu(pg_temp.escenari(null, '{}', false, 'reunio'), 'delta'), 'si', '27. una reunió sense límit');
select is(pg_temp.diu(pg_temp.escenari(1, '{alfa}', false, 'reunio'), 'delta'), 'espera 2', '28. amb places, la mateixa cua');
select is(pg_temp.diu(pg_temp.cas(29), 'delta'), '42501', '29. a la de junta, un soci no');
select is(pg_temp.diu(pg_temp.cas(29), 'junta_bravo'), 'si', '29. i un de la junta sí');

-- ── qui ja té plaça ─────────────────────────────────────────────────────────
select is(pg_temp.diu(pg_temp.cas(30), 'oscar'), 'si', '30. plena: qui en té la conserva');
select is(pg_temp.diu(pg_temp.cas(31), 'oscar'), 'si', '31. amb cua al davant, també');
select is(pg_temp.diu(pg_temp.cas(32), 'oscar'), 'si', '32. i si la junta ha baixat el límit');
select is(
  pg_temp.directe(pg_temp.cas(32), 'oscar',
    'update public.attendances set estado = ''si'' where event_id = $1 and user_id = $2'),
  'bé', '32. ni que ho torni a escriure directament');
select is(
  (select count(*)::int from public.attendances
    where event_id in (pg_temp.cas(30), pg_temp.cas(31), pg_temp.cas(32)) and estado = 'si'),
  6, '30-32. i no se n''ha perdut cap');

-- ── sortir de la cua ────────────────────────────────────────────────────────
select is(pg_temp.diu(pg_temp.cas(33), 'alfa', 'no'), 'no', '33. el primer se''n va');
select is(pg_temp.toca(pg_temp.cas(33), 'bravo'), true, '33. i li toca al segon');
select is(pg_temp.diu(pg_temp.cas(33), 'bravo'), 'si', '33. que hi entra');
select is(pg_temp.diu(pg_temp.cas(34), 'bravo', 'potser'), 'potser', '34. el del mig se''n va');
select is(pg_temp.diu(pg_temp.cas(34), 'charlie'), 'espera 2', '34. i el tercer passa a segon');
select is(pg_temp.diu(pg_temp.cas(35), 'alfa', 'no'), 'no', '35. el primer se''n va');
select is(pg_temp.diu(pg_temp.cas(35), 'alfa'), 'espera 3', '35. i si hi torna, va al final');
-- Dins d'una transacció `now()` no avança: el que acaba de tornar, un minut abans.
update public.attendances set created_at = created_at - interval '1 minute'
 where event_id = pg_temp.cas(35) and user_id = tests.uid('alfa');
select is(
  pg_temp.directe(pg_temp.cas(35), 'bravo', 'delete from public.attendances where event_id = $1 and user_id = $2'),
  'bé', '35. esborrar la fila també és sortir-ne');
select is(pg_temp.diu(pg_temp.cas(35), 'bravo'), 'espera 3', '35. i hi torna l''últim');
select is(pg_temp.diu(pg_temp.cas(36), 'oscar', 'no'), 'no', '36. algú deixa la plaça');
select is(pg_temp.diu(pg_temp.cas(36), 'oscar'), 'espera 3', '36. si s''hi repensa, la cua va davant');
select is(pg_temp.diu(pg_temp.cas(36), 'alfa'), 'si', '36. i la plaça és del primer');
select is(pg_temp.diu(pg_temp.cas(37), 'bravo'), 'si', '37. una baixa a la cua no la fa parar');

-- ── la junta ────────────────────────────────────────────────────────────────
insert into public.attendances (user_id, event_id, estado) values (tests.uid('delta'), pg_temp.cas(38), 'rebutjat');
select is(pg_temp.diu(pg_temp.cas(38), 'delta'), '42501', '38. un rebutjat no hi torna sol');
select is(
  pg_temp.directe(pg_temp.cas(39), 'junta_alfa',
    'update public.attendances set estado = ''si'' where event_id = $1 and user_id = ''00000000-0000-4000-8000-000000000003'' and $2 is not null'),
  'bé', '39. la junta fa entrar qui vol');
select is(pg_temp.estat(pg_temp.cas(39), 'charlie'), 'si', '39. encara que sigui el tercer i estigui plena');

-- ── directe a la taula ──────────────────────────────────────────────────────
select is(
  pg_temp.directe(pg_temp.cas(40), 'bravo',
    'update public.attendances set estado = ''si'' where event_id = $1 and user_id = $2'),
  '42501', '40. el segon no se salta la cua per l''API');
select is(
  pg_temp.directe(pg_temp.cas(40), 'delta',
    'insert into public.attendances (event_id, user_id, estado) values ($1, $2, ''si'')'),
  '42501', '40. ni un nou');
select is(
  pg_temp.directe(pg_temp.cas(40), 'alfa',
    'update public.attendances set estado = ''si'' where event_id = $1 and user_id = $2'),
  'bé', '40. el primer sí que hi pot');
select is(
  pg_temp.directe(pg_temp.cas(41), 'delta',
    'insert into public.attendances (event_id, user_id, estado) values ($1, $2, ''espera'')'),
  '42501', '41. ningú no fa cua on hi pot entrar');

-- ── acabada ─────────────────────────────────────────────────────────────────
update public.events set starts_at = now() - interval '2 days' where id = pg_temp.cas(42);
select is(pg_temp.toca(pg_temp.cas(42), 'alfa'), false, '42. acabada, ja no toca a ningú');

-- ── i el que se sap dels altres ─────────────────────────────────────────────
select is(pg_temp.toca(pg_temp.cas(9), 'golf'), false, 'qui no és a la cua no en treu res');
select ok(not has_function_privilege('anon', to_regprocedure('public.waitlist_my_turn(uuid)'), 'execute'), 'sense sessió no es pot demanar');
select ok(
  not has_function_privilege('authenticated', to_regprocedure('private.cua(uuid)'), 'execute'),
  'i la llista de qui s''espera no la llegeix cap client');

select * from finish();
rollback;
