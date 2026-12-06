'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { centreMallCapacity, centreMallCopy, centreMallDays, centreMallName, centreMallPrice, centreMallVenue } from '@/lib/centreMallEvent'
import { getStoredLanguage, LANGUAGE_CHANGE_EVENT, storeLanguage } from '@/lib/i18n/detectLanguage'
import { languageOptions, type LanguageCode } from '@/lib/i18n/languages'
import { clearGuestBookingEmailProof, guestEmailRequiredMessage, postGuestVerifiedBooking, verifyGuestBookingEmail } from '@/lib/guestBookingEmailClient'
import { guestEmailIsValid, officialReservationContact, reservationPhone } from '@/lib/reservationContact'
import { supabase } from '@/lib/supabase/client'
import styles from './event.module.css'

type Slot = { start_time: string; remaining: number }
function subscribeLanguage(update: () => void) {
  window.addEventListener(LANGUAGE_CHANGE_EVENT, update)
  return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, update)
}
const timeRange = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  const end = hours * 60 + minutes + 15
  return time.slice(0, 5) + '–' + [Math.floor(end / 60), end % 60].map(value => String(value).padStart(2, '0')).join(':')
}

export default function CentreMallBooking({ language, explicitLanguage, staff }: {
  language: LanguageCode; explicitLanguage: boolean; staff: boolean
}) {
  const [languageOverride, setLocale] = useState<LanguageCode | null>(null)
  const storedLanguage = useSyncExternalStore(subscribeLanguage, getStoredLanguage, () => null)
  const locale = languageOverride ?? (explicitLanguage ? language : storedLanguage ?? language)
  const [access, setAccess] = useState(!staff)
  const [day, setDay] = useState<(typeof centreMallDays)[number]>(centreMallDays[0])
  const [availability, setAvailability] = useState<{ day: string; slots: Slot[]; failed?: boolean } | null>(null)
  const [request, refresh] = useState(0)
  const [selection, setSelection] = useState('')
  const [players, setPlayers] = useState(1)
  const [checkout, setCheckout] = useState(false)
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const submitLock = useRef(false)
  const bookingRequest = useRef<{ id: string; details: string } | null>(null)
  const [title, lobby, date, time, playersLabel, name, email, phone, pay, reserve, confirm, confirmed, total, minutes, unavailable, retry, back, languageLabel, walkIn] = centreMallCopy[locale]

  useEffect(() => {
    if (!staff) return
    let active = true
    void (async () => {
      const { data } = await supabase.rpc('staff_access_locations')
      if (active) setAccess(Array.isArray(data) && data.some(location => location.venue_key === centreMallVenue))
    })()
    return () => { active = false }
  }, [staff])

  useEffect(() => {
    let active = true
    void (async () => {
      const { data, error } = await supabase.rpc('centre_mall_availability', { p_date: day, p_staff: staff })
      if (active) setAvailability({ day, slots: (data ?? []) as Slot[], failed: Boolean(error) })
    })()
    return () => { active = false }
  }, [day, request, staff])

  const inventory = availability?.day === day ? availability : null
  const slots = inventory?.slots ?? []
  const available = slots.filter(slot => slot.remaining >= players)
  const selected = available.find(slot => slot.start_time === selection) ?? available[0]
  const formatMoney = (value: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(value)
  const formatDate = (value: string) => new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z'))

  async function book(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || !access || submitLock.current) return
    const input = new FormData(event.currentTarget)
    const fullName = String(input.get('name') ?? '').trim()
    const contactPhone = reservationPhone(String(input.get('phone') ?? ''))
    const contactEmail = String(input.get('email') ?? '').trim()
    if (!fullName || (!staff && (!contactPhone || !guestEmailIsValid(contactEmail))) || officialReservationContact(contactEmail, contactPhone ?? '')) {
      setFailed(true)
      return
    }
    const details = JSON.stringify([day, selected.start_time, players, fullName, contactPhone, contactEmail, staff])
    if (bookingRequest.current?.details !== details) bookingRequest.current = { id: crypto.randomUUID(), details }
    submitLock.current = true
    setBusy(true)
    setFailed(false)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const realAccount = Boolean(sessionData.session?.user && !sessionData.session.user.is_anonymous)
      const requiresVerification = !staff && !realAccount
      const guestProof = requiresVerification ? await verifyGuestBookingEmail(contactEmail, locale) : null
      if (requiresVerification && !guestProof) return
      const args = {
        p_date: day, p_start_time: selected.start_time, p_players: players, p_name: fullName,
        p_phone: contactPhone, p_email: contactEmail || null, p_walk_in: staff, p_request_id: bookingRequest.current.id,
      }
      const { data, error } = guestProof
        ? await postGuestVerifiedBooking({ name: 'reserve_centre_mall_ticket', args, emailProof: guestProof })
        : await supabase.rpc('reserve_centre_mall_ticket', args)
      if (guestProof && (!error || error.message === guestEmailRequiredMessage)) clearGuestBookingEmailProof(contactEmail, guestProof)
      if (error || !data?.ticket_reference || data.ticket_status !== 'confirmed') {
        setFailed(true)
        if (staff) setCheckout(false)
        refresh(value => value + 1)
        return
      }
      setReference(data.ticket_reference)
    } catch {
      setFailed(true)
      if (staff) setCheckout(false)
      refresh(value => value + 1)
    } finally {
      setBusy(false)
      submitLock.current = false
    }
  }

  return <div className={styles.page} lang={locale}>
    <header className={styles.header}>
      <Link href={staff ? '/staff' : '/tickets'} aria-label={back}>VRena Booking</Link>
      <select aria-label={languageLabel} value={locale} onChange={event => {
        const value = event.target.value as LanguageCode
        setLocale(value)
        storeLanguage(value)
      }}>
        {languageOptions.map(value => <option key={value} value={value}>{value.toUpperCase()}</option>)}
      </select>
    </header>
    <main className={styles.main}>
      <section className={styles.venue}>
        <h1>{centreMallName}</h1>
        <p>{lobby} · 1466 Võ Văn Kiệt, Bình Tiên, TP. Hồ Chí Minh</p>
        <p>{formatDate(centreMallDays[0])} – {formatDate(centreMallDays[2])} 2027</p>
        <strong>{minutes} · {formatMoney(centreMallPrice)} / {playersLabel.toLowerCase()}</strong>
      </section>
      {!access ? <p role="status">{unavailable}</p> : reference ?
        <section className={styles.card} aria-live="polite">
          <h2>{confirmed}</h2><p>{formatDate(day)} · {selected ? timeRange(selected.start_time) : ''}</p>
          <p>{playersLabel} · {players}</p><p><strong>{reference}</strong></p><p>{pay} · {formatMoney(players * centreMallPrice)}</p>
          <Link href={staff ? '/staff' : '/tickets'}>{back}</Link>
        </section> :
        <form id="event-reservation" className={styles.card} onSubmit={book}>
          <h2>{staff ? walkIn : title}</h2>
          {!checkout ? <>
            <label>{date}<select value={day} onChange={event => { setDay(event.target.value as typeof day); setSelection(''); setFailed(false) }}>
              {centreMallDays.map(value => <option key={value} value={value}>{formatDate(value)}</option>)}
            </select></label>
            <label>{time}<select value={selected?.start_time ?? ''} disabled={!selected} onChange={event => setSelection(event.target.value)}>
              {!selected && <option value="">{inventory ? unavailable : '…'}</option>}
              {slots.map(slot => <option key={slot.start_time} value={slot.start_time} disabled={slot.remaining < players}>{timeRange(slot.start_time)}</option>)}
            </select></label>
            <label>{playersLabel}<select value={players} onChange={event => setPlayers(Number(event.target.value))}>
              {Array.from({ length: centreMallCapacity }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
            </select></label>
          </> : <>
            <p>{formatDate(day)} · {selected ? timeRange(selected.start_time) : unavailable} · {playersLabel} {players}</p>
            <label>{name}<input required maxLength={80} name="name" autoComplete="name" /></label>
            <label>{email}<input required={!staff} maxLength={254} name="email" autoComplete="email" type="email" /></label>
            <label>{phone}<input required={!staff} name="phone" autoComplete="tel" type="tel" /></label>
            <button type="button" disabled={busy} onClick={() => { setCheckout(false); setFailed(false) }}>{back}</button>
          </>}
          {(failed || inventory?.failed) && <p className={styles.error} role="alert">{retry}</p>}
          <div className={styles.action}>
            <div><span>{total}</span><strong>{formatMoney(players * centreMallPrice)}</strong><small>{pay}</small></div>
            {checkout
              ? <button type="submit" disabled={busy || !selected}>{busy ? '…' : confirm}</button>
              : <button type="button" disabled={!selected} onClick={() => { setSelection(selected?.start_time ?? ''); setCheckout(true) }}>{reserve}</button>}
          </div>
        </form>}
    </main>
  </div>
}
