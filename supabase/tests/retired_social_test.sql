begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select no_plan();

select is_empty($q$
  select proname from pg_proc where pronamespace in ('public'::regnamespace,'private'::regnamespace)
    and (proname ~ '(get_leaderboard_players|club_|_club|^clubs_|session_invite|session_waitlist)'
      or proname in ('public_profile_search','join_private_session_with_code','create_friend_challenge',
                     'session_detail','sessions_list_page'))
$q$, 'No club, ranking, profile search or invitation procedures remain');
select ok(to_regclass('public.clubs') is null, 'Clubs and their access codes are deleted');
select ok(not exists(select from storage.buckets where id='club-banners' and public),
  'Old club banners are no longer public');
select ok(not has_schema_privilege(role_name,'retired_social_history','usage'),
  role_name || ' cannot access retired interactions')
from unnest(array['anon','authenticated','service_role']) role_name;
select ok(to_regclass('public.' || name) is null and to_regclass('retired_social_history.' || name) is not null,
  name || ' kept only as private history')
from unnest(array['club_members','club_messages','session_messages','session_invites','session_waitlist',
                  'user_follows','message_translations','profile_achievement_unlock_views']) name;
select ok(not has_function_privilege('anon','public.staff_get_client_play_stats(uuid,text,boolean)','execute'),
  'Anonymous users have no access to staff calculations');
select * from finish();
rollback;
