'use client'

import CustomerPaymentVouchers from './CustomerPaymentVouchers'

import StaffClientDetailsEditor from './StaffClientDetailsEditor'
import { clientDetails, type ClientDetails } from '../lib/staff/clientDetails'
import NextImage from 'next/image'
import { CalendarPlus, Check, ChevronDown, LoaderCircle, Save, Search, Trash2, UserRound } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  ANONYMOUS_MASK_COLOR,
  ANONYMOUS_MASK_EMOJI,
  ANONYMOUS_MASK_TEXT_COLOR,
} from '../lib/bookingWidgetDomain'
import type { AchievementSession, AchievementVenueResult } from '../lib/profileAchievements'
import {
  clientStatsFromRow,
  type ClientStatsRow,
} from '../lib/staffPlayerStats'
import type { LanguageCode } from '../lib/i18n/languages'
import type { TranslationMap } from '../lib/i18n/loadTranslation'
import { supabase } from '../lib/supabase/client'
import type { StaffProfile } from './StaffConsole'

import type { StaffAchievementAward } from '../lib/profileAchievements'
import StaffPlayerStatsEditor, { type StaffPlayerStatsDraft } from './StaffPlayerStatsEditor'
import StaffSessionPickerModal, { type StaffSessionOption } from './StaffSessionPickerModal'
import type { StaffPlayerStats } from '../lib/staffPlayerStats'

type HistoryPayload = {
  sessions?: AchievementSession[]
  venueResults?: AchievementVenueResult[]
}

type StaffPlayerAchievementProfileProps = {
  awards: StaffAchievementAward[]
  language: LanguageCode
  onDirtyChange: (dirty: boolean) => void
  onRefreshAwards: () => Promise<void>
  profiles: StaffProfile[]
  profilesLoading: boolean
  text: TranslationMap
}

function normalizeSearch(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function profileName(profile: StaffProfile) {
  if (profile.anonymous_mode) {
    return profile.nickname?.trim() || profile.anonymous_callsign?.trim() || 'Anonymous player'
  }
  return profile.full_name?.trim() || profile.nickname?.trim() || profile.email?.trim() || profile.phone?.trim() || 'Customer'
}

function profileContact(profile: StaffProfile) {
  const contact = profile.email?.trim() || profile.phone?.trim()
  if (profile.anonymous_mode) return contact ? `Anonymous mode · ${contact}` : 'Anonymous mode'
  return contact || 'No email or phone'
}

function profileInitials(profile: StaffProfile) {
  const source = profile.avatar_initials?.trim() || profileName(profile)
  return source.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()
}

function emptyPlayer(profile: StaffProfile): StaffPlayerStats {
  const anonymous = Boolean(profile.anonymous_mode)
  return {
    profileId: profile.id,
    displayName: profileName(profile),
    avatarUrl: anonymous ? null : profile.avatar_url || null,
    avatarEmoji: anonymous ? ANONYMOUS_MASK_EMOJI : profile.avatar_emoji || null,
    avatarInitials: anonymous ? null : profile.avatar_initials || null,
    avatarColor: anonymous ? ANONYMOUS_MASK_COLOR : profile.avatar_color || null,
    avatarTextColor: anonymous ? ANONYMOUS_MASK_TEXT_COLOR : profile.avatar_text_color || null,
    profileMotto: profile.profile_motto || null,
    sessionsJoined: 0,
    gamesJoined: 0,
    wins: 0,
    bestPerformerCount: 0,
    baseTotalScore: 0,
    totalScore: 0,
    scoreAdjustment: 0,
    loyaltyPoints: profile.loyalty_points_total || 0,
    totalAccuracy: 0,
    accuracyCount: 0,
    totalProjectiles: 0,
    totalMovementMeters: 0,
    averageAccuracy: profile.average_accuracy_override ?? null,
    reliabilityScore: 0,
    bestByGame: [],
    bestEscapeDurationSeconds: profile.best_escape_duration_seconds_override ?? null,
  }
}

function PlayerAvatar({ profile }: { profile: StaffProfile }) {
  const anonymous = Boolean(profile.anonymous_mode)
  const background = anonymous ? ANONYMOUS_MASK_COLOR : profile.avatar_color || 'var(--vrena-purple-100)'
  const color = anonymous ? ANONYMOUS_MASK_TEXT_COLOR : profile.avatar_text_color || 'var(--vrena-purple-800)'

  return (
    <span className="staff-profile-combobox-avatar" style={{ background, color }}>
      {anonymous ? (
        <span aria-hidden="true" className="avatar-emoji">{ANONYMOUS_MASK_EMOJI}</span>
      ) : profile.avatar_url ? (
        <NextImage alt="" fill sizes="40px" src={profile.avatar_url} unoptimized />
      ) : profile.avatar_emoji ? (
        <span aria-hidden="true" className="avatar-emoji">{profile.avatar_emoji}</span>
      ) : (
        <span aria-hidden="true">{profileInitials(profile)}</span>
      )}
    </span>
  )
}

function errorMessage(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message?: unknown }).message || '')
  }
  return error instanceof Error ? error.message : String(error)
}

export default function StaffPlayerAchievementProfile({
  awards,
  language,
  onDirtyChange,
  onRefreshAwards,
  profiles,
  profilesLoading,
}: StaffPlayerAchievementProfileProps) {
  const [detailsDraft, setDetailsDraft] = useState<ClientDetails | null>(null)
  const [detailsBaseline, setDetailsBaseline] = useState<ClientDetails | null>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [selectedProfileId, setSelectedProfileId] = useState('')
  const [player, setPlayer] = useState<StaffPlayerStats | null>(null)
  const [sessions, setSessions] = useState<AchievementSession[]>([])
  const [venueResults, setVenueResults] = useState<AchievementVenueResult[]>([])
  const [loadingProfile, setLoadingProfile] = useState(false)
  const [statsLoading, setStatsLoading] = useState(false)
  const [statsDraft, setStatsDraft] = useState<StaffPlayerStatsDraft | null>(null)
  const [statsDirty, setStatsDirty] = useState(false)
  const [pendingSessions, setPendingSessions] = useState<Map<string, StaffSessionOption>>(() => new Map())
  const [sessionPickerOpen, setSessionPickerOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [status, setStatus] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const comboboxRef = useRef<HTMLDivElement>(null)
  const sessionTriggerRef = useRef<HTMLButtonElement>(null)
  const successTimerRef = useRef<number | null>(null)

  const selectedProfile = useMemo(
    () => profiles.find((profile) => profile.id === selectedProfileId) || null,
    [profiles, selectedProfileId],
  )
  const filteredProfiles = useMemo(() => {
    const search = normalizeSearch(query)
    const matches = search
      ? profiles.filter((profile) => normalizeSearch([
          profile.full_name,
          profile.nickname,
          profile.email,
          profile.phone,
          profile.anonymous_callsign,
        ].filter(Boolean).join(' ')).includes(search))
      : profiles
    return matches.slice(0, 80)
  }, [profiles, query])
  const baselineAwards = useMemo(
    () => awards.filter((award) => award.profile_id === selectedProfileId),
    [awards, selectedProfileId],
  )
  const pendingSessionIds = useMemo(() => new Set(pendingSessions.keys()), [pendingSessions])
  const detailsDirty = JSON.stringify(detailsDraft) !== JSON.stringify(detailsBaseline)
  const dirty = detailsDirty || statsDirty || pendingSessions.size > 0

  useEffect(() => {
    onDirtyChange(dirty)
  }, [dirty, onDirtyChange])

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [dirty])

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!comboboxRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  useEffect(() => () => {
    if (successTimerRef.current) window.clearTimeout(successTimerRef.current)
  }, [])

  useEffect(() => {
    if (!selectedProfile) return

    let active = true
    void (async () => {
      setLoadingProfile(true)
      setStatus('')
      try {
        const [clientStatsResult, historyResult] = await Promise.all([
          supabase.rpc('staff_get_client_play_stats', { p_profile_id: selectedProfile.id }),
          supabase.rpc('staff_get_player_achievement_history', {
            p_profile_id: selectedProfile.id,
          }),
        ])
        if (clientStatsResult.error) throw clientStatsResult.error
        if (historyResult.error) throw historyResult.error
        if (!active) return

        const clientStatsRow = Array.isArray(clientStatsResult.data)
          ? (clientStatsResult.data as ClientStatsRow[])[0]
          : null
        const history = (historyResult.data || {}) as HistoryPayload
        const nextPlayer = clientStatsRow
          ? clientStatsFromRow(clientStatsRow, profileName(selectedProfile))
          : emptyPlayer(selectedProfile)
        nextPlayer.loyaltyPoints = selectedProfile.loyalty_points_total || 0
        setPlayer(nextPlayer)
        setSessions(Array.isArray(history.sessions) ? history.sessions : [])
        setVenueResults(Array.isArray(history.venueResults) ? history.venueResults : [])
      } catch (error) {
        if (active) setStatus(errorMessage(error))
      } finally {
        if (active) setLoadingProfile(false)
      }
    })()
    return () => {
      active = false
    }
  }, [reloadKey, selectedProfile])

  const handleStatsDraft = useCallback((draft: StaffPlayerStatsDraft | null, changed: boolean) => {
    setStatsDraft(draft)
    setStatsDirty(changed)
  }, [])

  const handleStatsLoading = useCallback((loading: boolean) => {
    setStatsLoading(loading)
  }, [])

  const closeSessionPicker = useCallback(() => {
    setSessionPickerOpen(false)
    window.requestAnimationFrame(() => sessionTriggerRef.current?.focus())
  }, [])

  function chooseProfile(profile: StaffProfile) {
    if (dirty && profile.id !== selectedProfileId && !window.confirm('Discard unsaved changes and switch customers?')) return
    setDetailsDraft(clientDetails(profile))
    setDetailsBaseline(clientDetails(profile))
    setSelectedProfileId(profile.id)
    setQuery(profileName(profile))
    setOpen(false)
    setActiveIndex(0)
    setStatsDraft(null)
    setStatsDirty(false)
    setPendingSessions(new Map())
    setSessionPickerOpen(false)
    setStatus('')
  }

  function handleComboboxKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActiveIndex((index) => Math.min(filteredProfiles.length - 1, index + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      setActiveIndex((index) => Math.max(0, index - 1))
    } else if (event.key === 'Enter' && open && filteredProfiles[activeIndex]) {
      event.preventDefault()
      chooseProfile(filteredProfiles[activeIndex])
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  async function saveChanges() {
    if (!selectedProfile || !statsDraft || saving || !dirty) return
    setSaving(true)
    setSaved(false)
    setStatus('')
    try {
      const { error } = await supabase.rpc('staff_save_client_profile_v4', {
        p_details: detailsDirty && detailsDraft ? Object.fromEntries(Object.entries(detailsDraft).filter(([key, value]) => value !== detailsBaseline?.[key as keyof ClientDetails])) : null,
        p_save_stats: statsDirty || pendingSessions.size > 0,
        p_profile_id: selectedProfile.id,
        p_loyalty_points: statsDraft.loyaltyPoints,
        p_overall: statsDraft.overall,
        p_games: statsDraft.games,
        p_achievement_changes: [],
        p_note: null,
        p_session_ids: Array.from(pendingSessions.keys()),
      })
      if (error) throw error

      setDetailsBaseline(detailsDraft)
      if (detailsDraft) setQuery(detailsDraft.full_name || detailsDraft.nickname)
      setPendingSessions(new Map())
      setStatsDirty(false)
      await onRefreshAwards()
      setReloadKey((value) => value + 1)
      setSaved(true)
      setStatus('All changes saved.')
      if (successTimerRef.current) window.clearTimeout(successTimerRef.current)
      successTimerRef.current = window.setTimeout(() => {
        setSaved(false)
        setStatus('')
      }, 3000)
    } catch (error) {
      setStatus(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="staff-achievement-profile-workspace" aria-label="Customer Achievement Profile">
      <div className="staff-profile-selector-row">
        <div className="staff-profile-combobox" ref={comboboxRef}>
          <label htmlFor="staff-player-search">Choose player</label>
          <div className="staff-profile-combobox-control">
            <Search aria-hidden="true" size={18} />
            <input
              aria-activedescendant={open && filteredProfiles[activeIndex] ? `staff-player-option-${filteredProfiles[activeIndex].id}` : undefined}
              aria-autocomplete="list"
              aria-controls="staff-player-options"
              aria-expanded={open}
              autoComplete="off"
              id="staff-player-search"
              onChange={(event) => {
                setQuery(event.target.value)
                setOpen(true)
                setActiveIndex(0)
              }}
              onClick={() => setOpen(true)}
              onFocus={() => setOpen(true)}
              onKeyDown={handleComboboxKeyDown}
              placeholder="Search name, nickname, email, or phone"
              role="combobox"
              value={query}
            />
            <button aria-label="Open customer list" onClick={() => setOpen((value) => !value)} type="button">
              <ChevronDown aria-hidden="true" size={18} />
            </button>
          </div>
          {open && (
            <div className="staff-profile-combobox-menu" id="staff-player-options" role="listbox">
              {profilesLoading ? (
                <div className="staff-profile-combobox-state"><LoaderCircle className="spin" size={18} />Loading customers…</div>
              ) : profiles.length === 0 ? (
                <div className="staff-profile-combobox-state"><UserRound size={18} />No customer profiles yet.</div>
              ) : filteredProfiles.length === 0 ? (
                <div className="staff-profile-combobox-state"><Search size={18} />No results found.</div>
              ) : filteredProfiles.map((profile, index) => (
                <button
                  aria-selected={selectedProfileId === profile.id}
                  className={index === activeIndex ? 'active' : ''}
                  id={`staff-player-option-${profile.id}`}
                  key={profile.id}
                  onClick={() => chooseProfile(profile)}
                  onMouseEnter={() => setActiveIndex(index)}
                  role="option"
                  type="button"
                >
                  <PlayerAvatar profile={profile} />
                  <span>
                    <strong>{profileName(profile)}</strong>
                    {profile.anonymous_mode && profile.anonymous_callsign && profile.anonymous_callsign !== profileName(profile) ? (
                      <small>{profile.anonymous_callsign}</small>
                    ) : profile.nickname && profile.nickname !== profile.full_name ? (
                      <small>{profile.nickname}</small>
                    ) : null}
                    <small>{profileContact(profile)}</small>
                  </span>
                  {selectedProfileId === profile.id && <Check aria-hidden="true" size={17} />}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="staff-achievement-save-row">
          {status && <span className="staff-client-feedback" data-tone={saved ? 'success' : status.startsWith('Session queued.') ? 'info' : 'error'} role={saved || status.startsWith('Session queued.') ? 'status' : 'alert'}>{status}</span>}
          <button
            className={saved ? 'primary staff-save-success' : saving ? 'primary loading' : 'primary'}
            disabled={!dirty || !statsDraft || statsLoading || saving}
            onClick={saveChanges}
            type="button"
          >
            {saved ? <><Check aria-hidden="true" size={17} /><Check aria-hidden="true" size={17} /> Saved</> : <><Save aria-hidden="true" size={17} />Save changes</>}
          </button>
        </div>
      </div>

      {selectedProfile && detailsDraft && <StaffClientDetailsEditor value={detailsDraft} onChange={setDetailsDraft} disabled={saving} language={language} />}
      {selectedProfile && <CustomerPaymentVouchers key={selectedProfile.id} customerId={selectedProfile.id} language={language} />}

      {!selectedProfile ? (
        <div className="staff-achievement-profile-empty">
          <UserRound aria-hidden="true" size={28} />
          <strong>Select a customer to load their Achievement Profile.</strong>
          <span>Search by name, nickname, email address, or phone number.</span>
        </div>
      ) : loadingProfile || !player ? (
        <div className="staff-achievement-profile-empty" aria-live="polite">
          <LoaderCircle className="spin" aria-hidden="true" size={28} />
          <strong>Loading Achievement Profile…</strong>
        </div>
      ) : (
        <div className="staff-achievement-profile-body">
            <div className="staff-session-add-actions">
              <button
                className="secondary small-button"
                onClick={() => setSessionPickerOpen(true)}
                ref={sessionTriggerRef}
                type="button"
              >
                <CalendarPlus aria-hidden="true" size={16} />
                Add to session
              </button>
              {Array.from(pendingSessions.values()).map((session) => (
                <span className="staff-session-pending-chip" key={session.id}>
                  <span>{session.date} · {session.startTime.slice(0, 5)}</span>
                  <button
                    aria-label={`Remove queued session ${session.name}`}
                    onClick={() => setPendingSessions((current) => {
                      const next = new Map(current)
                      next.delete(session.id)
                      return next
                    })}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" size={13} />
                  </button>
                </span>
              ))}
            </div>
            <div className="staff-achievement-editor-toolbar">
              <StaffPlayerStatsEditor
                deferredSave
                key={`${selectedProfile.id}:${reloadKey}`}
                language={language}
                onDraftChange={handleStatsDraft}
                onLoadingChange={handleStatsLoading}
                onSaved={() => undefined}
                player={player}
              />
            </div>
          <section aria-label="Visit history">
            <h3>{language === 'vi' ? 'Lịch sử chơi' : 'Play history'}</h3>
            <ul>
              {sessions.map((session) => {
                const score = session.session_participants?.find((p) => p.profile_id === selectedProfileId)?.score
                return <li key={session.id}>{[session.date, session.name, session.confirmed_game_id, score].filter((v) => v != null && v !== '').join(' · ')}</li>
              })}
              {venueResults.map((result) => (
                <li key={result.id}>{[result.captured_at.slice(0, 10), result.game_slug, result.score].filter((v) => v != null).join(' · ')}</li>
              ))}
              {baselineAwards.map((award) => <li key={award.id}>{award.awarded_at.slice(0, 10)} · {award.title}</li>)}
            </ul>
          </section>
        </div>
      )}

      {sessionPickerOpen && selectedProfile && (
        <StaffSessionPickerModal
          onClose={closeSessionPicker}
          onValidate={(session) => {
            setPendingSessions((current) => new Map(current).set(session.id, session))
            closeSessionPicker()
            setStatus('Session queued. Click Save changes to apply it.')
          }}
          pendingSessionIds={pendingSessionIds}
          profileId={selectedProfile.id}
        />
      )}

    </section>
  )
}
