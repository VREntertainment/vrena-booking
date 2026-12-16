-- Preserve result and review rows while scoping repeat uploads to their venue.
alter table public.venue_game_results
  drop constraint venue_game_results_source_capture_id_player_name_key,
  add constraint venue_game_results_venue_capture_player_key
    unique (venue_key, source_capture_id, player_name);

alter table public.venue_result_reviews
  drop constraint venue_result_reviews_source_capture_id_key,
  add constraint venue_result_reviews_venue_capture_key
    unique (venue_key, source_capture_id);
