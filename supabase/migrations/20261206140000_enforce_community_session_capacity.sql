begin;

-- Keep existing RLS and RPC authorization in place. All successful roster
-- writes (including private-code joins and promotion) share this backstop.
create function private.enforce_community_session_capacity()
returns trigger
language plpgsql
volatile
security definer
set search_path = pg_catalog
as $$
declare
  v_session_id uuid;
  v_max_players integer;
begin
  if tg_table_name = 'sessions' then
    if new.booking_type <> 'community' or
      (new.booking_type = old.booking_type and new.max_players = old.max_players) then
      return new;
    end if;
    -- The UPDATE already holds the session lock.
    v_session_id := new.id;
    v_max_players := new.max_players;
  else
    if new.deleted_at is not null then
      return new;
    end if;
    if tg_op = 'UPDATE' then
      if old.deleted_at is null and old.session_id = new.session_id then
        return new;
      end if;
    end if;

    -- Browser/database API joins use READ COMMITTED. Serialize admissions on
    -- the parent before taking a fresh roster snapshot in the next statement.
    -- NO KEY UPDATE is compatible with the participant foreign-key lock.
    select s.id, s.max_players into v_session_id, v_max_players
    from public.sessions s
    where s.id = new.session_id and s.booking_type = 'community'
    for no key update;
    if not found then
      return new;
    end if;
  end if;

  if (select count(*) from public.session_participants p
      where p.session_id = v_session_id and p.deleted_at is null) > v_max_players then
    raise exception using errcode = '23514', message = 'Session is full.',
      constraint = 'community_session_capacity';
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_community_session_capacity()
from public, anon, authenticated, service_role;

-- AFTER timing preserves the existing RLS checks before the capacity decision
-- and makes the statement's own active rows visible to the count.
create trigger session_participants_enforce_community_capacity
after insert or update of session_id, deleted_at on public.session_participants
for each row execute function private.enforce_community_session_capacity();

create trigger sessions_enforce_community_capacity
after update of max_players, booking_type on public.sessions
for each row execute function private.enforce_community_session_capacity();

commit;
