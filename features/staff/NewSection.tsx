'use client'

import { staffTournament } from '../../lib/staffTournament'
import Link from 'next/link'

import { centreMallName, centreMallPath, centreMallVenue } from '../../lib/centreMallEvent'
import { reservationPhone, officialReservationContact, guestEmailIsValid } from '../../lib/reservationContact'
import { bookingCategories, bookingCategoryCopy, type BookingCategory } from '../../lib/bookingMetadata'
import { useStaffLocations } from '../../hooks/useStaffLocations'
import { brandedGameName } from '../../lib/anvio'

import { StaffBookingSummary } from '../../components/staff/StaffBookingSummary'
import { StaffBookingShareButton } from '../../components/staff/StaffBookingShareButton'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase/client'
import {
  CalendarDays,
  Plus,
  Trash2
} from 'lucide-react'
import { PhoneNumberInput } from '../../components/CountryCodePicker'
import { StaffPickerField } from '../../components/staff/StaffPickerField'
import { uiText } from '../../lib/i18n/translations'
import { staffBookingEndTime, staffBookingHours, validStaffBookingTime, validStaffSessionCount } from '../../lib/staff/bookingHours'
import { staffBookingCopy } from '../../lib/staff/bookingCopy'
import type { StaffConsoleCopy } from '../../lib/staff/copy'
import {
  todayString
} from '../../lib/staff/dates'
import {
  dongDigits,
  formatDongInput,
  formatVnd
} from '../../lib/staff/formatting'
import {
  orderStatuses,
  paymentMethods
} from '../../lib/staff/options'
import { paymentStatusFromAmount, paymentStatusLabel } from '../../lib/staff/payments'
import {
  formatDiscountRuleValue,
  isStaffGroupDiscount,
  validBookingTotalOverride
} from '../../lib/staff/pricing'
import {
  customerName
} from '../../lib/staff/profiles'
import type {
  BookingForm,
  StaffConsoleLanguage,
  StaffPaymentMethod
} from '../../lib/staff/types'
import { ButtonIconText } from './shared'

export type NewSectionProps = {
  initialCalendarTime: string | undefined
  sessionLengthError: boolean
  refreshSessionLength: () => void
  text: StaffConsoleCopy
  booking: import("../../lib/staff/types").BookingForm
  onOpenSessionCalendar: ((dateValue: string, venueKey?: "ha-do-centrosa" | "cafe-des-stagiaires" | undefined) => void) | undefined
  setOperationsDate: React.Dispatch<React.SetStateAction<string>>
  setActiveTab: React.Dispatch<React.SetStateAction<import("../../lib/staff/types").StaffTab>>
  canCreateOrders: boolean
  saving: boolean
  bookingText: (typeof staffBookingCopy)["en" | "vi"]
  setBooking: React.Dispatch<React.SetStateAction<import("../../lib/staff/types").BookingForm>>
  setGuestBooking: (enabled: boolean) => void
  setCustomerNameFocused: React.Dispatch<React.SetStateAction<boolean>>
  showCustomerNameSuggestions: boolean
  customerSuggestionIndex: number
  handleCustomerNameChange: (value: string) => void
  setCustomerSuggestionIndex: React.Dispatch<React.SetStateAction<number>>
  visibleCustomerSuggestions: import("../../lib/staff/types").StaffProfile[]
  canOfferNewCustomer: boolean
  selectCustomerSuggestion: (profileId: string) => void
  sharedText: (typeof uiText)[StaffConsoleLanguage]
  bookingGames: import("../../lib/staff/types").StaffGame[]
  selectedGame: import("../../lib/staff/types").StaffGame | null
  bookingDateInputRef: React.RefObject<HTMLInputElement | null>
  selectedBookingArena: string
  bookingArenas: string[]
  selectedDiscount: import("../../lib/staff/types").StaffDiscount | null
  availableBookingDiscounts: import("../../lib/staff/types").StaffDiscount[]
  addBookingPaymentSplit: () => void
  updateBookingPaymentSplit: (splitId: string, patch: Partial<import("../../lib/staff/types").PaymentSplitDraft>) => void
  removeBookingPaymentSplit: (splitId: string) => void
  bookingPaidTotal: number
  bookingRemainingTotal: number
  quote: { sessionMinutes: number | null; unitPrice: number; subtotal: number; discountTotal: number; discountLabel: string; total: number; ruleName: string; duration: number }
  bookingVenueName: "VRena Hà Đô Centrosa" | "Vrena Thao Dien"
  resolvedLanguage: import("../../lib/staff/types").StaffConsoleLanguage
  status: string
  createOrder: () => Promise<void>
}

const requiredMark = <span className="staff-required-mark" aria-hidden="true">*</span>

export default function NewSection({
  initialCalendarTime,
  sessionLengthError,
  refreshSessionLength,
  text,
  booking,
  onOpenSessionCalendar,
  setOperationsDate,
  setActiveTab,
  canCreateOrders,
  saving,
  bookingText,
  setBooking,
  setGuestBooking,
  setCustomerNameFocused,
  showCustomerNameSuggestions,
  customerSuggestionIndex,
  handleCustomerNameChange,
  setCustomerSuggestionIndex,
  visibleCustomerSuggestions,
  canOfferNewCustomer,
  selectCustomerSuggestion,
  sharedText,
  bookingGames,
  selectedGame,
  bookingDateInputRef,
  selectedBookingArena,
  bookingArenas,
  selectedDiscount,
  availableBookingDiscounts,
  addBookingPaymentSplit,
  updateBookingPaymentSplit,
  removeBookingPaymentSplit,
  bookingPaidTotal,
  bookingRemainingTotal,
  quote,
  bookingVenueName,
  resolvedLanguage,
  status,
  createOrder,
}: NewSectionProps) {
  const { locations } = useStaffLocations()
  const locationAllowed = locations.some((location) => location.venue_key === booking.venueKey)
  const hours = staffBookingHours(booking.venueKey, quote.duration)
  const outsideHours = booking.allowOutsideHours
  const validTime = validStaffBookingTime(booking.venueKey, quote.duration, booking.time, outsideHours)
  const selectionKey = JSON.stringify([booking.date, booking.venueKey, selectedBookingArena, booking.arenaCount, selectedGame?.id])
  const manualTimeSelection = useRef<string | null>(initialCalendarTime && booking.time === initialCalendarTime ? selectionKey : null)
  const availabilityKey = JSON.stringify([booking.date, booking.time, selectedBookingArena, quote.duration, booking.arenaCount, selectedGame?.id, outsideHours])
  const [availability, setAvailability] = useState<{ key: string; state: 'available' | 'unavailable' | 'error' } | null>(null)
  const [slots, setSlots] = useState<{ key: string; values: Array<{ time: string; available: boolean; past?: boolean }> } | null>(null)
  const [retry, setRetry] = useState(0)
  const availabilityState = availability?.key === availabilityKey ? availability.state : 'checking'
  useEffect(() => {
    if (!locationAllowed || !canCreateOrders || !booking.date || quote.duration < 1) return
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabase.rpc('staff_available_start_times', {
          p_date: booking.date, p_time: booking.time ? `${booking.time}:00` : null, p_arena_id: selectedBookingArena, p_duration: quote.duration, p_arena_count: booking.venueKey === 'cafe-des-stagiaires' ? 1 : booking.arenaCount,
        })
        if (cancelled) return
        if (error) { setAvailability({ key: availabilityKey, state: 'error' }); return }
        const values = (data || []) as Array<{ time: string; available: boolean; past?: boolean }>
        const valid = values.filter(slot => slot.available && validStaffBookingTime(booking.venueKey, quote.duration, slot.time, outsideHours))
        setSlots({ key: availabilityKey, values })
        const available = valid.some(slot => slot.time === booking.time)
        setAvailability({ key: availabilityKey, state: available ? 'available' : 'unavailable' })
        const historicalDate = new Date(`${booking.date}T23:59:59+07:00`).getTime() < Date.now()
        const defaults = valid.filter(slot => !slot.past || historicalDate)
        if (manualTimeSelection.current !== selectionKey && !defaults.some(slot => slot.time === booking.time)) {
          const next = defaults.find(slot => slot.time >= booking.time) || defaults[0]
          if (next && next.time !== booking.time) setBooking(current => ({ ...current, time: next.time }))
          else if (!next && booking.time) setBooking(current => ({ ...current, time: '' }))
        }
      } catch {
        if (!cancelled) setAvailability({ key: availabilityKey, state: 'error' })
      }
    }, 250)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [locationAllowed, selectionKey, availabilityKey, booking.arenaCount, booking.venueKey, booking.date, booking.time, canCreateOrders, quote.duration, retry, selectedBookingArena, selectedGame, validTime, outsideHours, setBooking])
  const mutedTimes = slots?.key === availabilityKey ? slots.values.filter(slot => !slot.available || slot.past).map(slot => slot.time) : []
  const en = resolvedLanguage !== 'vi'
  const tournament = staffTournament(booking.venueKey, booking.date, en ? 'en' : 'vi')
  const unavailableMessage = tournament?.overlaps(booking.time, quote.duration) ? tournament.label : bookingText.unavailable
  const isFreeTrial = booking.bookingKind === 'free_trial'
  const invalidPhone = Boolean(booking.customerPhone.trim() && !reservationPhone(booking.customerPhone))
  const invalidEmail = Boolean(booking.customerEmail.trim() && !guestEmailIsValid(booking.customerEmail))
  const phoneError = en ? 'Enter a valid phone number for the selected country.' : 'Nhập số điện thoại hợp lệ cho quốc gia đã chọn.'
  const emailError = en ? 'Enter a valid email address.' : 'Nhập địa chỉ email hợp lệ.'
  const reason = !locationAllowed || !canCreateOrders ? (en ? 'You do not have permission to book this venue.' : 'Bạn không có quyền đặt chỗ tại địa điểm này.')
    : saving ? (en ? 'Saving booking…' : 'Đang lưu đặt chỗ…')
    : officialReservationContact(booking.customerEmail, booking.customerPhone) ? (en ? 'Use the customer’s personal phone and email.' : 'Dùng số điện thoại và email cá nhân của khách.')
    : invalidPhone ? phoneError
    : invalidEmail ? emailError
    : !validTime ? (en ? 'Choose a valid starting time and duration.' : 'Chọn giờ bắt đầu và thời lượng hợp lệ.')
    : !isFreeTrial && !validStaffSessionCount(booking.sessionCount) ? (en ? 'Enter a valid number of sessions.' : 'Nhập số lượt chơi hợp lệ.')
    : !Number.isInteger(booking.players) || booking.players < 1 || booking.players > 16 ? (en ? 'Choose between 1 and 16 players.' : 'Chọn từ 1 đến 16 người chơi.')
    : !isFreeTrial && !validBookingTotalOverride(booking) ? (en ? 'Enter a valid total and a reason for the price override.' : 'Nhập tổng tiền hợp lệ và lý do thay đổi giá.')
    : availabilityState === 'error' ? bookingText.availabilityError
    : availabilityState === 'checking' ? bookingText.checkingAvailability
    : availabilityState !== 'available' ? unavailableMessage : ''
  return (
    <div className="staff-grid staff-new-booking">
      <div className="staff-card staff-card-wide staff-new-booking-form">
        <div className="staff-card-heading staff-new-booking-heading">
          <h3>{text.labels.newBooking}</h3>
          <button
            aria-label={text.aria.openSessionCalendar}
            className="staff-calendar-shortcut"
            type="button"
            onClick={() => {
              const targetDate = booking.date || todayString()
              if (onOpenSessionCalendar) {
                onOpenSessionCalendar(targetDate, booking.venueKey)
                return
              }
              setOperationsDate(targetDate)
              setActiveTab('today')
            }}
          >
            <ButtonIconText icon={<CalendarDays aria-hidden="true" size={15} />}>{text.actions.calendar}</ButtonIconText>
          </button>
        </div>
        {canCreateOrders && locations.some(location => location.venue_key === centreMallVenue) &&
          <Link className="secondary" href={centreMallPath + '?staff=1&lang=' + resolvedLanguage}>{centreMallName} · {en ? 'Staff calendar' : 'Lịch nhân viên'}</Link>}
        {!canCreateOrders && <p className="staff-readonly-note">{text.messages.readOnlyBooking}</p>}
        <fieldset className="staff-readonly-fieldset" disabled={!canCreateOrders || saving}>
          <section className="staff-new-section" aria-labelledby="staff-new-details">
            <h4 id="staff-new-details">{bookingText.detailsSection}</h4>
            <div className="form-grid compact-form-grid staff-new-fields">
              <label>
                <span>{bookingText.venue}{requiredMark}</span>
                <select required value={locationAllowed ? booking.venueKey : ""} onChange={(event) => setBooking((current) => ({
                  ...current,
                  venueKey: event.target.value as BookingForm['venueKey'],
                  gameId: '', arenaId: '', arenaCount: 1, discountId: '',
                  time: !current.allowOutsideHours && event.target.value === 'cafe-des-stagiaires' && current.time < '15:30' ? '15:30' : current.time,
                }))}>
                  <option value="" disabled>{resolvedLanguage === 'vi' ? 'Chọn địa điểm được phép' : 'Choose an allowed location'}</option>
                  {locations.filter(location => location.venue_key !== centreMallVenue).map((location) => <option key={location.venue_key} value={location.venue_key}>{location.name}</option>)}
                </select>
              </label>
              <label>
                <span>{bookingText.bookingSource}{requiredMark}</span>
                <select required value={booking.bookingSource} onChange={(event) => setBooking((current) => ({ ...current, bookingSource: event.target.value as BookingForm['bookingSource'] }))}>
                  {Object.entries(bookingText.sources).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
                <label>
                  <span>{bookingCategoryCopy[resolvedLanguage].label}{requiredMark}</span>
                  <select required value={booking.bookingCategory} onChange={(event) => {
                    const category = event.target.value as BookingCategory
                    setBooking((current) => ({ ...current, bookingCategory: category, bookingKind: category === 'free_trial' ? 'free_trial' : category === 'standard' ? 'standard' : 'event',
                      reservedMinutes: category === 'free_trial' ? 15 : current.bookingKind === 'free_trial' ? 30 : current.reservedMinutes,
                      note: category === 'event' && !Object.values(staffBookingCopy).some((copy) => current.note.includes(copy.vatNotes.split('\n')[0]))
                        ? [current.note, bookingText.vatNotes].filter(Boolean).join('\n\n') : current.note,
                    }))
                  }}>
                    {bookingCategories.map((value) => <option key={value} value={value}>{bookingCategoryCopy[resolvedLanguage][value]}</option>)}
                  </select>
                </label>
                <label className="staff-guest-toggle staff-new-checkbox">
                  <input type="checkbox" checked={booking.guestBooking} onChange={(event) => setGuestBooking(event.target.checked)} />
                  <span>{text.labels.guestBooking}</span>
                </label>
            </div>
          </section>
          <section className="staff-new-section" aria-labelledby="staff-new-customer">
            <h4 id="staff-new-customer">{bookingText.customerSection}</h4>
            <div className="form-grid compact-form-grid staff-new-fields">
              {booking.guestBooking && <p className="field-help full staff-new-guest-hint">{bookingText.guestHint}</p>}
              {!booking.guestBooking && <>
                <div
                  className="staff-customer-name-field full"
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) setCustomerNameFocused(false)
                  }}
                  onFocus={() => setCustomerNameFocused(true)}
                >
                  <label htmlFor="staff-booking-customer-name">{text.labels.customerName}</label>
                  <input
                    id="staff-booking-customer-name"
                    maxLength={120}
                    autoComplete="off"
                    placeholder={bookingText.searchPlaceholder}
                    aria-describedby="staff-new-customer-help"
                    aria-activedescendant={showCustomerNameSuggestions && customerSuggestionIndex >= 0 ? `staff-customer-option-${customerSuggestionIndex}` : undefined}
                    aria-autocomplete="list"
                    aria-controls={!booking.guestBooking && showCustomerNameSuggestions ? 'staff-customer-name-suggestions' : undefined}
                    aria-expanded={!booking.guestBooking && showCustomerNameSuggestions}
                    disabled={booking.guestBooking}
                    role="combobox"
                    value={booking.customerName}
                    onChange={(event) => handleCustomerNameChange(event.target.value)}
                    onClick={() => setCustomerNameFocused(true)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') { setCustomerNameFocused(false); setCustomerSuggestionIndex(-1) }
                      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                        event.preventDefault()
                        setCustomerNameFocused(true)
                        const count = visibleCustomerSuggestions.length + (canOfferNewCustomer ? 1 : 0)
                        setCustomerSuggestionIndex((current) => count ? (current + (event.key === 'ArrowDown' ? 1 : -1) + count) % count : -1)
                      }
                      if (event.key === 'Enter' && showCustomerNameSuggestions && customerSuggestionIndex >= 0) {
                        event.preventDefault()
                        const match = visibleCustomerSuggestions[customerSuggestionIndex]
                        if (match) selectCustomerSuggestion(match.id)
                        else setCustomerNameFocused(false)
                      }
                    }}
                  />
                  {showCustomerNameSuggestions && (
                    <div
                      className="staff-customer-suggestions"
                      id="staff-customer-name-suggestions"
                      role="listbox"
                      // Safari does not focus clicked buttons. Keep the input focused
                      // so blur cannot unmount an option before its click is handled.
                      onMouseDown={(event) => { if (event.button === 0) event.preventDefault() }}
                    >
                      {visibleCustomerSuggestions.map((item, index) => (
                        <button
                          id={`staff-customer-option-${index}`}
                          aria-selected={customerSuggestionIndex === index || booking.customerId === item.id}
                          className="staff-customer-suggestion"
                          key={item.id}
                          role="option"
                          type="button"
                          onClick={() => selectCustomerSuggestion(item.id)}
                        >
                          <span>{customerName(item, text)}</span>
                          <small>{[item.phone, item.email].filter(Boolean).join(' · ') || text.noContact}</small>
                        </button>
                      ))}
                      {canOfferNewCustomer && <button
                        id={`staff-customer-option-${visibleCustomerSuggestions.length}`}
                        className="staff-customer-suggestion"
                        role="option"
                        aria-selected={customerSuggestionIndex === visibleCustomerSuggestions.length}
                        type="button"
                        onClick={() => { setCustomerNameFocused(false); setCustomerSuggestionIndex(-1) }}
                      >
                        <span>+ {bookingText.createProfile.replace('{name}', booking.customerName.trim())}</span>
                        <small>{bookingText.createWithBooking}</small>
                      </button>}
                      {!visibleCustomerSuggestions.length && !canOfferNewCustomer && <p className="field-help">{bookingText.searchCustomer}</p>}
                    </div>
                  )}
                </div>
                <p className="field-help full staff-new-compact-help" id="staff-new-customer-help">{booking.customerId ? bookingText.selectedCustomerHint : booking.customerName.trim() ? bookingText.newCustomerHint : bookingText.guestHint}</p>
                <label className="full">
                  {bookingText.contactName}
                  <input maxLength={120} value={booking.contactName} onChange={(event) => setBooking({ ...booking, contactName: event.target.value })} />
                </label>
                <label>
                  {text.labels.phone}
                  <PhoneNumberInput
                    buttonLabel={sharedText.countryCode}
                    className="staff-phone-control"
                    disabled={booking.guestBooking}
                    inputLabel={text.labels.phone}
                    onChange={(phone) => setBooking({ ...booking, customerPhone: phone })}
                    searchPlaceholder={sharedText.searchCountry}
                    value={booking.customerPhone}
                  />
                  {invalidPhone && <span className="staff-new-error" role="status">{phoneError}</span>}
                </label>
                <label htmlFor="staff-booking-customer-email">
                  {text.labels.email}
                  <input id="staff-booking-customer-email" aria-label={text.labels.email} type="email" autoComplete="off" aria-invalid={invalidEmail} aria-describedby={invalidEmail ? "staff-new-email-error" : undefined} disabled={booking.guestBooking} value={booking.customerEmail} onChange={(event) => setBooking({ ...booking, customerEmail: event.target.value })} />
                  {invalidEmail && <span className="staff-new-error" id="staff-new-email-error">{emailError}</span>}
                </label>
              </>}
            </div>
          </section>
          <section className="staff-new-section" aria-labelledby="staff-new-session">
            <h4 id="staff-new-session">{bookingText.sessionSection}</h4>
            <div className="form-grid compact-form-grid staff-new-fields">
              <div className="full staff-new-schedule">
              <label>
                <span>{text.labels.date}{requiredMark}</span>
                <StaffPickerField ariaLabel={text.aria.bookingDate} inputRef={bookingDateInputRef} placeholder={text.chooseDate} type="date" value={booking.date} onChange={(value) => setBooking({ ...booking, date: value })} />
              </label>
                <label>
                  <span>{bookingText.startTime}{requiredMark}</span>
                  <StaffPickerField ariaLabel={text.aria.bookingTime} timeOptions={slots?.key === availabilityKey ? slots.values.map(slot => slot.time) : undefined} mutedTimes={mutedTimes} placeholder={text.chooseTime} minTime={outsideHours ? '00:00' : hours.min} maxTime={outsideHours ? '23:59' : hours.max} type="time" value={booking.time} onChange={(value) => { manualTimeSelection.current = selectionKey; setBooking({ ...booking, time: value }) }} />
                </label>
                <label>
                  <span>{bookingText.endTime}{booking.bookingKind === 'event' && requiredMark}</span>
                  {booking.bookingKind === 'event' ? <StaffPickerField ariaLabel={bookingText.endTime} type="time" mode="duration" minTime={booking.time} maxTime={outsideHours ? '24:00' : hours.close} value={staffBookingEndTime(booking.time, quote.duration)} onChange={(value) => {
                    const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
                    setBooking({ ...booking, reservedMinutes: minutes(value) - minutes(booking.time) })
                  }} /> : <input aria-label={bookingText.endTime} readOnly value={staffBookingEndTime(booking.time, quote.duration)} />}
                </label>
              </div>
              {isFreeTrial && <label>
                <span>{bookingText.reservedMinutes}{requiredMark}</span>
                <input required min={1} max={1440} step={1} type="number" value={booking.reservedMinutes || ''} onChange={(event) => setBooking({ ...booking, reservedMinutes: Number(event.target.value) })} />
              </label>}
              {!isFreeTrial && !validStaffSessionCount(booking.sessionCount) && <p className="notice full" role="alert">{bookingText.invalidSessionCount}</p>}
              <label className="full staff-guest-toggle staff-new-checkbox">
                <input type="checkbox" aria-label={bookingText.allowOutsideHours} aria-describedby="staff-new-hours-hint" checked={outsideHours} onChange={(event) => setBooking({ ...booking, allowOutsideHours: event.target.checked })} />
                <span>
                  {bookingText.allowOutsideHours}
                  <small className="field-help" id="staff-new-hours-hint">{outsideHours ? bookingText.midnightHint : bookingText.hoursHint}</small>
                </span>
              </label>
              {booking.bookingKind === 'standard' && !quote.sessionMinutes && <p className="notice full" role="status">{sessionLengthError ? bookingText.sessionLengthError : bookingText.loadingSessionLength}{sessionLengthError && <button type="button" onClick={refreshSessionLength}>{bookingText.retry}</button>}</p>}
              {(booking.bookingKind !== 'standard' || quote.sessionMinutes) && !validTime && <p className="notice full" role="alert">{outsideHours ? bookingText.invalidDuration : bookingText.outsideHours}</p>}
              <label>
                {text.labels.game}
                <select value={selectedGame?.id || 'none'} onChange={(event) => setBooking({ ...booking, gameId: event.target.value, arenaId: '', discountId: '' })}>
                  <option value="none">{bookingText.noGame}</option>
                  {bookingGames.map((game) => (
                    <option key={game.id} value={game.id}>{brandedGameName(game.slug, game.name)}</option>
                  ))}
                </select>
              </label>
                <label>
                  <span>{text.labels.arena}{requiredMark}</span>
                  <select required value={selectedBookingArena} onChange={(event) => setBooking({ ...booking, arenaId: event.target.value })}>
                    {bookingArenas.map((arena) => <option key={arena} value={arena}>{text.labels.arena} {arena.endsWith('2') ? 2 : 1}</option>)}
                  </select>
                </label>
                {booking.venueKey === 'ha-do-centrosa' && <label>
                  <span>{bookingText.arenaCount}{requiredMark}</span>
                  <select required value={booking.arenaCount} onChange={(event) => setBooking({ ...booking, arenaCount: Number(event.target.value) })}>
                    <option value={1}>1</option><option value={2}>2</option>
                  </select>
                </label>}
                <label>
                  <span>{text.labels.players}{requiredMark}</span>
                  <input required min={1} max={16} type="number" value={booking.players} onChange={(event) => setBooking({ ...booking, players: Number(event.target.value) })} />
                </label>
                {!isFreeTrial && <label>
                  <span>{bookingText.sessionCount}{requiredMark}</span>
                  <input required min={1} max={32} step={1} type="number" value={booking.sessionCount || ''} onChange={(event) => setBooking({ ...booking, sessionCount: Number(event.target.value) })} />
                </label>}
            </div>
          </section>
          {!isFreeTrial && <section className="staff-new-section" aria-labelledby="staff-new-discounts">
            <h4 id="staff-new-discounts">{bookingText.discountsSection}</h4>
            <div className="form-grid compact-form-grid staff-new-fields">
              <label>
                {text.labels.discountVoucher}
                <select
                  value={booking.discountId}
                  onChange={(event) => setBooking({
                    ...booking,
                    discountId: event.target.value,
                    manualDiscountType: '',
                    manualDiscountValue: 0,
                  })}
                >
                  <option value="">{bookingText.automaticDiscount}</option>
                  {booking.discountId && !selectedDiscount && <option value={booking.discountId}>{bookingText.discountChanged}</option>}
                  {availableBookingDiscounts.filter((discount) => !isStaffGroupDiscount(discount)).map((discount) => (
                    <option key={discount.id} value={discount.id}>{discount.code ? `${discount.code} · ` : ''}{discount.name} · {formatDiscountRuleValue(discount, text)}</option>
                  ))}
                </select>
              </label>
              <div className="staff-manual-discount staff-new-manual-discount">
                <span className="staff-field-label">{text.labels.uniqueDiscount}</span>
                <div>
                  <select
                    aria-label={text.labels.uniqueDiscount}
                    value={booking.manualDiscountType}
                    onChange={(event) => setBooking({
                      ...booking,
                      discountId: '',
                      manualDiscountType: event.target.value as BookingForm['manualDiscountType'],
                      manualDiscountValue: event.target.value ? booking.manualDiscountValue : 0,
                    })}
                  >
                    <option value="">{text.noUniqueDiscount}</option>
                    <option value="fixed_amount">{text.vndAmount}</option>
                    <option value="percentage">{text.discountTypes.percentage}</option>
                  </select>
                  {booking.manualDiscountType && <input
                    aria-label={bookingText.discountValue}
                    inputMode="decimal"
                    min={0}
                    max={booking.manualDiscountType === 'percentage' ? 100 : undefined}
                    placeholder={booking.manualDiscountType === 'percentage' ? '%' : 'VND'}
                    type="number"
                    value={booking.manualDiscountValue || ''}
                    onChange={(event) => setBooking({
                      ...booking,
                      discountId: '',
                      manualDiscountValue: Number(event.target.value),
                    })}
                  />}
                </div>
              </div>
              {quote.discountTotal > 0 && <p className="full staff-new-discount-applied" role="status">
                {bookingText.appliedDiscount} {quote.discountLabel} · −{formatVnd(quote.discountTotal)}
              </p>}
            </div>
          </section>}
          <section className="staff-new-section" aria-labelledby="staff-new-payments">
            <div className="form-grid compact-form-grid staff-new-fields">
            {isFreeTrial ? <div className="full">
              <h4 id="staff-new-payments">{text.labels.paymentStatus}</h4>
              <p className="field-help">{en ? 'No payment required.' : 'Không cần thanh toán.'} · {paymentStatusLabel('paid', text)}</p>
            </div> : <div className="staff-payment-splits full">
              <div className="staff-list-head">
                <h4 id="staff-new-payments">{text.labels.paymentSplits}</h4>
                <button className="staff-payment-add secondary" type="button" onClick={addBookingPaymentSplit}>
                  <ButtonIconText icon={<Plus aria-hidden="true" size={14} />}>{text.actions.addSplit}</ButtonIconText>
                </button>
              </div>
              <div className="staff-payment-split-list">
                {booking.paymentSplits.map((split, index) => (
                  <div className="staff-payment-split-row" key={split.id}>
                    <select
                      aria-label={text.aria.paymentMethod}
                      value={split.payment_method}
                      onChange={(event) => updateBookingPaymentSplit(split.id, { payment_method: event.target.value as StaffPaymentMethod })}
                    >
                      {paymentMethods.map((method) => <option key={method} value={method}>{text.paymentMethods[method]}</option>)}
                    </select>
                    <input
                      aria-label={text.aria.paymentAmount}
                      inputMode="numeric"
                      placeholder="0 đ"
                      value={formatDongInput(split.amount)}
                      onChange={(event) => updateBookingPaymentSplit(split.id, { amount: dongDigits(event.target.value) })}
                    />
                    <button className="staff-payment-remove" aria-label={`${bookingText.removeSplit} ${index + 1}`} title={bookingText.removeSplit} type="button" onClick={() => removeBookingPaymentSplit(split.id)}>
                      <Trash2 aria-hidden="true" size={16} />
                    </button>
                  </div>
                ))}
              </div>
              <p className="field-help">
                {text.labels.paid} {formatVnd(bookingPaidTotal)} · {text.labels.remaining} {formatVnd(bookingRemainingTotal)}
                {' · '}
                {text.labels.status} {paymentStatusLabel(paymentStatusFromAmount(quote.total, bookingPaidTotal), text)}
              </p>
            </div>}
            <label>
              <span>{text.labels.orderStatus}{requiredMark}</span>
              <select required value={booking.orderStatus} onChange={(event) => setBooking({ ...booking, orderStatus: event.target.value as BookingForm['orderStatus'] })}>
                {orderStatuses.map((status) => <option key={status} value={status}>{text.orderStatuses[status]}</option>)}
              </select>
            </label>
          </div>
          <label className="staff-note-field">
            {bookingText.bookingNotes}
            <textarea value={booking.note} onChange={(event) => setBooking({ ...booking, note: event.target.value })} />
          </label>
          </section>
        </fieldset>
      </div>

      <div className="staff-card staff-summary-card staff-new-booking-summary">
        <div className="staff-card-heading">
          <h3>{text.labels.summary}</h3>
          {availabilityState === 'available' && validTime && <StaffBookingShareButton details={{ booking, quote }} language={resolvedLanguage} />}
        </div>
        {availabilityState === 'available' && validTime ? <StaffBookingSummary booking={booking} venueName={bookingVenueName} language={resolvedLanguage} text={text} quote={quote} /> : <p className="field-help" role="status">{availabilityState === 'checking' ? bookingText.checkingAvailability : en ? 'Choose an available date, arena and starting time to preview this booking.' : 'Chọn ngày, arena và giờ bắt đầu còn trống để xem trước đặt chỗ.'}</p>}
        {!isFreeTrial && <p className="field-help">{bookingText.durationHelp}</p>}
        {!isFreeTrial && <p className="field-help">{text.labels.rule}: {quote.ruleName} · {text.labels.discountType}: {quote.discountLabel}</p>}
        {!isFreeTrial && <fieldset className="staff-total-override" disabled={!canCreateOrders || saving}>
          <label className="staff-override-toggle"><input type="checkbox" checked={booking.overrideTotalEnabled} onChange={(event) => setBooking({ ...booking, overrideTotalEnabled: event.target.checked, overrideTotal: event.target.checked ? String(quote.total) : '', overrideReason: event.target.checked ? booking.overrideReason : '' })} /><span>{bookingText.overrideTotal}</span></label>
          {booking.overrideTotalEnabled && <>
            <label><span>{bookingText.finalTotal}{requiredMark}</span><input required min={0} max={2147483647} step={1} type="number" value={booking.overrideTotal} onChange={(event) => setBooking({ ...booking, overrideTotal: event.target.value })} /></label>
            <label><span>{bookingText.overrideReason}{requiredMark}</span><textarea required value={booking.overrideReason} onChange={(event) => setBooking({ ...booking, overrideReason: event.target.value })} /></label>
            <p className="field-help">{bookingText.overrideHelp}</p>
          </>}
        </fieldset>}
        {validTime && <p id={reason === unavailableMessage ? 'staff-booking-disabled-reason' : undefined} className="field-help staff-booking-availability" role="status" aria-live="polite">
          {availabilityState === 'available' ? bookingText.available : availabilityState === 'unavailable' ? unavailableMessage : availabilityState === 'error' ? bookingText.availabilityError : bookingText.checkingAvailability}
          {(availabilityState === 'error' || availabilityState === 'unavailable') && <button type="button" className="secondary" onClick={() => { setAvailability(null); setRetry((value) => value + 1) }}>{bookingText.retry}</button>}
        </p>}
        {status && <p className="notice compact-notice" role="status">{status}</p>}
        {reason && reason !== unavailableMessage && <p id="staff-booking-disabled-reason" className="field-help" role="status">{reason}</p>}
        <span className="staff-booking-confirm-control" title={reason || undefined} tabIndex={reason ? 0 : undefined} aria-describedby={reason ? 'staff-booking-disabled-reason' : undefined}>
        <button className={saving ? 'primary create-button loading' : 'primary create-button'} title={reason || undefined} disabled={Boolean(reason)} aria-describedby={reason ? 'staff-booking-disabled-reason' : undefined} type="button" onClick={createOrder}>
          {text.actions.confirmBooking}
        </button>
        </span>
      </div>
    </div>
  )
}
