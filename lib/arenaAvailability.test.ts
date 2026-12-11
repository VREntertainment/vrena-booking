import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arenaTimeOptions, vietnamClock } from './booking/arenaAvailability.ts'
const now = new Date('2026-10-12T08:30:00Z')
const row = { venue_key: 'cafe-des-stagiaires', date: '2026-10-13', start_time: '16:00', duration_minutes: 60, arena_number: 1 }
test('Thao Dien hides occupied times and permits exact adjacency', () => {
  const times = arenaTimeOptions(row.venue_key, row.date, 30, 1, [row], now).map(x => x.value)
  assert.ok(times.includes('15:30'))
  assert.ok(!times.includes('15:40'))
  assert.ok(!times.includes('16:30'))
  assert.ok(times.includes('17:00'))
  assert.equal(times.at(-1), '22:30')
  assert.deepEqual(arenaTimeOptions(row.venue_key, row.date, 30, 2, [], now), [])
})
test('Ha Do counts physical arenas once across consecutive bookings', () => {
  const rows = [{ ...row, venue_key:'ha-do-centrosa', start_time:'16:00', duration_minutes:30 }, { ...row, venue_key:'ha-do-centrosa', start_time:'16:30', duration_minutes:30 }]
  assert.equal(arenaTimeOptions('ha-do-centrosa', row.date, 60, 1, rows, now).find(x => x.value === '16:00')?.remaining, 1)
  assert.ok(!arenaTimeOptions('ha-do-centrosa', row.date, 60, 2, rows, now).some(x => x.value === '16:00'))
  assert.ok(!arenaTimeOptions('ha-do-centrosa', row.date, 60, 1, [...rows, { ...rows[0], arena_number:2 }], now).some(x => x.value === '16:00'))
})
test('Vietnam time drives cutoff regardless of browser time zone', () => {
  assert.deepEqual(vietnamClock(now), { date:'2026-10-12', minutes:930 })
  assert.equal(arenaTimeOptions(row.venue_key, '2026-10-12', 30, 1, [], now)[0].value, '15:40')
  assert.deepEqual(arenaTimeOptions(row.venue_key, '2026-10-11', 30, 1, [], now), [])
  assert.deepEqual(vietnamClock(new Date('2026-10-12T17:00:00Z')), { date:'2026-10-13', minutes:0 })
})

test('Ha Do last start is 21:30 and every session finishes by 22:00', () => {
  for (const duration of [15,20,30,45,60,120]) {
    const times = arenaTimeOptions('ha-do-centrosa', row.date, duration, 1, [], now)
    assert.ok(times.every(x => x.value <= '21:30' && Number(x.value.slice(0,2))*60+Number(x.value.slice(3))+duration <= 1320))
    if (duration <= 30) assert.equal(times.at(-1)?.value, '21:30')
  }
})

test('the family tournament blocks Thao Dien overlaps and reopens at 21:00', () => {
  const date = '2026-12-27'
  const now = new Date('2026-12-11T10:00:00Z')
  const hold = { venue_key: 'cafe-des-stagiaires', date, start_time: '16:00:00', duration_minutes: 300, arena_number: 1 }

  const cafeStarts = arenaTimeOptions('cafe-des-stagiaires', date, 30, 1, [hold], now).map(slot => slot.value)
  assert.deepEqual(cafeStarts.slice(0, 2), ['15:30', '21:00'])
  assert.equal(cafeStarts.at(-1), '22:30')
  assert.ok(arenaTimeOptions('ha-do-centrosa', date, 30, 1, [hold], now).some(slot => slot.value === '16:00'))
  assert.ok(arenaTimeOptions('cafe-des-stagiaires', '2026-12-28', 30, 1, [hold], now).some(slot => slot.value === '16:00'))
})
