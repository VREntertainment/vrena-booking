'use client'

import { getSupabase } from '../../lib/booking/client'
import { SESSION_CARD_SELECT, SESSION_CARD_SELECT_BASE } from '../../lib/bookingStaticData'
import { BlockedTime, SESSION_LOAD_BATCH_DAYS, Session, SessionListPageResult, addDaysToDateValue, isPastSession, isUpcomingSession, localDateString, maxDateValue, sortSessionsByStart, upcomingBatchEndForDate } from '../../lib/bookingWidgetDomain'

export type SessionLoadingActionContext = {
  setSessions: React.Dispatch<React.SetStateAction<import("../../lib/bookingWidgetDomain").Session[]>>
  optionalSessionMetadataMissing: (error: { message?: string | undefined } | null | undefined) => boolean
  setCreateStatus: React.Dispatch<React.SetStateAction<string>>
  normalizeSessionRow: (session: import("../../lib/bookingWidgetDomain").Session) => import("../../lib/bookingWidgetDomain").Session
  sessionPageFromRpcPayload: (value: unknown) => import("../../lib/bookingWidgetDomain").SessionListPageResult
  loadingSessionRangeRef: React.RefObject<boolean>
  sessionsLoadedRef: React.RefObject<boolean>
  setBlockedTimes: React.Dispatch<React.SetStateAction<import("../../lib/bookingWidgetDomain").BlockedTime[]>>
  setHasMoreUpcomingSessions: React.Dispatch<React.SetStateAction<boolean>>
  upcomingSessionsThroughRef: React.RefObject<string>
  isLoadingMoreSessions: boolean
  hasMoreUpcomingSessions: boolean
  setIsLoadingMoreSessions: React.Dispatch<React.SetStateAction<boolean>>
}

/** Reads the calling render at action entry; requests and authorization retain their original snapshot. */
export function createBookingSessionLoadingActions(getContext: () => SessionLoadingActionContext) {
  async function loadSessionRows(startDate?: string, endDate?: string, includeBlockedTimes = false) {
    const { sessionPageFromRpcPayload, optionalSessionMetadataMissing, setCreateStatus, normalizeSessionRow } = getContext()

    const client = await getSupabase()
    const rpcResult = await client.rpc('booking_calendar_list_page', {
      p_start_date: startDate || null,
      p_end_date: endDate || null,
      p_limit: 500,
      p_offset: 0,
      p_include_blocked_times: includeBlockedTimes,
    })

    if (!rpcResult.error && rpcResult.data) {
      return sessionPageFromRpcPayload(rpcResult.data)
    }

    let sessionQuery = client
      .from('sessions')
      .select(SESSION_CARD_SELECT)
      .is('deleted_at', null)
      .is('session_participants.deleted_at', null)
      .neq('status', 'cancelled')

    if (startDate) sessionQuery = sessionQuery.gte('date', startDate)
    if (endDate) sessionQuery = sessionQuery.lte('date', endDate)

    const sessionResult = await sessionQuery
      .order('date', { ascending: true })
      .order('start_time', { ascending: true })

    let sessionRowsData: unknown[] | null = sessionResult.data as unknown[] | null
    let sessionError = sessionResult.error

    if (optionalSessionMetadataMissing(sessionResult.error)) {
      let fallbackSessionQuery = client
        .from('sessions')
        .select(SESSION_CARD_SELECT_BASE)
        .is('deleted_at', null)
        .is('session_participants.deleted_at', null)
        .neq('status', 'cancelled')

      if (startDate) fallbackSessionQuery = fallbackSessionQuery.gte('date', startDate)
      if (endDate) fallbackSessionQuery = fallbackSessionQuery.lte('date', endDate)

      const fallbackSessionResult = await fallbackSessionQuery
        .order('date', { ascending: true })
        .order('start_time', { ascending: true })
      sessionRowsData = fallbackSessionResult.data
      sessionError = fallbackSessionResult.error
    }

    if (sessionError) {
      setCreateStatus(sessionError.message)
      return null
    }

    return {
      sessions: ((sessionRowsData ?? []) as Session[]).map(normalizeSessionRow),
      scoreAdjustments: {},
      blockedTimes: [],
      hasMoreAfter: null,
      source: 'select',
    } satisfies SessionListPageResult
  }

  async function hasFutureSessionsAfter(dateValue: string) {
    const { data, error } = await (await getSupabase())
      .from('sessions')
      .select('id')
      .is('deleted_at', null)
      .neq('status', 'cancelled')
      .gt('date', dateValue)
      .limit(1)

    if (error) return true
    return (data ?? []).length > 0
  }

  async function loadSessionRange(
    startDate: string | undefined,
    endDate: string | undefined,
    mode: 'replace-upcoming' | 'replace-past' | 'merge',
    options: { includeBlockedTimes?: boolean; updateUpcomingPagination?: boolean } = {}
  ) {
    const {
      loadingSessionRangeRef,
      sessionsLoadedRef,
      setSessions,
      setBlockedTimes,
      setHasMoreUpcomingSessions,
    } = getContext()

    if (loadingSessionRangeRef.current) return false

    loadingSessionRangeRef.current = true
    const sessionPage = await loadSessionRows(startDate, endDate, Boolean(options.includeBlockedTimes))

    if (!sessionPage) {
      loadingSessionRangeRef.current = false
      return false
    }

    const sessionRows = sessionPage.sessions
    const client = await getSupabase()

    sessionsLoadedRef.current = true
    setSessions((currentSessions) => {
      const retainedSessions = mode === 'replace-upcoming'
        ? currentSessions.filter((session) => isPastSession(session))
        : mode === 'replace-past'
          ? currentSessions.filter((session) => isUpcomingSession(session))
          : currentSessions
      const sessionsById = new Map(retainedSessions.map((session) => [session.id, session]))
      sessionRows.forEach((session) => sessionsById.set(session.id, session))
      return sortSessionsByStart(Array.from(sessionsById.values()))
    })

    if (options.includeBlockedTimes) {
      if (sessionPage.source === 'rpc') {
        setBlockedTimes(sessionPage.blockedTimes)
      } else {
        const blockedResult = await client.from('blocked_times').select('date, start_time, end_time, arenas_used')
        setBlockedTimes((blockedResult.data ?? []) as BlockedTime[])
      }
    }

    if (options.updateUpcomingPagination !== false && endDate && endDate >= localDateString()) {
      setHasMoreUpcomingSessions(typeof sessionPage.hasMoreAfter === 'boolean'
        ? sessionPage.hasMoreAfter
        : await hasFutureSessionsAfter(endDate))
    }

    loadingSessionRangeRef.current = false
    return true
  }

  async function loadSessions(options: { focusDate?: string } = {}) {
    const { upcomingSessionsThroughRef } = getContext()

    const today = localDateString()
    const defaultEndDate = addDaysToDateValue(today, SESSION_LOAD_BATCH_DAYS - 1)
    const focusEndDate = options.focusDate && options.focusDate >= today ? upcomingBatchEndForDate(options.focusDate) : ''
    const nextEndDate = maxDateValue(defaultEndDate, upcomingSessionsThroughRef.current, focusEndDate)

    const previousEndDate = upcomingSessionsThroughRef.current
    upcomingSessionsThroughRef.current = nextEndDate
    const loaded = await loadSessionRange(today, nextEndDate, 'replace-upcoming', { includeBlockedTimes: true })
    if (!loaded) upcomingSessionsThroughRef.current = previousEndDate
  }

  async function loadMoreUpcomingSessions() {
    const { isLoadingMoreSessions, loadingSessionRangeRef, hasMoreUpcomingSessions, upcomingSessionsThroughRef, setIsLoadingMoreSessions } = getContext()

    if (isLoadingMoreSessions || loadingSessionRangeRef.current || !hasMoreUpcomingSessions) return

    const today = localDateString()
    const currentEndDate = upcomingSessionsThroughRef.current || addDaysToDateValue(today, SESSION_LOAD_BATCH_DAYS - 1)
    const nextStartDate = addDaysToDateValue(currentEndDate, 1)
    const nextEndDate = addDaysToDateValue(nextStartDate, SESSION_LOAD_BATCH_DAYS - 1)

    setIsLoadingMoreSessions(true)
    const previousEndDate = upcomingSessionsThroughRef.current
    upcomingSessionsThroughRef.current = nextEndDate
    const loaded = await loadSessionRange(nextStartDate, nextEndDate, 'merge')
    if (!loaded) upcomingSessionsThroughRef.current = previousEndDate
    setIsLoadingMoreSessions(false)
  }

  return { loadSessionRows, hasFutureSessionsAfter, loadSessionRange, loadSessions, loadMoreUpcomingSessions }
}
