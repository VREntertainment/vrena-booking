'use client'

import { useEffect, useMemo, useState } from 'react'
import { getSupabase } from '../../lib/booking/client'
import { timeToMinutes } from '../../lib/booking/availability'
import { centreMallDays, centreMallDuration } from '../../lib/centreMallEvent'

type EventSlot = { start_time: string; remaining: number }

export function useCentreMallAvailability(enabled: boolean, date: string, players: number) {
  const [inventory, setInventory] = useState<{ date: string; slots: EventSlot[] } | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!enabled || !centreMallDays.some(day => day === date)) return
    let active = true
    void (async () => {
      const client = await getSupabase()
      const { data } = await client.rpc('centre_mall_availability', { p_date: date })
      if (active) setInventory({ date, slots: Array.isArray(data) ? data : [] })
    })()
    return () => { active = false }
  }, [date, enabled, version])

  const timeOptions = useMemo(() => {
    if (inventory?.date !== date) return []
    return inventory.slots.filter(slot => slot.remaining >= players).map(slot => {
      const value = slot.start_time.slice(0, 5)
      const end = timeToMinutes(value) + centreMallDuration
      const endTime = [Math.floor(end / 60), end % 60].map(part => String(part).padStart(2, '0')).join(':')
      return { value, label: `${value}–${endTime}`, remaining: slot.remaining }
    })
  }, [date, inventory, players])

  return { timeOptions, refresh: () => setVersion(value => value + 1) }
}
