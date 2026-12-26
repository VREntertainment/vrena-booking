'use client'

import BookingDirections from './BookingDirections'

import dynamic from 'next/dynamic'
import PaymentVoucherCheckout from './PaymentVoucherCheckout'
import { birthdayPackages, birthdayPackageById, birthdayPackageNote, withoutBirthdayPackageNote } from '../lib/birthdayPackages'
import { birthdayPackageCopy } from '../lib/birthdayPackageCopy'
import { ArrowRight, X } from 'lucide-react'
import { centreMallPaymentText, centreMallVenue } from '../lib/centreMallEvent'
import { ticketClarityCopy } from '../lib/ticketClarityCopy'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CONSENT_CHANGE_EVENT } from '../lib/googleAnalytics'
import { measureOpenAiTicketView } from '../lib/openAiAds'
import type { GuestTicketContact } from '../lib/guestTicketBooking'
import { bookingDurationCopy } from '../lib/bookingDurationCopy'
import { familyTournamentCopy, familyTournamentDay, familyTournamentEnd, familyTournamentStart, familyTournamentVenue } from '../lib/familyTournament'
import { spatialOpsTournamentDay, spatialOpsTournamentEnd, spatialOpsTournamentStart } from '../lib/spatialOpsTournament'
import { vietnamClock } from '../lib/booking/arenaAvailability'
import type { LanguageCode } from '../lib/i18n/languages'
import ContactChannels from './ContactChannels'
import type { TicketBookingConfirmation } from '../lib/bookingWidgetDomain'
const BookingCalendarDialog = dynamic(() => import('./BookingCalendarDialog'), { ssr: false })
import BookingGuestDialog from './BookingGuestDialog'
import BookingPhoneDialog from './BookingPhoneDialog'
import GuestTicketContactPanel from './GuestTicketContactPanel'

const ShortDateInput = dynamic(() => import('./ShortDateInput'), { ssr: false })

function localDateString(date = new Date()) {
  return vietnamClock(date).date
}

function formatTicketDateDisplay(dateValue: string, language: LanguageCode, includeWeekday = false) {
  if (!dateValue) return ''

  return new Date(`${dateValue}T12:00:00`).toLocaleDateString(language, {
    day: 'numeric',
    month: 'short',
    ...(includeWeekday ? { weekday: 'short' as const } : {}),
  })
}

type TicketType = 'individual' | 'birthday' | 'corporate'

type TicketService = {
  id: TicketType
  duration: number
  minPlayers: number
  maxPlayers: number
  arenaCount: 1 | 2
  defaultGame: string
}

type TicketTimeOption = {
  value: string
  label: string
}

const tournamentHoldOption = 'tournament-hold'
const tournamentHolds = [
  { event: 'family', date: familyTournamentDay, start: familyTournamentStart, end: familyTournamentEnd },
  { event: 'spatial-ops', date: spatialOpsTournamentDay, start: spatialOpsTournamentStart, end: spatialOpsTournamentEnd },
]

type TicketPricingSummary = {
  unitPrice: number
  durationBlocks: number
  chargedPlayersPerBlock: number
  chargedPlayerSpots: number
  discountRate: number
  discountAmount: number
  grossPrice: number
}


type GuestTicketAction = 'create-account' | 'guest'
type TicketStatusVariant = 'info' | 'error'
type GuestTicketActionPreparation = 'ready' | 'blocked'

export type TicketBookingViewProps = {
  eventBooking?: { firstDay: string; lastDay: string; games: string[] }
  text: Record<string, string>
  language: LanguageCode
  isLoggedIn: boolean
  isAuthLoading: boolean
  needsAccountEmail: boolean
  needsAccountPhone: boolean
  manualDiscountReview: boolean
  singleArenaOnly: boolean
  gameGuideTrigger: ReactNode
  tariffTrigger: ReactNode
  ticketServices: TicketService[]
  ticketType: TicketType
  ticketDate: string
  ticketTime: string
  ticketPlayers: number
  ticketStatus: string
  ticketStatusVariant: TicketStatusVariant
  birthdayPackageId: string
  onBirthdayPackageChange: (id: string) => void
  ticketSpecialNote: string
  isBookingTickets: boolean
  isLoadingTicketLoyalty: boolean
  ticketConfirmation: TicketBookingConfirmation | null
  ticketDurationOptions: number[]
  ticketTimeOptions: TicketTimeOption[]
  ticketPlayerOptions: number[]
  activeTicketDuration: number
  ticketPriceBlockMinutes: number
  activeTicketArenaCount: number
  currentTicketPricing: TicketPricingSummary
  currentTicketUnitPrice: number
  currentTicketTotalPrice: number
  isCheckingTicketDiscount: boolean
  ticketDiscountAmount: number
  paymentVoucherCode: string
  onPaymentVoucherCodeChange: (code: string) => void
  paymentVoucherVenue: string
  ticketDiscountCode: string
  ticketDiscountStatus: string
  ticketDiscountSource: 'automatic' | 'voucher'
  loyaltyDiscountAmount: number
  loyaltyPointsBalance: number
  loyaltyPointsToRedeem: string
  loyaltyRedeemValue: number
  estimatedLoyaltyPointsEarned: number
  estimatedLoyaltyReductionValue: number
  maxLoyaltyPointsToRedeem: number
  useLoyaltyPoints: boolean
  onTicketTypeChange: (value: TicketType) => void
  onTicketDateChange: (value: string) => void
  onTicketTimeChange: (value: string) => void
  onTicketDurationChange: (value: number) => void
  onTicketArenaCountChange: (value: number) => void
  onTicketPlayersChange: (value: number) => void
  onTicketSpecialNoteChange: (value: string) => void
  onTicketDiscountCodeChange: (value: string) => void
  onTicketUseLoyaltyPointsChange: (checked: boolean) => void
  onTicketLoyaltyPointsChange: (value: string) => void
  onBookTickets: () => Promise<boolean>
  onValidateTicketSelection: () => boolean
  onPrepareGuestTicketAction: () => Promise<GuestTicketActionPreparation>
  onPromptLogin: () => void
  onPromptCreateAccount: () => void
  formatShortDate: (dateValue: string, language: LanguageCode) => string
  formatVnd: (value: number) => string
  ticketTypeLabel: (ticketType: TicketType, text: Record<string, string>) => string
  ticketTypeDescription: (ticketType: TicketType, text: Record<string, string>) => string
  ticketUnitFormulaText: (text: Record<string, string>, unitPrice: number, players: number, arenaCount: number) => string
  guestTicketContact: GuestTicketContact
  onGuestTicketContactChange: (contact: GuestTicketContact) => void
}

export default function TicketBookingView({
  eventBooking,
  text,
  language,
  isLoggedIn,
  isAuthLoading,
  needsAccountEmail,
  needsAccountPhone,
  manualDiscountReview,
  singleArenaOnly,
  tariffTrigger,
  ticketServices,
  ticketType,
  ticketDate,
  ticketTime,
  ticketPlayers,
  ticketStatus,
  ticketStatusVariant,
  birthdayPackageId,
  onBirthdayPackageChange,
  ticketSpecialNote,
  isBookingTickets,
  isLoadingTicketLoyalty,
  ticketConfirmation,
  ticketDurationOptions,
  ticketTimeOptions,
  ticketPlayerOptions,
  activeTicketDuration,
  activeTicketArenaCount,
  currentTicketPricing,
  currentTicketTotalPrice,
  isCheckingTicketDiscount,
  ticketDiscountAmount,
  paymentVoucherCode, onPaymentVoucherCodeChange, paymentVoucherVenue: ticketVenue,
  ticketDiscountCode,
  ticketDiscountStatus,
  ticketDiscountSource,
  loyaltyDiscountAmount,
  loyaltyPointsBalance,
  loyaltyPointsToRedeem,
  estimatedLoyaltyPointsEarned,
  maxLoyaltyPointsToRedeem,
  useLoyaltyPoints,
  onTicketTypeChange,
  onTicketDateChange,
  onTicketTimeChange,
  onTicketDurationChange,
  onTicketArenaCountChange,
  onTicketPlayersChange,
  onTicketSpecialNoteChange,
  onTicketDiscountCodeChange,
  onTicketUseLoyaltyPointsChange,
  onTicketLoyaltyPointsChange,
  onBookTickets,
  onValidateTicketSelection,
  onPrepareGuestTicketAction,
  onPromptLogin,
  onPromptCreateAccount,
  formatShortDate,
  formatVnd,
  ticketTypeLabel,
  guestTicketContact,
  onGuestTicketContactChange,
}: TicketBookingViewProps) {
  const [guestTicketContactOpen, setGuestTicketContactOpen] = useState(false)
  const [accountContactNeeds, setAccountContactNeeds] = useState<{ phone: boolean; email: boolean } | null>(null)
  const [guestTicketAction, setGuestTicketAction] = useState<GuestTicketAction | null>(null)
  const guestTicketActionInFlightRef = useRef(false)
  const clarity = ticketClarityCopy[language]
  const tournamentHold = ticketVenue === familyTournamentVenue
    ? tournamentHolds.find(hold => hold.date === ticketDate)
    : undefined
  const tournamentHoldLabel = tournamentHold
    ? `${tournamentHold.start}–${tournamentHold.end} · ${familyTournamentCopy[language].hosting}`
    : ''
  const displayedTimeOptions = [...ticketTimeOptions]
  if (tournamentHold) {
    const nextAvailableIndex = displayedTimeOptions.findIndex(option => option.value >= tournamentHold.end)
    displayedTimeOptions.splice(nextAvailableIndex < 0 ? displayedTimeOptions.length : nextAvailableIndex, 0, {
      value: tournamentHoldOption,
      label: tournamentHoldLabel,
    })
  }
  const birthdayCopy = birthdayPackageCopy[language]
  const birthdayPackage = birthdayPackageById(birthdayPackageId)
  const isSpecialTicket = ticketType !== 'individual'
  const ticketTotalDisplay = birthdayPackage ? formatVnd(birthdayPackage.price) : isSpecialTicket ? clarity.quote : formatVnd(currentTicketTotalPrice)
  const confirmationPending = isLoggedIn && !manualDiscountReview && !isSpecialTicket && useLoyaltyPoints && isLoadingTicketLoyalty
  const showLoyaltyTools = isLoggedIn && !isSpecialTicket && !manualDiscountReview && loyaltyPointsBalance > 0
  const specialTicketServices = ticketServices.filter((service) => service.id !== 'individual')
  const showDiscountedTotal = !isSpecialTicket && currentTicketPricing.grossPrice > currentTicketTotalPrice
  const ticketTotalReductionLabel = !isSpecialTicket && ticketDiscountAmount > 0
    ? ticketDiscountSource === 'automatic' && currentTicketPricing.discountRate > 0
      ? `-${Math.round(currentTicketPricing.discountRate * 100)}%`
      : `-${formatVnd(ticketDiscountAmount)}`
    : ''
  const ticketDateDisplay = ticketDate === localDateString()
    ? text.ticketTodayDateLabel.replace('{date}', formatTicketDateDisplay(ticketDate, language))
    : formatTicketDateDisplay(ticketDate, language, true)

  const endMinutes = Number(ticketTime.slice(0, 2)) * 60 + Number(ticketTime.slice(3, 5)) + activeTicketDuration
  const endTime = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`
  const reservationSummary = <div className="ticket-confirmation-grid" aria-label={text.bookingSummary || 'Booking summary'}><span>{formatShortDate(ticketDate, language)}</span><span>{ticketTime}–{endTime}</span><span>{ticketPlayers} {text.players}</span><strong>{ticketTotalDisplay}</strong></div>

  useEffect(() => {
    if (ticketVenue !== 'ha-do-centrosa' && ticketVenue !== 'cafe-des-stagiaires') return
    const venue = ticketVenue === 'ha-do-centrosa' ? 'ha_do_centrosa' : 'thao_dien'
    const measure = () => measureOpenAiTicketView(venue, ticketType)
    measure()
    window.addEventListener(CONSENT_CHANGE_EVENT, measure)
    return () => window.removeEventListener(CONSENT_CHANGE_EVENT, measure)
  }, [ticketVenue, ticketType])

  function handleBookTicketsClick() {
    if (!onValidateTicketSelection()) return
    setAccountContactNeeds(isLoggedIn && (needsAccountPhone || needsAccountEmail) ? { phone: needsAccountPhone, email: needsAccountEmail } : null)
    setGuestTicketContactOpen(true)
  }

  function handleCloseGuestTicketContact() {
    setGuestTicketContactOpen(false)
  }

  async function handleGuestTicketAction(action: GuestTicketAction) {
    if (guestTicketActionInFlightRef.current || isBookingTickets) return
    guestTicketActionInFlightRef.current = true
    setGuestTicketAction(action)
    try {
      if (action === 'create-account') { setGuestTicketContactOpen(false); onPromptCreateAccount(); return }
      if (await onPrepareGuestTicketAction() !== 'ready') return

      const booked = await onBookTickets()
      if (!booked) return

      setGuestTicketContactOpen(false)

    } finally {
      guestTicketActionInFlightRef.current = false
      setGuestTicketAction(null)
    }
  }

  return (
    <section className={`section tickets-section ticket-streamlined${ticketConfirmation ? ' ticket-confirmed' : ''}`}>
      <>
          <div className="ticket-flow-grid">
            <div className="ticket-form-panel">
              {isSpecialTicket && (
                <div className="ticket-fast-path-summary">
                  <div>
                    <strong>{ticketTypeLabel(ticketType, text)}</strong>
                  </div>
                  <button className="secondary small-button" type="button" onClick={() => onTicketTypeChange('individual')}>
                    {text.ticketUseIndividual}
                  </button>
                </div>
              )}

              {ticketType === 'birthday' && (
                <div className="birthday-package-selection">
                  <label htmlFor="birthday-package">{birthdayCopy.label}</label>
                  <select id="birthday-package" value={birthdayPackageId} onChange={event => onBirthdayPackageChange(event.target.value)} disabled={isBookingTickets}>
                    <option value="">{birthdayCopy.custom}</option>
                    {birthdayPackages.map(item => <option key={item.id} value={item.id}>{item.name} · {birthdayCopy.duration} · {item.players} {text.players} · {formatVnd(item.price)}</option>)}
                  </select>

                </div>
              )}
              <div className="form-grid compact-form-grid ticket-form-grid">
                <div className="ticket-control ticket-control-date">
                  <label>{text.date}</label>
                  <ShortDateInput
                    ariaLabel={text.date}
                    displayValueOverride={ticketDateDisplay}
                    language={language}
                    onChange={onTicketDateChange}
                    placeholder={text.chooseDate}
                    value={ticketDate}
                    min={eventBooking?.firstDay}
                    max={eventBooking?.lastDay}
                  />
                </div>
                <div className="ticket-control ticket-control-time" data-tournament={tournamentHold?.event}>
                  <label htmlFor="ticket-available-time">{text.availableTime}</label>
                  <select id="ticket-available-time" aria-describedby={tournamentHold ? 'ticket-tournament-hold' : undefined} value={ticketTime} onChange={(event) => onTicketTimeChange(event.target.value)}>
                    <option value="">{text.chooseTime}</option>
                    {displayedTimeOptions.map((option) => (
                      <option key={option.value} value={option.value} disabled={option.value === tournamentHoldOption} className={option.value === tournamentHoldOption ? 'ticket-tournament-option' : undefined}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {tournamentHold && <p className="ticket-tournament-hold" id="ticket-tournament-hold">{tournamentHoldLabel}</p>}
                </div>
                <div className="ticket-control ticket-control-duration">
                  <label htmlFor="ticket-duration">{clarity.duration}</label>
                  <select
                    disabled={ticketDurationOptions.length === 0}
                    id="ticket-duration"
                    value={ticketDurationOptions.includes(activeTicketDuration) ? activeTicketDuration : ''}
                    onChange={(event) => onTicketDurationChange(Number(event.target.value))}
                  >
                    {ticketDurationOptions.length === 0 && (
                      <option value="">{text.noAvailableDuration}</option>
                    )}
                    {ticketDurationOptions.map((duration) => (
                      <option key={duration} value={duration}>
                        {duration} min
                      </option>
                    ))}
                  </select>
                </div>
                <div className="ticket-control ticket-control-players">
                  <label htmlFor="ticket-player-count">{text.numberOfPlayers}</label>
                  <select id="ticket-player-count" value={ticketPlayers} onChange={(event) => onTicketPlayersChange(Number(event.target.value))}>
                    {ticketPlayerOptions.map((count) => (
                      <option key={count} value={count}>
                        {count} {count === 1 ? text.ticketFormulaPlayer : text.players}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="ticket-control ticket-control-arenas">
                  <label htmlFor="ticket-arena-count">{text.ticketArenaCountLabel}</label>
                  <select
                    disabled={singleArenaOnly}
                    id="ticket-arena-count"
                    aria-describedby="ticket-arena-recommendation"
                    value={activeTicketArenaCount}
                    onChange={(event) => onTicketArenaCountChange(Number(event.target.value))}
                  >
                    <option value={1}>{text.ticketOneArenaChoice}</option>
                    {!singleArenaOnly && <option value={2}>{text.ticketTwoArenasChoice}</option>}
                  </select>
                  <p className="field-help" id="ticket-arena-recommendation" aria-live="polite">
                    {activeTicketArenaCount === 1
                      ? ticketPlayers <= (singleArenaOnly ? 8 : 4) ? text.ticketArenaTogether : singleArenaOnly ? text.ticketArenaTakeTurns : text.ticketArenaRecommendTwo
                      : ticketPlayers <= 4 ? text.ticketArenaExtraSpace : ticketPlayers <= 8 ? text.ticketArenasTogether : text.ticketArenasTakeTurns}
                  </p>
                </div>
              </div>

              {!eventBooking && !isSpecialTicket && (
                <details className="ticket-voucher-details">
                  <summary>{text.ticketDiscountCodeLabel}{ticketDiscountCode ? ` · ${ticketDiscountCode}` : ''}</summary>
                  <label className="ticket-discount-code-field">
                    <span>{text.ticketDiscountCodeLabel}</span>
                    <input
                      maxLength={64}
                      autoCapitalize="characters"
                      autoComplete="off"
                      inputMode="text"
                      placeholder={text.ticketDiscountCodePlaceholder}
                      value={ticketDiscountCode}
                      onChange={(event) => onTicketDiscountCodeChange(event.target.value)}
                    />
                    {manualDiscountReview && <small>{text.ticketCafeDiscountConfirmationNote}</small>}
                    {(isCheckingTicketDiscount || ticketDiscountStatus) && (
                      <small>{isCheckingTicketDiscount ? text.ticketDiscountCodeChecking : ticketDiscountStatus}</small>
                    )}
                  </label>
                </details>
              )}

              {isSpecialTicket && (
                <details className="ticket-extras">
                  <summary>{clarity.requests}</summary>
                <label className="ticket-special-note-field">
                  <span>{text.ticketSpecialNoteLabel}</span>
                  <textarea
                    disabled={isAuthLoading || isBookingTickets || guestTicketAction !== null}
                    maxLength={birthdayPackage ? 500 - birthdayPackageNote(birthdayPackage).length - 1 : 500}
                    onChange={(event) => onTicketSpecialNoteChange(birthdayPackage ? `${birthdayPackageNote(birthdayPackage)}\n${event.target.value}` : event.target.value)}
                    placeholder={text.ticketSpecialNotePlaceholder}
                    value={birthdayPackage ? withoutBirthdayPackageNote(ticketSpecialNote) : ticketSpecialNote}
                  />
                </label>
                </details>
              )}

              {!eventBooking && (!isSpecialTicket || birthdayPackage) && <PaymentVoucherCheckout code={paymentVoucherCode} onChange={onPaymentVoucherCodeChange} venue={ticketVenue} total={birthdayPackage?.price ?? currentTicketTotalPrice} language={language} />}

              <div className="ticket-price-summary">
                {showLoyaltyTools && (
                  <div className="ticket-loyalty-redemption">
                    <div className="ticket-loyalty-heading">
                      <label className="ticket-loyalty-toggle">
                        <input checked={useLoyaltyPoints} onChange={(event) => onTicketUseLoyaltyPointsChange(event.target.checked)} type="checkbox" />
                        <span>{text.ticketUseLoyaltyPoints}</span>
                      </label>
                      <span className="ticket-loyalty-balance" role="status">
                        {isLoadingTicketLoyalty ? text.ticketLoyaltyLoading : text.ticketLoyaltyAvailableBalance.replace('{points}', String(loyaltyPointsBalance))}
                      </span>
                    </div>
                    {useLoyaltyPoints && maxLoyaltyPointsToRedeem > 0 && (
                      <div className="ticket-loyalty-details">
                        <label className="ticket-loyalty-input">
                          <span>{text.ticketLoyaltyPointsToUse}</span>
                          <input inputMode="numeric" max={maxLoyaltyPointsToRedeem} min={0}
                            onChange={(event) => onTicketLoyaltyPointsChange(event.target.value)} type="number" value={loyaltyPointsToRedeem} />
                        </label>
                        {loyaltyDiscountAmount > 0 && <div className="ticket-discount-line"><strong>-{formatVnd(loyaltyDiscountAmount)}</strong></div>}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="ticket-checkout-action">
                <div className="ticket-mobile-total" aria-live="polite">
                  <span>{birthdayPackage ? birthdayCopy.label : text.totalPrice}{ticketTotalReductionLabel && ` · ${ticketTotalReductionLabel}`}</span>
                  {showDiscountedTotal && <small className="ticket-total-original">{formatVnd(currentTicketPricing.grossPrice)}</small>}
                  <strong>{ticketTotalDisplay}</strong>
                  <small>{eventBooking ? centreMallPaymentText(language) : isSpecialTicket ? clarity.confirm : clarity.pay}</small>
                </div>
                <button
                  className={isBookingTickets ? 'secondary create-button loading' : 'secondary create-button'}
                  disabled={isAuthLoading || isBookingTickets || guestTicketAction !== null}
                  type="button"
                  onClick={handleBookTicketsClick}
                >
                  {isBookingTickets
                    ? text.bookingTickets
                    : text.bookTickets}
                  {!isBookingTickets && <ArrowRight size={20} aria-hidden="true" />}
                </button>
              </div>
              {ticketStatus && <p className={ticketStatusVariant === 'error' ? 'notice ticket-status-message ticket-status-error' : 'notice ticket-status-message'}>{ticketStatus}</p>}
            </div>

            <details className="ticket-duration-information ticket-extras">
              <summary>{clarity.help}</summary>
              <div className="ticket-help-content">
                <div className="ticket-quick-actions">{tariffTrigger}</div>
                {eventBooking ? <p className="field-help">{eventBooking.games.join(' · ')}</p> : <p className="field-help">{ticketType === 'birthday' ? birthdayCopy.note : bookingDurationCopy[language].hint}</p>}
                {isSpecialTicket && <p className="field-help">{text.ticketSpecialBookingNote}</p>}
                <p className="field-help">{eventBooking ? centreMallPaymentText(language) : text.sessionTariffPayment}</p>
                {ticketType === 'birthday' && <p className="field-help">{text.birthdayTicketDescription}</p>}
                {!eventBooking && <ContactChannels venue={manualDiscountReview ? 'cafe-des-stagiaires' : 'ha-do-centrosa'} className="ticket-venue-contact" label={text.contactUs} showPhone={false} />}
              </div>
            </details>
            {!eventBooking && <div className="ticket-type-list ticket-event-options">
              <div className="ticket-service-grid">
                {specialTicketServices.map((service) => (
                  <button
                    className={ticketType === service.id ? 'ticket-service-card active' : 'ticket-service-card'}
                    key={service.id}
                    type="button"
                    onClick={() => onTicketTypeChange(service.id)}
                  >
                    <strong>{ticketTypeLabel(service.id, text)}</strong>
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>}
          </div>

          <div id="vrena-ticket-privacy-choices-slot" />

          {isLoggedIn && accountContactNeeds && guestTicketContactOpen && <BookingPhoneDialog
            summary={reservationSummary} language={language} text={text} phone={guestTicketContact.phone}
            needsPhone={accountContactNeeds.phone} needsEmail={accountContactNeeds.email} email={guestTicketContact.email || ''}
            onEmailChange={email => onGuestTicketContactChange({ ...guestTicketContact, email })}
            onPhoneChange={phone => onGuestTicketContactChange({ ...guestTicketContact, phone })}
            onConfirm={onBookTickets} onClose={handleCloseGuestTicketContact}
            busy={isBookingTickets} confirmationPending={confirmationPending} error={ticketStatusVariant === 'error' ? ticketStatus : ''} />}
          {(!isLoggedIn || !accountContactNeeds) && guestTicketContactOpen && (
            <BookingGuestDialog title={text.confirmReservation} busy={isBookingTickets || guestTicketAction !== null} onClose={handleCloseGuestTicketContact}>
                <button aria-label={text.close} className="modal-close" type="button" disabled={isBookingTickets || guestTicketAction !== null} onClick={handleCloseGuestTicketContact}>
                  <X aria-hidden="true" size={18} />
                </button>
                    <h2>{text.confirmReservation}</h2>
                    {reservationSummary}
                    {!isLoggedIn && <GuestTicketContactPanel
                      emailOptional={Boolean(eventBooking)} contact={guestTicketContact}
                      disabled={isAuthLoading || isBookingTickets || guestTicketAction !== null}
                      estimatedLoyaltyPointsEarned={estimatedLoyaltyPointsEarned}
                      onChange={onGuestTicketContactChange}
                      onPromptLogin={() => {
                        setGuestTicketContactOpen(false)
                        onPromptLogin()
                      }}
                      text={text}
                    />}
                    {confirmationPending && <p className="notice ticket-status-message" role="status">{text.ticketLoyaltyLoading}</p>}
                    {ticketStatus && <p className={ticketStatusVariant === 'error' ? 'notice ticket-status-message ticket-status-error' : 'notice ticket-status-message'}>{ticketStatus}</p>}
                    <div className="guest-ticket-actions">
                      {isLoggedIn && <button type="button" className="primary create-button" disabled={isBookingTickets || confirmationPending} aria-busy={isBookingTickets || confirmationPending} onClick={async () => { if (await onBookTickets()) setGuestTicketContactOpen(false) }}>{text.confirmReservation}</button>}
                      {!isLoggedIn && <>
                      <button
                        className={isBookingTickets && guestTicketAction === 'create-account' ? 'primary create-button loading' : 'primary create-button'}
                        disabled={isAuthLoading || isBookingTickets || guestTicketAction !== null}
                        type="button"
                        onClick={() => void handleGuestTicketAction('create-account')}
                      >
                        {isBookingTickets && guestTicketAction === 'create-account' ? text.bookingTickets : text.createAccount}
                      </button>
                      <button
                        className={isBookingTickets && guestTicketAction === 'guest' ? 'primary create-button loading' : 'primary create-button'}
                        disabled={isAuthLoading || isBookingTickets || guestTicketAction !== null}
                        type="button"
                        onClick={() => void handleGuestTicketAction('guest')}
                      >
                        {isBookingTickets && guestTicketAction === 'guest' ? text.bookingTickets : text.confirmReservation}
                      </button>
                      </>}
                    </div>
            </BookingGuestDialog>
          )}

          {ticketConfirmation && (
            <div className="ticket-confirmation">
              <BookingCalendarDialog key={ticketConfirmation.sessionId} language={language} booking={{ id: ticketConfirmation.sessionId, reference: ticketConfirmation.reference, date: ticketConfirmation.date, time: ticketConfirmation.time, durationMinutes: ticketConfirmation.durationMinutes, venue: ticketConfirmation.venue, hasAccount: isLoggedIn, title: `VRena · ${ticketConfirmation.ticketLabel}` }} />
              <div>
                <span>{text.bookingConfirmed}</span>{' '}
                <strong>{ticketConfirmation.ticketLabel}</strong>
              </div>
              <BookingDirections venue={ticketConfirmation.venue} />
              <p>{ticketConfirmation.venue === centreMallVenue ? centreMallPaymentText(language) : text.sessionTariffPayment}</p>
              <div className="ticket-confirmation-grid">
                {ticketConfirmation.voucherCode && <p>{language === 'vi' ? 'Voucher đã sử dụng' : 'Voucher applied'}: <strong>{ticketConfirmation.voucherCode} · {formatVnd(ticketConfirmation.voucherCredit || 0)}</strong><br />{language === 'vi' ? 'Còn phải trả' : 'Remaining to pay'}: <strong>{formatVnd(ticketConfirmation.amountDue || 0)}</strong></p>}
                <span>{formatShortDate(ticketConfirmation.date, language)}</span>
                <span>{ticketConfirmation.time}</span>
                <span>{ticketConfirmation.players} {text.players}</span>
                <span>{ticketConfirmation.ticketType === 'individual' ? formatVnd(ticketConfirmation.totalPrice) : text.ticketPriceToConfirm}</span>
              </div>
              {ticketConfirmation.ticketType === 'individual' && Boolean(ticketConfirmation.loyaltyPointsRedeemed && ticketConfirmation.loyaltyDiscountAmount) && (
                <p>
                  {text.ticketLoyaltyRedeemed}: <strong>{ticketConfirmation.loyaltyPointsRedeemed} {text.loyaltyPoints}</strong> (-{formatVnd(ticketConfirmation.loyaltyDiscountAmount || 0)})
                </p>
              )}
              {ticketConfirmation.ticketType === 'individual' && Boolean(ticketConfirmation.discountCode && (ticketConfirmation.discountAmount || ticketConfirmation.manualDiscountReview)) && (
                <p>
                  {text.ticketDiscountCodeSummary}: <strong>{ticketConfirmation.discountCode}</strong> {Boolean(ticketConfirmation.discountAmount) && <> (-{formatVnd(ticketConfirmation.discountAmount || 0)})</>}
                  {ticketConfirmation.manualDiscountReview && <><br />{text.ticketCafeDiscountConfirmationNote}</>}
                </p>
              )}
              {ticketConfirmation.reference && (
                <p>
                  {text.bookingReference}: <strong>{ticketConfirmation.reference}</strong>
                </p>
              )}
              {ticketConfirmation.guestPhone && (
                <p>
                  {text.guestTicketResumeHint
                    .replace('{phone}', ticketConfirmation.guestPhone)
                    .replace('{reference}', ticketConfirmation.reference || '-')}
                </p>
              )}
              {!isLoggedIn && (
                <div className="guest-ticket-next-steps">
                  <strong>{text.guestTicketSavedTitle}</strong>
                  <span>{text.guestTicketSavedBody}</span>
                  <button className="secondary small-button" type="button" onClick={onPromptCreateAccount}>
                    {text.createAccount}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
    </section>
  )
}
