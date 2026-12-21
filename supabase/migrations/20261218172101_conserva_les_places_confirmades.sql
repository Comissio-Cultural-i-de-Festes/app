-- Keep retries idempotent for a member who already holds a confirmed place.
-- A yes still becomes a request or joins the waitlist when it would change the
-- member's answer. The function retains its original signature and grants.

create or replace function public.set_attendance(p_event_id uuid, p_estado text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_estado  text := p_estado;
  v_full    boolean;
  v_confirm boolean;
begin
  if p_estado not in ('si', 'potser', 'no') then
    raise exception 'resposta invalida' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('attendance:' || p_event_id::text));

  v_full    := not private.event_has_room(p_event_id);
  v_confirm := private.event_needs_confirming(p_event_id);

  -- A retry must not compete for its own seat or undo a junta approval.
  -- This branch writes nothing, so check the same account and event eligibility
  -- as the INSERT policy before returning a confirmed answer.
  if p_estado = 'si'
      and private.is_active_member()
      and private.event_is_published(p_event_id)
      and (not private.event_is_junta_only(p_event_id) or private.is_admin())
      and exists (
        select 1
        from public.attendances a
        where a.user_id = (select auth.uid())
          and a.event_id = p_event_id
          and a.estado = 'si'
      ) then
    return jsonb_build_object(
      'estado', 'si',
      'ple', v_full,
      'cal_confirmacio', v_confirm,
      'posicio', null
    );
  end if;

  -- Order matters. On an event that needs deciding a yes is a request whether
  -- or not there is room: the waiting list answers "somebody else has the last
  -- place", and that is not the question here.
  if p_estado = 'si' and v_confirm then
    v_estado := 'sollicitat';
  elsif p_estado = 'si' and v_full then
    v_estado := 'espera';
  end if;

  insert into public.attendances (user_id, event_id, estado)
  values ((select auth.uid()), p_event_id, v_estado)
  on conflict (user_id, event_id) do update
    set estado = excluded.estado;

  return jsonb_build_object(
    'estado', v_estado,
    'ple', v_full,
    'cal_confirmacio', v_confirm,
    'posicio', case when v_estado = 'espera'
                    then public.waitlist_position(p_event_id) end
  );
end $$;

comment on function public.set_attendance(uuid, text) is
  'Records the caller''s answer under a per-event lock. A retry preserves an '
  'eligible caller''s confirmed place. RLS governs any change to an answer.';
