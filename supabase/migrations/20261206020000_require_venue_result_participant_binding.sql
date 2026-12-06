begin;

-- Historical unmatched rows remain available for operator reconciliation, but
-- every new or changed customer-bound result must carry an authorized match.
alter table public.venue_game_results
  drop constraint if exists venue_game_results_authorized_binding_check;
alter table public.venue_game_results
  add constraint venue_game_results_authorized_binding_check
  check (
    match_status = 'session_matched'
    and matched_session_id is not null
    and matched_participant_id is not null
  ) not valid;
alter table public.venue_game_results
  alter column match_status set default 'session_matched';

create or replace function public.enforce_venue_game_result_participant_binding()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.match_status <> 'session_matched'
    or new.matched_session_id is null
    or new.matched_participant_id is null
  then
    raise exception 'Venue result requires one matched session participant.';
  end if;

  perform 1
  from public.session_participants participant
  join public.sessions game_session
    on game_session.id = participant.session_id
  where participant.id = new.matched_participant_id
    and participant.session_id = new.matched_session_id
    and participant.profile_id = new.profile_id
    and participant.deleted_at is null
    and game_session.venue_key = new.venue_key
    and game_session.deleted_at is null
    and game_session.status <> 'cancelled'
    and new.captured_at >= (
      (game_session.date + game_session.start_time)
      at time zone 'Asia/Ho_Chi_Minh'
    )
    and new.captured_at < (
      (game_session.date + game_session.start_time)
      at time zone 'Asia/Ho_Chi_Minh'
    ) + pg_catalog.make_interval(mins => game_session.duration_minutes)
    and (
      game_session.confirmed_game_id = new.game_slug
      or new.game_slug = any(coalesce(game_session.game_options, '{}'::text[]))
    );

  if not found then
    raise exception 'Venue result participant is outside the authenticated venue or result context.';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_venue_game_result_participant_binding()
from public, anon, authenticated;
grant execute on function public.enforce_venue_game_result_participant_binding()
to service_role;

drop trigger if exists venue_game_results_enforce_participant_binding
on public.venue_game_results;
create trigger venue_game_results_enforce_participant_binding
before insert or update on public.venue_game_results
for each row execute function public.enforce_venue_game_result_participant_binding();

comment on function public.enforce_venue_game_result_participant_binding() is
  'Requires every new venue result to match its profile, participant, live session, venue, game, and capture time.';
comment on table public.venue_game_results is
  'Auditable VR result-screen imports. New customer-bound results require an eligible venue session participant.';

notify pgrst, 'reload schema';

commit;
