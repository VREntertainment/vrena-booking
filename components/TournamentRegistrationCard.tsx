import { ArrowUpRight, Trophy } from 'lucide-react'
import type { LanguageCode } from '../lib/i18n/languages'

type TournamentRegistrationCardProps = {
  title: string
  register: string
  date: Date
  language: LanguageCode
  href: string
  showTime?: boolean
  end?: Date
  variant: 'family' | 'spatial-ops'
}

export default function TournamentRegistrationCard({ title, register, date, language, href, showTime, end, variant }: TournamentRegistrationCardProps) {
  const dateLabel = new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    ...(showTime ? { timeStyle: 'short' } : {}),
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date)

  const endLabel = end ? new Intl.DateTimeFormat(language, {
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(end) : ''

  return (
    <div className="booking-venue-option-shell family-tournament-venue">
      <a className={`booking-venue-option family-tournament-card tournament-${variant}`} href={href} target="_blank" rel="noopener noreferrer">
        <span className="family-tournament-icon"><Trophy size={24} aria-hidden="true" /></span>
        <span className="booking-venue-copy">
          <strong>{title}</strong>
          <small>VRena Thảo Điền · {dateLabel}{endLabel && `–${endLabel}`}</small>
          <span className="family-tournament-cta">{register} <ArrowUpRight size={15} aria-hidden="true" /></span>
        </span>
      </a>
    </div>
  )
}
