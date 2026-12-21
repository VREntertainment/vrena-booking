'use client'

import dynamic from 'next/dynamic'
import BookingGuestDialog from './BookingGuestDialog'
import { PhoneNumberInput } from './CountryCodePicker'
import { clearGuestBookingEmailProof, guestEmailRequiredMessage, postGuestVerifiedBooking, verifyGuestBookingEmail } from '../lib/guestBookingEmailClient'
import { guestEmailIsValid } from '../lib/reservationContact'
import BookingPhoneDialog from './BookingPhoneDialog'
import { needsBookingEmail } from '../lib/bookingAccountContact'
import PaymentVoucherCheckout from './PaymentVoucherCheckout'
import { formatVnd } from '../lib/staff/formatting'

const BookingCalendarDialog = dynamic(() => import('./BookingCalendarDialog'), { ssr: false })
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { validateGuestTicketContact } from '../lib/guestTicketBooking'
import { getSupabase } from '../lib/booking/client'
import type { Profile } from '../lib/bookingWidgetDomain'
import type { LanguageCode } from '../lib/i18n/languages'

const copy = {
  zh: {"package": "3 场比赛 · 15 分钟 · 1 位驾驶员", "capacity": "仅限 Hà Đô · 1 台模拟器", "pay": "150,000 VND · 到店付款", "loading": "正在查询可预约时段…", "empty": "暂无可预约时间，请选择其他日期。", "book": "预约 SIM Racing", "again": "再次预约", "failed": "无法加载时段，请重试。", "retry": "重试", "confirmed": "SIM Racing 预约已确认", "busy": "正在预约…"},
  en: { package: '3 races · 15 minutes · 1 driver', capacity: 'Hà Đô only · One simulator', pay: '150,000 VND · Pay at the venue', loading: 'Checking available times…', empty: 'No times available. Please choose another date.', book: 'Book SIM Racing', again: 'Book another session', failed: 'Unable to load times. Please try again.', retry: 'Try again', confirmed: 'SIM Racing booking confirmed', busy: 'Booking…' },
  vi: { package: '3 lượt đua · 15 phút · 1 người', capacity: 'Chỉ tại Hà Đô · Một máy đua', pay: '150.000 VND · Thanh toán tại cửa hàng', loading: 'Đang kiểm tra giờ trống…', empty: 'Không còn giờ trống. Vui lòng chọn ngày khác.', book: 'Đặt SIM Racing', again: 'Đặt lượt khác', failed: 'Không tải được giờ trống. Vui lòng thử lại.', retry: 'Thử lại', confirmed: 'Đã xác nhận đặt SIM Racing', busy: 'Đang đặt…' },
  fr: { package: '3 courses · 15 minutes · 1 pilote', capacity: 'Hà Đô uniquement · Un simulateur', pay: '150 000 VND · Paiement sur place', loading: 'Recherche des créneaux…', empty: 'Aucun créneau. Choisissez une autre date.', book: 'Réserver SIM Racing', again: 'Réserver une autre séance', failed: 'Impossible de charger les créneaux. Réessayez.', retry: 'Réessayer', confirmed: 'Réservation SIM Racing confirmée', busy: 'Réservation…' },
  de: { package: '3 Rennen · 15 Minuten · 1 Fahrer', capacity: 'Nur Hà Đô · Ein Simulator', pay: '150.000 VND · Vor Ort bezahlen', loading: 'Verfügbare Zeiten werden geprüft…', empty: 'Keine Zeiten verfügbar. Bitte anderes Datum wählen.', book: 'SIM Racing buchen', again: 'Weitere Sitzung buchen', failed: 'Zeiten konnten nicht geladen werden.', retry: 'Erneut versuchen', confirmed: 'SIM Racing Buchung bestätigt', busy: 'Wird gebucht…' },
  it: { package: '3 gare · 15 minuti · 1 pilota', capacity: 'Solo Hà Đô · Un simulatore', pay: '150.000 VND · Pagamento in sede', loading: 'Verifica disponibilità…', empty: 'Nessun orario disponibile. Scegli un’altra data.', book: 'Prenota SIM Racing', again: 'Prenota un’altra sessione', failed: 'Impossibile caricare gli orari. Riprova.', retry: 'Riprova', confirmed: 'Prenotazione SIM Racing confermata', busy: 'Prenotazione…' },
  ja: { package: '3レース · 15分 · 1名', capacity: 'Hà Đô限定 · シミュレーター1台', pay: '150,000 VND · 現地払い', loading: '空き時間を確認中…', empty: '空きがありません。別の日をお選びください。', book: 'SIM Racingを予約', again: '別のセッションを予約', failed: '空き時間を読み込めませんでした。', retry: '再試行', confirmed: 'SIM Racingの予約が確定しました', busy: '予約中…' },
  ko: { package: '3회 레이스 · 15분 · 1명', capacity: 'Hà Đô 전용 · 시뮬레이터 1대', pay: '150,000 VND · 현장 결제', loading: '예약 가능 시간 확인 중…', empty: '예약 가능한 시간이 없습니다. 다른 날짜를 선택하세요.', book: 'SIM Racing 예약', again: '다른 세션 예약', failed: '시간을 불러올 수 없습니다. 다시 시도하세요.', retry: '다시 시도', confirmed: 'SIM Racing 예약 확정', busy: '예약 중…' },
} satisfies Record<LanguageCode, Record<string, string>>

function venueDate(offset = 0) {
  const now = new Date()
  now.setUTCDate(now.getUTCDate() + offset)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export default function SimRacingBooking({ language, text, profile, onBooked, onProfileChange }: {
  language: LanguageCode; text: Record<string, string>; profile: Profile | null; onBooked: () => void; onProfileChange: (profile: Profile) => void
}) {
  const t = copy[language]
  const [date, setDate] = useState(() => venueDate())
  const [time, setTime] = useState('')
  const [times, setTimes] = useState<string[]>([])
  const [name, setName] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [contactOpen, setContactOpen] = useState(false)
  const needsPhone = Boolean(profile && validateGuestTicketContact({ name: '', phone: profile.phone || '' }, text).error)
  const needsEmail = Boolean(profile && needsBookingEmail(profile.email))
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const [confirmation, setConfirmation] = useState<{ reference: string; date: string; time: string; credit?: number; due?: number } | null>(null)
  const inFlight = useRef(false)
  const [paymentVoucherCode, setPaymentVoucherCode] = useState('')
  const voucherRequest = useRef<{ signature: string; id: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      setLoadError(false)
      try {
        const result = await (await getSupabase()).rpc('sim_racing_available_times', { p_date: date })
        if (result.error) throw result.error
        if (!cancelled) {
          const available = (result.data as { start_time: string }[]).map((row) => row.start_time)
          setTimes(available)
          setTime((current) => available.includes(current) ? current : available[0] || '')
        }
      } catch (cause) {
        if (!cancelled) { setTimes([]); setTime(''); setLoadError(true); setError(cause instanceof Error ? cause.message : String((cause as { message?: string })?.message || '')) }
      } finally { if (!cancelled) setLoading(false) }
    })()
    return () => { cancelled = true }
  }, [date, revision])

  async function book(event?: FormEvent) {
    event?.preventDefault()
    if (inFlight.current || !time || loading || loadError) return false
    if (profile && (needsPhone || needsEmail) && !contactOpen) { setError(''); setContactOpen(true); return false }
    const contact = validateGuestTicketContact({ name, phone: profile && !needsPhone ? profile.phone || '' : phone }, text)
    if (contact.error) { setError(contact.error); return false }
    if ((!profile && !guestEmailIsValid(email)) || (needsEmail && needsBookingEmail(email))) { setError(text.emailRequired); return false }
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const client = await getSupabase()
      if (profile && (needsPhone || needsEmail)) {
        const { data: auth } = await client.auth.getSession()
        const response = await fetch('/api/profile/booking-contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.session?.access_token || ''}` },
          body: JSON.stringify({ ...(needsPhone ? { phone: contact.normalizedPhone } : {}), ...(needsEmail ? { email: email.trim() } : {}) }),
        })
        const saved = await response.json()
        if (!response.ok || !saved.data) throw new Error(saved.error?.message || text.ticketBookingError)
        onProfileChange({ ...profile, ...saved.data })
      }
      const args = { p_guest_email: profile ? null : email.trim(), p_date: date, p_start_time: time, p_guest_phone: profile ? null : contact.normalizedPhone, p_guest_name: profile ? null : name.trim() || null }
      const signature = JSON.stringify({ args, paymentVoucherCode })
      if (voucherRequest.current?.signature !== signature) voucherRequest.current = { signature, id: crypto.randomUUID() }
      const guestProof = !profile ? await verifyGuestBookingEmail(email, language) : null
      if (!profile && !guestProof) return false
      if (!guestProof && paymentVoucherCode) {
        const admission = await client.rpc('admit_payment_voucher_booking', {
          p_name: 'create_sim_racing_booking', p_code: paymentVoucherCode, p_request_id: voucherRequest.current.id,
        })
        if (admission.error || admission.data !== true) {
          throw new Error(language === 'vi' ? 'Chưa thể áp dụng voucher. Vui lòng thử lại.' : 'Unable to apply the voucher right now. Please try again.')
        }
      }
      const result = guestProof
        ? await postGuestVerifiedBooking({
            name: 'create_sim_racing_booking', args, emailProof: guestProof,
            paymentVoucherCode: paymentVoucherCode || undefined, paymentVoucherRequestId: voucherRequest.current.id,
          })
        : paymentVoucherCode
        ? await client.rpc('book_ticket_with_payment_voucher', { p_name: 'create_sim_racing_booking', p_args: args, p_code: paymentVoucherCode, p_request_id: voucherRequest.current.id })
        : await client.rpc('create_sim_racing_booking', args)
      if (guestProof && (!result.error || result.error.message === guestEmailRequiredMessage)) clearGuestBookingEmailProof(email, guestProof)
      if (result.error) throw new Error(result.error.message)
      setConfirmation({ reference: result.data.ticket_reference, date, time, credit: result.data.voucher_credit, due: result.data.amount_due })
      onBooked()
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : text.ticketBookingError)
      return false
    } finally { setBusy(false); inFlight.current = false }
  }

  return <section className="section tickets-section sim-racing-booking" aria-labelledby="sim-racing-title">
    <header><p>{t.capacity}</p><h2 id="sim-racing-title">SIM Racing</h2><p>{t.package}</p><strong className="sim-racing-price">{t.pay}</strong></header>
    {confirmation ? <div className="ticket-confirmation" role="status">
      <BookingCalendarDialog key={confirmation.reference} language={language} booking={{ id: confirmation.reference, reference: confirmation.reference, date: confirmation.date, time: confirmation.time, durationMinutes: 15, venue: 'ha-do-centrosa', hasAccount: Boolean(profile), title: 'VRena · SIM Racing' }} />
      <h3>{t.confirmed}</h3>
      <p>VRena Hà Đô Centrosa</p><p>{new Date(`${confirmation.date}T12:00:00`).toLocaleDateString(language)} · {confirmation.time} (GMT+7)</p>
      <p>{text.bookingReference}: <strong>{confirmation.reference}</strong></p><p>{t.package}</p><p>{confirmation.credit ? `${language === 'vi' ? 'Voucher đã sử dụng' : 'Voucher applied'}: ${formatVnd(confirmation.credit)} · ${language === 'vi' ? 'Còn phải trả' : 'Remaining to pay'}: ${formatVnd(confirmation.due || 0)}` : t.pay}</p>
      <button type="button" className="secondary" onClick={() => { setConfirmation(null); setRevision((value) => value + 1) }}>{t.again}</button>
    </div> : <form onSubmit={event => { event.preventDefault(); if (profile && (needsPhone || needsEmail)) setContactOpen(true); else setReviewOpen(true) }}>
      <fieldset disabled={busy} className="form-grid sim-racing-fields">
        <label>{text.date}<input required type="date" min={venueDate()} max={venueDate(90)} value={date} onChange={(event) => { setDate(event.target.value); setTime(''); setError('') }} /></label>
        <label>{text.availableTime} (GMT+7)<select required disabled={loading || !times.length} value={time} onChange={(event) => setTime(event.target.value)}>
          {!times.length && <option value="">—</option>}{times.map((slot) => <option key={slot} value={slot}>{slot}</option>)}
        </select></label>
        {!profile && <><label>{text.name} ({text.optional})<input autoComplete="name" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>{text.phoneNumber} *<PhoneNumberInput required autoComplete="tel-national" buttonLabel={text.countryCode} inputLabel={text.phoneNumber} searchPlaceholder={text.searchCountry} value={phone} onChange={setPhone} /></label><label>{text.email} *<input required type="email" autoComplete="email" maxLength={254} value={email} onChange={event => setEmail(event.target.value)} /></label></>}
      </fieldset>
      <PaymentVoucherCheckout code={paymentVoucherCode} onChange={setPaymentVoucherCode} venue="ha-do-centrosa" total={150000} language={language} />
      {loading && <p role="status">{t.loading}</p>}
      {loadError && <p role="alert">{t.failed} <button type="button" className="secondary" onClick={() => { setError(''); setRevision((value) => value + 1) }}>{t.retry}</button></p>}
      {!loading && !loadError && !times.length && <p role="status">{t.empty}</p>}
      {error && <p role="alert" className="notice">{error}</p>}
      <button className="primary" type="submit" disabled={busy || loading || !time || loadError}>{busy ? t.busy : t.book}</button>
    </form>}
    {reviewOpen && <BookingGuestDialog title={text.confirmReservation} busy={busy} onClose={() => setReviewOpen(false)}>
      <h3>{text.confirmReservation}</h3><p>{date} · {time} · 15 min · 1 {text.players} · {formatVnd(150000)}</p>
      {!profile && <><label>{text.phoneNumber} *<PhoneNumberInput required autoComplete="tel-national" buttonLabel={text.countryCode} inputLabel={text.phoneNumber} searchPlaceholder={text.searchCountry} value={phone} onChange={setPhone} /></label><label>{text.email} *<input required type="email" value={email} onChange={event => setEmail(event.target.value)} /></label></>}
      {error && <p role="alert">{error}</p>}<button type="button" disabled={busy} onClick={async () => { if (await book()) setReviewOpen(false) }}>{text.confirmReservation}</button>
      <button type="button" disabled={busy} onClick={() => setReviewOpen(false)}>{text.close}</button>
    </BookingGuestDialog>}
    {contactOpen && profile && <BookingPhoneDialog summary={<p>{date} · {time} · 15 min · 1 {text.players} · {formatVnd(150000)}</p>} language={language} text={text} phone={phone} email={email}
      needsPhone={needsPhone} needsEmail={needsEmail} onPhoneChange={setPhone} onEmailChange={setEmail}
      onConfirm={async () => { const booked = await book(); if (booked) setReviewOpen(false); return booked }} onClose={() => setContactOpen(false)} busy={busy} error={error} />}

  </section>
}
