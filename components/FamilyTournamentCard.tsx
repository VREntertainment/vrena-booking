'use client'

import { ArrowUpRight, Trophy } from 'lucide-react'
import {
  familyTournamentCopy,
  familyTournamentDate,
  familyTournamentFormUrl,
} from '../lib/familyTournament'
import type { LanguageCode } from '../lib/i18n/languages'

export default function FamilyTournamentCard({ language }: { language: LanguageCode }) {
  const copy = familyTournamentCopy[language]
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(familyTournamentDate)

  return (
    <div className="booking-venue-option-shell family-tournament-venue">
      <a className="booking-venue-option family-tournament-card" href={familyTournamentFormUrl} target="_blank" rel="noopener noreferrer">
        <span className="family-tournament-icon"><Trophy size={24} aria-hidden="true" /></span>
        <span className="booking-venue-copy">
          <strong>{copy.title}</strong>
          <small>VRena Thảo Điền · {date}</small>
          <span className="family-tournament-cta">{copy.register} <ArrowUpRight size={15} aria-hidden="true" /></span>
        </span>
      </a>
    </div>
  )
}
