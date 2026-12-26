'use client'

import { centreMallVenue } from '../../lib/centreMallEvent'
import { guestEmailIsValid, reservationPhone } from '../../lib/reservationContact'

import { needsBookingEmail } from '../../lib/bookingAccountContact'
import { ageBandFromBirthday, isMinorBirthday } from '../../lib/agePolicy'
import { getSupabase } from '../../lib/booking/client'
import { clearPendingTicketAccountBooking, writePendingTicketAccountBooking } from '../../lib/booking/pendingAccountBooking'
import {
  selectedTicketService
} from '../../lib/bookingStaticData'
import {
  Profile,
  TicketBookingConfirmation,
  splitPhoneNumber,
  ticketTypeLabel
} from '../../lib/bookingWidgetDomain'
import { trackTicketBookingCompleted, trackTicketCheckoutStarted } from '../../lib/googleAnalytics'
import { validateGuestTicketContact } from '../../lib/guestTicketBooking'
import { type TranslationMap } from '../../lib/i18n/loadTranslation'
import { clearGuestBookingEmailProof, guestEmailRequiredMessage, postGuestVerifiedBooking, verifyGuestBookingEmail } from '../../lib/guestBookingEmailClient'
import { buildTicketBookingRequest } from '../../lib/ticketBookingRequest'

export type TicketsActionContext = {
  setProfileEmail: React.Dispatch<React.SetStateAction<string>>
  setProfileCountryCode: React.Dispatch<React.SetStateAction<string>>
  setProfilePhone: React.Dispatch<React.SetStateAction<string>>
  setProfileName: React.Dispatch<React.SetStateAction<string>>
  setProfileSurname: React.Dispatch<React.SetStateAction<string>>
  setPendingGuestTicketClaim: React.Dispatch<React.SetStateAction<{ phone: string; reference: string; name?: string | undefined; date?: string | undefined } | null>>
  pendingGuestTicketClaim: { phone: string; reference: string; name?: string | undefined; date?: string | undefined } | null
  ticketConfirmation: import("../../lib/bookingWidgetDomain").TicketBookingConfirmation | null
  ticketDate: string
  ticketTime: string
  ticketType: import("../../lib/bookingStaticData").TicketType
  ticketPlayers: number
  ticketDuration: number
  ticketSpecialNote: string
  setPendingTicketAuthAction: React.Dispatch<React.SetStateAction<"book-after-login" | "claim-after-auth" | null>>
  goToLogin: () => void
  setLoginPromptOpen: React.Dispatch<React.SetStateAction<boolean>>
  updateAuthMode: (nextMode: "create" | "login") => void
  setActiveView: React.Dispatch<React.SetStateAction<import("../../components/AppSidebar").AppView>>
  setProfileStatus: React.Dispatch<React.SetStateAction<string>>
  bookingTicketsInFlightRef: React.RefObject<boolean>
  profile: import("../../lib/bookingWidgetDomain").Profile | null
  ticketTimeOptions: import("../../lib/booking/availability").BookingTimeOption[]
  paymentVoucherCode: string
  ticketVoucherRequestRef: React.RefObject<{ signature: string; id: string } | null>
  ticketDiscountCode: string
  showTicketStatus: (message: string, variant?: "error" | "info") => void
  text: TranslationMap
  validateTicketSelection: (activeProfile?: import("../../lib/bookingWidgetDomain").Profile | null) => boolean
  guestTicketContact: import("../../lib/guestTicketBooking").GuestTicketContact
  looseText: Record<string, string>
  setIsBookingTickets: React.Dispatch<React.SetStateAction<boolean>>
  consumeAppRateLimit: (action: "login_attempt" | "otp_request" | "booking_attempt" | "admin_destructive" | "password_reset" | "customer_invite" | "voucher_quote" | "staff_config_write", subject: string, setStatus?: (message: string) => void) => Promise<boolean>
  activeTicketDuration: number
  isSpecialTicketType: boolean
  currentTicketTotalPrice: number
  isHaDoBookingVenue: boolean
  isCentreMallTicket: boolean
  refreshCentreMallAvailability: () => void
  setTicketConfirmation: React.Dispatch<React.SetStateAction<import("../../lib/bookingWidgetDomain").TicketBookingConfirmation | null>>
  activeTicketArenaCount: number
  currentTicketUnitPrice: number
  appliedTicketLoyaltyPoints: number
  ticketDiscountQuote: import("../../lib/bookingWidgetDomain").TicketDiscountQuote | null
  currentTicketPricing: { arenaCount: number; durationBlocks: number; chargedPlayersPerBlock: number; chargedPlayerSpots: number; grossPrice: number; discountRate: number; discountAmount: number; totalPrice: number; baseUnitPrice: number; unitPrice: number; requiredSlots: number }
  ticketLoyaltyDiscountAmount: number
  setProfile: React.Dispatch<React.SetStateAction<import("../../lib/bookingWidgetDomain").Profile | null>>
  syncProfileEverywhere: (updatedProfile: import("../../lib/bookingWidgetDomain").Profile) => void
  setTicketLoyaltyRedemption: React.Dispatch<React.SetStateAction<import("../../lib/bookingWidgetDomain").TicketLoyaltyRedemption | null>>
  ticketLoyaltyRedeemValue: number
  showActionToast: (message: string) => void
  setTicketTime: React.Dispatch<React.SetStateAction<string>>
  setTicketUseLoyaltyPoints: React.Dispatch<React.SetStateAction<boolean>>
  setTicketLoyaltyPointsToRedeem: React.Dispatch<React.SetStateAction<string>>
  setTicketDiscountCode: React.Dispatch<React.SetStateAction<string>>
  setTicketDiscountQuote: React.Dispatch<React.SetStateAction<import("../../lib/bookingWidgetDomain").TicketDiscountQuote | null>>
  setTicketDiscountStatus: React.Dispatch<React.SetStateAction<string>>
  notifyMinorBookingCreated: (kind: "ticket" | "session", sessionId: string | null | undefined, sourceProfile: import("../../lib/bookingWidgetDomain").Profile | null) => Promise<void>
  loadSessions: (options?: { focusDate?: string | undefined }) => Promise<void>
}

/** Reads the calling render at action entry; requests and authorization retain their original snapshot. */
export function createBookingTicketsActions(getContext: () => TicketsActionContext) {
  function prefillProfileFromGuestTicketClaim(claimSource: { phone: string; reference?: string; name?: string; date?: string } | null) {
    const { setProfileCountryCode, setProfilePhone, setProfileName, setProfileSurname, setPendingGuestTicketClaim } = getContext()

    if (!claimSource?.phone) return

    const phoneParts = splitPhoneNumber(claimSource.phone)
    setProfileCountryCode(phoneParts.countryInput || '+84')
    setProfilePhone(phoneParts.localPhone)
    if (claimSource.name) {
      setProfileName(claimSource.name)
      setProfileSurname('')
    }
    if (claimSource.reference) {
      setPendingGuestTicketClaim({
        phone: claimSource.phone,
        reference: claimSource.reference,
        name: claimSource.name,
        date: claimSource.date,
      })
    }
  }

  function promptTicketLogin() {
    const {
      pendingGuestTicketClaim,
      ticketConfirmation,
      ticketDate,
      ticketTime,
      ticketType,
      ticketPlayers,
      ticketDuration,
      ticketSpecialNote,
      isHaDoBookingVenue,
      isCentreMallTicket,
      activeTicketArenaCount,
      setPendingTicketAuthAction,
      goToLogin,
    } = getContext()

    const claimSource = pendingGuestTicketClaim || (ticketConfirmation?.guestPhone ? {
      phone: ticketConfirmation.guestPhone,
      reference: ticketConfirmation.reference,
      name: ticketConfirmation.guestName,
      date: ticketConfirmation.date,
    } : null)

    const ticketAuthAction = claimSource?.phone && claimSource.reference
      ? 'claim-after-auth'
      : ticketDate && ticketTime
        ? 'book-after-login'
        : null
    if (ticketAuthAction === 'book-after-login') {
      writePendingTicketAccountBooking({
        venue: isCentreMallTicket ? centreMallVenue : isHaDoBookingVenue ? 'ha-do-centrosa' : 'cafe-des-stagiaires',
        arenaCount: activeTicketArenaCount,
        authMode: 'login',
        createdAt: Date.now(),
        ticketType,
        date: ticketDate,
        time: ticketTime,
        players: ticketPlayers,
        duration: ticketDuration,
        specialNote: ticketSpecialNote,
      })
    } else {
      clearPendingTicketAccountBooking()
    }
    setPendingTicketAuthAction(ticketAuthAction)
    prefillProfileFromGuestTicketClaim(claimSource)
    goToLogin()
  }

  function promptTicketCreateAccount() {
    const {
      pendingGuestTicketClaim,
      ticketConfirmation,
      ticketDate,
      ticketTime,
      ticketType,
      ticketPlayers,
      ticketDuration,
      ticketSpecialNote,
      isHaDoBookingVenue,
      isCentreMallTicket,
      activeTicketArenaCount,
      setPendingTicketAuthAction,
      setLoginPromptOpen,
      updateAuthMode,
      setActiveView,
      setProfileStatus,
    } = getContext()

    const claimSource = pendingGuestTicketClaim || (ticketConfirmation?.guestPhone ? {
      phone: ticketConfirmation.guestPhone,
      reference: ticketConfirmation.reference,
      name: ticketConfirmation.guestName,
      date: ticketConfirmation.date,
    } : null)

    const ticketAuthAction = claimSource?.phone && claimSource.reference
      ? 'claim-after-auth'
      : ticketDate && ticketTime
        ? 'book-after-login'
        : null
    if (ticketAuthAction === 'book-after-login') {
      writePendingTicketAccountBooking({
        venue: isCentreMallTicket ? centreMallVenue : isHaDoBookingVenue ? 'ha-do-centrosa' : 'cafe-des-stagiaires',
        arenaCount: activeTicketArenaCount,
        authMode: 'create',
        createdAt: Date.now(),
        ticketType,
        date: ticketDate,
        time: ticketTime,
        players: ticketPlayers,
        duration: ticketDuration,
        specialNote: ticketSpecialNote,
      })
    } else {
      clearPendingTicketAccountBooking()
    }
    setPendingTicketAuthAction(ticketAuthAction)
    prefillProfileFromGuestTicketClaim(claimSource)
    setLoginPromptOpen(false)
    updateAuthMode('create')
    setActiveView('profile')
    setProfileStatus('')
  }

  async function bookTickets(profileOverride?: Profile | null) {
    const {
      setProfileEmail,
      bookingTicketsInFlightRef,
      setProfileCountryCode,
      setProfilePhone,
      profile,
      ticketType,
      ticketTimeOptions,
      ticketTime,
      paymentVoucherCode, ticketVoucherRequestRef,
      ticketDiscountCode,
      showTicketStatus,
      text,
      validateTicketSelection,
      guestTicketContact,
      looseText,
      setIsBookingTickets,
      consumeAppRateLimit,
      ticketDate,
      ticketPlayers,
      activeTicketDuration,
      isSpecialTicketType,
      currentTicketTotalPrice,
      isHaDoBookingVenue,
      isCentreMallTicket,
      setTicketConfirmation,
      setPendingTicketAuthAction,
      activeTicketArenaCount,
      currentTicketUnitPrice,
      ticketSpecialNote,
      appliedTicketLoyaltyPoints,
      ticketDiscountQuote,
      currentTicketPricing,
      ticketLoyaltyDiscountAmount,
      setPendingGuestTicketClaim,
      setProfile,
      syncProfileEverywhere,
      setTicketLoyaltyRedemption,
      ticketLoyaltyRedeemValue,
      showActionToast,
      refreshCentreMallAvailability,
      setTicketTime,
      setTicketUseLoyaltyPoints,
      setTicketLoyaltyPointsToRedeem,
      setTicketDiscountCode,
      setTicketDiscountQuote,
      setTicketDiscountStatus,
      notifyMinorBookingCreated,
      loadSessions,
    } = getContext()

    if (bookingTicketsInFlightRef.current) return false

    let activeProfile = profileOverride === undefined ? profile : profileOverride

    const service = selectedTicketService(ticketType)
    const selectedTimeOption = ticketTimeOptions.find((option) => option.value === ticketTime)
    const normalizedTicketDiscountCode = ticketDiscountCode.trim().toUpperCase()

    if (activeProfile && ageBandFromBirthday(activeProfile.birthday) === 'under13') {
      showTicketStatus(text.under13BookingBlocked, 'error')
      return false
    }

    if (!validateTicketSelection(activeProfile) || !selectedTimeOption) return false

    if (!activeProfile && (!isCentreMallTicket || guestTicketContact.email?.trim()) && !guestEmailIsValid(guestTicketContact.email)) { showTicketStatus(text.emailRequired, 'error'); return false }
    const needsAccountPhone = Boolean(activeProfile && validateGuestTicketContact({ name: '', phone: activeProfile.phone || '' }, looseText).error)
    const needsAccountEmail = Boolean(!isCentreMallTicket && activeProfile && needsBookingEmail(activeProfile.email))
    if (needsAccountEmail && needsBookingEmail(guestTicketContact.email)) {
      showTicketStatus(text.emailRequired, 'error')
      return false
    }
    const guestContactValidation = !activeProfile || needsAccountPhone
      ? validateGuestTicketContact(guestTicketContact, looseText)
      : { normalizedPhone: '', error: '' }

    if (guestContactValidation.error) {
      showTicketStatus(guestContactValidation.error, 'error')
      return false
    }

    // Lock synchronously before the first server check, including same-tick clicks.
    bookingTicketsInFlightRef.current = true
    setIsBookingTickets(true)
    try {
      if (activeProfile && (needsAccountPhone || needsAccountEmail)) {
        const client = await getSupabase()
        const { data: auth } = await client.auth.getSession()
        const response = await fetch('/api/profile/booking-contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.session?.access_token || ''}` },
          body: JSON.stringify({
            ...(isCentreMallTicket ? { venue: centreMallVenue } : {}),
            ...(needsAccountPhone ? { phone: guestContactValidation.normalizedPhone } : {}),
            ...(needsAccountEmail ? { email: guestTicketContact.email?.trim() } : {}),
          }),
        })
        const { data, error } = await response.json()
        if (!response.ok || error || !data) {
          showTicketStatus(error?.message || text.ticketBookingError, 'error')
          return false
        }
        activeProfile = { ...activeProfile, phone: data.phone, email: data.email }
        setProfile(activeProfile)
        setProfileEmail(data.email || '')
        const phoneParts = splitPhoneNumber(data.phone || '')
        setProfileCountryCode(phoneParts.countryInput)
        setProfilePhone(phoneParts.localPhone)
        syncProfileEverywhere(activeProfile)
      }
      const allowed = await consumeAppRateLimit('booking_attempt', `${ticketType}:${ticketDate}:${ticketTime}`, (message) => showTicketStatus(message, 'error'))
      if (!allowed) return false

      const ticketAnalytics = {
        venue: isCentreMallTicket ? 'centre_mall_vo_van_kiet' as const : isHaDoBookingVenue ? 'ha_do_centrosa' as const : 'thao_dien' as const,
        ticketType,
        ticketLabel: ticketTypeLabel(ticketType, looseText),
        date: ticketDate,
        time: ticketTime,
        players: ticketPlayers,
        durationMinutes: activeTicketDuration,
        totalPrice: isSpecialTicketType ? 0 : currentTicketTotalPrice,
      }
      const matchContact = activeProfile
        ? isMinorBirthday(activeProfile.birthday) ? undefined : activeProfile
        : { email: guestTicketContact.email, phone: guestContactValidation.normalizedPhone }
      trackTicketCheckoutStarted(ticketAnalytics, matchContact)

      showTicketStatus(text.bookingTickets)
      setTicketConfirmation(null)

      const request = isCentreMallTicket ? {
        name: 'reserve_centre_mall_ticket' as const,
        args: {
          p_date: ticketDate, p_start_time: ticketTime, p_players: ticketPlayers,
          p_name: activeProfile?.full_name?.trim() || activeProfile?.nickname || guestTicketContact.name.trim() || looseText.guest || 'VRena',
          p_phone: activeProfile ? reservationPhone(activeProfile.phone || '') : guestContactValidation.normalizedPhone,
          p_email: activeProfile ? (needsBookingEmail(activeProfile.email) ? null : activeProfile.email) : guestTicketContact.email?.trim() || null,
          p_walk_in: false,
        },
      } : buildTicketBookingRequest({
        isHaDo: isHaDoBookingVenue,
        authenticated: Boolean(activeProfile),
        ticketType,
        date: ticketDate,
        time: ticketTime,
        durationMinutes: activeTicketDuration,
        players: ticketPlayers,
        arenaCount: activeTicketArenaCount,
        defaultGame: service.defaultGame,
        unitPrice: currentTicketUnitPrice,
        totalPrice: currentTicketTotalPrice,
        special: isSpecialTicketType,
        note: ticketSpecialNote,
        loyaltyPoints: appliedTicketLoyaltyPoints,
        discountCode: !isSpecialTicketType && (!isHaDoBookingVenue || ticketDiscountQuote) ? normalizedTicketDiscountCode : null,
        guestName: guestTicketContact.name,
        guestEmail: guestTicketContact.email,
        guestPhone: guestContactValidation.normalizedPhone,
      })
      if (paymentVoucherCode && !/^[A-Z2-9]{8}$/.test(paymentVoucherCode)) { showTicketStatus('Enter the 8-character voucher code.', 'error'); return false }
      const signature = JSON.stringify({ request, paymentVoucherCode })
      const requestId = ticketVoucherRequestRef.current?.signature === signature
        ? ticketVoucherRequestRef.current.id : crypto.randomUUID()
      ticketVoucherRequestRef.current = { signature, id: requestId }
      const email = guestTicketContact.email?.trim() || ''
      const phoneOnlyGuest = !activeProfile && isCentreMallTicket && !email
      const guestProof = !activeProfile && !phoneOnlyGuest ? await verifyGuestBookingEmail(email) : null
      if (!activeProfile && !phoneOnlyGuest && !guestProof) { showTicketStatus(''); return false }

      const client = await getSupabase()
      const { data, error } = guestProof || phoneOnlyGuest
        ? await postGuestVerifiedBooking({
            ...request,
            args: request.name === 'reserve_centre_mall_ticket' ? { ...request.args, p_request_id: requestId } : request.args,
            emailProof: guestProof ?? '',
            sourceUrl: window.location.origin + window.location.pathname,
            paymentVoucherCode: request.name !== 'reserve_centre_mall_ticket' ? paymentVoucherCode || undefined : undefined,
            paymentVoucherRequestId: requestId,
          })
        : request.name === 'reserve_centre_mall_ticket'
        ? await client.rpc(request.name, { ...request.args, p_request_id: requestId })
        : await (async () => {
          const { data: auth } = await client.auth.getSession()
          const response = await fetch('/api/bookings/tickets', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(auth.session?.access_token ? { Authorization: `Bearer ${auth.session.access_token}` } : {}),
            },
            body: JSON.stringify({ ...request, paymentVoucherCode: paymentVoucherCode || undefined, paymentVoucherRequestId: requestId, sourceUrl: window.location.origin + window.location.pathname }),
          })
          return response.json()
        })()
      if (guestProof && (!error || error.message === guestEmailRequiredMessage)) {
        clearGuestBookingEmailProof(email, guestProof)
      }
      if (isCentreMallTicket) refreshCentreMallAvailability()

      if (error) {
        const officialContact = isCentreMallTicket && error.message?.includes('VRena company emails')
        showTicketStatus(officialContact
          ? (document.documentElement.lang.startsWith('vi')
            ? 'Dùng thông tin cá nhân của khách. Nhân viên vui lòng mở lịch Centre Mall.'
            : 'Use the customer’s personal contact details. Staff can book through the Centre Mall staff calendar.')
          : isCentreMallTicket ? text.ticketBookingError : error.message || text.ticketBookingError, 'error')
        await loadSessions({ focusDate: ticketDate })
        return false
      }

      const booking = (data || {}) as {
        voucher_code?: string
        voucher_credit?: number
        amount_due?: number
        discount_amount?: number | null
        discount_code?: string | null
        loyalty_points_total?: number | null
        session_id?: string
        ticket_status?: string
        ticket_reference?: string
        ticket_total_price?: number | null
      }
      if (booking.ticket_status !== 'confirmed' || !booking.session_id || !booking.ticket_reference) {
        showTicketStatus(text.ticketBookingError, 'error')
        await loadSessions({ focusDate: ticketDate })
        return false
      }
      const confirmation: TicketBookingConfirmation = {
        voucherCode: booking.voucher_code, voucherCredit: booking.voucher_credit, amountDue: booking.amount_due,
        venue: isCentreMallTicket ? centreMallVenue : isHaDoBookingVenue ? 'ha-do-centrosa' : 'cafe-des-stagiaires',
        durationMinutes: activeTicketDuration,
        sessionId: booking.session_id || '',
        reference: booking.ticket_reference || '',
        ticketType,
        ticketLabel: ticketTypeLabel(ticketType, looseText),
        date: ticketDate,
        time: ticketTime,
        players: ticketPlayers,
        totalPrice: isSpecialTicketType
          ? 0
          : isHaDoBookingVenue && !isCentreMallTicket
            ? currentTicketTotalPrice
            : Math.max(0, Math.floor(Number(booking.ticket_total_price ?? currentTicketPricing.totalPrice) || 0)),
        guestPhone: activeProfile ? undefined : guestContactValidation.normalizedPhone,
        guestName: activeProfile ? undefined : guestTicketContact.name.trim() || undefined,
        discountCode: !isCentreMallTicket && !isSpecialTicketType
          ? !isHaDoBookingVenue ? normalizedTicketDiscountCode || undefined : activeProfile ? booking.discount_code || undefined : undefined
          : undefined,
        discountAmount: activeProfile && !isSpecialTicketType ? Math.max(0, Math.floor(Number(booking.discount_amount ?? 0) || 0)) : 0,
        loyaltyPointsRedeemed: activeProfile && !isSpecialTicketType ? appliedTicketLoyaltyPoints : 0,
        loyaltyDiscountAmount: activeProfile && !isSpecialTicketType ? ticketLoyaltyDiscountAmount : 0,
        manualDiscountReview: !isCentreMallTicket && !isHaDoBookingVenue,
      }

      if (!activeProfile && confirmation.guestPhone && confirmation.reference) {
        setPendingGuestTicketClaim({
          phone: confirmation.guestPhone,
          reference: confirmation.reference,
          name: confirmation.guestName,
          date: confirmation.date,
        })
      }

      if (isHaDoBookingVenue && activeProfile && booking.loyalty_points_total !== undefined && booking.loyalty_points_total !== null) {
        const nextPointsTotal = Math.max(0, Math.floor(Number(booking.loyalty_points_total) || 0))
        const nextProfile = { ...activeProfile, loyalty_points_total: nextPointsTotal }
        setProfile(nextProfile)
        syncProfileEverywhere(nextProfile)
        setTicketLoyaltyRedemption((current) => current
          ? { ...current, loyalty_points_total: nextPointsTotal }
          : { loyalty_points_total: nextPointsTotal, redeem_value_vnd_per_point: ticketLoyaltyRedeemValue })
      }

      clearPendingTicketAccountBooking()
      setPendingTicketAuthAction(null)
      setTicketConfirmation(confirmation)
      trackTicketBookingCompleted({
        ...ticketAnalytics,
        transactionId: confirmation.reference || confirmation.sessionId,
        bookingId: confirmation.sessionId,
      }, matchContact)
      const bookingCreatedMessage = text.bookingConfirmed
      showTicketStatus(bookingCreatedMessage)
      showActionToast(bookingCreatedMessage)
      setTicketTime('')
      setTicketUseLoyaltyPoints(true)
      setTicketLoyaltyPointsToRedeem('')
      setTicketDiscountCode('')
      setTicketDiscountQuote(null)
      setTicketDiscountStatus('')
      await notifyMinorBookingCreated('ticket', confirmation.sessionId, activeProfile)
      await loadSessions({ focusDate: ticketDate })
      return true
    } catch (error) {
      showTicketStatus(error instanceof Error ? error.message : text.ticketBookingError, 'error')
      return false
    } finally {
      bookingTicketsInFlightRef.current = false
      setIsBookingTickets(false)
    }
  }

  return { prefillProfileFromGuestTicketClaim, promptTicketLogin, promptTicketCreateAccount, bookTickets }
}
