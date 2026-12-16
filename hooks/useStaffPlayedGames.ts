'use client'

import { useEffect, useState } from 'react'
import { getSupabase } from '../lib/booking/client'
import { playedGameList } from '../lib/playedGameLabels'

const change = 'vrena:booking-saved'

// Invalidate other views without broadcasting any booking or staff data.
export function bookingSaved() {
  window.dispatchEvent(new Event(change))
  try { localStorage.setItem(change, String(Date.now())) } catch { /* Storage may be unavailable. */ }
}

export function useBookingRevision(enabled: boolean, refreshOnResume = false) {
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const refresh = () => setRevision(value => value + 1)
    const storage = (event: StorageEvent) => { if (event.key === change) refresh() }
    const resume = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener(change, refresh)
    window.addEventListener('storage', storage)
    if (refreshOnResume) document.addEventListener('visibilitychange', resume)
    return () => {
      window.removeEventListener(change, refresh)
      window.removeEventListener('storage', storage)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [enabled, refreshOnResume])
  return revision
}

export async function loadPlayedGames(sessionIds: string[], signal?: AbortSignal) {
  const ids = [...new Set(sessionIds)]
  const labels = new Map<string, string>()
  if (!ids.length) return labels
  const client = await getSupabase()
  // Keep PostgREST URLs bounded even on busy weeks. Use the normal staff
  // client so venue permissions and the kiosk operator apply to every read.
  const records: { session_id: string; game_ids: string[] }[] = []
  for (let start = 0; start < ids.length; start += 100) {
    const query = client.from('staff_session_games_played').select('session_id,game_ids')
      .in('session_id', ids.slice(start, start + 100))
    const { data, error } = await (signal ? query.abortSignal(signal) : query)
    if (error) throw new Error(error.message)
    records.push(...data)
  }
  if (!records.length) return labels
  const catalog = client.from('staff_playable_games').select('id,title,parent_slug,kind')
  const { data, error } = await (signal ? catalog.abortSignal(signal) : catalog)
  if (error) throw new Error(error.message)
  const options = new Map(data.map(item => [item.id, item]))
  for (const row of records) labels.set(row.session_id, playedGameList(row.game_ids, options))
  return labels
}

const empty = new Map<string, string>()
export function useStaffPlayedGames(scope: string, ids: string[]) {
  const [snapshot, setSnapshot] = useState({ scope: '', labels: empty })
  const revision = useBookingRevision(Boolean(scope), true)
  useEffect(() => {
    if (!scope || !ids.length) return
    const controller = new AbortController()
    void loadPlayedGames(ids, controller.signal).then(labels => {
      if (!controller.signal.aborted) setSnapshot({ scope, labels })
    }).catch(() => {
      // An optional staff read must never prevent access to the calendar.
      // Retain the last successful labels until the next refresh.
    })
    return () => controller.abort()
  }, [scope, ids, revision])
  return scope && ids.length && snapshot.scope === scope ? snapshot.labels : empty
}
