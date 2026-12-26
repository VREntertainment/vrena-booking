'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { centreMallCapacity, centreMallCopy, centreMallDays, centreMallName, centreMallPrice, centreMallVenue, firstCentreMallBookingDay } from '@/lib/centreMallEvent'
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
  const [access, setAccess] = useState<boolean | null>(staff ? null : true)
  const [day, setDay] = useState<(typeof centreMallDays)[number]>(() => firstCentreMallBookingDay(Date.now()))
  const [availability, setAvailability] = useState<{ day: string; slots: Slot[]; failed?: boolean } | null>(null)
  const [request, refresh] = useState(0)
  const [selection, setSelection] = useState('')
  const [players, setPlayers] = useState(1)
  const [checkout, setCheckout] = useState(false)
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const vi = locale === 'vi'
  const calendar = vi ? 'Lịch đặt chỗ' : 'Staff calendar'
  const [contactError, setContactError] = useState(false)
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

  useEffect(() => {
    if (!access || checkout || reference) return
    const reload = () => refresh(value => value + 1)
    const timer = window.setInterval(reload, 30000)
    window.addEventListener('focus', reload)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', reload) }
  }, [access, checkout, reference])

  const inventory = availability?.day === day ? availability : null
  const slots = inventory?.slots ?? []
  const available = slots.filter(slot => slot.remaining >= players)
  const selected = selection ? available.find(slot => slot.start_time === selection) : undefined
  const formatMoney = (value: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(value)
  const formatDate = (value: string) => new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z'))

  async function book(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || !access || submitLock.current) return
    const input = new FormData(event.currentTarget)
    const fullName = String(input.get('name') ?? '').trim()
    const contactPhone = reservationPhone(String(input.get('phone') ?? ''))
    const contactEmail = String(input.get('email') ?? '').trim()
    setContactError(false)
    if (officialReservationContact(contactEmail, contactPhone ?? '')) {
      setContactError(true)
      return
    }
    if (!fullName || (!staff && (!contactPhone || !guestEmailIsValid(contactEmail)))) {
      setFailed(true)
      return
    }
    const details = JSON.stringify([day, selected.start_time, players, fullName, contactPhone, contactEmail, staff])
    if (bookingRequest.current?.details !== details) bookingRequest.current = { id: crypto.randomUUID(), details }
    submitLock.current = true
    setBusy(true)
    setFailed(false)
    try {
      const user = staff ? null : (await supabase.auth.getUser()).data.user
      const requiresVerification = !staff && (!user || user.is_anonymous)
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
        if (staff) { setCheckout(false); window.scrollTo(0, 0) }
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
      {access === null ? <p role="status">…</p> : !access ? <section className={styles.card}>
        <p role="alert">{vi ? 'Đăng nhập bằng tài khoản nhân viên có quyền truy cập Centre Mall.' : 'Sign in with staff access to Centre Mall.'}</p>
        <Link href="/staff">{vi ? 'Trang nhân viên' : 'Staff console'}</Link>
      </section> : reference ?
        <section className={styles.card} aria-live="polite">
          <h2>{confirmed}</h2><p>{formatDate(day)} · {selected ? timeRange(selected.start_time) : ''}</p>
          <p>{playersLabel} · {players}</p><p><strong>{reference}</strong></p><p>{pay} · {formatMoney(players * centreMallPrice)}</p>
          <button type="button" onClick={() => {
            bookingRequest.current = null
            setReference(''); setSelection(''); setCheckout(false); setPlayers(1)
            setAvailability(null); refresh(value => value + 1)
          }}>{calendar}</button>
        </section> :
        <form id="event-reservation" className={styles.card} onSubmit={book}>
          {(failed || inventory?.failed) && <p className={styles.error} role="alert">{retry}</p>}
          <h2>{checkout ? (staff ? walkIn : title) : calendar}</h2>
          {!checkout ? <>
            <div className={styles.days} role="group" aria-label={date}>
              {centreMallDays.map(value => <button type="button" key={value} aria-pressed={day === value}
                onClick={() => { setDay(value); setSelection(''); setFailed(false); setContactError(false) }}>{formatDate(value)}</button>)}
            </div>
            <label>{playersLabel}<select aria-label={playersLabel} value={players} onChange={event => setPlayers(Number(event.target.value))}>
              {Array.from({ length: centreMallCapacity }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
            </select></label>
            <div className={styles.summary}>
              <strong>{time} · {vi ? 'Chỗ trống' : 'Seats left'}</strong>
              <button type="button" onClick={() => refresh(value => value + 1)}>{vi ? 'Cập nhật' : 'Refresh'}</button>
            </div>
            {inventory && !inventory.failed && <p>{slots.reduce((sum, slot) => sum + centreMallCapacity - slot.remaining, 0)} {vi ? 'lượt đã đặt' : 'players booked'} · {available.length} {vi ? 'khung giờ còn đủ chỗ' : 'slots available'}</p>}
            {!inventory ? <p role="status">…</p> : !slots.length ? <p>{unavailable}</p> :
              <div className={styles.grid} role="group" aria-label={time}>
                {slots.map(slot => <button type="button" key={slot.start_time}
                  aria-pressed={selected?.start_time === slot.start_time}
                  data-partial={slot.remaining < centreMallCapacity}
                  disabled={slot.remaining < players}
                  onClick={() => { setSelection(slot.start_time); setFailed(false) }}>
                  <strong>{slot.start_time.slice(0, 5)}</strong>
                  <small>{slot.remaining ? slot.remaining + ' / ' + centreMallCapacity : vi ? 'Đã đầy' : 'Full'}</small>
                </button>)}
              </div>}
            {selection && !selected && inventory && <p role="alert">{vi ? 'Không đủ chỗ. Chọn giờ khác.' : 'Not enough seats. Select another time.'}</p>}
          </> : <>
            <p>{formatDate(day)} · {selected ? timeRange(selected.start_time) : unavailable} · {playersLabel} {players}</p>
            <label>{name}<input required maxLength={80} name="name" autoComplete="name" /></label>
            <label>{email}{staff && (vi ? " (không bắt buộc)" : " (optional)")}<input required={!staff} maxLength={254} name="email" autoComplete="email" type="email" /></label>
            <label>{phone}<input required={!staff} name="phone" autoComplete="tel" type="tel" /></label>
            <button type="button" disabled={busy} onClick={() => { setCheckout(false); setFailed(false); setContactError(false) }}>{back}</button>
          </>}
          {contactError && <p className={styles.error} role="alert">{vi ? 'Dùng thông tin cá nhân của khách hoặc để trống email và số điện thoại.' : 'Use the customer’s own contact details or leave email and phone blank.'}</p>}

          <div className={styles.action}>
            <div><span>{selected ? timeRange(selected.start_time) : total}</span><strong>{formatMoney(players * centreMallPrice)}</strong><small>{pay}</small></div>
            {checkout
              ? <button type="submit" disabled={busy || !selected}>{busy ? '…' : confirm}</button>
              : <button type="button" disabled={!selected} onClick={() => { setContactError(false); setFailed(false); setSelection(selected?.start_time ?? ''); setCheckout(true); window.scrollTo(0, 0) }}>{reserve}</button>}
          </div>
        </form>}
    </main>
  </div>
}
