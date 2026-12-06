type VenueSessionGame = {
  confirmed_game_id: string | null
  game_options: string[] | null
}

export function venueSessionMatchesGame(session: VenueSessionGame, gameSlug: string) {
  return session.confirmed_game_id === gameSlug || (session.game_options ?? []).includes(gameSlug)
}

export function venueCandidatesForGame<T extends { sessions: VenueSessionGame | null }>(candidates: T[], gameSlug: string) {
  return candidates.filter((candidate) => candidate.sessions && venueSessionMatchesGame(candidate.sessions, gameSlug))
}

export type VenueCandidateResolution<T> =
  | { participant: T; status: 'session_matched' }
  | { status: 'session_ambiguous' | 'session_not_found' }

export function resolveVenueCandidate<T>(candidates: T[]): VenueCandidateResolution<T> {
  if (candidates.length === 0) return { status: 'session_not_found' }
  if (candidates.length > 1) return { status: 'session_ambiguous' }
  return { participant: candidates[0], status: 'session_matched' }
}
