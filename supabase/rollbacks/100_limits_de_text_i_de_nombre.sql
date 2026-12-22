-- Rollback de la migració 100. No és a `migrations/` a posta: un fitxer aquí
-- dins el desfaria el mateix `db push` que acaba d'aplicar-lo.
--
-- Treu els límits. Les subscripcions velles que `save_push_subscription` hagi
-- esborrat no tornen, i cada navegador en desa una de nova sol.

alter table public.profiles
  drop constraint if exists profiles_nombre_llargada,
  drop constraint if exists profiles_grau_llargada;
alter table public.profile_contact
  drop constraint if exists profile_contact_telefon_llargada;
alter table public.proposals
  drop constraint if exists proposals_titol_llargada,
  drop constraint if exists proposals_descripcio_llargada;
alter table public.rides
  drop constraint if exists rides_origen_llargada,
  drop constraint if exists rides_notes_llargada;

create or replace function private.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_foto text;
begin
  -- La foto que arriba del proveïdor, i NULL si no la sabem servir. El patró
  -- és el mateix que el `profiles_avatar_url_check` de la 59; escrit dues
  -- vegades a posta, perquè si algun dia se n'afegeix un amfitrió cal tocar
  -- els dos llocs i és millor que peti una prova que no pas que una alta
  -- torni a fallar en silenci. La prova 430 ho vigila.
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
    -- Google sends full_name and name. Falling all the way through to the
    -- local part of the address, and then to a constant, because nombre is
    -- NOT NULL and a violation here surfaces as Supabase's opaque "Database
    -- error saving new user" and blocks signup outright.
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'nombre'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Membre'
    ),
    v_foto,
    'pendent', -- HARDCODED. Never from metadata.
    'member'   -- HARDCODED. Never from metadata.
  )
  on conflict (id) do nothing;

  insert into public.profile_secret (id) values (new.id) on conflict (id) do nothing;

  insert into public.profile_contact (id, correu)
  values (new.id, new.email)
  on conflict (id) do nothing;

  return new;
end $$;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_actor uuid := (select auth.uid());
begin
  -- L'actor és sempre `auth.uid()` i mai un paràmetre: si el navegador pogués
  -- dir de qui és la subscripció, podria apuntar la seva al compte d'algú
  -- altre i llegir-ne els avisos.
  if v_actor is null or not (select private.is_active_member()) then
    raise exception 'nomes socis' using errcode = '42501';
  end if;

  -- Una subscripció que no és una adreça no serveix per res i només fa créixer
  -- la taula. `https` perquè cap servei de push en fa servir cap altre.
  --
  -- Sense comptador de repeticions al patró: Postgres els limita a 255 i un
  -- `{1,1000}` aixeca `2201B invalid repetition count`. Aquí hi havia
  -- exactament aquest error i el va trobar la prova que crida la funció, no cap
  -- de les que miraven els permisos.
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

  -- Per `endpoint` i no per persona: el mateix compte al mòbil i al portàtil
  -- són dos navegadors i tots dos han de rebre l'avís.
  --
  -- I `on conflict` amb `user_id` a l'update a posta: un endpoint pot canviar
  -- de mà. Si algú es desconnecta i al mateix navegador hi entra una altra
  -- persona, el servei de push dóna el mateix endpoint, i la fila ha de passar
  -- a ser de qui hi és ara. Sense això, els avisos anirien a qui ja no hi és.
  insert into public.push_subscription (endpoint, user_id, p256dh, auth)
  values (p_endpoint, v_actor, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = v_actor,
        p256dh  = excluded.p256dh,
        auth    = excluded.auth;
end $$;

drop policy if exists prop_insert_self on public.proposals;
create policy prop_insert_self on public.proposals
  for insert to authenticated
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND ( SELECT private.is_active_member() AS is_active_member)));

drop policy if exists "avatars are written by whose face it is" on storage.objects;
create policy "avatars are written by whose face it is" on storage.objects
  for insert to authenticated
  with check (((bucket_id = 'avatars'::text) AND (private.avatar_owner(name) = ( SELECT auth.uid() AS uid)) AND ( SELECT private.is_active_member() AS is_active_member)));

drop policy if exists "entry photos are written by whose face it is" on storage.objects;
create policy "entry photos are written by whose face it is" on storage.objects
  for insert to authenticated
  with check (((bucket_id = 'door-photos'::text) AND ((storage.foldername(name))[1] = 'entrada'::text) AND (private.door_photo_owner(name) = ( SELECT auth.uid() AS uid)) AND ( SELECT private.is_active_member() AS is_active_member)));

drop policy if exists "exit photos are written by whose face it is" on storage.objects;
create policy "exit photos are written by whose face it is" on storage.objects
  for insert to authenticated
  with check (((bucket_id = 'door-photos'::text) AND ((storage.foldername(name))[1] = 'sortida'::text) AND (private.door_photo_owner(name) = ( SELECT auth.uid() AS uid)) AND ( SELECT private.is_active_member() AS is_active_member)));

drop policy if exists "gimcana photos are written by whoever plays" on storage.objects;
create policy "gimcana photos are written by whoever plays" on storage.objects
  for insert to authenticated
  with check (((bucket_id = 'gimcana-photos'::text) AND ((storage.foldername(name))[2] = (( SELECT auth.uid() AS uid))::text) AND ( SELECT private.is_active_member() AS is_active_member)));

drop function if exists private.idees_d_avui();
drop function if exists private.pujades_d_avui(text);
