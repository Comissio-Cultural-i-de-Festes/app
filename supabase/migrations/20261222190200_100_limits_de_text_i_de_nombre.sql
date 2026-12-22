-- Límits de llargada i de nombre.
--
-- Cap és més curt que el que deixa escriure el client. Abans d'aplicar-la,
-- `comprova_abans.sql` diu si alguna fila vella no hi cap: si n'hi ha cap,
-- `validate` falla i la migració sencera es desfà.

-- Els noms arriben de Google en donar-se d'alta: un de massa llarg s'ha de
-- retallar, perquè un `check` que falla aquí impediria l'alta.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_foto text;
begin
  -- El mateix patró que `profiles_avatar_url_check`. Una foto que no sabem
  -- servir es deixa a null.
  v_foto := coalesce(
    nullif(new.raw_user_meta_data ->> 'avatar_url', ''),
    nullif(new.raw_user_meta_data ->> 'picture', '')
  );
  if v_foto is not null and v_foto !~ '^https://lh[0-9]+\.googleusercontent\.com/' then
    v_foto := null;
  end if;

  insert into public.profiles (id, nombre, avatar_url, estat, role)
  values (
    new.id,
    left(coalesce(
      private.nota_neta(new.raw_user_meta_data ->> 'full_name'),
      private.nota_neta(new.raw_user_meta_data ->> 'name'),
      private.nota_neta(new.raw_user_meta_data ->> 'nombre'),
      private.nota_neta(split_part(coalesce(new.email, ''), '@', 1)),
      'Membre'
    ), 120),
    v_foto,
    -- Mai de les metadades, que les escriu qui es dona d'alta.
    'pendent',
    'member'
  )
  on conflict (id) do nothing;

  insert into public.profile_secret (id) values (new.id) on conflict (id) do nothing;

  insert into public.profile_contact (id, correu)
  values (new.id, new.email)
  on conflict (id) do nothing;

  return new;
end $$;

alter table public.profiles
  drop constraint if exists profiles_nombre_llargada,
  drop constraint if exists profiles_grau_llargada,
  add constraint profiles_nombre_llargada
    check (length(nombre) <= 120 and nombre ~ '[^[:space:]]') not valid,
  add constraint profiles_grau_llargada
    check (length(grau) <= 200) not valid;

alter table public.profile_contact
  drop constraint if exists profile_contact_telefon_llargada,
  add constraint profile_contact_telefon_llargada
    check (length(telefon) <= 60) not valid;

alter table public.proposals
  drop constraint if exists proposals_titol_llargada,
  drop constraint if exists proposals_descripcio_llargada,
  add constraint proposals_titol_llargada
    check (length(titol) <= 200 and titol ~ '[^[:space:]]') not valid,
  add constraint proposals_descripcio_llargada
    check (length(descripcio) <= 4000) not valid;

alter table public.rides
  drop constraint if exists rides_origen_llargada,
  drop constraint if exists rides_notes_llargada,
  add constraint rides_origen_llargada
    check (length(origen) <= 200) not valid,
  add constraint rides_notes_llargada
    check (length(notes) <= 1000) not valid;

alter table public.profiles validate constraint profiles_nombre_llargada;
alter table public.profiles validate constraint profiles_grau_llargada;
alter table public.profile_contact validate constraint profile_contact_telefon_llargada;
alter table public.proposals validate constraint proposals_titol_llargada;
alter table public.proposals validate constraint proposals_descripcio_llargada;
alter table public.rides validate constraint rides_origen_llargada;
alter table public.rides validate constraint rides_notes_llargada;

-- ── idees ───────────────────────────────────────────────────────────────────
create or replace function private.idees_d_avui()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.proposals p
   where p.user_id = (select auth.uid())
     and p.created_at > now() - interval '1 day'
$$;

revoke all on function private.idees_d_avui() from public, anon;
grant execute on function private.idees_d_avui() to authenticated;

drop policy if exists prop_insert_self on public.proposals;
create policy prop_insert_self on public.proposals
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.is_active_member())
    and private.idees_d_avui() < 30
  );

-- ── subscripcions de push ───────────────────────────────────────────────────
-- Se'n queden les deu més noves de cada persona, en comptes de refusar-ne cap:
-- els navegadors canvien d'adreça sense avisar i les velles no les treu ningú.
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  -- Sempre `auth.uid()`: un paràmetre deixaria apuntar el navegador propi al
  -- compte d'un altre.
  if v_actor is null or not (select private.is_active_member()) then
    raise exception 'nomes socis' using errcode = '42501';
  end if;

  if p_endpoint is null
     or p_endpoint not like 'https://_%'
     or length(p_endpoint) > 1000
     or p_endpoint ~ '[[:space:]]' then
    raise exception 'endpoint no valid' using errcode = '22023';
  end if;

  if p_p256dh is null or btrim(p_p256dh) = ''
     or p_auth is null or btrim(p_auth) = '' then
    raise exception 'calen les dues claus' using errcode = '22023';
  end if;
  if length(p_p256dh) > 500 or length(p_auth) > 500 then
    raise exception 'clau massa llarga' using errcode = '22023';
  end if;

  -- L'endpoint és del navegador, i pot canviar de mans quan hi entra algú altre.
  insert into public.push_subscription (endpoint, user_id, p256dh, auth)
  values (p_endpoint, v_actor, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id    = v_actor,
        p256dh     = excluded.p256dh,
        auth       = excluded.auth,
        created_at = now();

  delete from public.push_subscription s
   where s.user_id = v_actor
     and s.endpoint <> p_endpoint
     and s.endpoint not in (
       select n.endpoint from public.push_subscription n
        where n.user_id = v_actor and n.endpoint <> p_endpoint
        order by n.created_at desc
        limit 9
     );
end $$;

-- ── pujades ─────────────────────────────────────────────────────────────────
-- Quantes n'ha pujat avui qui crida, a la seva carpeta d'aquell cubell.
create or replace function private.pujades_d_avui(p_bucket text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from storage.objects o
   where o.bucket_id = p_bucket
     and o.created_at > now() - interval '1 day'
     and (select auth.uid())::text = any (storage.foldername(o.name))
$$;

revoke all on function private.pujades_d_avui(text) from public, anon;
grant execute on function private.pujades_d_avui(text) to authenticated;

drop policy if exists "avatars are written by whose face it is" on storage.objects;
create policy "avatars are written by whose face it is" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and private.avatar_owner(name) = (select auth.uid())
    and (select private.is_active_member())
    and (select private.pujades_d_avui('avatars')) < 50
  );

drop policy if exists "entry photos are written by whose face it is" on storage.objects;
create policy "entry photos are written by whose face it is" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'door-photos'
    and (storage.foldername(name))[1] = 'entrada'
    and private.door_photo_owner(name) = (select auth.uid())
    and (select private.is_active_member())
    and (select private.pujades_d_avui('door-photos')) < 100
  );

drop policy if exists "exit photos are written by whose face it is" on storage.objects;
create policy "exit photos are written by whose face it is" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'door-photos'
    and (storage.foldername(name))[1] = 'sortida'
    and private.door_photo_owner(name) = (select auth.uid())
    and (select private.is_active_member())
    and (select private.pujades_d_avui('door-photos')) < 100
  );

-- Només la forma del camí i no si la prova és oberta: una foto que esperava a
-- la cua ha d'arribar a `submit_prova`, que és qui diu «tancada» i la treu.
drop policy if exists "gimcana photos are written by whoever plays" on storage.objects;
create policy "gimcana photos are written by whoever plays" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'gimcana-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+/[^/]+$'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and (select private.is_active_member())
    and (select private.pujades_d_avui('gimcana-photos')) < 300
  );
