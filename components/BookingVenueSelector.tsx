'use client'

import Link from 'next/link'
import TournamentRegistrationCard from './TournamentRegistrationCard'
import { bookingCategoryCopy } from '../lib/bookingMetadata'
import { type ReactNode, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { centreMallName, centreMallPath, centreMallVenue, subscribeCentreMallBooking, type TicketVenue } from '../lib/centreMallEvent'
import type { LanguageCode } from '../lib/i18n/languages'
import { ArrowRight, ArrowUpRight, MapPin, X } from 'lucide-react'
import type { TranslationMap } from '../lib/i18n/loadTranslation'
import { familyTournamentCopy, familyTournamentDate, familyTournamentEndsAt, familyTournamentFormUrl } from '../lib/familyTournament'
import { spatialOpsTournamentCopy, spatialOpsTournamentDate, spatialOpsTournamentEndsAt, spatialOpsTournamentFormUrl } from '../lib/spatialOpsTournament'

export type BookingVenueId = 'ha-do-centrosa' | 'cafe-des-stagiaires'

type BookingVenueSelectorProps = {
  centreMallStaffLink?: boolean
  gameGuideTrigger?: ReactNode
  language: LanguageCode
  allowedVenueKeys?: string[]
  onChange: (venue: TicketVenue) => void
  showCentreMall: boolean
  text: TranslationMap
  value: TicketVenue
}

const venueMaps: Record<TicketVenue, { directionsUrl: string }> = {
  [centreMallVenue]: { directionsUrl: 'https://www.google.com/maps/search/?api=1&query=Centre+Mall+Vo+Van+Kiet+1466' },
  'ha-do-centrosa': {
    directionsUrl: 'https://www.google.com/maps/search/?api=1&query=10.77476%2C106.67843',
  },
  'cafe-des-stagiaires': {
    directionsUrl: 'https://www.google.com/maps/search/?api=1&query=10.80107%2C106.72906',
  },
}

function VenueMapPreview({ name, venue }: {
  name: string
  venue: TicketVenue
}) {
  const { directionsUrl } = venueMaps[venue]

  return (
    <a
      aria-label={`${name} · Google Maps`}
      className="booking-venue-map"
      href={directionsUrl}
      rel="noopener noreferrer"
      target="_blank"
      title={`${name} · Google Maps`}
    >
      <MapPin size={28} aria-hidden="true" />
      <ArrowUpRight className="booking-venue-map-external" size={13} aria-hidden="true" />
    </a>
  )
}

function VenueHoursPill({ label }: { label: string }) {
  const [opening, ...details] = label.split(' · ')
  return (
    <span className="booking-venue-status open">
      <span>{opening}</span>
      {details.map((detail) => <span className="booking-venue-hours-time" key={detail}>· {detail}</span>)}
    </span>
  )
}

const permanentVenues = [
  { venue: 'ha-do-centrosa', name: 'bookingVenueHaDoName', hours: 'bookingVenueHaDoHours', address: 'bookingVenueHaDoAddress' },
  { venue: 'cafe-des-stagiaires', name: 'bookingVenueCafeName', hours: 'bookingVenueCafeHours', address: 'bookingVenueCafeAddress' },
] as const

const isTournamentVisible = () => Date.now() < familyTournamentEndsAt
const isSpatialOpsTournamentVisible = () => Date.now() < spatialOpsTournamentEndsAt
const serverTournamentVisibility = () => false

export default function BookingVenueSelector({ centreMallStaffLink: isStaffCalendar, allowedVenueKeys, gameGuideTrigger, language, onChange, showCentreMall, text, value }: BookingVenueSelectorProps) {
  const carouselRef = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLDialogElement>(null)
  const pickerId = useId()
  const [pickerOpen, setPickerOpen] = useState(false)
  const tournamentVisible = useSyncExternalStore(subscribeCentreMallBooking, isTournamentVisible, serverTournamentVisibility)
  const spatialOpsVisible = useSyncExternalStore(subscribeCentreMallBooking, isSpatialOpsTournamentVisible, serverTournamentVisibility)
  const showTournament = !isStaffCalendar && tournamentVisible
  const showSpatialOps = !isStaffCalendar && spatialOpsVisible
  const moreCount = permanentVenues.length + Number(showCentreMall) + Number(showTournament) + Number(showSpatialOps) - 1

  useEffect(() => {
    if (!isStaffCalendar) return
    const carousel = carouselRef.current
    const selected = carousel?.querySelector<HTMLElement>('[aria-checked="true"]')?.parentElement
    if (!carousel || !selected) return
    const revealSelection = () => carousel.scrollTo({ left: selected.offsetLeft - carousel.offsetLeft, behavior: 'instant' })
    revealSelection()
    const observer = new ResizeObserver(revealSelection)
    observer.observe(carousel)
    return () => observer.disconnect()
  }, [isStaffCalendar, value])

  function openPicker() {
    picker.current?.showModal()
    setPickerOpen(true)
  }

  function renderOptions(insidePicker = false) {
    function selectVenue(venue: TicketVenue) {
      onChange(venue)
      if (insidePicker) picker.current?.close()
    }

    return <>
      {permanentVenues.map(({ venue, name, hours, address }) => (
        <div className="booking-venue-option-shell" key={venue}>
          <button
            disabled={allowedVenueKeys !== undefined && !allowedVenueKeys.includes(venue)}
            aria-checked={value === venue}
            className={value === venue ? 'booking-venue-option active' : 'booking-venue-option'}
            onClick={() => selectVenue(venue)}
            role="radio"
            type="button"
          >
            <span className="booking-venue-map-placeholder" aria-hidden="true" />
            <span className="booking-venue-copy">
              <strong>{text[name]}</strong>
              <VenueHoursPill label={text[hours]} />
              <small>{text[address]}</small>
            </span>
          </button>
          <VenueMapPreview name={text[name]} venue={venue} />
        </div>
      ))}
      {showTournament && <TournamentRegistrationCard {...familyTournamentCopy[language]} date={familyTournamentDate} language={language} href={familyTournamentFormUrl} showTime variant="family" />}
      {showSpatialOps && <TournamentRegistrationCard {...spatialOpsTournamentCopy[language]} date={spatialOpsTournamentDate} language={language} href={spatialOpsTournamentFormUrl} showTime end={new Date(spatialOpsTournamentEndsAt)} variant="spatial-ops" />}
      {showCentreMall && (
        <div className="booking-venue-option-shell booking-event-venue" role="presentation">
          {isStaffCalendar ? <Link href={`${centreMallPath}?staff=1&lang=${encodeURIComponent(language)}`} className="booking-venue-option">
            <CentreMallCard language={language} />
          </Link> : <button type="button" role="radio" aria-checked={value === centreMallVenue}
            onClick={() => selectVenue(centreMallVenue)}
            className={value === centreMallVenue ? 'booking-venue-option active' : 'booking-venue-option'}>
            <CentreMallCard language={language} />
          </button>}
          <VenueMapPreview name={centreMallName} venue={centreMallVenue} />
        </div>
      )}
    </>
  }

  return (
    <section className={`booking-venue-selector booking-venue-selector-compact booking-venue-carousel${isStaffCalendar ? '' : ' booking-venue-public-picker'}`} aria-label={text.bookingVenueTitle}>
      <div className="booking-venue-picker-row">
        <div ref={carouselRef} className="booking-venue-options" role="radiogroup" aria-label={text.bookingVenueTitle}>
          {renderOptions()}
        </div>
        {!isStaffCalendar && <button type="button" className="booking-venue-more" aria-haspopup="dialog" aria-controls={pickerId} aria-label={`${text.bookingVenueTitle} · +${moreCount}`} onClick={openPicker}>
          <strong>+{moreCount}</strong>
          <ArrowRight aria-hidden="true" size={20} />
        </button>}
      </div>
      {!isStaffCalendar && <dialog id={pickerId} className="booking-venue-picker-dialog" ref={picker} aria-labelledby={`${pickerId}-title`} onClose={() => setPickerOpen(false)}>
        <div className="booking-venue-picker-heading">
          <h2 id={`${pickerId}-title`}>{text.bookingVenueTitle}</h2>
          <button type="button" className="secondary" aria-label={text.close} onClick={() => picker.current?.close()}><X size={22} aria-hidden="true" /></button>
        </div>
        {pickerOpen && <div className="booking-venue-options" role="radiogroup" aria-label={text.bookingVenueTitle}>
          {renderOptions(true)}
        </div>}
      </dialog>}
      <div className="booking-venue-guide">{gameGuideTrigger}</div>
    </section>
  )
}

function CentreMallCard({ language }: { language: LanguageCode }) {
  return <>
    <span className="booking-venue-map-placeholder" aria-hidden="true" />
    <span className="booking-venue-copy">
      <strong>{centreMallName}</strong>
      <VenueHoursPill label={new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).formatRange(new Date('2027-01-01'), new Date('2027-01-03'))} />
      <small>{language === 'vi' ? '1466 Võ Văn Kiệt, phường Bình Tiên, TP. Hồ Chí Minh' : '1466 Võ Văn Kiệt, Bình Tiên, Ho Chi Minh City'}</small>
    </span>
    <span className="booking-event-ribbon"><span>{bookingCategoryCopy[language].event}</span></span>
  </>
}
