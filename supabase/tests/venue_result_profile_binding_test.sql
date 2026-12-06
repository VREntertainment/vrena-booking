begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into auth.users (id, email)
values
  ('96000000-0000-4000-8000-000000000001', 'venue-result-player@example.invalid'),
  ('96000000-0000-4000-8000-000000000002', 'venue-result-unrelated@example.invalid');

insert into public.profiles (id, email, full_name, phone)
values
  (
    '96000000-0000-4000-8000-000000000001',
    'venue-result-player@example.invalid',
    'Venue Result Player',
    '+84960000001'
  ),
  (
    '96000000-0000-4000-8000-000000000002',
    'venue-result-unrelated@example.invalid',
    'Venue Result Unrelated',
    '+84960000002'
  )
on conflict (id) do update
set full_name = excluded.full_name,
    phone = excluded.phone;

insert into public.sessions (
  id, owner_id, name, date, start_time, duration_minutes, max_players,
  game_options, confirmed_game_id, venue_key
)
values (
  '96000000-0000-4000-8000-000000000010',
  '96000000-0000-4000-8000-000000000001',
  'Venue result binding fixture',
  current_date + 120,
  '10:00',
  30,
  4,
  array['laser-tag'],
  'laser-tag',
  'ha-do-centrosa'
);

insert into public.session_participants (id, session_id, profile_id, display_name)
values (
  '96000000-0000-4000-8000-000000000011',
  '96000000-0000-4000-8000-000000000010',
  '96000000-0000-4000-8000-000000000001',
  'Venue Result Player'
);

select throws_ok(
  $sql$
    select public.service_ingest_venue_game_result(
      p_profile_id => '96000000-0000-4000-8000-000000000002',
      p_player_name => 'Venue Result Unrelated',
      p_game_name => 'Laser Tag',
      p_game_slug => 'laser-tag',
      p_score => 999999,
      p_hits => 999,
      p_accuracy_percent => 100,
      p_movement_meters => 999,
      p_external_session_label => null,
      p_captured_at => ((current_date + 120)::text || ' 10:05:00+07')::timestamptz,
      p_source_capture_id => 'unmatched-capture-0001',
      p_source_device => 'Security regression test',
      p_match_status => 'player_only',
      p_venue_key => 'ha-do-centrosa',
      p_matched_session_id => null,
      p_matched_participant_id => null
    )
  $sql$,
  'P0001',
  'Venue result requires one matched session participant.',
  'unmatched names cannot create profile-bound venue results'
);

select throws_ok(
  $sql$
    select public.service_ingest_venue_game_result(
      p_profile_id => '96000000-0000-4000-8000-000000000002',
      p_player_name => 'Venue Result Unrelated',
      p_game_name => 'Laser Tag',
      p_game_slug => 'laser-tag',
      p_score => 999999,
      p_hits => 999,
      p_accuracy_percent => 100,
      p_movement_meters => 999,
      p_external_session_label => null,
      p_captured_at => ((current_date + 120)::text || ' 10:05:00+07')::timestamptz,
      p_source_capture_id => 'mismatched-profile-0001',
      p_source_device => 'Security regression test',
      p_match_status => 'session_matched',
      p_venue_key => 'ha-do-centrosa',
      p_matched_session_id => '96000000-0000-4000-8000-000000000010',
      p_matched_participant_id => '96000000-0000-4000-8000-000000000011'
    )
  $sql$,
  'P0001',
  'Venue result participant is outside the authenticated venue or result context.',
  'a participant cannot authorize a result for another profile'
);

select throws_ok(
  $sql$
    select public.service_ingest_venue_game_result(
      p_profile_id => '96000000-0000-4000-8000-000000000001',
      p_player_name => 'Venue Result Player',
      p_game_name => 'Laser Tag',
      p_game_slug => 'laser-tag',
      p_score => 999999,
      p_hits => 999,
      p_accuracy_percent => 100,
      p_movement_meters => 999,
      p_external_session_label => null,
      p_captured_at => ((current_date + 120)::text || ' 10:05:00+07')::timestamptz,
      p_source_capture_id => 'mismatched-venue-00001',
      p_source_device => 'Security regression test',
      p_match_status => 'session_matched',
      p_venue_key => 'cafe-des-stagiaires',
      p_matched_session_id => '96000000-0000-4000-8000-000000000010',
      p_matched_participant_id => '96000000-0000-4000-8000-000000000011'
    )
  $sql$,
  'P0001',
  'Venue result participant is outside the authenticated venue or result context.',
  'a venue credential cannot reuse a participant from another venue'
);

select throws_ok(
  $sql$
    select public.service_ingest_venue_game_result(
      p_profile_id => '96000000-0000-4000-8000-000000000001',
      p_player_name => 'Venue Result Player',
      p_game_name => 'Mini Block Towers',
      p_game_slug => 'mini-block-towers',
      p_score => 999999,
      p_hits => 999,
      p_accuracy_percent => 100,
      p_movement_meters => 999,
      p_external_session_label => null,
      p_captured_at => ((current_date + 120)::text || ' 10:05:00+07')::timestamptz,
      p_source_capture_id => 'mismatched-game-0001',
      p_source_device => 'Security regression test',
      p_match_status => 'session_matched',
      p_venue_key => 'ha-do-centrosa',
      p_matched_session_id => '96000000-0000-4000-8000-000000000010',
      p_matched_participant_id => '96000000-0000-4000-8000-000000000011'
    )
  $sql$,
  'P0001',
  'Venue result participant is outside the authenticated venue or result context.',
  'a participant match cannot be reused for another game'
);

select lives_ok(
  $sql$
    select public.service_ingest_venue_game_result(
      p_profile_id => '96000000-0000-4000-8000-000000000001',
      p_player_name => 'Venue Result Player',
      p_game_name => 'Laser Tag',
      p_game_slug => 'laser-tag',
      p_score => 4200,
      p_hits => 42,
      p_accuracy_percent => 84,
      p_movement_meters => 120,
      p_external_session_label => null,
      p_captured_at => ((current_date + 120)::text || ' 10:05:00+07')::timestamptz,
      p_source_capture_id => 'matched-capture-000001',
      p_source_device => 'Security regression test',
      p_match_status => 'session_matched',
      p_venue_key => 'ha-do-centrosa',
      p_matched_session_id => '96000000-0000-4000-8000-000000000010',
      p_matched_participant_id => '96000000-0000-4000-8000-000000000011'
    )
  $sql$,
  'a correctly matched venue participant result remains importable'
);

select is(
  (
    select count(*)::integer
    from public.venue_game_results
    where source_capture_id in (
      'unmatched-capture-0001',
      'mismatched-profile-0001',
      'mismatched-venue-00001',
      'mismatched-game-0001',
      'matched-capture-000001'
    )
  ),
  1,
  'only the authorized venue result is stored'
);

select is(
  (
    select score::integer
    from public.session_participants
    where id = '96000000-0000-4000-8000-000000000011'
  ),
  4200,
  'authorized result ingest still updates the matched participant statistics'
);

select * from finish();

rollback;
