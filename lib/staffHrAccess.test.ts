import assert from 'node:assert/strict'
import test from 'node:test'
import { canAccessHrConsole } from './staffKioskScope.ts'

test('the shared store login never receives HR console access', () => {
  assert.equal(canAccessHrConsole({ authEmail: 'contact@vre-vietnam.com', role: 'admin', roleRank: 120 }), false)
})

test('named staff accounts preserve general HR console access', () => {
  assert.equal(canAccessHrConsole({ authEmail: 'viewer@vre-vietnam.com', role: 'viewer', roleRank: 20 }), true)
  assert.equal(canAccessHrConsole({ authEmail: 'player@example.com', role: 'player', roleRank: 0 }), false)
})
