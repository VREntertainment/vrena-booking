'use client'

import { useEffect, useState } from 'react'
import { localDay, shift, type Range, type ReputationData } from '../../../lib/reputation/metrics'
import { supabase, getStaffKioskOperatorToken, STAFF_KIOSK_HEADER } from '../../../lib/supabase/client'
import { ReputationDashboard } from './ReputationDashboard'

const endpoint = '/api/staff/reports/reputation'

async function staffHeaders() {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Staff session required')
  const headers = new Headers({ authorization: 'Bearer ' + token })
  const operator = getStaffKioskOperatorToken()
  if (operator) headers.set(STAFF_KIOSK_HEADER, operator)
  return headers
}

export default function ReputationSection({ vi }: { vi: boolean }) {
  const today = localDay()
  const [range, setRange] = useState<Range>({ start: shift(today, -29), end: today })
  const [state, setState] = useState<{ key: string; data: ReputationData | null; failed: boolean }>({
    key: '', data: null, failed: false,
  })
  const [reload, retry] = useState(0)
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState(false)
  const query = new URLSearchParams(range).toString()
  const key = query + '#' + reload

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch(endpoint + '?' + query, {
          headers: await staffHeaders(), cache: 'no-store', signal: controller.signal,
        })
        if (!response.ok) throw new Error('Request failed')
        const data: ReputationData = await response.json()
        if (!controller.signal.aborted) setState({ key, data, failed: false })
      } catch {
        if (!controller.signal.aborted) setState({ key, data: null, failed: true })
      }
    }
    void load()
    return () => controller.abort()
  }, [query, key])

  async function refresh() {
    setSyncError(false)
    setSyncing(true)
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: await staffHeaders(), cache: 'no-store' })
      if (!response.ok) setSyncError(true)
    } catch {
      setSyncError(true)
    } finally {
      setSyncing(false)
      retry(value => value + 1)
    }
  }

  const error = syncError
    ? vi ? 'Một hoặc nhiều nguồn đồng bộ thất bại.' : 'One or more sources failed to sync.'
    : state.key === key && state.failed
      ? vi ? 'Tạm thời không tải được dữ liệu đánh giá.' : 'Reviews are temporarily unavailable.'
      : ''
  return <ReputationDashboard vi={vi} today={today} range={range} setRange={setRange}
    data={state.key.startsWith(query + '#') ? state.data : null} loading={syncing || state.key !== key}
    error={error} refresh={() => void refresh()} retry={state.failed ? () => retry(value => value + 1) : undefined} />
}
