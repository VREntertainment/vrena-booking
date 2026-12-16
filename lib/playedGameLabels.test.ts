import assert from 'node:assert/strict'
import test from 'node:test'
import { playedGameList } from './playedGameLabels.ts'

test('calendar, editor and report use the same parent, mode and branded titles', () => {
  const catalog = new Map([
    { id: 'portal-mafia', title: 'Portal Mafia', parent_slug: 'portal-mafia', kind: 'game' },
    { id: 'portal-mafia:modes:deathmatch', title: 'Deathmatch', parent_slug: 'portal-mafia', kind: 'mode' },
    { id: 'portal-zombie', title: 'Portal Zombie', parent_slug: 'portal-zombie', kind: 'game' },
    { id: 'revolta', title: 'Revolta', parent_slug: 'revolta', kind: 'game' },
  ].map(item => [item.id, item]))
  assert.equal(playedGameList(['portal-mafia:modes:deathmatch', 'portal-zombie', 'portal-zombie'], catalog), 'Portal Mafia — Deathmatch; Portal Zombie')
  assert.equal(playedGameList(['revolta'], catalog), 'Revolta · Powered by Anvio')
  assert.equal(playedGameList([], catalog), '')
})
