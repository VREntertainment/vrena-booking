'use client'

import Link from 'next/link'
import {
  centreMallPath,
  centreMallBookingServerSnapshot,
  centreMallBookingSnapshot,
  centreMallCapacity,
  centreMallDays,
  centreMallDuration,
  centreMallGames,
  centreMallPrice,
  centreMallVenue,
  firstCentreMallBookingDay,
  isCentreMallBookingOpen,
  subscribeCentreMallBooking,
  type TicketVenue
} from '../lib/centreMallEvent'

import { CircleCheck } from 'lucide-react'

import { customerView } from '../lib/customerExperience'
import { birthdayPackageDurationMinutes, birthdayPackageSelection, selectedBirthdayPackage, withoutBirthdayPackageNote } from '../lib/birthdayPackages'
import { customerBookingDurations } from '../lib/customerBookingDurations'
import { gameGuidePosters } from '../lib/gameGuidePosters'
import { gameGuideCopy } from '../lib/gameGuideCopy'

import { useStaffPlayedGames } from '../hooks/useStaffPlayedGames'
import { useStaffLocations } from '../hooks/useStaffLocations'
import AnvioBadge from './AnvioBadge'
import { gameCategoryDisplay } from '../lib/gameGuideCatalog'

import { staffBookingName } from '../lib/staffBookingName'
import { bookingCategory, bookingCategoryCopy, selectedBookingGames } from '../lib/bookingMetadata'
import { brandedGameName } from '../lib/anvio'
import { calendarRange } from '../lib/calendarRange'
import dynamic from 'next/dynamic'
import { needsBookingEmail } from '../lib/bookingAccountContact'
import { avatarFields } from '../features/booking/profiles.actions'

import { useBookingLifecycleActions } from '../features/booking/useBookingLifecycleActions'

import { useBookingAuthenticationState } from '../features/booking/useBookingAuthenticationState'
import { useBookingGameGuideState } from '../features/booking/useBookingGameGuideState'
import { useBookingProfilesState } from '../features/booking/useBookingProfilesState'
import { useBookingRemindersState } from '../features/booking/useBookingRemindersState'
import { useBookingSessionEditorState } from '../features/booking/useBookingSessionEditorState'
import { useBookingSessionsState } from '../features/booking/useBookingSessionsState'
import { useCentreMallAvailability } from '../features/booking/useCentreMallAvailability'
import { useBookingTicketsState } from '../features/booking/useBookingTicketsState'
import { useBookingTournamentsState } from '../features/booking/useBookingTournamentsState'

import { createBookingAuthCredentialsActions } from '../features/booking/authCredentials.actions'
import { createBookingAuthSessionActions } from '../features/booking/authSession.actions'
import { createBookingMfaActions } from '../features/booking/mfa.actions'
import { createBookingPasskeysActions } from '../features/booking/passkeys.actions'
import { createBookingProfilesActions } from '../features/booking/profiles.actions'
import { createBookingRecoveryActions } from '../features/booking/recovery.actions'
import { createBookingRemindersActions } from '../features/booking/reminders.actions'
import { createBookingSessionBookingActions } from '../features/booking/sessionBooking.actions'
import { createBookingSessionLoadingActions } from '../features/booking/sessionLoading.actions'
import {
  ActionToast,
  BOOKING_ACTIVE_VIEW_STORAGE_KEY,
  BookingWidgetProps,
  CONSENT_WAIVER_URL,
  NAVIGATION_COLLAPSE_STORAGE_KEY,
  PRIVACY_POLICY_URL,
  REALTIME_REFRESH_DEBOUNCE_MS,
  TERMS_CONDITIONS_URL,
  TICKET_NEXT_AVAILABLE_SCAN_DAYS,
  isBookingAppView
} from '../features/booking/shared'
import { createBookingTicketsActions } from '../features/booking/tickets.actions'

import { CAFE_SOFT_OPENING_DATE, availableSessionTimes, cafeTicketTimes } from '../lib/booking/availability'
import { clearPendingTicketAccountBooking, readPendingTicketAccountBooking } from '../lib/booking/pendingAccountBooking'

import { arenaTimeOptions, vietnamClock } from '../lib/booking/arenaAvailability'
import { useArenaOccupancy } from '../hooks/useArenaOccupancy'

import { useTicketCheckout } from '../hooks/useTicketCheckout'
import { getSupabase } from '../lib/booking/client'
const SimRacingBooking = dynamic(() => import('./SimRacingBooking'), { ssr: false, loading: () => <AppLoadingState className="section tickets-section" /> })

import { Bold, ChevronLeft, ChevronRight, Italic, Strikethrough, Underline } from 'lucide-react'
import NextImage from 'next/image'
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore
} from 'react'
import { useForegroundRefresh } from '../hooks/useForegroundRefresh'
import { useCreateSessionCalendar } from '../hooks/useCreateSessionCalendar'
import { ageBandFromBirthday, isMinorBirthday } from '../lib/agePolicy'
import { canUseWebPush, registerReminderServiceWorker } from '../lib/bookingBrowserActions'
import { staffTournament } from '../lib/staffTournament'
import { calendarLanes, type CalendarNavigation } from '../lib/bookingCalendar'
import { OPTIONAL_SESSION_METADATA_COLUMNS, games, selectedTicketService, ticketMaxCustomerDurationMinutes, ticketServices, type GameId, type TicketType } from '../lib/bookingStaticData'
import { CAFE_OPEN_MINUTES, CAFE_CLOSE_MINUTES, CAFE_TIME_STEP_MINUTES } from '../lib/booking/availability'
import {
  splitPhoneNumber,
  BlockedTime,
  CLOSE_MINUTES,
  OPEN_MINUTES,
  ParticipantPaymentSplit,
  ParticipantPaymentSplitDraft,
  Profile,
  QualificationRule,
  RealtimeRefreshTask,
  SESSION_LOAD_BATCH_DAYS,
  Session,
  SessionListPageResult,
  TIME_STEP_MINUTES,
  TournamentAuditLog,
  TournamentEditor,
  TournamentFormat,
  TournamentMatch,
  TournamentPool,
  TournamentPoolEntry,
  addDaysToDateValue,
  authDebug,
  compactDisplayName,
  displayName,
  formatDayButton,
  formatShortDate,
  formatTicketFormulaPrice,
  formatVnd,
  isTicketSession,
  isUpcomingSession,
  localDateString,
  minutesToTime,
  newParticipantPaymentSplit,
  normalizeParticipantPaymentSplits,
  participantPaymentSplitTotal,
  paymentSplitsFromParticipant,
  rangesOverlap,
  schedulePostEffectStateUpdate,
  sessionStartDate,
  sortSessionsByStart,
  startOfWeekDateValue,
  ticketArenaCountForPlayers,
  ticketDurationForPlayers,
  ticketTypeDescription,
  ticketTypeLabel,
  ticketUnitFormulaText,
  timeToMinutes,
  upcomingBatchEndForDate,
  weekDaysFromStart
} from '../lib/bookingWidgetDomain'
import { guestEmailIsValid } from '../lib/reservationContact'
import { validateGuestTicketContact } from '../lib/guestTicketBooking'
import { HCAPTCHA_SITE_KEY, ensureHCaptcha, removeHCaptchaWidget } from '../lib/hcaptcha'
import { getInitialLanguage, storeLanguage } from '../lib/i18n/detectLanguage'
import { type LanguageCode } from '../lib/i18n/languages'
import { getFallbackTranslation, loadTranslation, type TranslationMap } from '../lib/i18n/loadTranslation'

import type { RateLimitAction } from '../lib/security/rateLimit'
import type { BookingForm } from '../lib/staff/types'
import { canAccessStaffEmployeeDirectory, canEnterStaffConsole, canStaffKioskOperatorAccessStaff, requiresStaffKioskPin, staffKioskCalendarLanding } from '../lib/staffKioskScope'
import { staffRoleRank as staffConsoleRank } from '../lib/staffRoles'
import { setStaffKioskOperatorToken } from '../lib/supabase/client'
import { ticketPriceBlockMinutesForDate } from '../lib/ticketTariffs'
import AppLoadingState from './AppLoadingState'
import AppSidebar, { type AppView } from './AppSidebar'
import BookingVenueSelector, { type BookingVenueId } from './BookingVenueSelector'
import {
  BookingProfileView,
  CheckInModal,
  CreateSessionView,
  GameGuideModal,
  LoginPromptModal,
  RichNotesEditor,
  ShortDateInput,
  StaffCalendarBookingDialog,
  StaffConsole,
  StaffEmployeeAccess,
  TariffPaymentModal,
  TicketBookingView
} from './BookingWidgetSurfaces'

import DocumentLanguage from './DocumentLanguage'

import StaffKioskGate, { type StaffKioskOperator } from './StaffKioskGate'

// A new operator gets a fresh component tree, including all calendar/customer
// caches. Requests belonging to the unmounted employee cannot populate it.
export default function WidgetPage(props: BookingWidgetProps = {}) {
  const [operatorWorkspace, setOperatorWorkspace] = useState<{ generation: number; calendarLanding: CalendarNavigation | null }>({
    generation: 0,
    calendarLanding: null,
  })
  const resetOperatorWorkspace = useCallback((calendarLanding: CalendarNavigation | null) => {
    setOperatorWorkspace((current) => ({ generation: current.generation + 1, calendarLanding }))
  }, [])
  return <BookingWorkspace key={operatorWorkspace.generation} {...props} operatorCalendarLanding={operatorWorkspace.calendarLanding} onOperatorWorkspaceChange={resetOperatorWorkspace} />
}

function BookingWorkspace({
  onOperatorWorkspaceChange,
  operatorCalendarLanding,
  embedded = false,
  externalLanguage,
  initialText,
  initialView = 'tickets',
  initialCalendarNavigation,
  initialBookingVenue,
  initialCentreMallSelected = false,
  initialBirthdayPackageId,
  onActiveViewChange,
  onProfileChange,
  restoreStoredView = true,
}: BookingWidgetProps & {
  onOperatorWorkspaceChange: (calendarLanding: CalendarNavigation | null) => void
  operatorCalendarLanding: CalendarNavigation | null
}) {
  const entryView = operatorCalendarLanding ? 'create' : initialView
  const [incomingCalendar] = useState(() => operatorCalendarLanding ?? initialCalendarNavigation)
  const {
    calendarTicketDraft,
    setCalendarTicketDraft,
    ticketType,
    setTicketType,
    ticketDate,
    setTicketDate,
    ticketTime,
    setTicketTime,
    ticketPlayers,
    setTicketPlayers,
    ticketArenaCount,
    setTicketArenaCount,
    ticketDuration,
    setTicketDuration,
    ticketSpecialNote,
    setTicketSpecialNote,
    guestTicketContact,
    setGuestTicketContact,
    pendingGuestTicketClaim,
    setPendingGuestTicketClaim,
    pendingTicketAuthAction,
    setPendingTicketAuthAction,
    pendingTicketAuthCompletingRef,
    ticketStatus,
    setTicketStatus,
    ticketStatusVariant,
    setTicketStatusVariant,
    isBookingTickets,
    setIsBookingTickets,
    bookingTicketsInFlightRef,
    ticketConfirmation,
    setTicketConfirmation,
    ticketAvailabilitySearchTick,
    setTicketAvailabilitySearchTick,
    ticketAvailabilitySearchLoadingRef,
  } = useBookingTicketsState({ incomingCalendar, initialView: entryView, initialBirthdayPackageId, initialBookingVenue })
  const activeBirthdayPackage = selectedBirthdayPackage(ticketType, ticketPlayers, ticketDuration, ticketSpecialNote)
  const applyIncomingBirthdayPackage = useEffectEvent((id: string | undefined) => {
    if (id && id !== (activeBirthdayPackage?.id ?? 'custom')) handleBirthdayPackageChange(id)
  })
  useEffect(() => {
    return schedulePostEffectStateUpdate(() => applyIncomingBirthdayPackage(initialBirthdayPackageId))
  }, [initialBirthdayPackageId])
  const [activeView, setActiveViewState] = useState<AppView>(() => customerView(entryView))
  const setActiveView = useCallback((next: AppView | ((current: AppView) => AppView)) => {
    setActiveViewState(current => customerView(typeof next === 'function' ? next(current) : next))
  }, [])
  const [navigationCollapsed, setNavigationCollapsed] = useState(false)
  const [isAndroid, setIsAndroid] = useState(false)
  useEffect(() => {
    const restoreFrame = window.requestAnimationFrame(() => {
      try {
        setNavigationCollapsed(window.localStorage.getItem(NAVIGATION_COLLAPSE_STORAGE_KEY) === '1')
      } catch {
        // The default expanded layout remains available when storage is blocked.
      }
    })

    return () => window.cancelAnimationFrame(restoreFrame)
  }, [])
  useEffect(() => {
    const platformFrame = window.requestAnimationFrame(() => {
      setIsAndroid(/Android/i.test(window.navigator.userAgent))
    })
    return () => window.cancelAnimationFrame(platformFrame)
  }, [])
  const hasMountedInitialViewSyncRef = useRef(false)
  const {
    sessions,
    setSessions,
    setBlockedTimes,
    hasMoreUpcomingSessions,
    setHasMoreUpcomingSessions,
    isLoadingMoreSessions,
    setIsLoadingMoreSessions,
    setIsLoadingPastSessions,
  } = useBookingSessionsState()
  const [, setAllProfiles] = useState<Profile[]>([])
  const {
    setTournamentData,
    tournamentFormat,
    setTournamentFormat,
    tournamentBestOf,
    setTournamentBestOf,
    tournamentRoundsPerMatch,
    setTournamentRoundsPerMatch,
    tournamentRequirePayment,
    setTournamentRequirePayment,
    tournamentQualificationRule,
    setTournamentQualificationRule,
    tournamentCustomQualifiers,
    setTournamentCustomQualifiers,
    tournamentThirdPlace,
    setTournamentThirdPlace,
    tournamentFirstPrize,
    setTournamentFirstPrize,
    tournamentSecondPrize,
    setTournamentSecondPrize,
    tournamentThirdPrize,
    setTournamentThirdPrize,
    tournamentDataLoadedRef,
    tournamentDataLoadingRef,
  } = useBookingTournamentsState()
  const {
    profile,
    setProfile,
    userId,
    setUserId,
    authEmail,
    setAuthEmail,
    kioskOperator,
    setKioskOperator,
    kioskLock,
    setKioskLock,
    authMode,
    setAuthMode,
    authStep,
    setAuthStep,
    profilePassword,
    setProfilePassword,
    phoneSetupRequired,
    setPhoneSetupRequired,
    phoneSetupEmail,
    setPhoneSetupEmail,
    phoneSetupSentTo,
    setPhoneSetupSentTo,
    isPhoneSetupSaving,
    setIsPhoneSetupSaving,
    rememberLogin,
    setRememberLogin,
    captchaToken,
    setCaptchaToken,
    captchaTokenRef,
    newPassword,
    setNewPassword,
    isRecoveryMode,
    setIsRecoveryMode,
    showPassword,
    setShowPassword,
    isProfileAuthLoading,
    setIsProfileAuthLoading,
    isOAuthLoading,
    setIsOAuthLoading,
    isPasskeyLoading,
    setIsPasskeyLoading,
    isResettingPassword,
    setIsResettingPassword,
    isDeletingAccount,
    setIsDeletingAccount,
    mfaFactors,
    setMfaFactors,
    mfaEnrollment,
    setMfaEnrollment,
    mfaVerifyCode,
    setMfaVerifyCode,
    mfaChallenge,
    setMfaChallenge,
    mfaChallengeCode,
    setMfaChallengeCode,
    mfaRequired,
    setMfaRequired,
    mfaAssuranceLevel,
    setMfaAssuranceLevel,
    isMfaLoading,
    setIsMfaLoading,
    mfaVerificationInFlightRef,
    mfaStatus,
    setMfaStatus,
    captchaContainerRef,
    captchaWidgetId,
    profileAuthLoadSeqRef,
  } = useBookingAuthenticationState()
  const {
    profileCountryCode,
    setProfileCountryCode,
    profilePhone,
    setProfilePhone,
    profileName,
    profileSurname,
    setProfileName,
    setProfileSurname,
    profileMotto,
    setProfileMotto,
    profileNickname,
    setProfileNickname,
    profileEmail,
    setProfileEmail,
    profileBirthday,
    setProfileBirthday,
    profileGender,
    setProfileGender,
    personalDataConsent,
    setPersonalDataConsent,
    marketingConsent,
    setMarketingConsent,
    avatarFile,
    setAvatarFile,
    avatarPreview,
    setAvatarPreview,
    avatarMode,
    setAvatarMode,
    failedAvatarUrls,
    setFailedAvatarUrls,
    avatarEmoji,
    setAvatarEmoji,
    avatarInitials,
    setAvatarInitials,
    avatarColor,
    setAvatarColor,
    setAvatarColorDraft,
    avatarTextColor,
    setAvatarTextColor,
    setAvatarTextColorDraft,
    profileStatus,
    setProfileStatus,
    profileSaveSuccessTimerRef,
    isSavingProfile,
    setIsSavingProfile,
    isProfileSaveSuccessful,
    setIsProfileSaveSuccessful,
    setAnonymousConfirmOpen,
    setIsSavingAnonymousMode,
  } = useBookingProfilesState()
  const [actionToast, setActionToast] = useState<ActionToast | null>(null)
  const actionToastTimerRef = useRef<number | null>(null)
  const [loginPromptOpen, setLoginPromptOpen] = useState(false)

  const {
    calendarEditSession,
    setCalendarEditSession,
    calendarBookingDraft,
    setCalendarBookingDraft,
    sessionType,
    setSessionType,
    sessionName,
    setSessionName,
    sessionDate,
    setSessionDate,
    sessionTime,
    setSessionTime,
    sessionDuration,
    setSessionDuration,
    sessionMaxPlayers,
    setSessionMaxPlayers,
    sessionArenaCount,
    setSessionArenaCount,
    sessionNotes,
    setSessionNotes,
    selectedGames,
    setSelectedGames,
    createStatus,
    setCreateStatus,
    isCreating,
    setIsCreating,
  } = useBookingSessionEditorState({ incomingCalendar, initialView: entryView })
  const [bookingVenue, setBookingVenue] = useState<BookingVenueId>(incomingCalendar?.venue || initialBookingVenue || 'ha-do-centrosa')
  const isHaDoBookingVenue = bookingVenue === 'ha-do-centrosa'
  const [centreMallSelected, setCentreMallSelected] = useState(initialCentreMallSelected)
  const showCentreMall = useSyncExternalStore(subscribeCentreMallBooking, centreMallBookingSnapshot, centreMallBookingServerSnapshot)
  const isCentreMallTicket = centreMallSelected && showCentreMall
  const publicTicketVenue: TicketVenue = isCentreMallTicket ? centreMallVenue : bookingVenue
  const { timeOptions: centreMallTimeOptions, refresh: refreshCentreMallAvailability } = useCentreMallAvailability(isCentreMallTicket && activeView === 'tickets', ticketDate, ticketPlayers)
  useEffect(() => {
    if (!isCentreMallTicket || activeView !== 'tickets' || centreMallDays.some(day => day === ticketDate)) return
    return schedulePostEffectStateUpdate(() => {
      setTicketDate(firstCentreMallBookingDay(Date.now()))
      setTicketTime('')
    })
  }, [activeView, isCentreMallTicket, setTicketDate, setTicketTime, ticketDate])

  const [simRacingSelected, setSimRacingSelected] = useState(false)
  useEffect(() => {
    const selectProduct = () => { if (window.location.hash === '#sim-racing') { setSimRacingSelected(true); setBookingVenue('ha-do-centrosa') } }
    selectProduct()
    window.addEventListener('hashchange', selectProduct)
    return () => window.removeEventListener('hashchange', selectProduct)
  }, [])
  const { setPushReminderStatus, setIsPushSubscribed, setIsEnablingPush } = useBookingRemindersState()
  const {
    gameGuideCatalog,
    gameGuideLoading,
    gameGuideLoadError,
    gameGuideOpen,
    setGameGuideOpen,
    gameGuideGameId,
    setGameGuideGameId,
    staffGameGuides,
    tariffPaymentOpen,
    setTariffPaymentOpen,
    ensureStaffGameGuidesLoaded,
  } = useBookingGameGuideState()

  const [checkInTarget, setCheckInTarget] = useState<{ sessionId: string; participantId: string } | null>(null)
  const [checkInPaymentSplits, setCheckInPaymentSplits] = useState<ParticipantPaymentSplitDraft[]>(() => [newParticipantPaymentSplit('cash')])

  const [language, setLanguage] = useState<LanguageCode>(() => externalLanguage ?? getInitialLanguage())
  const [text, setText] = useState<TranslationMap>(() => initialText ?? getFallbackTranslation())

  const passkeyButtonRef = useRef<HTMLButtonElement | null>(null)
  const warmedSupabaseClientRef = useRef<Awaited<ReturnType<typeof getSupabase>> | null>(null)
  const notifiedReminderKeys = useRef<Set<string>>(new Set())

  const realtimeRefreshQueueRef = useRef<Set<RealtimeRefreshTask>>(new Set())
  const realtimeRefreshTimerRef = useRef<number | null>(null)
  const queueRealtimeRefreshRef = useRef((tasks: RealtimeRefreshTask[]) => {
    void tasks
  })

  const sessionsLoadedRef = useRef(false)
  const upcomingSessionsThroughRef = useRef('')
  const loadingSessionRangeRef = useRef(false)
  const pastSessionsLoadedRef = useRef(false)
  const pastSessionsLoadingRef = useRef(false)
  const resetPasswordReadyTextRef = useRef(text.resetPasswordReady)
  const looseText = text as Record<string, string>

  // The calendar owns its complete week; rolling list loads must never erase it.
  const calendarScope = `${userId}|${mfaAssuranceLevel}|${kioskOperator?.profileId || ''}`
  const [calendarData, setCalendarData] = useState<{ scope: string; sessions: Session[]; blockedTimes: BlockedTime[] }>({ scope: '', sessions: [], blockedTimes: [] })
  const {
    calendarWeekStart,
    isCalendarLoading,
    calendarError,
    loadCalendarWeek,
    createSessionMode,
    handleCreateSessionModeChange,
    moveCalendarWeek,
    openCreateSessionCalendar,
    startSessionFromCalendar,
  } = useCreateSessionCalendar({
    initialCalendarDate: incomingCalendar?.mode === 'calendar' && entryView === 'create' ? incomingCalendar.date : undefined,
    addDaysToDateValue,
    getLocalDateString: localDateString,
    loadCalendarRange: async (startDate, endDate, request) => {
      const client = await getSupabase()
      const rows: Session[] = []
      const blocks: BlockedTime[] = []
      for (let offset = 0; ; offset += 250) {
        const { data, error } = await client.rpc('booking_calendar_list_page', {
          p_start_date: startDate, p_end_date: endDate, p_limit: 250, p_offset: offset, p_include_blocked_times: offset === 0,
        }).abortSignal(request.signal)
        if (error) throw new Error(error.message)
        const page = sessionPageFromRpcPayload(data)
        rows.push(...page.sessions)
        blocks.push(...page.blockedTimes)
        if (page.sessions.length < 250) break
      }
      if (!request.isCurrent()) return
      setCalendarData({ scope: calendarScope, sessions: rows, blockedTimes: blocks })
      setSessions((current) => sortSessionsByStart([...current.filter((session) => session.date < startDate || session.date > endDate), ...rows]))
      setBlockedTimes((current) => [...current.filter((block) => block.date < startDate || block.date > endDate), ...blocks])
    },
    onActiveViewChange: setActiveView,
    onCreateStatusChange: setCreateStatus,
    onSessionDateChange: setSessionDate,
    onSessionTimeChange: setSessionTime,
    requireProfile,
    scrollToCalendarPanel: () => {
      window.setTimeout(() => {
        document.querySelector('.calendar-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 80)
    },
    scrollToCreateForm: () => {
      window.setTimeout(() => {
        document.getElementById('create-session-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 80)
    },
    startOfWeekDateValue,
  })

  const { loadProfile, logout, logoutStaffKiosk } = createBookingAuthSessionActions(() => ({
    isProfileAuthLoading,
    profileAuthLoadSeqRef,
    setIsProfileAuthLoading,
    setUserId,
    setAuthEmail,
    setProfile,
    setPhoneSetupRequired,
    setProfileStatus,
    setActiveView,
    prepareMfaChallengeIfNeeded,
    refreshMfaFactors,
    setProfileCountryCode,
    setProfilePhone,
    setProfileName,
    setProfileSurname,
    setProfileMotto,
    setProfileNickname,
    setProfileEmail,
    setProfileBirthday,
    setProfileGender,
    setMarketingConsent,
    setAvatarMode,
    setAvatarEmoji,
    setAvatarInitials,
    setAvatarColor,
    setAvatarColorDraft,
    setAvatarTextColor,
    setAvatarTextColorDraft,
    setProfilePassword,
    setPhoneSetupEmail,
    setPhoneSetupSentTo,
    setAuthStep,
    setNewPassword,
    setIsRecoveryMode,
    setMfaFactors,
    setMfaEnrollment,
    setMfaChallenge,
    setMfaChallengeCode,
    setMfaVerifyCode,
    setMfaRequired,
    setMfaAssuranceLevel,
    setMfaStatus,
    text,
  }))
  const {
    currentCaptchaToken,
    resetCaptcha,
    restorePasskeyDocumentFocus,
    updateAuthMode,
    continueAuthFromEmail,
    editAuthEmail,
    handleAuth,
    sendPhoneSetupEmail,
    signInWithGoogle,
  } = createBookingAuthCredentialsActions(() => ({
    captchaTokenRef,
    setCaptchaToken,
    captchaToken,
    captchaWidgetId,
    warmedSupabaseClientRef,
    passkeyButtonRef,
    setAuthMode,
    setAuthStep,
    setProfilePassword,
    setProfileStatus,
    profileEmail,
    authMode,
    text,
    setProfileEmail,
    profile,
    isRecoveryMode,
    authStep,
    profilePhone,
    profileName,
    profilePassword,
    profileBirthday,
    personalDataConsent,
    setIsSavingProfile,
    profileNickname,
    profileCountryCode,
    profileGender,
    marketingConsent,
    setUserId,
    setPersonalDataConsent,
    loadProfile,
    completePendingTicketAuth,
    setActiveView,
    prepareMfaChallengeIfNeeded,
    isPhoneSetupSaving,
    phoneSetupEmail,
    setIsPhoneSetupSaving,
    setPhoneSetupEmail,
    setPhoneSetupSentTo,
    setIsOAuthLoading,
  }))
  const { refreshMfaFactors, prepareMfaChallengeIfNeeded, verifyMfaChallenge, beginTotpEnrollment, confirmTotpEnrollment, removeTotpFactor } = createBookingMfaActions(() => ({
    setMfaStatus,
    setMfaFactors,
    mfaChallenge,
    setMfaAssuranceLevel,
    text,
    setProfileStatus,
    setMfaChallenge,
    setMfaChallengeCode,
    setMfaRequired,
    setActiveView,
    mfaChallengeCode,
    mfaVerificationInFlightRef,
    setIsMfaLoading,
    setUserId,
    setAuthEmail,
    loadProfile,
    profile,
    setMfaVerifyCode,
    setMfaEnrollment,
    mfaEnrollment,
    mfaVerifyCode,
  }))
  const { signInWithPasskey, registerPasskey } = createBookingPasskeysActions(() => ({
    setProfileStatus,
    text,
    setIsPasskeyLoading,
    restorePasskeyDocumentFocus,
    warmedSupabaseClientRef,
    setUserId,
    prepareMfaChallengeIfNeeded,
    loadProfile,
    completePendingTicketAuth,
    setActiveView,
    profile,
  }))
  const { sendPasswordReset, preparePasswordRecoveryFromUrl, updatePasswordFromRecovery } = createBookingRecoveryActions(() => ({
    profile,
    profileEmail,
    setProfileStatus,
    text,
    currentCaptchaToken,
    setIsResettingPassword,
    resetCaptcha,
    setActiveView,
    setAuthMode,
    setAuthStep,
    setIsRecoveryMode,
    setUserId,
    setProfileEmail,
    newPassword,
    setNewPassword,
    loadProfile,
  }))
  const {
    rememberFailedAvatarUrl,
    avatarNode,
    avatarStyle,
    syncProfileEverywhere,
    notifyMinorBookingCreated,
    updateMarketingConsent,
    saveProfile,
    handleAvatarChange,
    deleteMyAccount,
  } = createBookingProfilesActions(() => ({
    avatarColor,
    setAvatarColor,
    setAvatarColorDraft,
    avatarTextColor,
    setAvatarTextColor,
    setAvatarTextColorDraft,
    setAvatarMode,
    setAvatarFile,
    setAvatarPreview,
    setFailedAvatarUrls,
    failedAvatarUrls,
    setSessions,
    setTournamentData,
    setAllProfiles,
    text,
    profile,
    userId,
    setIsSavingAnonymousMode,
    setProfileStatus,
    setAnonymousConfirmOpen,
    setProfile,
    loadSessions,
    setMarketingConsent,
    profileCountryCode,
    profilePhone,
    profileName,
    profileSurname,
    profileMotto,
    profileNickname,
    setIsSavingProfile,
    setIsProfileSaveSuccessful,
    avatarMode,
    avatarEmoji,
    avatarInitials,
    effectiveProfileBirthday,
    profileGender,
    marketingConsent,
    loadTournamentData,
    setProfileCountryCode,
    setProfilePhone,
    setProfileBirthday,
    setProfileGender,
    showActionToast,
    profileSaveSuccessTimerRef,
    avatarFile,
    setIsDeletingAccount,
    softDeleteRecord,
    setUserId,
    setAuthEmail,
    setNewPassword,
  }))
  const { loadSessionRange, loadSessions, loadMoreUpcomingSessions } = createBookingSessionLoadingActions(() => ({
    setSessions,
    optionalSessionMetadataMissing,
    setCreateStatus,
    normalizeSessionRow,
    sessionPageFromRpcPayload,
    loadingSessionRangeRef,
    sessionsLoadedRef,
    setBlockedTimes,
    setHasMoreUpcomingSessions,
    upcomingSessionsThroughRef,
    isLoadingMoreSessions,
    hasMoreUpcomingSessions,
    setIsLoadingMoreSessions,
  }))
  const { createSession } = createBookingSessionBookingActions(() => ({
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
  }))
  const { notifySession } = createBookingRemindersActions(() => ({ language, requireProfile, setPushReminderStatus, text, setIsEnablingPush, userId, setIsPushSubscribed }))
  const ensurePastSessionsLoadedRef = useRef(ensurePastSessionsLoaded)
  const ensureSessionsLoadedRef = useRef(ensureSessionsLoaded)
  const ensureTournamentDataLoadedRef = useRef(ensureTournamentDataLoaded)
  const ensureUpcomingSessionsThroughDateRef = useRef(ensureUpcomingSessionsThroughDate)
  const loadTournamentDataRef = useRef(loadTournamentData)
  const refreshSessionsIfLoadedRef = useRef(refreshSessionsIfLoaded)
  const loadMoreUpcomingSessionsRef = useRef(loadMoreUpcomingSessions)
  const loadProfileRef = useRef(loadProfile)
  const notifySessionRef = useRef(notifySession)
  const preparePasswordRecoveryFromUrlRef = useRef(preparePasswordRecoveryFromUrl)
  const syncProfileEverywhereRef = useRef(syncProfileEverywhere)

  const activeTotpFactor = useMemo(() => mfaFactors.find((factor) => factor.status === 'verified') || mfaFactors[0] || null, [mfaFactors])
  const mfaQrCodeSrc = useMemo(() => {
    if (!mfaEnrollment?.qrCode) return ''
    return mfaEnrollment.qrCode.startsWith('data:')
      ? mfaEnrollment.qrCode
      : `data:image/svg+xml;utf8,${encodeURIComponent(mfaEnrollment.qrCode)}`
  }, [mfaEnrollment])
  const showProfileFields = Boolean(profile)
  const isMinorBirthdayLocked = Boolean(profile?.birthday && isMinorBirthday(profile.birthday))
  const effectiveProfileBirthday = isMinorBirthdayLocked ? profile?.birthday || '' : profileBirthday
  const activeAgeBand = ageBandFromBirthday(effectiveProfileBirthday || profile?.birthday || null)
  const isUnder13Profile = activeAgeBand === 'under13'
  const isTeenMinorProfile = activeAgeBand === 'minor'
  const isAdultProfile = activeAgeBand === 'adult'

  const { updateCaptchaToken, warmSupabaseClient, clearTicketStatus } = useBookingLifecycleActions({
    captchaTokenRef,
    setCaptchaToken,
    warmedSupabaseClientRef,
    setTicketStatus,
    setTicketStatusVariant,
  })

  const showActionToast = useCallback((message: string) => {
    const cleanMessage = message.trim()
    if (!cleanMessage) return

    if (actionToastTimerRef.current !== null) {
      window.clearTimeout(actionToastTimerRef.current)
    }

    const id = Date.now()
    setActionToast({ id, message: cleanMessage })
    actionToastTimerRef.current = window.setTimeout(() => {
      setActionToast((currentToast) => (currentToast?.id === id ? null : currentToast))
      actionToastTimerRef.current = null
    }, 2600)
  }, [])

  useEffect(() => () => {
    if (actionToastTimerRef.current !== null) {
      window.clearTimeout(actionToastTimerRef.current)
    }
    if (profileSaveSuccessTimerRef.current !== null) {
      window.clearTimeout(profileSaveSuccessTimerRef.current)
    }
  }, [profileSaveSuccessTimerRef])

  function goToLogin() {
    setAuthMode('login')
    setAuthStep('email')
    setActiveView('profile')
    setProfileStatus(text.loginToContinue)
    setLoginPromptOpen(false)
  }

  function promptLogin() {
    setLoginPromptOpen(true)
    setProfileStatus(text.loginToContinue)
  }

  function requireProfile() {
    if (profile) return true

    promptLogin()
    return false
  }

  function ensureTournamentDataLoaded() {
    if (tournamentDataLoadedRef.current || tournamentDataLoadingRef.current) return
    void loadTournamentData()
  }

  function ensureSessionsLoaded() {
    if (sessionsLoadedRef.current || loadingSessionRangeRef.current) return
    void loadSessions()
  }

  function refreshSessionsIfLoaded() {
    if (activeView === 'create' && createSessionMode === 'calendar') {
      void loadCalendarWeek(undefined, { background: true })
      return
    }
    if (!sessionsLoadedRef.current) return
    void loadSessions()
  }

  function flushRealtimeRefreshes() {
    const tasks = realtimeRefreshQueueRef.current
    if (tasks.size === 0) return

    realtimeRefreshQueueRef.current = new Set()
    realtimeRefreshTimerRef.current = null

    if (tasks.has('profile')) loadProfileRef.current()
    if (tasks.has('sessions')) refreshSessionsIfLoadedRef.current()
    if (tasks.has('tournament') && tournamentDataLoadedRef.current) loadTournamentDataRef.current()
  }

  function queueRealtimeRefresh(tasks: RealtimeRefreshTask[]) {
    tasks.forEach((task) => realtimeRefreshQueueRef.current.add(task))
    if (realtimeRefreshTimerRef.current) window.clearTimeout(realtimeRefreshTimerRef.current)
    realtimeRefreshTimerRef.current = window.setTimeout(flushRealtimeRefreshes, REALTIME_REFRESH_DEBOUNCE_MS)
  }

  function openSessionFromCalendar(session: Session) {
    if (canManageCalendarBookings) {
      setCalendarEditSession(session)
      return
    }
    if ((session.venue_key || 'ha-do-centrosa') === 'cafe-des-stagiaires') {
      setTicketDate(session.date)
      setActiveView('tickets')
      return
    }
    setTicketDate(session.date)
    setActiveView('tickets')
  }

  function openStaffCalendar(date: string, venue?: BookingForm['venueKey']) {
    if (venue) handleBookingVenueChange(venue)
    setCalendarBookingDraft(undefined)
    openCreateSessionCalendar(date)
  }

  function startCalendarBooking(date: string, time: string) {
    if (canManageCalendarBookings) {
      setCalendarBookingDraft({ date, time, venueKey: bookingVenue })
      setActiveView('staff')
    } else if (isHaDoBookingVenue) {
      startSessionFromCalendar(date, time)
    } else {
      setTicketDate(date)
      setTicketTime(time)
      setCalendarTicketDraft(true)
      setActiveView('tickets')
    }
  }

  async function consumeAppRateLimit(
    action: RateLimitAction,
    subject: string,
    setStatus: (message: string) => void = setCreateStatus
  ) {
    if (action === 'booking_attempt') {
      const { error } = await (await getSupabase()).rpc('consume_booking_attempt_rate_limit', {
        p_subject: subject || null,
      })

      if (error) {
        setStatus(error.message || 'Too many attempts. Please wait a moment and try again.')
        return false
      }

      return true
    }

    const { error } = await (await getSupabase()).rpc('consume_user_action_rate_limit', {
      p_action: action,
      p_subject: subject || null,
    })

    if (error) {
      setStatus(error.message || 'Too many attempts. Please wait a moment and try again.')
      return false
    }

    return true
  }

  async function softDeleteRecord(entityTable: string, entityId: string, reason: string) {
    return (await getSupabase()).rpc('soft_delete_record', {
      p_entity_table: entityTable,
      p_entity_id: entityId,
      p_delete_reason: reason,
    })
  }

  function optionalSessionMetadataMissing(error: { message?: string } | null | undefined) {
    const message = error?.message?.toLowerCase() || ''
    return OPTIONAL_SESSION_METADATA_COLUMNS.some((column) => message.includes(column))
  }

  function scoreAdjustmentMapFromPayload(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {}

    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([profileId, rawAdjustment]) => {
      const adjustment = Number(rawAdjustment ?? 0)
      return [profileId, Number.isFinite(adjustment) ? adjustment : 0]
    }))
  }

  function sessionPageFromRpcPayload(value: unknown): SessionListPageResult {
    const payload = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
    return {
      sessions: Array.isArray(payload.sessions)
        ? (payload.sessions as Session[]).map(normalizeSessionRow)
        : [],
      scoreAdjustments: scoreAdjustmentMapFromPayload(payload.scoreAdjustments),
      blockedTimes: Array.isArray(payload.blockedTimes) ? payload.blockedTimes as BlockedTime[] : [],
      hasMoreAfter: typeof payload.hasMoreAfter === 'boolean' ? payload.hasMoreAfter : null,
      source: 'rpc',
    }
  }

  function normalizeSessionRow(session: Session): Session {
    return {
      ...session,
      game_options: Array.isArray(session.game_options) ? session.game_options : [],
      game_votes: session.game_votes || {},
      session_participants: session.session_participants ?? [],
    }
  }

  async function ensureUpcomingSessionsThroughDate(dateValue: string) {
    const today = localDateString()
    if (!dateValue || dateValue < today) return

    const currentEndDate = upcomingSessionsThroughRef.current || addDaysToDateValue(today, SESSION_LOAD_BATCH_DAYS - 1)
    const targetEndDate = upcomingBatchEndForDate(dateValue)

    if (targetEndDate <= currentEndDate) return

    const nextStartDate = addDaysToDateValue(currentEndDate, 1)
    const previousEndDate = upcomingSessionsThroughRef.current
    upcomingSessionsThroughRef.current = targetEndDate
    const loaded = await loadSessionRange(nextStartDate, targetEndDate, 'merge')
    if (!loaded) upcomingSessionsThroughRef.current = previousEndDate
  }

  async function ensurePastSessionsLoaded() {
    if (pastSessionsLoadedRef.current || pastSessionsLoadingRef.current) return

    pastSessionsLoadingRef.current = true
    setIsLoadingPastSessions(true)
    const loaded = await loadSessionRange(undefined, localDateString(), 'replace-past')
    pastSessionsLoadedRef.current = loaded
    pastSessionsLoadingRef.current = false
    setIsLoadingPastSessions(false)
  }

  async function loadTournamentData(focusSessionId?: string) {
    tournamentDataLoadingRef.current = true
    const client = await getSupabase()
    const auditSessionIds = focusSessionId ? [focusSessionId] : []
    const auditRequest = auditSessionIds.length > 0
      ? client
        .from('tournament_audit_log')
        .select('id, session_id, user_id, action, old_value, new_value, created_at')
        .in('session_id', auditSessionIds)
        .order('created_at', { ascending: false })
        .limit(80)
      : Promise.resolve({ data: [] as TournamentAuditLog[], error: null })

    const [editorsResult, poolsResult, entriesResult, matchesResult, auditResult] = await Promise.all([
      client.from('tournament_editors').select('id, session_id, profile_id, display_name, avatar_url, avatar_emoji, avatar_initials, avatar_color, avatar_text_color, profile_motto'),
      client.from('tournament_pools').select('id, session_id, name, sort_order').is('deleted_at', null).order('sort_order', { ascending: true }),
      client.from('tournament_pool_entries').select('id, session_id, pool_id, participant_id, profile_id, seed, team_label').is('deleted_at', null),
      client
        .from('tournament_matches')
        .select('id, session_id, pool_id, stage, round, match_number, participant_a_id, participant_b_id, score_a, score_b, wins_a, wins_b, winner_participant_id, loser_participant_id, status, arena_number, queue_position, best_of')
        .is('deleted_at', null)
        .order('round', { ascending: true })
        .order('match_number', { ascending: true }),
      auditRequest,
    ])

    const firstError = editorsResult.error || poolsResult.error || entriesResult.error || matchesResult.error || auditResult.error
    if (firstError) {
      setCreateStatus(firstError.message)
      tournamentDataLoadingRef.current = false
      return
    }

    tournamentDataLoadedRef.current = true
    tournamentDataLoadingRef.current = false
    setTournamentData({
      editors: (editorsResult.data ?? []) as TournamentEditor[],
      pools: (poolsResult.data ?? []) as TournamentPool[],
      poolEntries: (entriesResult.data ?? []) as TournamentPoolEntry[],
      matches: (matchesResult.data ?? []) as TournamentMatch[],
      auditLogs: (auditResult.data ?? []) as TournamentAuditLog[],
    })
  }

  useEffect(() => {
    ensurePastSessionsLoadedRef.current = ensurePastSessionsLoaded
    ensureSessionsLoadedRef.current = ensureSessionsLoaded
    ensureTournamentDataLoadedRef.current = ensureTournamentDataLoaded
    ensureUpcomingSessionsThroughDateRef.current = ensureUpcomingSessionsThroughDate
    loadMoreUpcomingSessionsRef.current = loadMoreUpcomingSessions
    loadProfileRef.current = loadProfile
    loadTournamentDataRef.current = loadTournamentData
    notifySessionRef.current = notifySession
    preparePasswordRecoveryFromUrlRef.current = preparePasswordRecoveryFromUrl
    queueRealtimeRefreshRef.current = queueRealtimeRefresh
    refreshSessionsIfLoadedRef.current = refreshSessionsIfLoaded
    syncProfileEverywhereRef.current = syncProfileEverywhere
    resetPasswordReadyTextRef.current = text.resetPasswordReady
  })

  useEffect(() => {
    if (!hasMountedInitialViewSyncRef.current) {
      hasMountedInitialViewSyncRef.current = true
      return
    }

    return schedulePostEffectStateUpdate(() => {
      setActiveView((currentView) => currentView === initialView ? currentView : initialView)
    })
  }, [initialView, setActiveView])

  useEffect(() => {
    if (!restoreStoredView || operatorCalendarLanding) return undefined

    let storedView: AppView | null = null

    try {
      const storedValue = window.localStorage.getItem(BOOKING_ACTIVE_VIEW_STORAGE_KEY)
      storedView = isBookingAppView(storedValue) ? storedValue : null
    } catch {
      storedView = null
    }

    if (!storedView) return undefined

    return schedulePostEffectStateUpdate(() => {
      setActiveView((currentView) => currentView === storedView ? currentView : storedView)
    })
  }, [operatorCalendarLanding, restoreStoredView, setActiveView])

  useEffect(() => {
    if (!externalLanguage) return
    return schedulePostEffectStateUpdate(() => {
      setLanguage((currentLanguage) => currentLanguage === externalLanguage ? currentLanguage : externalLanguage)
    })
  }, [externalLanguage])

  useEffect(() => {
    storeLanguage(language)
    let active = true

    void loadTranslation(language).then((nextText) => {
      if (active) setText(nextText)
    })

    return () => {
      active = false
    }
  }, [language])

  useEffect(() => {
    try {
      window.localStorage.setItem(BOOKING_ACTIVE_VIEW_STORAGE_KEY, activeView)
    } catch { }

    const navigation: Record<string, string> | null = activeView === 'create' && createSessionMode === 'calendar'
      ? { mode: 'calendar', date: calendarWeekStart, venue: bookingVenue }
      : activeView === 'staff' && calendarBookingDraft
        ? { mode: 'staff-booking', date: calendarBookingDraft.date, time: calendarBookingDraft.time, venue: calendarBookingDraft.venueKey }
        : activeView === 'tickets' && calendarTicketDraft
          ? { mode: 'client-ticket', date: ticketDate, time: ticketTime, venue: bookingVenue }
          : activeView === 'tickets'
            ? { venue: publicTicketVenue, ...(ticketType === 'birthday' ? { birthday: '1', package: activeBirthdayPackage?.id ?? 'custom' } : {}) }
            : null
    onActiveViewChange?.(activeView, navigation ? new URLSearchParams(navigation).toString() : activeView === 'create' ? '' : undefined)
  }, [activeView, activeBirthdayPackage?.id, ticketType, bookingVenue, publicTicketVenue, calendarBookingDraft, calendarTicketDraft, calendarWeekStart, createSessionMode, onActiveViewChange, ticketDate, ticketTime])

  useEffect(() => {
    onProfileChange?.(profile)
  }, [profile, onProfileChange])

  useEffect(() => {
    let active = true

    void (async () => {
      const recoverySessionReady = await preparePasswordRecoveryFromUrlRef.current()
      if (!active) return
      if (recoverySessionReady === false) {
        setIsProfileAuthLoading(false)
        return
      }
      await loadProfileRef.current()
      if (!active) return
    })()

    return () => {
      active = false
    }
  }, [setIsProfileAuthLoading])

  useEffect(() => {
    if (activeView === 'tickets' || activeView === 'create' || activeView === 'profile') {
      ensureSessionsLoadedRef.current()
    }

  }, [activeView, userId])

  useEffect(() => {
    if (activeView !== 'profile' || pendingTicketAuthAction) return undefined

    const pendingBooking = readPendingTicketAccountBooking()
    if (!pendingBooking) return undefined

    return schedulePostEffectStateUpdate(() => {
      setCentreMallSelected(pendingBooking.venue === centreMallVenue)
      if (pendingBooking.venue && pendingBooking.venue !== centreMallVenue) setBookingVenue(pendingBooking.venue)
      setTicketType(pendingBooking.ticketType)
      setTicketDate(pendingBooking.date)
      setTicketTime(pendingBooking.time)
      setTicketPlayers(pendingBooking.players)
      setTicketDuration(pendingBooking.duration)
      setTicketSpecialNote(pendingBooking.specialNote)
      const preset = selectedBirthdayPackage(pendingBooking.ticketType, pendingBooking.players, pendingBooking.duration, pendingBooking.specialNote)
      setTicketArenaCount(pendingBooking.arenaCount ?? (preset ? birthdayPackageSelection(preset.id, pendingBooking.venue === centreMallVenue ? bookingVenue : pendingBooking.venue ?? bookingVenue)!.arenas : 1))
      setPendingTicketAuthAction('book-after-login')
      setAuthMode(pendingBooking.authMode)
      setAuthStep('email')
      setProfilePassword('')
      setProfileStatus('')
    })
  }, [activeView, bookingVenue, pendingTicketAuthAction, setTicketArenaCount, setAuthMode, setAuthStep, setPendingTicketAuthAction, setProfilePassword, setProfileStatus, setTicketDate, setTicketDuration, setTicketPlayers, setTicketSpecialNote, setTicketTime, setTicketType])

  useEffect(() => {
    if (activeView === 'tickets') {
      void ensureUpcomingSessionsThroughDateRef.current(ticketDate)
    }

    if (activeView === 'create') {
      void ensureUpcomingSessionsThroughDateRef.current(sessionDate)
    }

  }, [activeView, ticketDate, sessionDate])

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | null = null

    void getSupabase().then((client) => {
      if (!active) return

      const { data: authListener } = client.auth.onAuthStateChange((event, session) => {
        if (!requiresStaffKioskPin(session?.user.email)) {
          setStaffKioskOperatorToken('')
          setKioskOperator(null)
        }

        authDebug('authStateChange', {
          event,
          hasSession: Boolean(session),
          user: session?.user ? {
            id: session.user.id,
            email: session.user.email,
            emailConfirmedAt: session.user.email_confirmed_at,
            lastSignInAt: session.user.last_sign_in_at,
            appMetadata: session.user.app_metadata,
            userMetadata: session.user.user_metadata,
          } : null,
        })

        if (event === 'SIGNED_OUT') {
          setUserId('')
          setAuthEmail('')
          setProfile(null)
          setPhoneSetupRequired(false)
          setPhoneSetupEmail('')
          setPhoneSetupSentTo('')
          setIsProfileAuthLoading(false)
          setMfaFactors([])
          setMfaEnrollment(null)
          setMfaChallenge(null)
          setMfaChallengeCode('')
          setMfaVerifyCode('')
          setMfaRequired(false)
          setMfaStatus('')
        }

        if (event === 'PASSWORD_RECOVERY' && session) {
          setUserId(session.user.id)
          setProfileEmail((currentEmail) => session.user.email || currentEmail)
          setIsRecoveryMode(true)
          setActiveView('profile')
          setAuthMode('login')
          setAuthStep('email')
          setProfileStatus(resetPasswordReadyTextRef.current)
        }
      })

      unsubscribe = () => authListener.subscription.unsubscribe()
    })

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [setActiveView, setAuthEmail, setAuthMode, setAuthStep, setIsProfileAuthLoading, setIsRecoveryMode, setKioskOperator, setMfaChallenge, setMfaChallengeCode, setMfaEnrollment, setMfaFactors, setMfaRequired, setMfaStatus, setMfaVerifyCode, setPhoneSetupEmail, setPhoneSetupRequired, setPhoneSetupSentTo, setProfile, setProfileEmail, setProfileStatus, setUserId])

  useEffect(() => {
    if (!profile) return
    return schedulePostEffectStateUpdate(() => syncProfileEverywhereRef.current(profile))
  }, [profile])

  useEffect(() => {
    let active = true
    let cleanup: (() => void) | null = null

    void getSupabase().then((client) => {
      if (!active) return

      const channel = client
        .channel('vrena-live-refresh')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions' }, () => {
          queueRealtimeRefreshRef.current(['sessions'])
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'session_participants' }, () => {
          queueRealtimeRefreshRef.current(['sessions'])
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_editors' }, () => {
          queueRealtimeRefreshRef.current(['tournament'])
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_pools' }, () => {
          queueRealtimeRefreshRef.current(['tournament'])
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_pool_entries' }, () => {
          queueRealtimeRefreshRef.current(['tournament'])
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_matches' }, () => {
          queueRealtimeRefreshRef.current(['tournament'])
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_audit_log' }, () => {
          queueRealtimeRefreshRef.current(['tournament'])
        })
        .subscribe()

      cleanup = () => {
        client.removeChannel(channel)
      }
    })

    return () => {
      active = false
      if (realtimeRefreshTimerRef.current) {
        window.clearTimeout(realtimeRefreshTimerRef.current)
        realtimeRefreshTimerRef.current = null
      }
      realtimeRefreshQueueRef.current = new Set()
      cleanup?.()
    }
  }, [])

  useEffect(() => {
    if (!userId) return undefined

    let active = true
    let cleanup: (() => void) | null = null

    void getSupabase().then((client) => {
      if (!active) return

      const channel = client
        .channel(`vrena-profile-refresh:${userId}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` },
          () => {
            queueRealtimeRefreshRef.current(['profile', 'sessions', 'tournament'])
          }
        )
        .subscribe()

      cleanup = () => {
        client.removeChannel(channel)
      }
    })

    return () => {
      active = false
      cleanup?.()
    }
  }, [userId])

  useEffect(() => {
    const shouldShowCaptcha = authMode === 'reset' || ((authMode === 'create' || authMode === 'login') && authStep === 'credentials')

    if (typeof window === 'undefined' || profile || activeView !== 'profile' || !shouldShowCaptcha) return

    let cancelled = false

    ensureHCaptcha().then((hcaptcha) => {
      if (cancelled || !captchaContainerRef.current || !hcaptcha || captchaWidgetId.current) return

      captchaWidgetId.current = hcaptcha.render(captchaContainerRef.current, {
        sitekey: HCAPTCHA_SITE_KEY,
        callback: (token) => {
          updateCaptchaToken(token)
        },
        'expired-callback': () => updateCaptchaToken(''),
        'error-callback': () => updateCaptchaToken(''),
      })
    }).catch(() => {
      if (!cancelled) updateCaptchaToken('')
    })

    return () => {
      cancelled = true
      updateCaptchaToken('')

      removeHCaptchaWidget(captchaWidgetId.current)
      captchaWidgetId.current = null
    }
  }, [activeView, authMode, authStep, captchaContainerRef, captchaWidgetId, profile, updateCaptchaToken])

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (profile || isRecoveryMode || activeView !== 'profile' || authMode !== 'login') return

    warmSupabaseClient()
  }, [activeView, authMode, isRecoveryMode, profile, warmSupabaseClient])

  useEffect(() => {
    if (activeView === 'create') void ensureStaffGameGuidesLoaded()
  }, [activeView, ensureStaffGameGuidesLoaded])

  const createSessionGames = gameGuideCatalog.filter((game) =>
    game.id !== 'sim-racing' && game.venues.includes(bookingVenue)
  )

  const arenaOccupancy = useArenaOccupancy(ticketDate, sessions)
  const getCafeSoftOpeningTimeOptions = cafeTicketTimes
  const getTicketTimeOptions = useCallback((date: string, duration: number, arenaCount: number) => {
    if (!arenaOccupancy || date < arenaOccupancy.date || date > arenaOccupancy.through) return []
    return arenaTimeOptions(bookingVenue, date, duration, arenaCount, arenaOccupancy.rows)
  }, [arenaOccupancy, bookingVenue])

  const sessionArenaOccupancy = useArenaOccupancy(sessionDate, sessions)
  const sessionDurationOptions = useMemo(() => customerBookingDurations(sessionDate), [sessionDate])
  const timeOptions = useMemo(() => {
    if (!sessionArenaOccupancy) return []
    return arenaTimeOptions(bookingVenue, sessionDate, sessionDuration, sessionArenaCount, sessionArenaOccupancy.rows)
      .map((option) => ({ ...option, label: `${option.label} (${option.remaining} ${option.remaining > 1 ? text.arenasAvailable : text.arenaAvailable})` }))
  }, [bookingVenue, sessionArenaOccupancy, sessionArenaCount, sessionDate, sessionDuration, text.arenaAvailable, text.arenasAvailable])

  useEffect(() => {
    if (sessionDurationOptions.includes(sessionDuration)) return
    return schedulePostEffectStateUpdate(() => {
      setSessionDuration(sessionDurationOptions.find((duration) => duration >= sessionDuration) ?? sessionDurationOptions[sessionDurationOptions.length - 1])
      setSessionTime('')
    })
  }, [sessionDuration, sessionDurationOptions, setSessionDuration, setSessionTime])

  useEffect(() => {
    if (!sessionArenaOccupancy || !sessionTime || timeOptions.some((option) => option.value === sessionTime)) return
    return schedulePostEffectStateUpdate(() => setSessionTime(''))
  }, [sessionArenaOccupancy, sessionTime, timeOptions, setSessionTime])

  const activeTicketService = selectedTicketService(ticketType)
  const activeTicketPriceBlockMinutes = isCentreMallTicket ? centreMallDuration : ticketPriceBlockMinutesForDate(ticketDate)
  const activeTicketDuration = isCentreMallTicket ? centreMallDuration : Math.min(ticketMaxCustomerDurationMinutes, Math.max(activeTicketPriceBlockMinutes, ticketDuration))
  const activeTicketArenaCount = isHaDoBookingVenue && !isCentreMallTicket ? ticketArenaCountForPlayers(ticketArenaCount) : 1
  const regularTicketTimeOptions = useMemo(() => getTicketTimeOptions(ticketDate, activeTicketDuration, activeTicketArenaCount),
    [activeTicketArenaCount, activeTicketDuration, getTicketTimeOptions, ticketDate])
  const ticketTimeOptions = isCentreMallTicket ? centreMallTimeOptions : regularTicketTimeOptions
  useEffect(() => {
    if (ticketConfirmation || activeView !== 'tickets' || ticketTimeOptions.length === 0) return

    const selectedTimeStillAvailable = ticketTimeOptions.some((option) => option.value === ticketTime)
    if (ticketTime && selectedTimeStillAvailable) return

    return schedulePostEffectStateUpdate(() => {
      setTicketTime((currentTime) => (
        currentTime && ticketTimeOptions.some((option) => option.value === currentTime)
          ? currentTime
          : ticketTimeOptions[0].value
      ))
      if (ticketTime && !selectedTimeStillAvailable) setTicketConfirmation(null)
    })
  }, [activeView, setTicketConfirmation, setTicketTime, ticketConfirmation, ticketTime, ticketTimeOptions])
  const ticketNextAvailableSearchEndDate = useMemo(() => {
    if (isCentreMallTicket || !ticketDate) return ''

    const searchStartDate = ticketDate < localDateString() ? localDateString() : ticketDate
    return addDaysToDateValue(searchStartDate, TICKET_NEXT_AVAILABLE_SCAN_DAYS)
  }, [isCentreMallTicket, ticketDate])
  const nextTicketDateWithAvailability = useMemo(() => {
    if (!ticketDate || ticketTimeOptions.length > 0 || !ticketNextAvailableSearchEndDate) return ''

    const searchStartDate = ticketDate < localDateString() ? localDateString() : ticketDate
    for (let offset = 1; offset <= TICKET_NEXT_AVAILABLE_SCAN_DAYS; offset += 1) {
      const candidateDate = addDaysToDateValue(searchStartDate, offset)
      const candidateOptions = getTicketTimeOptions(candidateDate, activeTicketDuration, activeTicketArenaCount)
      if (candidateOptions.length > 0) return candidateDate
    }

    return ''
  }, [
    activeTicketArenaCount,
    activeTicketDuration,
    getTicketTimeOptions,
    ticketDate,
    ticketNextAvailableSearchEndDate,
    ticketTimeOptions.length,
  ])
  useEffect(() => {
    if (ticketConfirmation || activeView !== 'tickets' || !ticketDate || ticketTimeOptions.length > 0 || !ticketNextAvailableSearchEndDate) return

    const loadedThroughDate = upcomingSessionsThroughRef.current || ''
    if (loadingSessionRangeRef.current) {
      const retryTimer = window.setTimeout(() => {
        setTicketAvailabilitySearchTick((tick) => tick + 1)
      }, 250)
      return () => window.clearTimeout(retryTimer)
    }

    if (!sessionsLoadedRef.current || !loadedThroughDate || loadedThroughDate < ticketNextAvailableSearchEndDate) {
      if (ticketAvailabilitySearchLoadingRef.current) return
      ticketAvailabilitySearchLoadingRef.current = true
      void ensureUpcomingSessionsThroughDateRef.current(ticketNextAvailableSearchEndDate)
        .finally(() => {
          ticketAvailabilitySearchLoadingRef.current = false
          setTicketAvailabilitySearchTick((tick) => tick + 1)
        })
      return
    }

    if (!nextTicketDateWithAvailability || nextTicketDateWithAvailability === ticketDate) return

    return schedulePostEffectStateUpdate(() => {
      setTicketDate((currentDate) => currentDate === ticketDate ? nextTicketDateWithAvailability : currentDate)
      setTicketTime('')
      setTicketConfirmation(null)
      clearTicketStatus()
    })
  }, [activeView, clearTicketStatus, nextTicketDateWithAvailability, setTicketAvailabilitySearchTick, setTicketConfirmation, setTicketDate, setTicketTime, ticketAvailabilitySearchLoadingRef, ticketAvailabilitySearchTick, ticketConfirmation, ticketDate, ticketNextAvailableSearchEndDate, ticketTimeOptions.length])
  const [paymentVoucherCode, setPaymentVoucherCode] = useState('')
  const ticketVoucherRequestRef = useRef<{ signature: string; id: string } | null>(null)
  const {
    ticketUseLoyaltyPoints,
    ticketLoyaltyPointsToRedeem,
    isLoadingTicketLoyalty,
    ticketDiscountCode,
    ticketDiscountQuote,
    ticketDiscountStatus,
    isCheckingTicketDiscount,
    setTicketUseLoyaltyPoints,
    setTicketLoyaltyPointsToRedeem,
    setTicketLoyaltyRedemption,
    setTicketDiscountCode,
    setTicketDiscountQuote,
    setTicketAutomaticDiscountQuote,
    setTicketDiscountStatus,
    currentTicketPricing: standardTicketPricing,
    currentTicketUnitPrice: standardTicketUnitPrice,
    isSpecialTicketType,
    activeTicketDiscountAmount,
    activeTicketDiscountSource,
    ticketLoyaltyBalance,
    ticketLoyaltyRedeemValue,
    maxTicketLoyaltyPoints,
    appliedTicketLoyaltyPoints,
    ticketLoyaltyDiscountAmount,
    currentTicketTotalPrice: standardTicketTotalPrice,
    estimatedTicketLoyaltyPointsEarned,
    estimatedTicketLoyaltyReductionValue,
    ticketDiscountCodeInvalidText,
    ticketDiscountCodeCheckingText
  } = useTicketCheckout({
    ticketType,
    ticketDate,
    ticketTime,
    ticketPlayers,
    activeTicketDuration,
    activeTicketArenaCount,
    bookingVenue,
    isHaDoBookingVenue: isHaDoBookingVenue && !isCentreMallTicket,
    activeView,
    profile,
    text,
  })
  const currentTicketTotalPrice = isCentreMallTicket ? centreMallPrice * ticketPlayers : standardTicketTotalPrice
  const currentTicketUnitPrice = isCentreMallTicket ? centreMallPrice : standardTicketUnitPrice
  const currentTicketPricing = isCentreMallTicket ? {
    arenaCount: 1, durationBlocks: 1, chargedPlayersPerBlock: ticketPlayers, chargedPlayerSpots: ticketPlayers,
    grossPrice: currentTicketTotalPrice, discountRate: 0, discountAmount: 0, totalPrice: currentTicketTotalPrice,
    baseUnitPrice: centreMallPrice, unitPrice: centreMallPrice, requiredSlots: 1,
  } : standardTicketPricing
  const centreMallGuideGames = useMemo(() => centreMallGames.map(eventGame => {
    const game = gameGuideCatalog.find(item => item.id === eventGame.id)
    return { ...eventGame, ...game, title: eventGame.title, popUp: true, venues: [], durationMinutes: centreMallDuration,
      maxPlayersPerArena: Math.min(game?.maxPlayersPerArena || centreMallCapacity, centreMallCapacity) }
  }), [gameGuideCatalog])
  const gameGuideGames = useMemo(() => {
    if (!gameGuideGameId) return gameGuideCatalog
    const focusedGame = gameGuideCatalog.find((game) => game.id === gameGuideGameId)
    if (!focusedGame) return gameGuideCatalog
    return [focusedGame, ...gameGuideCatalog.filter((game) => game.id !== gameGuideGameId)]
  }, [gameGuideGameId, gameGuideCatalog])

  const minimumTicketDuration = ticketDurationForPlayers(ticketType, ticketPlayers, activeTicketArenaCount, ticketDate, bookingVenue)
  const ticketDurationOptions = useMemo(() => {
    if (isCentreMallTicket) return [centreMallDuration]
    if (activeBirthdayPackage) return [birthdayPackageDurationMinutes]
    const durationOptions = customerBookingDurations(ticketDate)

    if (!ticketDate) return durationOptions

    return durationOptions.filter((duration) => {
      if (duration < minimumTicketDuration) return false
      const options = getTicketTimeOptions(ticketDate, duration, activeTicketArenaCount)
      if (ticketTime) return options.some((option) => option.value === ticketTime)
      return options.length > 0
    })
  }, [activeBirthdayPackage, activeTicketArenaCount, getTicketTimeOptions, isCentreMallTicket, minimumTicketDuration, ticketDate, ticketTime])
  const ticketPlayerOptions = useMemo(() => {
    if (isCentreMallTicket) return Array.from({ length: centreMallCapacity }, (_, index) => index + 1)
    return Array.from(
      { length: Math.min(16, activeTicketService.maxPlayers) - activeTicketService.minPlayers + 1 },
      (_, index) => activeTicketService.minPlayers + index
    )
  }, [activeTicketService.maxPlayers, activeTicketService.minPlayers, isCentreMallTicket])

  useEffect(() => {
    // A new date's occupancy is asynchronous. Keep the calendar draft intact
    // until we can validate it; clearing it early also clears its route params.
    if (ticketConfirmation || isCentreMallTicket || !arenaOccupancy) return
    return schedulePostEffectStateUpdate(() => {
      if (ticketDurationOptions.length === 0) {
        if (ticketTime) setTicketTime('')
        return
      }

      if (!ticketDurationOptions.includes(activeTicketDuration)) {
        setTicketDuration(ticketDurationOptions[0])
        setTicketTime('')
        setTicketConfirmation(null)
      }
    })
  }, [activeTicketDuration, arenaOccupancy, isCentreMallTicket, setTicketConfirmation, setTicketDuration, setTicketTime, ticketConfirmation, ticketDurationOptions, ticketTime])

  const sessionDurationRecommendation = durationRecommendation(sessionMaxPlayers, sessionDuration)

  function handleSessionDateChange(value: string) {
    setSessionDate(value)
  }

  function showTicketStatus(message: string, variant: 'info' | 'error' = 'info') {
    setTicketStatus(message)
    setTicketStatusVariant(variant)
  }

  const restoreVenueFromHistory = useEffectEvent(() => {
    const requested = new URLSearchParams(window.location.search).get('venue')
    const venue = requested === centreMallVenue && isCentreMallBookingOpen(Date.now()) ? centreMallVenue
      : requested === 'cafe-des-stagiaires' ? requested : 'ha-do-centrosa'
    if (venue !== publicTicketVenue && window.location.pathname === '/tickets') handlePublicTicketVenueChange(venue)
    else if (venue !== centreMallVenue && venue !== bookingVenue) handleBookingVenueChange(venue)
  })

  useEffect(() => {
    const restore = () => restoreVenueFromHistory()
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])

  function handlePublicTicketVenueChange(value: TicketVenue) {
    if (value !== centreMallVenue) {
      if (centreMallSelected) {
        setCentreMallSelected(false)
        setTicketDate(localDateString())
        setTicketDuration(ticketDurationForPlayers('individual', ticketPlayers, 1, localDateString(), value))
      }
      handleBookingVenueChange(value)
      return
    }
    if (!isCentreMallBookingOpen(Date.now()) || isCentreMallTicket) return
    setCentreMallSelected(true)
    setCalendarTicketDraft(false)
    setTicketDate(firstCentreMallBookingDay(Date.now()))
    setTicketType('individual')
    setTicketArenaCount(1)
    setTicketDuration(centreMallDuration)
    setTicketPlayers(players => Math.min(centreMallCapacity, Math.max(1, players)))
    setTicketTime('')
    setTicketSpecialNote('')
    setTicketConfirmation(null)
    setPaymentVoucherCode('')
    setTicketDiscountCode('')
    setTicketDiscountQuote(null)
    setTicketAutomaticDiscountQuote(null)
    setTicketDiscountStatus('')
    setTicketLoyaltyPointsToRedeem('')
    clearTicketStatus()
    setActiveView('tickets')
  }

  function handleBookingVenueChange(value: BookingVenueId) {
    setPaymentVoucherCode('')
    const nextTicketDate = value === 'cafe-des-stagiaires' && ticketDate < CAFE_SOFT_OPENING_DATE
      ? CAFE_SOFT_OPENING_DATE
      : ticketDate
    setBookingVenue(value)
    if (value === 'cafe-des-stagiaires' && ((activeView === 'create' && createSessionMode !== 'calendar'))) {
      setActiveView('tickets')
    }
    const birthdayPreset = birthdayPackageSelection(activeBirthdayPackage?.id, value)
    setTicketArenaCount(birthdayPreset?.arenas ?? 1)
    setTicketDuration(birthdayPreset?.duration ?? ticketDurationForPlayers(ticketType, ticketPlayers, 1, nextTicketDate, value))
    setTicketTime('')
    setTicketConfirmation(null)
    setTicketDiscountCode('')
    setTicketDiscountQuote(null)
    setTicketAutomaticDiscountQuote(null)
    setTicketDiscountStatus('')
    setTicketLoyaltyPointsToRedeem('')
    clearTicketStatus()

    if (value === 'cafe-des-stagiaires' && ticketDate < CAFE_SOFT_OPENING_DATE) {
      setTicketDate(CAFE_SOFT_OPENING_DATE)
    }
  }

  async function prepareGuestTicketAction(): Promise<'ready' | 'blocked'> {
    const validation = validateGuestTicketContact(guestTicketContact, looseText)
    if (validation.error) {
      showTicketStatus(validation.error, 'error')
      return 'blocked'
    }

    if ((!isCentreMallTicket || guestTicketContact.email?.trim()) && !guestEmailIsValid(guestTicketContact.email)) { showTicketStatus(text.emailRequired, 'error'); return 'blocked' }
    clearTicketStatus()

    return 'ready'
  }

  async function claimPendingGuestTicketForAccount() {
    if (!pendingGuestTicketClaim?.phone || !pendingGuestTicketClaim.reference) return ''

    const claimDate = pendingGuestTicketClaim.date
    const { data, error } = await (await getSupabase()).rpc('claim_guest_ticket_booking', {
      p_guest_phone: pendingGuestTicketClaim.phone,
      p_ticket_reference: pendingGuestTicketClaim.reference,
    })

    if (error) return error.message || text.ticketBookingError

    const claimResult = (data && typeof data === 'object' ? data : {}) as { loyalty_points_total?: number | null }
    setPendingGuestTicketClaim(null)
    if (claimResult.loyalty_points_total !== undefined && claimResult.loyalty_points_total !== null) {
      const nextPointsTotal = Math.max(0, Math.floor(Number(claimResult.loyalty_points_total) || 0))
      setTicketLoyaltyRedemption((current) => current
        ? { ...current, loyalty_points_total: nextPointsTotal }
        : { loyalty_points_total: nextPointsTotal, redeem_value_vnd_per_point: ticketLoyaltyRedeemValue })
    }
    await loadSessions({ focusDate: claimDate })
    return ''
  }

  async function completePendingTicketAuth(activeProfile: Profile | null) {
    if (!pendingTicketAuthAction || !activeProfile || pendingTicketAuthCompletingRef.current) return false

    pendingTicketAuthCompletingRef.current = true
    try {
      if (pendingTicketAuthAction === 'claim-after-auth') {
        const claimError = await claimPendingGuestTicketForAccount()
        if (claimError) {
          showTicketStatus(claimError, 'error')
          setProfileStatus(claimError)
          setActiveView('tickets')
          return true
        }

        setTicketConfirmation((current) => current
          ? { ...current, guestPhone: undefined, guestName: undefined }
          : current)
        showTicketStatus(text.guestTicketSavedToAccount)
        setProfileStatus(text.guestTicketSavedToAccount)
        await loadProfile()
        setActiveView('tickets')
        return true
      }

      if (pendingTicketAuthAction === 'book-after-login') {
        // Authentication returns to the saved checkout for explicit confirmation.
        // Never replay a failed booking when the customer revisits their profile.
        clearPendingTicketAccountBooking()
        setActiveView('tickets')
        return true
      }

      return false
    } finally {
      setPendingTicketAuthAction(null)
      pendingTicketAuthCompletingRef.current = false
    }
  }

  const resumeAuthenticatedTicket = useEffectEvent(() => { void completePendingTicketAuth(profile) })
  useEffect(() => {
    if (pendingTicketAuthAction === 'book-after-login' && profile && !isProfileAuthLoading) {
      resumeAuthenticatedTicket()
    }
  }, [pendingTicketAuthAction, profile, isProfileAuthLoading])

  function validateTicketSelection(activeProfile = profile) {
    if (activeProfile) {
      const contact = validateGuestTicketContact({ name: '', phone: activeProfile.phone || '' }, looseText)
      if (contact.error) {
        // Keep the booking draft visible; collect the missing phone in checkout.
        const bookingContact = validateGuestTicketContact(guestTicketContact, looseText)
        if (bookingContact.error) {
          showTicketStatus(bookingContact.error, 'error')
          return false
        }
      }
    }
    const service = selectedTicketService(ticketType)
    const selectedTimeOption = ticketTimeOptions.find((option) => option.value === ticketTime)

    if (!ticketDate || !ticketTime || !selectedTimeOption) {
      showTicketStatus(text.ticketRequired, 'error')
      return false
    }

    if (ticketPlayers < service.minPlayers || ticketPlayers > (isCentreMallTicket ? centreMallCapacity : service.maxPlayers)) {
      showTicketStatus(text.ticketPlayersInvalid, 'error')
      return false
    }

    if (isCentreMallTicket) return true

    if (isHaDoBookingVenue && activeProfile && ticketUseLoyaltyPoints && isLoadingTicketLoyalty) {
      showTicketStatus(text.ticketLoyaltyLoading)
      return false
    }

    if (isHaDoBookingVenue && activeProfile && ticketUseLoyaltyPoints && maxTicketLoyaltyPoints > 0 && appliedTicketLoyaltyPoints <= 0) {
      showTicketStatus(text.ticketLoyaltyInvalid, 'error')
      return false
    }

    const normalizedTicketDiscountCode = ticketDiscountCode.trim().toUpperCase()
    if (isHaDoBookingVenue && !isSpecialTicketType && normalizedTicketDiscountCode && isCheckingTicketDiscount) {
      showTicketStatus(ticketDiscountCodeCheckingText)
      return false
    }

    if (isHaDoBookingVenue && !isSpecialTicketType && normalizedTicketDiscountCode && !ticketDiscountQuote) {
      showTicketStatus(ticketDiscountCodeInvalidText, 'error')
      return false
    }

    return true
  }

  function handleBirthdayPackageChange(id: string) {
    const preset = birthdayPackageSelection(id, bookingVenue)
    if (!preset) {
      setPaymentVoucherCode('')
      setTicketSpecialNote(withoutBirthdayPackageNote(ticketSpecialNote))
      setTicketConfirmation(null)
      return
    }
    setTicketType('birthday')
    setTicketPlayers(preset.players)
    setTicketDuration(preset.duration)
    setTicketArenaCount(preset.arenas)
    setTicketSpecialNote([preset.note, withoutBirthdayPackageNote(ticketSpecialNote)].filter(Boolean).join('\n').slice(0, 500))
    setTicketTime('')
    setTicketConfirmation(null)
    setTicketDiscountCode('')
    setTicketDiscountQuote(null)
    setTicketDiscountStatus('')
    setTicketAutomaticDiscountQuote(null)
    setTicketLoyaltyPointsToRedeem('')
    clearTicketStatus()
  }

  function handleTicketTypeChange(value: TicketType) {
    if (value === ticketType) return
    if (value === 'birthday') {
      handleBirthdayPackageChange('mini-mission')
      return
    }
    setTicketSpecialNote(withoutBirthdayPackageNote(ticketSpecialNote))
    const service = selectedTicketService(value)
    const nextPlayers = Math.min(service.maxPlayers, Math.max(service.minPlayers, ticketPlayers))
    const nextDuration = Math.max(ticketDurationForPlayers(value, nextPlayers, activeTicketArenaCount, ticketDate, bookingVenue), ticketDuration)
    const nextIsSpecialTicket = value !== 'individual'
    setTicketType(value)
    setTicketPlayers(nextPlayers)
    setTicketDuration(nextDuration)
    setTicketTime('')
    setTicketConfirmation(null)
    clearTicketStatus()
    if (nextIsSpecialTicket) {
      setPaymentVoucherCode('')
      setTicketDiscountCode('')
      setTicketDiscountQuote(null)
      setTicketDiscountStatus('')
      setTicketAutomaticDiscountQuote(null)
      setTicketLoyaltyPointsToRedeem('')
    } else {
      setTicketSpecialNote('')
    }
  }

  function handleTicketSpecialNoteChange(value: string) {
    setTicketSpecialNote(value.slice(0, 500))
    setTicketConfirmation(null)
    clearTicketStatus()
  }

  function handleTicketPlayersChange(value: number) {
    if (isCentreMallTicket) {
      setTicketPlayers(Math.min(centreMallCapacity, Math.max(1, value)))
      setTicketConfirmation(null)
      return
    }
    if (activeBirthdayPackage && value !== activeBirthdayPackage.players) setTicketSpecialNote(withoutBirthdayPackageNote(ticketSpecialNote))
    const nextArenaCount = !isHaDoBookingVenue ? 1 : activeTicketArenaCount
    const nextMinimumDuration = ticketDurationForPlayers(ticketType, value, nextArenaCount, ticketDate, bookingVenue)
    const nextDuration = Math.max(nextMinimumDuration, ticketDuration)
    const nextTimeOptions = getTicketTimeOptions(ticketDate, nextDuration, nextArenaCount)
    const keepsSelectedTime = ticketTime && nextTimeOptions.some((option) => option.value === ticketTime)

    setTicketPlayers(value)
    setTicketArenaCount(nextArenaCount)
    setTicketDuration(nextDuration)
    setTicketConfirmation(null)
    if (!keepsSelectedTime || nextDuration !== activeTicketDuration || nextArenaCount !== activeTicketArenaCount) {
      setTicketTime('')
    }
  }

  function handleTicketArenaCountChange(value: number) {
    if (activeBirthdayPackage && value !== activeTicketArenaCount) setTicketSpecialNote(withoutBirthdayPackageNote(ticketSpecialNote))
    const nextArenaCount = !isHaDoBookingVenue ? 1 : ticketArenaCountForPlayers(value)
    const nextMinimumDuration = ticketDurationForPlayers(ticketType, ticketPlayers, nextArenaCount, ticketDate, bookingVenue)
    const nextDuration = Math.max(nextMinimumDuration, ticketDuration)
    const nextTimeOptions = getTicketTimeOptions(ticketDate, nextDuration, nextArenaCount)
    const keepsSelectedTime = ticketTime && nextTimeOptions.some((option) => option.value === ticketTime)

    setTicketArenaCount(nextArenaCount)
    setTicketDuration(nextDuration)
    setTicketConfirmation(null)
    clearTicketStatus()
    if (!keepsSelectedTime || nextDuration !== activeTicketDuration || nextArenaCount !== activeTicketArenaCount) {
      setTicketTime('')
    }
  }

  function handleTicketDurationChange(value: number) {
    if (activeBirthdayPackage && value !== birthdayPackageDurationMinutes) setTicketSpecialNote(withoutBirthdayPackageNote(ticketSpecialNote))
    const nextDuration = Math.min(ticketMaxCustomerDurationMinutes, Math.max(activeTicketPriceBlockMinutes, value))
    const nextTimeOptions = getTicketTimeOptions(ticketDate, nextDuration, activeTicketArenaCount)
    const keepsSelectedTime = ticketTime && nextTimeOptions.some((option) => option.value === ticketTime)

    setTicketDuration(nextDuration)
    if (!keepsSelectedTime) setTicketTime('')
    setTicketConfirmation(null)
  }

  function handleTicketUseLoyaltyPointsChange(checked: boolean) {
    setTicketUseLoyaltyPoints(checked)
    setTicketConfirmation(null)
    if (checked) {
      setTicketLoyaltyPointsToRedeem((current) => {
        const requested = Math.max(0, Math.floor(Number(current) || 0))
        const nextPoints = requested > 0 ? Math.min(requested, maxTicketLoyaltyPoints) : maxTicketLoyaltyPoints
        return nextPoints > 0 ? String(nextPoints) : ''
      })
    } else {
      setTicketLoyaltyPointsToRedeem('')
    }
  }

  function handleTicketLoyaltyPointsChange(value: string) {
    const requested = Math.max(0, Math.floor(Number(value) || 0))
    const nextPoints = maxTicketLoyaltyPoints > 0 ? Math.min(requested, maxTicketLoyaltyPoints) : 0
    setTicketLoyaltyPointsToRedeem(value === '' ? '' : String(nextPoints))
    setTicketConfirmation(null)
  }

  function handleTicketDiscountCodeChange(value: string) {
    setTicketDiscountCode(value.toUpperCase())
    setTicketDiscountQuote(null)
    setTicketDiscountStatus('')
    setTicketConfirmation(null)
  }

  function handleMaxPlayersChange(value: number) {
    setSessionMaxPlayers(value)

    if (value < 8) {
      setSessionArenaCount(1)
    }
  }

  function handleArenaCountChange(value: number) {
    if (value === 2 && sessionMaxPlayers < 8) {
      setSessionMaxPlayers(8)
    }

    setSessionArenaCount(value)
  }

  function durationRecommendation(maxPlayers: number, duration: number) {
    if (maxPlayers > 8 && duration < 60) return text.durationRecommend60
    if (maxPlayers > 4 && duration < 40) return text.durationRecommend40
    return ''
  }

  const calendarWeekDays = useMemo(() => {
    return weekDaysFromStart(calendarWeekStart).map((value) => ({ value, ...formatDayButton(value, language) }))
  }, [calendarWeekStart, language])

  const calendarWeekEnd = addDaysToDateValue(calendarWeekStart, 6)

  const calendarSessions = useMemo(() => {
    return sortSessionsByStart(
      (calendarData.scope === calendarScope ? calendarData.sessions : []).filter((session) => session.date >= calendarWeekStart && session.date <= calendarWeekEnd && (session.venue_key || 'ha-do-centrosa') === bookingVenue && session.status !== 'cancelled' && !['cancelled', 'expired'].includes(session.ticket_status || ''))
    )
  }, [bookingVenue, calendarWeekEnd, calendarWeekStart, calendarData, calendarScope])
  const calendarSessionLanes = useMemo(() => calendarLanes(calendarSessions), [calendarSessions])

  const joinedUpcomingSessions = useMemo(() => {
    if (!userId) return []

    return sessions
      .filter((session) =>
        isUpcomingSession(session)
        && (session.session_participants ?? []).some((participant) => participant.profile_id === userId)
      )
      .sort((a, b) => sessionStartDate(a).getTime() - sessionStartDate(b).getTime())
  }, [sessions, userId])

  const checkInSession = useMemo(() => {
    if (!checkInTarget) return undefined
    return sessions.find((session) => session.id === checkInTarget.sessionId)
  }, [checkInTarget, sessions])

  const checkInParticipant = useMemo(() => {
    if (!checkInTarget || !checkInSession) return undefined
    return (checkInSession.session_participants ?? []).find((participant) => participant.id === checkInTarget.participantId)
  }, [checkInSession, checkInTarget])
  const normalizedCheckInPaymentSplits = useMemo(() => normalizeParticipantPaymentSplits(checkInPaymentSplits), [checkInPaymentSplits])
  const checkInPaymentTotal = useMemo(() => participantPaymentSplitTotal(normalizedCheckInPaymentSplits), [normalizedCheckInPaymentSplits])

  const currentProfileAvatar = profile ? avatarFields(profile) : null

  const staffAccessRank = profile
    ? Math.max(staffConsoleRank(profile.role, profile.email), staffConsoleRank(profile.role, authEmail))
    : 0
  const hasVerifiedTotpFactor = mfaFactors.some((factor) => factor.status === 'verified')
  const staffAccountEmail = authEmail || profile?.email || ''
  const staffMfaEnrollmentRequired = Boolean(
    profile
    && staffAccessRank >= 20
    && !requiresStaffKioskPin(staffAccountEmail)
    && !hasVerifiedTotpFactor
  )
  const sharedKioskAccount = requiresStaffKioskPin(staffAccountEmail)
  const handleKioskOperatorChange = useCallback((operator: StaffKioskOperator | null) => {
    onOperatorWorkspaceChange(operator ? staffKioskCalendarLanding(bookingVenue) : null)
  }, [bookingVenue, onOperatorWorkspaceChange])
  const handleKioskLockChange = useCallback((lock: (() => void) | null) => {
    setKioskLock(() => lock)
  }, [setKioskLock])
  const canAccessStaffConsole = Boolean(profile && (
    sharedKioskAccount
      ? canStaffKioskOperatorAccessStaff(kioskOperator?.accessRole)
      : canEnterStaffConsole({
        authEmail: staffAccountEmail,
        hasVerifiedMfaFactor: hasVerifiedTotpFactor,
        mfaAssuranceLevel,
        profileRank: staffAccessRank,
      })
  ))
  const canAccessHrConsole = Boolean(profile && canAccessStaffConsole
    && canAccessStaffEmployeeDirectory(staffAccountEmail, profile.role, staffAccessRank))
  const { locations: staffLocations } = useStaffLocations(canAccessStaffConsole, kioskOperator?.profileId || profile?.id || '')
  const staffLocationAllowed = !canAccessStaffConsole || staffLocations.some((location) => location.venue_key === bookingVenue)
  const applyStaffCalendarVenue = useEffectEvent(handleBookingVenueChange)
  useEffect(() => {
    if (!sharedKioskAccount || activeView !== 'create' || createSessionMode !== 'calendar' || staffLocationAllowed) return
    const venue = staffLocations.map((location) => location.venue_key)
      .find((key) => key === 'ha-do-centrosa' || key === 'cafe-des-stagiaires')
    if (venue) return schedulePostEffectStateUpdate(() => applyStaffCalendarVenue(venue))
  }, [activeView, createSessionMode, sharedKioskAccount, staffLocationAllowed, staffLocations])
  const canManageCalendarBookings = staffLocationAllowed && canAccessStaffConsole && (sharedKioskAccount ? ['staff', 'manager'].includes(kioskOperator?.accessRole || '') : staffAccessRank >= 50)
  const calendarIds = useMemo(() => calendarSessions.map(session => session.id), [calendarSessions])
  const playedGames = useStaffPlayedGames(canManageCalendarBookings && activeView === 'create' && createSessionMode === 'calendar'
    ? calendarScope + '|' + bookingVenue + '|' + calendarWeekStart : '', calendarIds)
  const venueOpenMinutes = isHaDoBookingVenue ? OPEN_MINUTES : CAFE_OPEN_MINUTES
  const venueCloseMinutes = isHaDoBookingVenue ? CLOSE_MINUTES : CAFE_CLOSE_MINUTES
  const calendarStepMinutes = isHaDoBookingVenue ? TIME_STEP_MINUTES : CAFE_TIME_STEP_MINUTES
  // Recompute after saves/week/shop changes so every staff reservation remains visible.
  const [calendarOpenMinutes, calendarCloseMinutes] = calendarRange(
    venueOpenMinutes, venueCloseMinutes, calendarStepMinutes, calendarSessions, canManageCalendarBookings,
  )

  const calendarTimeSlots = useMemo(() => {
    return Array.from({ length: Math.floor((calendarCloseMinutes - calendarOpenMinutes) / calendarStepMinutes) }, (_, index) => {
      const minutes = calendarOpenMinutes + index * calendarStepMinutes
      return {
        minutes,
        value: minutesToTime(minutes),
        isHour: index === 0 || minutes % 60 === 0,
      }
    })
  }, [calendarOpenMinutes, calendarCloseMinutes, calendarStepMinutes])

  const staffCalendarClock = canManageCalendarBookings ? vietnamClock() : null
  const calendarAvailableSlotKeys = useMemo(() => {
    const availableKeys = new Set<string>()
    const today = localDateString()
    calendarWeekDays.forEach((day) => {
      if (day.value < today && !canManageCalendarBookings) return
      const duration = isHaDoBookingVenue || canManageCalendarBookings ? TIME_STEP_MINUTES : activeTicketDuration
      const options = isHaDoBookingVenue
        ? availableSessionTimes({ date: day.value, duration, arenaCount: 1, allowPast: canManageCalendarBookings, sessions: calendarData.scope === calendarScope ? calendarData.sessions : [], blockedTimes: calendarData.scope === calendarScope ? calendarData.blockedTimes : [], text: { arenaAvailable: text.arenaAvailable, arenasAvailable: text.arenasAvailable } })
        : getCafeSoftOpeningTimeOptions(day.value, duration, 1)
      options.forEach((option) => {
        const start = timeToMinutes(option.value)
        const cafeOccupied = !isHaDoBookingVenue && calendarSessions.some((session) => session.date === day.value && session.status === 'open' && rangesOverlap(start, start + duration, timeToMinutes(session.start_time), timeToMinutes(session.start_time) + session.duration_minutes))
        if (!cafeOccupied) availableKeys.add(`${day.value}-${option.value}`)
      })
    })
    return availableKeys
  }, [activeTicketDuration, canManageCalendarBookings, calendarSessions, calendarWeekDays, calendarData, calendarScope, getCafeSoftOpeningTimeOptions, isHaDoBookingVenue, text.arenaAvailable, text.arenasAvailable])

  useEffect(() => {
    if (activeView === 'create' && createSessionMode === 'calendar' && !isProfileAuthLoading) void loadCalendarWeek()
    // Reload the shared calendar after route hydration or a change in staff access.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView, createSessionMode, isProfileAuthLoading, canManageCalendarBookings, calendarScope])
  useForegroundRefresh(activeView === 'create' && createSessionMode === 'calendar' && !isProfileAuthLoading, () => {
    void loadCalendarWeek(undefined, { background: true })
  })

  useEffect(() => {
    if (!staffMfaEnrollmentRequired || activeView === 'profile') return
    return schedulePostEffectStateUpdate(() => setActiveView('profile'))
  }, [activeView, staffMfaEnrollmentRequired, setActiveView])

  function renderTariffTrigger(extraClassName = '') {
    return (
      <button className={`session-tariff-link ${extraClassName}`.trim()} type="button" onClick={() => setTariffPaymentOpen(true)}>
        {text.sessionTariffTitle}
      </button>
    )
  }

  function openGameGuide(gameId?: GameId | null) {
    setGameGuideGameId(gameId || null)
    setGameGuideOpen(true)
    void ensureStaffGameGuidesLoaded()
  }

  function renderGameGuideTrigger(gameId?: GameId | null, extraClassName = '') {
    return (
      <button
        className={`game-guide-link ${extraClassName}`.trim()}
        type="button"
        onClick={(event) => {
          event.stopPropagation()
          openGameGuide(gameId)
        }}
      >
        {gameId ? text.gameGuideForGame : text.gameGuideOpen}
      </button>
    )
  }

  useEffect(() => {
    return schedulePostEffectStateUpdate(() => {
      if (!checkInParticipant) {
        setCheckInPaymentSplits([newParticipantPaymentSplit('cash')])
        return
      }

      setCheckInPaymentSplits(paymentSplitsFromParticipant(checkInParticipant))
    })
  }, [checkInParticipant])

  useEffect(() => {
    if (!userId || !canUseWebPush() || Notification.permission !== 'granted') {
      return schedulePostEffectStateUpdate(() => setIsPushSubscribed(false))
    }

    let active = true

    registerReminderServiceWorker()
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => {
        if (active) setIsPushSubscribed(Boolean(subscription))
      })
      .catch(() => {
        if (active) setIsPushSubscribed(false)
      })

    return () => {
      active = false
    }
  }, [setIsPushSubscribed, userId])

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return

    const now = Date.now()
    const timers: number[] = []

    joinedUpcomingSessions.forEach((session) => {
      const start = sessionStartDate(session).getTime()
        ;[
          { key: '24h', delay: start - 24 * 60 * 60 * 1000 - now, label: text.reminderTomorrow },
          { key: '2h', delay: start - 2 * 60 * 60 * 1000 - now, label: text.reminderSoon },
        ].forEach((reminder) => {
          const reminderKey = `${session.id}-${reminder.key}`
          if (notifiedReminderKeys.current.has(reminderKey)) return

          if (reminder.delay <= 0 && reminder.delay > -10 * 60 * 1000) {
            notifiedReminderKeys.current.add(reminderKey)
            notifySessionRef.current(session, reminder.label)
            return
          }

          if (reminder.delay > 0 && reminder.delay < 24 * 60 * 60 * 1000) {
            const timer = window.setTimeout(() => {
              notifiedReminderKeys.current.add(reminderKey)
              notifySessionRef.current(session, reminder.label)
            }, reminder.delay)
            timers.push(timer)
          }
        })
    })

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [joinedUpcomingSessions, language, text.reminderSoon, text.reminderTomorrow])

  async function updateParticipantCheckIn(participantId: string, paymentSplits: ParticipantPaymentSplit[] | null, markFree = false) {
    const normalizedSplits = paymentSplits ?? []
    const normalizedAmount = participantPaymentSplitTotal(normalizedSplits)
    const summaryStatus = markFree
      ? 'free'
      : normalizedSplits.length > 0
        ? normalizedSplits[0].payment_method
        : null
    const { error } = await (await getSupabase())
      .from('session_participants')
      .update({
        checked_in: Boolean(summaryStatus),
        payment_status: summaryStatus,
        payment_amount: normalizedAmount > 0 ? normalizedAmount : null,
        payment_splits: markFree ? [] : normalizedSplits,
        checked_in_at: summaryStatus ? new Date().toISOString() : null,
      })
      .eq('id', participantId)

    if (error) {
      setCreateStatus(error.message === 'Failed to send a request to the Edge Function' ? text.messageFunctionFailed : error.message)
      return
    }

    setCheckInTarget(null)
    await loadSessions()
  }

  function updateCheckInPaymentSplit(splitId: string, patch: Partial<ParticipantPaymentSplitDraft>) {
    setCheckInPaymentSplits((splits) => splits.map((split) => (
      split.id === splitId ? { ...split, ...patch } : split
    )))
  }

  function addCheckInPaymentSplit() {
    setCheckInPaymentSplits((splits) => [...splits, newParticipantPaymentSplit('cash')])
  }

  function removeCheckInPaymentSplit(splitId: string) {
    setCheckInPaymentSplits((splits) => (
      splits.length > 1 ? splits.filter((split) => split.id !== splitId) : [newParticipantPaymentSplit('cash')]
    ))
  }

  function applyRichTextCommand(command: 'bold' | 'italic' | 'underline' | 'strikeThrough') {
    document.execCommand(command, false)
  }

  function toggleGame(gameId: GameId) {
    setSelectedGames((current) => {
      if (current.includes(gameId)) {
        return current.length === 1 ? current : current.filter((id) => id !== gameId)
      }
      return [...current, gameId]
    })
  }

  useEffect(() => {
    if (activeView === 'create' && createSessionMode !== 'calendar' && !isProfileAuthLoading && !canAccessStaffConsole) {
      return schedulePostEffectStateUpdate(() => setActiveView('tickets'))
    }
  }, [activeView, createSessionMode, isProfileAuthLoading, canAccessStaffConsole, setActiveView])

  const isConsoleWorkspace = activeView === 'staff' || activeView === 'hr'
  const appAside = (
    <AppSidebar
      activeView={activeView}
      canAccessHrConsole={canAccessHrConsole}
      canAccessStaffConsole={canAccessStaffConsole}
      language={language}
      navigationCollapsed={navigationCollapsed}
      onLanguageChange={setLanguage}
      onNavigationCollapsedChange={(collapsed) => {
        setNavigationCollapsed(collapsed)
        try {
          window.localStorage.setItem(NAVIGATION_COLLAPSE_STORAGE_KEY, collapsed ? '1' : '0')
        } catch {
          // The layout still works when storage is blocked; only persistence is skipped.
        }
      }}
      onViewChange={setActiveView}
      profileAvatar={avatarNode(profile ? {
        avatar_url: currentProfileAvatar?.avatar_url,
        avatar_emoji: currentProfileAvatar?.avatar_emoji,
        avatar_initials: currentProfileAvatar?.avatar_initials,
        avatar_color: currentProfileAvatar?.avatar_color,
        avatar_text_color: currentProfileAvatar?.avatar_text_color,
        display_name: displayName(profile),
      } : null, 'P')}
      profileAvatarStyle={avatarStyle(currentProfileAvatar)}
      profileTitle={profile ? displayName(profile) : text.noProfile}
      text={text}
    />
  )

  const { promptTicketLogin, promptTicketCreateAccount, bookTickets } = createBookingTicketsActions(() => ({
    setProfileEmail,
    setProfileCountryCode,
    setProfilePhone,
    setProfileName,
    setProfileSurname,
    setPendingGuestTicketClaim,
    pendingGuestTicketClaim,
    ticketConfirmation,
    ticketDate,
    ticketTime,
    ticketType,
    ticketPlayers,
    ticketDuration,
    ticketSpecialNote,
    setPendingTicketAuthAction,
    goToLogin,
    setLoginPromptOpen,
    updateAuthMode,
    setActiveView,
    setProfileStatus,
    bookingTicketsInFlightRef,
    profile,
    ticketTimeOptions,
    paymentVoucherCode,
    ticketVoucherRequestRef,
    ticketDiscountCode,
    showTicketStatus,
    text,
    validateTicketSelection,
    guestTicketContact,
    looseText,
    setIsBookingTickets,
    consumeAppRateLimit,
    activeTicketDuration,
    isSpecialTicketType,
    currentTicketTotalPrice,
    isHaDoBookingVenue,
    isCentreMallTicket,
    refreshCentreMallAvailability,
    setTicketConfirmation,
    activeTicketArenaCount,
    currentTicketUnitPrice,
    appliedTicketLoyaltyPoints,
    ticketDiscountQuote,
    currentTicketPricing,
    ticketLoyaltyDiscountAmount,
    setProfile,
    syncProfileEverywhere,
    setTicketLoyaltyRedemption,
    ticketLoyaltyRedeemValue,
    showActionToast,
    setTicketTime,
    setTicketUseLoyaltyPoints,
    setTicketLoyaltyPointsToRedeem,
    setTicketDiscountCode,
    setTicketDiscountQuote,
    setTicketDiscountStatus,
    notifyMinorBookingCreated,
    loadSessions,
  }))
  const profileViewContext = {
    activeAgeBand,
    activeTotpFactor,
    authMode,
    authStep,
    avatarColor,
    avatarEmoji,
    avatarInitials,
    avatarMode,
    avatarPreview,
    avatarTextColor,
    beginTotpEnrollment,
    consentWaiverUrl: CONSENT_WAIVER_URL,
    canAccessStaffConsole,
    captchaContainerRef,
    confirmTotpEnrollment,
    continueAuthFromEmail,
    deleteMyAccount,
    editAuthEmail,
    failedAvatarUrls,
    handleAuth,
    handleAvatarChange,
    isAdultProfile,
    isDeletingAccount,
    isMfaLoading,
    isOAuthLoading,
    isPasskeyLoading,
    isPhoneSetupSaving,
    isProfileAuthLoading,
    isProfileSaveSuccessful,
    isMinorBirthdayLocked,
    isRecoveryMode,
    isResettingPassword,
    isSavingProfile,
    isTeenMinorProfile,
    isUnder13Profile,
    language,
    logout,
    marketingConsent,
    mfaChallengeCode,
    mfaEnrollment,
    mfaQrCodeSrc,
    mfaRequired,
    mfaStatus,
    mfaVerifyCode,
    newPassword,
    passkeyButtonRef,
    personalDataConsent,
    phoneSetupEmail,
    phoneSetupRequired,
    phoneSetupSentTo,
    privacyPolicyUrl: PRIVACY_POLICY_URL,
    profile,
    profileBirthday: effectiveProfileBirthday,
    profileCountryCode,
    profileEmail,
    profileName,
    profileSurname,
    profileNickname,
    profilePassword,
    profilePhone,
    profileStatus,
    registerPasskey,
    rememberFailedAvatarUrl,
    rememberLogin,
    removeTotpFactor,
    resetCaptcha,
    saveProfile,
    sendPasswordReset,
    sendPhoneSetupEmail,
    setActiveView,
    setAuthMode,
    setAuthStep,
    setMarketingConsent,
    setMfaChallengeCode,
    setMfaEnrollment,
    setMfaStatus,
    setMfaVerifyCode,
    setNewPassword,
    setPersonalDataConsent,
    setPhoneSetupEmail,
    setPhoneSetupSentTo,
    setProfileBirthday,
    setProfileCountryCode,
    setProfileEmail,
    setProfileName,
    setProfileSurname,
    setProfileNickname,
    setProfilePassword,
    setProfilePhone,
    setProfileStatus,
    setRememberLogin,
    setShowPassword,
    showPassword,
    showProfileFields,
    signInWithGoogle,
    signInWithPasskey,
    staffMfaEnrollmentRequired,
    termsConditionsUrl: TERMS_CONDITIONS_URL,
    text,
    updateAuthMode,
    updateMarketingConsent,
    updatePasswordFromRecovery,
    userId,
    verifyMfaChallenge,
  }

  const appMain = (
    <main lang={language}>
      {(activeView === 'tickets' || activeView === 'create') && (
        <BookingVenueSelector centreMallStaffLink={activeView === 'create'} showCentreMall={activeView === 'tickets' ? showCentreMall : activeView === 'create' && createSessionMode === 'calendar' && staffLocations.some(location => location.venue_key === centreMallVenue)} language={language} gameGuideTrigger={renderGameGuideTrigger(null, 'ticket-game-guide-link')} allowedVenueKeys={canAccessStaffConsole ? staffLocations.map((location) => location.venue_key) : undefined} onChange={activeView === 'tickets' ? handlePublicTicketVenueChange : venue => { if (venue !== centreMallVenue) handleBookingVenueChange(venue) }} text={text} value={activeView === 'tickets' ? publicTicketVenue : bookingVenue} />
      )}

      {activeView === 'tickets' && isCentreMallTicket && canAccessStaffConsole && staffLocations.some(location => location.venue_key === centreMallVenue) && (
        <Link className="secondary" href={centreMallPath + '?staff=1&lang=' + language}>
          {language === 'vi' ? 'Lịch nhân viên · Centre Mall' : 'Staff calendar · Centre Mall'}
        </Link>
      )}

      {activeView === 'staff' && (
        isProfileAuthLoading ? <AppLoadingState label={language === 'vi' ? 'Đang kiểm tra đăng nhập…' : 'Checking sign-in…'} /> : canAccessStaffConsole ? (
          sharedKioskAccount && kioskOperator ? (
            <StaffConsole
              authEmail=""
              key={`staff-console-${kioskOperator.profileId}`}
              kioskOperator={kioskOperator}
              language={language}
              onKioskLock={kioskLock || undefined}
              profile={profile ? { ...profile, id: kioskOperator.profileId, email: null, full_name: kioskOperator.name, role: kioskOperator.accessRole } : null}
              onOpenSessionCalendar={openStaffCalendar}
              initialBooking={calendarBookingDraft}
              onBookingCreated={calendarBookingDraft ? openStaffCalendar : undefined}
            />
          ) : (
            <StaffConsole
              authEmail={authEmail}
              key="staff-console"
              language={language}
              profile={profile}
              onOpenSessionCalendar={openStaffCalendar}
              initialBooking={calendarBookingDraft}
              onBookingCreated={calendarBookingDraft ? openStaffCalendar : undefined}
            />
          )
        ) : (
          <section className="section staff-console">
            <h2>{language === 'vi' ? 'Bảng nhân viên' : 'Staff Console'}</h2>
            <p className="notice">{language === 'vi' ? 'Cần quyền nhân viên.' : 'Staff access required.'}</p>
          </section>
        )
      )}

      {activeView === 'hr' && (
        isProfileAuthLoading ? <AppLoadingState label={language === 'vi' ? 'Đang kiểm tra đăng nhập…' : 'Checking sign-in…'} /> : canAccessHrConsole ? (
          <StaffEmployeeAccess language={language === 'vi' ? 'vi' : 'en'} />
        ) : (
          <section className="section staff-console">
            <h2>{language === 'vi' ? 'Quyền truy cập của nhân viên' : 'Employee Access'}</h2>
            <p className="notice">{language === 'vi' ? 'Cần quyền quản trị nhân viên.' : 'Employee access administration required.'}</p>
          </section>
        )
      )}

      {(activeView === 'tickets' || (!isHaDoBookingVenue && ((activeView === 'create' && createSessionMode !== 'calendar')))) && (
        <div className="ticket-booking-layout">
          {isHaDoBookingVenue && !isCentreMallTicket && <div className="sim-racing-product-picker" role="group" aria-label={language === 'vi' ? 'Trải nghiệm' : 'Experience'}>
            <button type="button" className={simRacingSelected ? 'secondary' : 'primary'} aria-pressed={!simRacingSelected} onClick={() => setSimRacingSelected(false)}>VR</button>
            <button type="button" className={simRacingSelected ? 'primary' : 'secondary'} aria-pressed={simRacingSelected} onClick={() => setSimRacingSelected(true)}>SIM Racing</button>
          </div>}
          {isHaDoBookingVenue && !isCentreMallTicket && simRacingSelected ? <SimRacingBooking onProfileChange={updated => { setProfile(updated); setProfileEmail(updated.email || ''); const phone = splitPhoneNumber(updated.phone || ''); setProfileCountryCode(phone.countryInput); setProfilePhone(phone.localPhone); syncProfileEverywhere(updated) }} language={language} text={looseText} profile={profile} onBooked={() => { void loadSessions() }} /> : <TicketBookingView
            paymentVoucherCode={paymentVoucherCode}
            onPaymentVoucherCodeChange={setPaymentVoucherCode}
            paymentVoucherVenue={publicTicketVenue}
            eventBooking={isCentreMallTicket ? { firstDay: centreMallDays[0], lastDay: centreMallDays[2],
              games: centreMallGames.map(game => game.title) } : undefined}
            activeTicketDuration={activeTicketDuration}
            activeTicketArenaCount={activeTicketArenaCount}
            currentTicketPricing={currentTicketPricing}
            currentTicketTotalPrice={currentTicketTotalPrice}
            currentTicketUnitPrice={currentTicketUnitPrice}
            formatShortDate={formatShortDate}
            formatVnd={formatVnd}
            gameGuideTrigger={renderGameGuideTrigger(null, 'ticket-game-guide-link')}
            guestTicketContact={guestTicketContact}
            isBookingTickets={isBookingTickets}
            isCheckingTicketDiscount={isCheckingTicketDiscount}
            isLoadingTicketLoyalty={isLoadingTicketLoyalty}
            isLoggedIn={Boolean(profile)}
            isAuthLoading={isProfileAuthLoading || Boolean(userId && !profile)}
            needsAccountEmail={Boolean(!isCentreMallTicket && profile && needsBookingEmail(profile.email))}
            needsAccountPhone={Boolean(profile && validateGuestTicketContact({ name: '', phone: profile.phone || '' }, looseText).error)}
            manualDiscountReview={!isHaDoBookingVenue && !isCentreMallTicket}
            singleArenaOnly={!isHaDoBookingVenue || isCentreMallTicket}
            estimatedLoyaltyPointsEarned={estimatedTicketLoyaltyPointsEarned}
            estimatedLoyaltyReductionValue={estimatedTicketLoyaltyReductionValue}
            loyaltyDiscountAmount={ticketLoyaltyDiscountAmount}
            loyaltyPointsBalance={ticketLoyaltyBalance}
            loyaltyPointsToRedeem={ticketLoyaltyPointsToRedeem}
            loyaltyRedeemValue={ticketLoyaltyRedeemValue}
            maxLoyaltyPointsToRedeem={maxTicketLoyaltyPoints}
            language={language}
            onBookTickets={bookTickets}
            onGuestTicketContactChange={contact => { setGuestTicketContact(contact); clearTicketStatus() }}
            onPrepareGuestTicketAction={prepareGuestTicketAction}
            onPromptCreateAccount={promptTicketCreateAccount}
            onPromptLogin={promptTicketLogin}
            onValidateTicketSelection={() => validateTicketSelection(null)}
            onTicketDiscountCodeChange={handleTicketDiscountCodeChange}
            onTicketLoyaltyPointsChange={handleTicketLoyaltyPointsChange}
            onTicketDateChange={(value) => {
              if (isCentreMallTicket && !centreMallDays.some(day => day === value)) return
              setTicketDate(value)
              setTicketTime('')
              setTicketConfirmation(null)
              clearTicketStatus()
            }}
            onTicketDurationChange={handleTicketDurationChange}
            onTicketArenaCountChange={handleTicketArenaCountChange}
            onTicketPlayersChange={handleTicketPlayersChange}
            onTicketTimeChange={(value) => {
              setTicketTime(value)
              setTicketConfirmation(null)
              clearTicketStatus()
            }}
            onTicketTypeChange={handleTicketTypeChange}
            onTicketUseLoyaltyPointsChange={handleTicketUseLoyaltyPointsChange}
            tariffTrigger={isCentreMallTicket ? renderGameGuideTrigger(null, 'ticket-game-guide-link') : renderTariffTrigger('ticket-tariff-link')}
            text={looseText}
            ticketConfirmation={ticketConfirmation}
            ticketDate={ticketDate}
            ticketDiscountAmount={activeTicketDiscountAmount}
            ticketDiscountCode={ticketDiscountCode}
            ticketDiscountSource={activeTicketDiscountSource}
            ticketDiscountStatus={ticketDiscountStatus}
            ticketDurationOptions={ticketDurationOptions}
            ticketPriceBlockMinutes={activeTicketPriceBlockMinutes}
            ticketPlayerOptions={ticketPlayerOptions}
            ticketPlayers={ticketPlayers}
            ticketServices={ticketServices}
            ticketStatus={ticketStatus}
            ticketStatusVariant={ticketStatusVariant}
            birthdayPackageId={activeBirthdayPackage?.id ?? ""}
            onBirthdayPackageChange={handleBirthdayPackageChange}
            ticketSpecialNote={ticketSpecialNote}
            ticketTime={ticketTime}
            ticketTimeOptions={ticketTimeOptions}
            ticketType={ticketType}
            ticketTypeDescription={ticketTypeDescription}
            ticketTypeLabel={ticketTypeLabel}
            ticketUnitFormulaText={ticketUnitFormulaText}
            useLoyaltyPoints={ticketUseLoyaltyPoints}
            onTicketSpecialNoteChange={handleTicketSpecialNoteChange}
          />}
        </div>
      )}

      {activeView === 'create' && (createSessionMode === 'calendar' || canAccessStaffConsole) && (
        isHaDoBookingVenue || createSessionMode === 'calendar' ? (
          <CreateSessionView
            createStatus={createStatus}
            allowSessionForm={canAccessStaffConsole}
            mode={createSessionMode}
            onModeChange={(mode) => { if (mode === 'form' && !isHaDoBookingVenue) { setActiveView('tickets'); return }; handleCreateSessionModeChange(mode) }}
            text={text}
          >
            {createSessionMode === 'calendar' ? (
              <div className="calendar-panel" data-venue={bookingVenue} aria-label={text.calendarAvailabilityTitle} aria-busy={isCalendarLoading}>
                <div className="calendar-actions">
                  <label>{text.date}<input type="date" aria-label={text.date} value={calendarWeekStart} disabled={isCalendarLoading} onChange={(event) => { if (event.target.value) openCreateSessionCalendar(event.target.value) }} /></label>
                  <button className="secondary" disabled={isCalendarLoading} type="button" onClick={() => openCreateSessionCalendar(localDateString())}>{text.sessionCtaTodayAction}</button>
                  <div className="calendar-booking-controls">
                  {canManageCalendarBookings && <button type="button" onClick={() => startCalendarBooking(calendarWeekStart, isHaDoBookingVenue ? '09:00' : '15:30')}>{language === 'vi' ? 'Đặt chỗ mới' : 'New booking'}</button>}
                  <div className="calendar-nav">
                    <button
                      aria-label={text.previousWeek}
                      disabled={isCalendarLoading}
                      type="button"
                      onClick={() => moveCalendarWeek(-7)}
                    >
                      <ChevronLeft aria-hidden="true" size={18} />
                    </button>
                    <button
                      aria-label={text.nextWeek}
                      disabled={isCalendarLoading}
                      type="button"
                      onClick={() => moveCalendarWeek(7)}
                    >
                      <ChevronRight aria-hidden="true" size={18} />
                    </button>
                  </div>
                  </div>
                </div>
                {calendarError && <div className="calendar-refresh-error" role="alert">
                  <p>{language === 'vi' ? 'Không thể cập nhật lịch. Dữ liệu có thể chưa mới nhất. Vui lòng tải lại trang.' : 'Could not refresh bookings. The calendar may be out of date. Please refresh the page.'}</p>
                </div>}
                <div className="calendar-scroll" role="region" aria-label={text.calendarAvailabilityTitle}>
                  <div className="calendar-time-column" aria-hidden="true">
                    <div className="calendar-day-header calendar-time-header" />
                    {calendarTimeSlots.map((slot) => (
                      <span className={slot.isHour ? 'calendar-time-label hour' : 'calendar-time-label'} key={slot.value}>
                        {slot.isHour ? slot.value : ''}
                      </span>
                    ))}
                  </div>
                  <div className="calendar-days">
                    {calendarWeekDays.map((day) => {
                      const tournament = canManageCalendarBookings ? staffTournament(bookingVenue, day.value, language) : null
                      const daySessions = calendarSessions.filter((session) => {
                        if (session.date !== day.value) return false
                        const start = timeToMinutes(session.start_time)
                        return rangesOverlap(start, start + session.duration_minutes, calendarOpenMinutes, calendarCloseMinutes)
                      })

                      return (
                        <div className="calendar-day-column" key={day.value}>
                          <div className="calendar-day-header">
                            <span>{day.weekday}</span>
                            <strong>{day.day}</strong>
                          </div>
                          <div className="calendar-day-slots">
                            {calendarTimeSlots.map((slot) => {
                              const slotKey = `${day.value}-${slot.value}`
                              const pastStaffSlot = staffCalendarClock !== null && (
                                day.value < staffCalendarClock.date
                                || (day.value === staffCalendarClock.date && slot.minutes <= staffCalendarClock.minutes)
                              )
                              const held = tournament?.overlaps(slot.value, calendarStepMinutes)
                              const slotAvailable = !held && !pastStaffSlot && calendarAvailableSlotKeys.has(slotKey)
                              return (
                                <button
                                  aria-label={`${held ? tournament?.label : text.emptySlot}: ${day.weekday} ${day.day} ${slot.value}`}
                                  className={slotAvailable ? 'calendar-slot' : 'calendar-slot unavailable'}
                                  disabled={isCalendarLoading || (!slotAvailable && !canManageCalendarBookings)}
                                  key={slot.value}
                                  type="button"
                                  onClick={() => startCalendarBooking(day.value, slot.value)}
                                >
                                  {slot.isHour ? <span>{slot.value}</span> : null}
                                </button>
                              )
                            })}
                            {tournament && (
                              <div className="calendar-tournament" role="note" aria-label={tournament.label}
                                style={{
                                  top: ((tournament.start - calendarOpenMinutes) / (calendarCloseMinutes - calendarOpenMinutes)) * 100 + '%',
                                  height: ((tournament.end - tournament.start) / (calendarCloseMinutes - calendarOpenMinutes)) * 100 + '%',
                                }}>
                                <div>
                                  <strong>{tournament.title}</strong>
                                  <span>{tournament.hours}</span>
                                  <span>{tournament.reason}</span>
                                </div>
                              </div>
                            )}
                            {daySessions.map((session) => {
                              const categoryText = bookingCategoryCopy[language]
                              const recorded = playedGames.get(session.id)
                              const gameTitles = recorded ?? selectedBookingGames(session).map((id) => brandedGameName(id, gameGuideCatalog.find((game) => game.id === id)?.title || games.find((game) => game.id === id)?.title || id)).join(', ')
                              const categoryLabel = categoryText[bookingCategory(session)]
                              const isTicket = isTicketSession(session)
                              const start = timeToMinutes(session.start_time)
                              const end = start + session.duration_minutes
                              const visibleStart = Math.max(start, calendarOpenMinutes)
                              const visibleEnd = Math.min(end, calendarCloseMinutes)
                              const topPercent = ((visibleStart - calendarOpenMinutes) / (calendarCloseMinutes - calendarOpenMinutes)) * 100
                              const heightPercent = ((visibleEnd - visibleStart) / (calendarCloseMinutes - calendarOpenMinutes)) * 100
                              const participantCount = session.session_participants?.length ?? 0
                              const capacity = isTicket ? session.ticket_player_count || session.max_players : session.max_players
                              const sessionKind = isTicket
                                ? text.privateTicketSession
                                : session.visibility === 'private'
                                  ? text.private
                                  : text.public
                              const timeRangeLabel = `${session.start_time.slice(0, 5)}-${minutesToTime(end)}`
                              const compactBooking = visibleEnd - visibleStart < 60
                              const confirmationMarker = canManageCalendarBookings && session.client_confirmed ? <CircleCheck className="calendar-client-confirmed" size={14} strokeWidth={2} role="img" aria-label={language === 'vi' ? 'Đã xác nhận với khách' : 'Confirmed with client'} /> : null
                              const lane = calendarSessionLanes.get(session.id) || { lane: 0, lanes: 1 }
                              const calendarSessionLabel = `${staffBookingName(session.name)} · ${isHaDoBookingVenue ? text.bookingVenueHaDoName : text.bookingVenueCafeName}: ${formatShortDate(session.date, language)} ${timeRangeLabel}`

                              return (
                                <button
                                  aria-label={recorded ? calendarSessionLabel + ' · ' + recorded : calendarSessionLabel}
                                  data-played={recorded ? 'true' : undefined}
                                  className={isTicket ? 'calendar-session-block ticket' : 'calendar-session-block'}
                                  data-calendar-density={compactBooking ? 'time-only' : 'full'}
                                  data-calendar-short={visibleEnd - visibleStart < 30}
                                  key={session.id}
                                  style={{ top: `${topPercent}%`, height: `${heightPercent}%`, left: `calc(${lane.lane * 100 / lane.lanes}% + 3px)`, right: 'auto', width: `calc(${100 / lane.lanes}% - 6px)` }}
                                  type="button"
                                  onClick={() => openSessionFromCalendar(session)}
                                >
                                  <span className="calendar-session-compact">
                                    <strong className="calendar-session-title"><span className="calendar-session-name">{staffBookingName(session.name)}</span>{!compactBooking && confirmationMarker}</strong>
                                    <span className="calendar-session-time-row"><span className="calendar-session-time-range"><span>{session.start_time.slice(0, 5)}</span><span className="calendar-session-time-separator">-</span><span>{minutesToTime(end)}</span></span>{compactBooking && confirmationMarker}</span>
                                    <span className={`calendar-booking-category ${bookingCategory(session)}`}>{categoryLabel}</span>
                                    <small>{gameTitles || categoryText.noGames}</small>
                                  </span>
                                  <span className="calendar-session-popover" aria-hidden="true">
                                    <strong>{staffBookingName(session.name)}</strong>
                                    <span>{formatShortDate(session.date, language)} · {timeRangeLabel}</span>
                                    <span>{categoryLabel}</span>
                                    <span>{gameTitles || categoryText.noGames}</span>
                                    <span>{session.duration_minutes} min · {sessionKind}</span>
                                    <span>{participantCount}/{capacity} {text.players}</span>
                                  </span>
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="create-session-form" id="create-session-form">
                <div className="form-grid">
                  <div className="full">
                    <label htmlFor="create-sessionName">{text.sessionName} <span className="required">*</span></label>
                    <input id="create-sessionName" data-testid="create-session-name" placeholder={text.fridayPlaceholder} value={sessionName} onChange={(event) => setSessionName(event.target.value)} />
                  </div>
                  <div className="full session-mode-row">
                    <div>
                      <label>{text.sessionType}</label>
                      <div className="segmented session-type-toggle" role="group" aria-label={text.sessionType}>
                        <button className={sessionType === 'game' ? 'active' : ''} onClick={() => setSessionType('game')} type="button">
                          {text.normalGame}
                        </button>
                        <button className={sessionType === 'tournament' ? 'active' : ''} onClick={() => setSessionType('tournament')} type="button">
                          {text.tournament}
                        </button>
                      </div>
                    </div>
                  </div>
                  {sessionType === 'tournament' && (
                    <div className="full tournament-create-box tournament-settings-box">
                      <div className="tournament-settings-head">
                        <strong>{text.tournamentRules}</strong>
                        <span>{text.tournamentRulesHint}</span>
                      </div>
                      <div className="form-grid compact-form-grid">
                        <div>
                          <label htmlFor="create-tournamentFormat">{text.tournamentFormat}</label>
                          <select id="create-tournamentFormat" value={tournamentFormat} onChange={(event) => setTournamentFormat(event.target.value as TournamentFormat)}>
                            <option value="pool_only">{text.formatPoolOnly}</option>
                            <option value="pool_to_semifinal">{text.formatPoolSemifinal}</option>
                            <option value="pool_to_final">{text.formatPoolFinal}</option>
                            <option value="single_elimination">{text.formatSingleElimination}</option>
                            <option value="double_elimination">{text.formatDoubleElimination}</option>
                            <option value="leaderboard">{text.formatLeaderboard}</option>
                          </select>
                        </div>
                        <div>
                          <label htmlFor="create-matchSeries">{text.matchSeries}</label>
                          <select id="create-matchSeries" value={tournamentBestOf} onChange={(event) => setTournamentBestOf(Number(event.target.value) as 1 | 3 | 5)}>
                            <option value={1}>BO1</option>
                            <option value={3}>BO3</option>
                            <option value={5}>BO5</option>
                          </select>
                        </div>
                        <div>
                          <label htmlFor="create-roundsPerMatch">{text.roundsPerMatch}</label>
                          <select id="create-roundsPerMatch" value={tournamentRoundsPerMatch} onChange={(event) => setTournamentRoundsPerMatch(Number(event.target.value))}>
                            {[1, 2, 3, 4, 5].map((roundCount) => (
                              <option key={roundCount} value={roundCount}>{roundCount}</option>
                            ))}
                          </select>
                          <p className="field-help">{text.roundsPerMatchHint}</p>
                        </div>
                        <div>
                          <label htmlFor="create-qualification">{text.qualification}</label>
                          <select id="create-qualification" value={tournamentQualificationRule} onChange={(event) => setTournamentQualificationRule(event.target.value as QualificationRule)}>
                            <option value="top_1">{text.topOnePerPool}</option>
                            <option value="top_2">{text.topTwoPerPool}</option>
                            <option value="top_4">{text.topFourPerPool}</option>
                            <option value="custom">{text.custom}</option>
                          </select>
                        </div>
                        {tournamentQualificationRule === 'custom' && (
                          <div>
                            <label htmlFor="create-customQualifiers">{text.customQualifiers}</label>
                            <input id="create-customQualifiers" inputMode="numeric" min={1} max={16} type="number" value={tournamentCustomQualifiers} onChange={(event) => setTournamentCustomQualifiers(Number(event.target.value) || 1)} />
                          </div>
                        )}
                        <label className="toggle-line">
                          <input checked={tournamentRequirePayment} onChange={(event) => setTournamentRequirePayment(event.target.checked)} type="checkbox" />
                          <span>{text.requirePaymentForBracket}</span>
                        </label>
                        <label className="toggle-line">
                          <input checked={tournamentThirdPlace} onChange={(event) => setTournamentThirdPlace(event.target.checked)} type="checkbox" />
                          <span>{text.createBronzeMatch}</span>
                        </label>
                        <div>
                          <label htmlFor="create-firstPrize">{text.firstPrize}</label>
                          <input id="create-firstPrize" value={tournamentFirstPrize} onChange={(event) => setTournamentFirstPrize(event.target.value)} placeholder="1,000,000 VND" />
                        </div>
                        <div>
                          <label htmlFor="create-secondPrize">{text.secondPrize}</label>
                          <input id="create-secondPrize" value={tournamentSecondPrize} onChange={(event) => setTournamentSecondPrize(event.target.value)} placeholder="Free Ticket" />
                        </div>
                        <div>
                          <label htmlFor="create-thirdPrize">{text.thirdPrize}</label>
                          <input id="create-thirdPrize" value={tournamentThirdPrize} onChange={(event) => setTournamentThirdPrize(event.target.value)} placeholder="Free Drink" />
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="full session-timing-row">
                    <div>
                      <label>{text.date} <span className="required">*</span></label>
                      <ShortDateInput
                        ariaLabel={text.date}
                        language={language}
                        onChange={handleSessionDateChange}
                        placeholder={text.chooseDate}
                        value={sessionDate}
                        min={localDateString()}
                      />
                    </div>
                    <div>
                      <label htmlFor="create-availableTime">{text.availableTime} <span className="required">*</span></label>
                      <select id="create-availableTime" data-testid="create-session-time" value={sessionTime} onChange={(event) => setSessionTime(event.target.value)}>
                        <option value="">{text.chooseTime}</option>
                        {timeOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="create-duration">{text.duration}</label>
                      <select id="create-duration" data-testid="create-session-duration" value={sessionDuration} onChange={(event) => setSessionDuration(Number(event.target.value))}>
                        {sessionDurationOptions.map((duration) => (
                          <option value={duration} key={duration}>
                            {duration} min
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="full session-capacity-row">
                    <div>
                      <label htmlFor="create-maxPlayers">{text.maxPlayers}</label>
                      <select id="create-maxPlayers" data-testid="create-session-max-players" value={sessionMaxPlayers} onChange={(event) => handleMaxPlayersChange(Number(event.target.value))}>
                        {Array.from({ length: 16 }, (_, index) => index + 1).map((count) => (
                          <option value={count} key={count}>
                            {count} player{count === 1 ? '' : 's'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="create-arenas">{text.arenas}</label>
                      <select id="create-arenas" value={sessionArenaCount} onChange={(event) => handleArenaCountChange(Number(event.target.value))}>
                        <option value={1}>{text.oneArena}</option>
                        <option value={2} disabled={sessionMaxPlayers < 8}>
                          {text.twoArenas}
                        </option>
                      </select>
                    </div>
                  </div>
                  {sessionDurationRecommendation && (
                    <p className="full notice duration-recommendation">{sessionDurationRecommendation}</p>
                  )}
                  <div className="full">
                    <div className="game-picker-head">
                      <label>{text.gameOptions} <span className="required">*</span></label>
                      {renderGameGuideTrigger(null, 'game-picker-guide-link')}
                    </div>
                    {gameGuideLoading && <p role="status">{gameGuideCopy[language].loading}</p>}
                    {gameGuideLoadError && <p role="alert">{gameGuideCopy[language].unavailable} <button type="button" onClick={() => { void ensureStaffGameGuidesLoaded() }}>{gameGuideCopy[language].retry}</button></p>}
                    <div className="game-picker" role="group" aria-label={text.gameOptions}>
                      {createSessionGames.map((game) => (
                        <div className="game-card-shell" key={game.id}>
                          <button
                            className={selectedGames.includes(game.id as GameId) ? 'game-card selected' : 'game-card'}
                            onClick={() => toggleGame(game.id as GameId)}
                            aria-pressed={selectedGames.includes(game.id as GameId)}
                            type="button"
                          >
                            <NextImage className="session-game-poster" src={gameGuidePosters[game.id] || game.image} alt="" width={640} height={960} sizes="(max-width: 600px) 40vw, 180px" />
                            <span>{game.title} <AnvioBadge gameId={game.id} /></span>
                            <strong>{gameCategoryDisplay(game)}</strong>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="full">
                    <label>{text.notes}</label>
                    <div className="format-toolbar">
                      <button type="button" aria-label={text.formatBold} title={text.formatBold} onMouseDown={(event) => { event.preventDefault(); applyRichTextCommand('bold') }}><Bold aria-hidden="true" size={15} strokeWidth={2.5} /></button>
                      <button type="button" aria-label={text.formatItalic} title={text.formatItalic} onMouseDown={(event) => { event.preventDefault(); applyRichTextCommand('italic') }}><Italic aria-hidden="true" size={15} strokeWidth={2.5} /></button>
                      <button type="button" aria-label={text.formatUnderline} title={text.formatUnderline} onMouseDown={(event) => { event.preventDefault(); applyRichTextCommand('underline') }}><Underline aria-hidden="true" size={15} strokeWidth={2.5} /></button>
                      <button type="button" aria-label={text.formatStrike} title={text.formatStrike} onMouseDown={(event) => { event.preventDefault(); applyRichTextCommand('strikeThrough') }}><Strikethrough aria-hidden="true" size={15} strokeWidth={2.5} /></button>
                    </div>
                    <RichNotesEditor ariaLabel={text.notes}
                      value={sessionNotes}
                      onChange={setSessionNotes}
                      placeholder={text.notesPlaceholder}
                      resetKey={`create-${activeView}`}
                    />
                  </div>
                </div>

                <button data-testid="create-session-submit" className={isCreating ? 'primary loading create-button' : 'primary create-button'} disabled={isCreating || gameGuideLoading || gameGuideLoadError || !createSessionGames.length} onClick={createSession}>
                  {isCreating ? text.creating : text.createSession}
                </button>
              </div>
            )}
          </CreateSessionView>
        ) : null
      )}

      {activeView === 'profile' && (
        <BookingProfileView context={profileViewContext} />
      )}

    </main>
  )

  const appOverlays = (
    <>
      {calendarEditSession && canManageCalendarBookings && (
        <StaffCalendarBookingDialog sessionId={calendarEditSession.id} language={language === 'vi' ? 'vi' : 'en'}
          onClose={() => setCalendarEditSession(null)}
          onSaved={(date, deleted, venue) => {
            if (deleted) setSessions((current) => current.filter((session) => session.id !== calendarEditSession.id))
            setCalendarEditSession(null)
            if (!deleted) handleBookingVenueChange(venue)
            openCreateSessionCalendar(date)
          }} />
      )}
      {actionToast && (
        <div className="action-toast" role="status" aria-live="polite" aria-atomic="true" key={actionToast.id}>
          {actionToast.message}
        </div>
      )}

      {loginPromptOpen && (
        <LoginPromptModal
          closeText={text.close}
          title={text.loginPromptTitle}
          message={text.loginPromptMessage}
          buttonText={text.loginPromptButton}
          secondaryButtonText={text.loginPromptTicketButton}
          onClose={() => setLoginPromptOpen(false)}
          onLogin={goToLogin}
          onSecondaryAction={() => {
            setLoginPromptOpen(false)
            setActiveView('tickets')
          }}
        />
      )}

      {tariffPaymentOpen && (
        <TariffPaymentModal
          venue={bookingVenue}
          closeText={text.close}
          title={isHaDoBookingVenue ? text.sessionTariffHaDoTitle : text.sessionTariffCafeTitle}
          rates={isHaDoBookingVenue
            ? [
              text.sessionTariffRateDay,
              text.sessionTariffRateWeekend,
              text.sessionTariffRateWeekendDay,
              text.sessionTariffRateWeekendEvening,
            ]
            : [
              text.sessionTariffRateCafeHappy,
              text.sessionTariffRateCafeEvening,
            ]}
          arenaText={isHaDoBookingVenue ? text.sessionTariffHaDoArena : text.sessionTariffCafeArena}
          discounts={[
            text.sessionTariffGroupSmall,
            text.sessionTariffGroupLarge,
            text.sessionTariffBirthdayOffer,
          ]}
          offerLimit={text.sessionOfferLimit}
          paymentText={text.sessionTariffPayment}
          loyaltyTitle={text.sessionTariffLoyaltyTitle}
          loyaltyText={text.sessionTariffLoyaltyText}
          contactText={text.contactUs}
          disclaimer={isHaDoBookingVenue ? text.sessionTariffHaDoDisclaimer : text.sessionTariffCafeDisclaimer}
          onClose={() => setTariffPaymentOpen(false)}
        />
      )}

      {gameGuideOpen && (
        <GameGuideModal
          closeText={text.gameGuideClose}
          games={gameGuideGames}
          centreMallGames={activeView === 'tickets' && showCentreMall ? centreMallGuideGames : undefined}
          initialVenue={activeView === 'tickets' ? publicTicketVenue : 'all'}
          loading={gameGuideLoading}
          loadError={gameGuideLoadError}
          onRetry={() => { void ensureStaffGameGuidesLoaded() }}
          language={language}
          onClose={() => setGameGuideOpen(false)}
          staffGameGuides={staffGameGuides}
          text={looseText}
        />
      )}

      {checkInParticipant && (
        <CheckInModal
          closeText={text.close}
          title={text.checkIn}
          playerName={compactDisplayName(checkInParticipant.display_name, text.player)}
          paymentSplits={checkInPaymentSplits}
          paymentSummary={`${text.paidTotal}: ${formatTicketFormulaPrice(checkInPaymentTotal)}`}
          cashText={text.cash}
          bankTransferText={text.bankTransfer}
          freeText={text.free}
          amountText={text.paymentAmount}
          addSplitText={text.addPaymentSplit}
          removeText={text.remove}
          saveText={text.saveChanges}
          clearText={text.clearCheckIn}
          checkedIn={Boolean(checkInParticipant.checked_in)}
          onClose={() => setCheckInTarget(null)}
          onPaymentSplitMethodChange={(splitId, value) => updateCheckInPaymentSplit(splitId, { payment_method: value })}
          onPaymentSplitAmountChange={(splitId, value) => updateCheckInPaymentSplit(splitId, { amount: value })}
          onAddPaymentSplit={addCheckInPaymentSplit}
          onRemovePaymentSplit={removeCheckInPaymentSplit}
          onSaveFree={() => updateParticipantCheckIn(checkInParticipant.id, null, true)}
          onSavePaid={() => updateParticipantCheckIn(checkInParticipant.id, normalizedCheckInPaymentSplits)}
          onClear={() => updateParticipantCheckIn(checkInParticipant.id, null)}
        />
      )}
    </>
  )

  if (embedded) {
    return (
      <>
        {appMain}
        {appOverlays}
      </>
    )
  }

  const appShell = (
    <div className={`app${isAndroid ? ' platform-android' : ''} ${isConsoleWorkspace ? 'console-workspace' : 'player-workspace'}${navigationCollapsed ? ' navigation-collapsed' : ''}`} data-tour="app-shell">
      <DocumentLanguage language={language} />
      {appAside}
      {appMain}
      {appOverlays}
    </div>
  )

  if (!sharedKioskAccount) return appShell

  return (
    <StaffKioskGate
      authEmail={authEmail}
      language={language}
      onLockChange={handleKioskLockChange}
      onLogout={logoutStaffKiosk}
      onOperatorChange={handleKioskOperatorChange}
    >
      {() => appShell}
    </StaffKioskGate>
  )
}
