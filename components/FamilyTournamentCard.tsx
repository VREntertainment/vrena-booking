'use client'

import { ArrowUpRight, Trophy, X } from 'lucide-react'
import { useRef, useState, useSyncExternalStore } from 'react'
import { subscribeCentreMallBooking as subscribeEventAvailability } from '../lib/centreMallEvent'
import {
  familyTournamentCopy,
  familyTournamentDate,
  familyTournamentEndsAt,
  familyTournamentFormEmbedUrl,
  familyTournamentFormUrl,
} from '../lib/familyTournament'
import type { LanguageCode } from '../lib/i18n/languages'

const isRegistrationVisible = () => Date.now() < familyTournamentEndsAt
const serverSnapshot = () => false

export default function FamilyTournamentCard({ language }: { language: LanguageCode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [formOpen, setFormOpen] = useState(false)
  const showCard = useSyncExternalStore(subscribeEventAvailability, isRegistrationVisible, serverSnapshot)
  if (!showCard) return null

  const copy = familyTournamentCopy[language]
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(familyTournamentDate)

  function openForm() {
    dialog.current?.showModal()
    setFormOpen(true)
  }

  return (
    <div className="booking-venue-option-shell family-tournament-venue">
      <button className="booking-venue-option family-tournament-card" type="button" aria-haspopup="dialog" onClick={openForm}>
        <span className="family-tournament-icon"><Trophy size={24} aria-hidden="true" /></span>
        <span className="booking-venue-copy">
          <strong>{copy.title}</strong>
          <small>VRena Thảo Điền · {date}</small>
          <span className="family-tournament-cta">{copy.register} <ArrowUpRight size={15} aria-hidden="true" /></span>
        </span>
      </button>
      <dialog className="family-tournament-dialog" ref={dialog} aria-labelledby="family-tournament-dialog-title" onClose={() => setFormOpen(false)}>
        <div className="family-tournament-dialog-heading">
          <h2 id="family-tournament-dialog-title">{copy.title}</h2>
          <button type="button" aria-label={copy.close} onClick={() => dialog.current?.close()}><X size={22} aria-hidden="true" /></button>
        </div>
        <a className="family-tournament-form-link" href={familyTournamentFormUrl} rel="noopener noreferrer" target="_blank">
          {copy.openForm} <ArrowUpRight size={15} aria-hidden="true" />
        </a>
        {formOpen && <iframe title={copy.register} src={familyTournamentFormEmbedUrl} referrerPolicy="strict-origin-when-cross-origin" />}
      </dialog>
    </div>
  )
}
