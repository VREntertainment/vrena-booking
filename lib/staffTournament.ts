import type { LanguageCode } from './i18n/languages.ts'
import { familyTournamentCopy, familyTournamentDay, familyTournamentEnd, familyTournamentStart, familyTournamentVenue } from './familyTournament.ts'
import { spatialOpsTournamentCopy, spatialOpsTournamentDay, spatialOpsTournamentEnd, spatialOpsTournamentStart } from './spatialOpsTournament.ts'

const events = [
  { venue: familyTournamentVenue, day: familyTournamentDay, start: familyTournamentStart, end: familyTournamentEnd, copy: familyTournamentCopy },
  { venue: 'cafe-des-stagiaires', day: spatialOpsTournamentDay, start: spatialOpsTournamentStart, end: spatialOpsTournamentEnd, copy: spatialOpsTournamentCopy },
]

function minutes(time: string) {
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

export function staffTournament(venue: string, date: string, language: LanguageCode) {
  const event = events.find(item => item.venue === venue && item.day === date)
  if (!event) return null
  const start = minutes(event.start)
  const end = minutes(event.end)
  const title = event.copy[language].title
  const hours = event.start + '–' + event.end
  const reason = language === 'vi' ? 'Khu chơi dành cho giải đấu' : 'Arena reserved for tournament'
  return {
    start, end, title, hours, reason,
    label: reason + ' · ' + title + ' · ' + hours,
    overlaps: (time: string, duration: number) => minutes(time) < end && minutes(time) + duration > start,
  }
}
