'use client'

import { type ReactNode, useEffect, useRef, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { centreMallCopy, centreMallName, centreMallPath } from '../lib/centreMallEvent'
import type { LanguageCode } from '../lib/i18n/languages'
import { MapPin, ArrowUpRight } from 'lucide-react'
import type { TranslationMap } from '../lib/i18n/loadTranslation'

const centreMallClosesAt = Date.parse('2027-01-03T15:00:00Z')
function subscribeEventAvailability(update: () => void) {
  const timer = window.setInterval(update, 60_000)
  return () => window.clearInterval(timer)
}
const centreMallIsOpenForBooking = () => Date.now() < centreMallClosesAt

export type BookingVenueId = 'ha-do-centrosa' | 'cafe-des-stagiaires'

type BookingVenueSelectorProps = {
  gameGuideTrigger?: ReactNode
  language: LanguageCode
  allowedVenueKeys?: string[]
  onChange: (venue: BookingVenueId) => void
  text: TranslationMap
  value: BookingVenueId
}

const venueMaps: Record<BookingVenueId, { directionsUrl: string }> = {
  'ha-do-centrosa': {
    directionsUrl: 'https://www.google.com/maps/search/?api=1&query=10.77476%2C106.67843',
  },
  'cafe-des-stagiaires': {
    directionsUrl: 'https://www.google.com/maps/search/?api=1&query=10.80107%2C106.72906',
  },
}

function VenueMapPreview({ name, venue }: {
  name: string
  venue: BookingVenueId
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

export default function BookingVenueSelector({ allowedVenueKeys, gameGuideTrigger, language, onChange, text, value }: BookingVenueSelectorProps) {
  const carouselRef = useRef<HTMLDivElement>(null)
  const showCentreMall = useSyncExternalStore(subscribeEventAvailability, centreMallIsOpenForBooking, () => false)
  useEffect(() => {
    const carousel = carouselRef.current
    const selected = carousel?.querySelector<HTMLElement>('[aria-checked="true"]')?.parentElement
    if (!carousel || !selected) return
    const revealSelection = () => carousel.scrollTo({ left: selected.offsetLeft - carousel.offsetLeft, behavior: 'instant' })
    revealSelection()
    // Keep the chosen venue visible after rotation or a responsive layout change.
    const observer = new ResizeObserver(revealSelection)
    observer.observe(carousel)
    return () => observer.disconnect()
  }, [value])
  const selectVenue = (venue: BookingVenueId) => onChange(venue)
  return (
    <section className="booking-venue-selector booking-venue-selector-compact booking-venue-carousel" aria-label={text.bookingVenueTitle}>
        <div ref={carouselRef} className="booking-venue-options" role="radiogroup" aria-label={text.bookingVenueTitle}>
          <div className="booking-venue-option-shell">
            <button
              disabled={allowedVenueKeys !== undefined && !allowedVenueKeys.includes('ha-do-centrosa')}
              aria-checked={value === 'ha-do-centrosa'}
              className={value === 'ha-do-centrosa' ? 'booking-venue-option active' : 'booking-venue-option'}
              onClick={() => selectVenue('ha-do-centrosa')}
              role="radio"
              type="button"
            >
              <span className="booking-venue-map-placeholder" aria-hidden="true" />
              <span className="booking-venue-copy">
                <strong>{text.bookingVenueHaDoName}</strong>
                <VenueHoursPill label={text.bookingVenueHaDoHours} />
                <small>{text.bookingVenueHaDoAddress}</small>
              </span>
            </button>
            <VenueMapPreview
              name={text.bookingVenueHaDoName}
              venue="ha-do-centrosa"
            />
          </div>

          <div className="booking-venue-option-shell">
            <button
              disabled={allowedVenueKeys !== undefined && !allowedVenueKeys.includes('cafe-des-stagiaires')}
              aria-checked={value === 'cafe-des-stagiaires'}
              className={value === 'cafe-des-stagiaires' ? 'booking-venue-option active' : 'booking-venue-option'}
              onClick={() => selectVenue('cafe-des-stagiaires')}
              role="radio"
              type="button"
            >
              <span className="booking-venue-map-placeholder" aria-hidden="true" />
              <span className="booking-venue-copy">
                <strong>{text.bookingVenueCafeName}</strong>
                <VenueHoursPill label={text.bookingVenueCafeHours} />
                <small>{text.bookingVenueCafeAddress}</small>
              </span>
            </button>
            <VenueMapPreview
              name={text.bookingVenueCafeName}
              venue="cafe-des-stagiaires"
            />
          </div>
          {allowedVenueKeys === undefined && showCentreMall && (
            <div className="booking-venue-option-shell" role="presentation">
              <Link href={centreMallPath + '?lang=' + language} className="booking-venue-option">
                <span className="booking-venue-map-placeholder" aria-hidden="true" />
                <span className="booking-venue-copy">
                  <strong>{centreMallName}</strong>
                  <VenueHoursPill label={new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).formatRange(new Date('2027-01-01'), new Date('2027-01-03'))} />
                  <small>{centreMallCopy[language][0]}</small>
                </span>
              </Link>
              <a className="booking-venue-map" aria-label={centreMallName + ' · Google Maps'} target="_blank" rel="noopener noreferrer"
                href="https://www.google.com/maps/search/?api=1&query=Centre+Mall+Vo+Van+Kiet+1466">
                <MapPin size={28} aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      <div className="booking-venue-guide">{gameGuideTrigger}</div>
    </section>
  )
}
