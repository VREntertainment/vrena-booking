export type StaffPlayerStats = {
  profileId: string
  displayName: string
  avatarUrl: string | null
  avatarEmoji: string | null
  avatarInitials: string | null
  avatarColor: string | null
  avatarTextColor: string | null
  profileMotto: string | null
  sessionsJoined: number
  gamesJoined: number
  wins: number
  bestPerformerCount: number
  baseTotalScore: number
  totalScore: number
  scoreAdjustment: number
  loyaltyPoints?: number
  totalAccuracy: number
  accuracyCount: number
  totalProjectiles: number
  totalMovementMeters?: number
  averageAccuracy: number | null
  reliabilityScore: number
  bestByGame: Array<{ game: string; score: number; escapeDurationSeconds?: number | null }>
  bestEscapeDurationSeconds: number | null
}

export type ClientStatsRow = {
  profile_id: string
  display_name: string | null
  avatar_url: string | null
  avatar_emoji: string | null
  avatar_initials: string | null
  avatar_color: string | null
  avatar_text_color: string | null
  profile_motto: string | null
  sessions_joined: number | null
  games_joined: number | null
  wins: number | null
  best_performer_count: number | null
  base_total_score: number | null
  total_score: number | null
  score_adjustment: number | null
  total_accuracy: number | null
  accuracy_count: number | null
  total_projectiles: number | null
  total_movement_meters: number | null
  average_accuracy: number | null
  reliability_score: number | null
  best_by_game: unknown
}

const MAX_DISPLAY_NAME_LENGTH = 10

const gameTitles: Record<string, string> = {
  'arc-of-the-covenant': 'The Secret of the Arc',
  'castle-unspunnen': 'Castle Unspunnen',
  'joller-house': 'Joller House',
  'laser-tag': 'Laser Tag',
  'mini-block-towers': 'Mini Block Towers',
  'office-war': 'Office War',
  paintball: 'Paintball',
  'snow-battle': 'Snow Battle',
  'wild-west': 'Wild West',
}

export function finiteStatNumber(value: unknown, fallback = 0) {
  const numericValue = Number(value)
  return Number.isFinite(numericValue) ? numericValue : fallback
}

function compactStatDisplayName(value: string | null | undefined, fallback = 'Player') {
  const cleaned = (value || fallback).trim() || fallback
  return Array.from(cleaned).slice(0, MAX_DISPLAY_NAME_LENGTH).join('')
}

export function clientStatsFromRow(row: ClientStatsRow, fallbackName: string): StaffPlayerStats {
  const bestByGameRows = Array.isArray(row.best_by_game) ? row.best_by_game : []
  const baseTotalScore = finiteStatNumber(row.base_total_score)
  const scoreAdjustment = finiteStatNumber(row.score_adjustment)
  const bestEscapeDurationSeconds = bestByGameRows.reduce<number | null>((best, item) => {
    if (!item || typeof item !== 'object') return best
    const duration = finiteStatNumber('escapeDurationSeconds' in item ? item.escapeDurationSeconds : null, Number.NaN)
    if (!Number.isFinite(duration) || duration <= 0) return best
    return best === null || duration < best ? duration : best
  }, null)

  return {
    profileId: row.profile_id,
    displayName: compactStatDisplayName(row.display_name, fallbackName),
    avatarUrl: row.avatar_url || null,
    avatarEmoji: row.avatar_emoji || null,
    avatarInitials: row.avatar_initials || null,
    avatarColor: row.avatar_color || null,
    avatarTextColor: row.avatar_text_color || null,
    profileMotto: row.profile_motto || null,
    sessionsJoined: finiteStatNumber(row.sessions_joined),
    gamesJoined: finiteStatNumber(row.games_joined),
    wins: finiteStatNumber(row.wins),
    bestPerformerCount: finiteStatNumber(row.best_performer_count),
    baseTotalScore,
    totalScore: finiteStatNumber(row.total_score, baseTotalScore + scoreAdjustment),
    scoreAdjustment,
    totalAccuracy: finiteStatNumber(row.total_accuracy),
    accuracyCount: finiteStatNumber(row.accuracy_count),
    totalProjectiles: finiteStatNumber(row.total_projectiles),
    totalMovementMeters: finiteStatNumber(row.total_movement_meters),
    averageAccuracy: row.average_accuracy === null || row.average_accuracy === undefined ? null : finiteStatNumber(row.average_accuracy),
    reliabilityScore: finiteStatNumber(row.reliability_score),
    bestEscapeDurationSeconds,
    bestByGame: bestByGameRows.flatMap((item) => {
      if (!item || typeof item !== 'object') return []
      const gameValue = 'game' in item ? String(item.game || '') : ''
      const score = finiteStatNumber('score' in item ? item.score : null, Number.NaN)
      const escapeDurationSeconds = finiteStatNumber('escapeDurationSeconds' in item ? item.escapeDurationSeconds : null, Number.NaN)
      if (!gameValue || !Number.isFinite(score)) return []
      return [{
        game: gameTitles[gameValue] || gameValue,
        score,
        escapeDurationSeconds: Number.isFinite(escapeDurationSeconds) ? escapeDurationSeconds : null,
      }]
    }),
  }
}
