'use client'

import { customerBookingDurations } from '../../lib/customerBookingDurations'
import { validateGuestTicketContact } from '../../lib/guestTicketBooking'
import { ageBandFromBirthday } from '../../lib/agePolicy'
import { getSupabase } from '../../lib/booking/client'
import { displayName } from '../../lib/bookingWidgetDomain'
import { type TranslationMap } from '../../lib/i18n/loadTranslation'

export type SessionBookingActionContext = {
  isHaDoBookingVenue: boolean
  setCreateStatus: React.Dispatch<React.SetStateAction<string>>
  text: TranslationMap
  setIsCreating: React.Dispatch<React.SetStateAction<boolean>>
  requireProfile: () => boolean
  profile: import("../../lib/bookingWidgetDomain").Profile | null
  sessionName: string
  sessionDate: string
  sessionTime: string
  consumeAppRateLimit: (action: "login_attempt" | "otp_request" | "booking_attempt" | "admin_destructive" | "password_reset" | "customer_invite" | "voucher_quote" | "staff_config_write", subject: string, setStatus?: (message: string) => void) => Promise<boolean>
  userId: string
  sessionType: "tournament" | "game"
  sessionDuration: number
  sessionMaxPlayers: number
  sessionArenaCount: number
  selectedGames: import("../../lib/bookingStaticData").GameId[]
  sessionNotes: string
  tournamentFormat: import("../../lib/bookingWidgetDomain").TournamentFormat
  tournamentBestOf: 1 | 5 | 3
  tournamentRoundsPerMatch: number
  tournamentRequirePayment: boolean
  tournamentQualificationRule: import("../../lib/bookingWidgetDomain").QualificationRule
  tournamentCustomQualifiers: number
  tournamentThirdPlace: boolean
  tournamentFirstPrize: string
  tournamentSecondPrize: string
  tournamentThirdPrize: string
  avatarFields: (source: import("../../lib/bookingWidgetDomain").Profile) => { avatar_url: string | null; avatar_emoji: string | null; avatar_initials: string | null; avatar_color: string | null; avatar_text_color: string | null; profile_motto: string | null }
  notifyMinorBookingCreated: (kind: "ticket" | "session", sessionId: string | null | undefined, sourceProfile: import("../../lib/bookingWidgetDomain").Profile | null) => Promise<void>
  showActionToast: (message: string) => void
  setSessionName: React.Dispatch<React.SetStateAction<string>>
  setSessionNotes: React.Dispatch<React.SetStateAction<string>>
  setSessionTime: React.Dispatch<React.SetStateAction<string>>
  setSessionDuration: React.Dispatch<React.SetStateAction<number>>
  setSessionMaxPlayers: React.Dispatch<React.SetStateAction<number>>
  setSessionArenaCount: React.Dispatch<React.SetStateAction<number>>
  setSessionType: React.Dispatch<React.SetStateAction<"tournament" | "game">>
  setTournamentFormat: React.Dispatch<React.SetStateAction<import("../../lib/bookingWidgetDomain").TournamentFormat>>
  setTournamentBestOf: React.Dispatch<React.SetStateAction<1 | 5 | 3>>
  setTournamentRoundsPerMatch: React.Dispatch<React.SetStateAction<number>>
  setTournamentRequirePayment: React.Dispatch<React.SetStateAction<boolean>>
  setTournamentQualificationRule: React.Dispatch<React.SetStateAction<import("../../lib/bookingWidgetDomain").QualificationRule>>
  setTournamentCustomQualifiers: React.Dispatch<React.SetStateAction<number>>
  setTournamentThirdPlace: React.Dispatch<React.SetStateAction<boolean>>
  setTournamentFirstPrize: React.Dispatch<React.SetStateAction<string>>
  setTournamentSecondPrize: React.Dispatch<React.SetStateAction<string>>
  setTournamentThirdPrize: React.Dispatch<React.SetStateAction<string>>
  setSelectedGames: React.Dispatch<React.SetStateAction<import("../../lib/bookingStaticData").GameId[]>>
  loadSessions: (options?: { focusDate?: string | undefined }) => Promise<void>
  setActiveView: React.Dispatch<React.SetStateAction<import("../../components/AppSidebar").AppView>>
}

/** Reads the calling render at action entry; requests and authorization retain their original snapshot. */
export function createBookingSessionBookingActions(getContext: () => SessionBookingActionContext) {
  async function createSession() {
    const {
      isHaDoBookingVenue,
      setCreateStatus,
      text,
      setIsCreating,
      requireProfile,
      profile,
      sessionName,
      sessionDate,
      sessionTime,
      consumeAppRateLimit,
      userId,
      sessionType,
      sessionDuration,
      sessionMaxPlayers,
      sessionArenaCount,
      selectedGames,
      sessionNotes,
      tournamentFormat,
      tournamentBestOf,
      tournamentRoundsPerMatch,
      tournamentRequirePayment,
      tournamentQualificationRule,
      tournamentCustomQualifiers,
      tournamentThirdPlace,
      tournamentFirstPrize,
      tournamentSecondPrize,
      tournamentThirdPrize,
      avatarFields,
      notifyMinorBookingCreated,
      showActionToast,
      setSessionName,
      setSessionNotes,
      setSessionTime,
      setSessionDuration,
      setSessionMaxPlayers,
      setSessionArenaCount,
      setSessionType,
      setTournamentFormat,
      setTournamentBestOf,
      setTournamentRoundsPerMatch,
      setTournamentRequirePayment,
      setTournamentQualificationRule,
      setTournamentCustomQualifiers,
      setTournamentThirdPlace,
      setTournamentFirstPrize,
      setTournamentSecondPrize,
      setTournamentThirdPrize,
      setSelectedGames,
      loadSessions,
      setActiveView,
    } = getContext()

    if (!isHaDoBookingVenue) {
      setCreateStatus(text.bookingVenueCafeBookingGuide)
      setIsCreating(false)
      return
    }

    if (!requireProfile()) {
      setIsCreating(false)
      return
    }

    const activeProfile = profile

    if (!activeProfile) {
      setIsCreating(false)
      return
    }

    const contact = validateGuestTicketContact({ name: '', phone: activeProfile.phone || '' }, text)
    if (contact.error) {
      setCreateStatus(contact.error)
      showActionToast(contact.error)
      setActiveView('profile')
      setIsCreating(false)
      return
    }

    if (ageBandFromBirthday(activeProfile.birthday) === 'under13') {
      setCreateStatus(text.under13CreateBlocked)
      setIsCreating(false)
      return
    }

    if (!sessionName.trim() || !sessionDate || !sessionTime) {
      setCreateStatus(text.sessionRequired)
      setIsCreating(false)
      return
    }

    if (new Date(`${sessionDate}T${sessionTime}:00+07:00`).getTime() <= Date.now()) {
      setCreateStatus(text.pastSessionStaffConsoleOnly)
      setIsCreating(false)
      return
    }

    const allowed = await consumeAppRateLimit('booking_attempt', `${sessionDate}:${sessionTime}`)
    if (!allowed) {
      setIsCreating(false)
      return
    }

    setIsCreating(true)
    setCreateStatus(text.creating)

    // The SELECT policy resolves session access through a STABLE helper. During
    // INSERT ... RETURNING that helper cannot see the new row yet. Keep RLS
    // intact and use a client-generated ID with a minimal insert response.
    const created = { id: crypto.randomUUID() }
    const { error } = await (await getSupabase())
      .from('sessions')
      .insert({
        id: created.id,
        owner_id: userId,
        session_type: sessionType,
        name: sessionName.trim(),
        date: sessionDate,
        start_time: `${sessionTime}:00`,
        duration_minutes: sessionDuration,
        max_players: sessionMaxPlayers,
        arena_count: sessionArenaCount,
        game_options: selectedGames,
        game_votes: {},
        confirmed_game_id: null,
        visibility: 'private',
        invite_code: null,
        notes: sessionNotes.trim() || null,
        status: 'open',
        tournament_format: sessionType === 'tournament' ? tournamentFormat : null,
        best_of: sessionType === 'tournament' ? tournamentBestOf : 1,
        rounds_per_match: sessionType === 'tournament' ? tournamentRoundsPerMatch : null,
        require_payment: sessionType === 'tournament' ? tournamentRequirePayment : false,
        qualification_rule: sessionType === 'tournament' ? tournamentQualificationRule : null,
        custom_qualifiers: sessionType === 'tournament' ? tournamentCustomQualifiers : null,
        enable_third_place_match: sessionType === 'tournament' ? tournamentThirdPlace : false,
        first_prize: sessionType === 'tournament' ? tournamentFirstPrize.trim() || null : null,
        second_prize: sessionType === 'tournament' ? tournamentSecondPrize.trim() || null : null,
        third_prize: sessionType === 'tournament' ? tournamentThirdPrize.trim() || null : null,
        tournament_locked: false,
      })

    if (error) {
      setCreateStatus(error?.message || text.createError)
      setIsCreating(false)
      return
    }

    await (await getSupabase()).from('session_participants').insert({
      session_id: created.id,
      profile_id: userId,
      display_name: displayName(activeProfile),
      ...avatarFields(activeProfile),
    })

    await notifyMinorBookingCreated('session', created.id, activeProfile)

    setCreateStatus(text.sessionCreated)
    showActionToast(text.sessionCreated)
    setSessionName('')
    setSessionNotes('')
    setSessionTime('')
    setSessionDuration(customerBookingDurations(sessionDate)[0])
    setSessionMaxPlayers(4)
    setSessionArenaCount(1)
    setSessionType('game')
    setTournamentFormat('pool_to_final')
    setTournamentBestOf(1)
    setTournamentRoundsPerMatch(1)
    setTournamentRequirePayment(false)
    setTournamentQualificationRule('top_1')
    setTournamentCustomQualifiers(2)
    setTournamentThirdPlace(true)
    setTournamentFirstPrize('')
    setTournamentSecondPrize('')
    setTournamentThirdPrize('')
    setSelectedGames(['laser-tag'])
    await loadSessions({ focusDate: sessionDate })
    setActiveView('staff')
    setIsCreating(false)
  }

  return { createSession }
}
