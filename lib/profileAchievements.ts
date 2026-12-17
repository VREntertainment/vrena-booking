import type { GameId } from "./bookingStaticData"

export type StaffAchievementAward = {
  id: string
  profile_id: string
  achievement_id: string
  achievement_kind: string
  title: string
  description: string | null
  note: string | null
  awarded_at: string
}

type AchievementSessionParticipant = {
  accuracy_percent?: number | string | null
  checked_in?: boolean | null
  escape_duration_seconds?: number | string | null
  placement?: number | string | null
  profile_id?: string | null
  score?: number | string | null
}

export type AchievementSession = {
  booking_type?: string | null
  confirmed_game_id?: GameId | string | null
  date?: string | null
  game_options?: Array<GameId | string> | null
  id?: string | null
  name?: string | null
  owner_id?: string | null
  session_participants?: AchievementSessionParticipant[] | null
  start_time?: string | null
  status?: string | null
  ticket_type?: string | null
}

export type AchievementVenueResult = {
  accuracy_percent?: number | string | null
  captured_at: string
  game_slug?: string | null
  id: string
  matched_participant_id?: string | null
  score?: number | string | null
}
