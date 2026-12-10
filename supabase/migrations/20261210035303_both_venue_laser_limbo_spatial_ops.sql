begin;
create or replace function private.booking_game_available_at_venue(p_slug text,p_venue text)
returns boolean language sql immutable set search_path='' as $$
 select p_venue='ha-do-centrosa' or (p_venue='cafe-des-stagiaires' and p_slug=any(array[
 'revolta','city-z','station-zarya','birthday-party','portal-zombie','arcade-2-0','party-games','portal-mafia','orc-kings-arena','vr-arena-strike','laser-limbo','spatial-ops']));
$$;
revoke all on function private.booking_game_available_at_venue(text,text) from public,anon,authenticated;
commit;
