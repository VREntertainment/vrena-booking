import assert from 'node:assert/strict'
import test from 'node:test'
import { internalEmailForZaloUser, isZaloOnlyAccount, withdrawZaloConsent } from './zaloConsentWithdrawal.ts'

const zaloId = 'registered-zalo-player'
const zaloOnly = {
  email: internalEmailForZaloUser(zaloId),
  app_metadata: { auth_origin: 'zalo_mini_app', zalo_app_user_id: zaloId },
}

test('recognizes the account created by player registration', () => {
  assert.equal(isZaloOnlyAccount(zaloOnly, zaloId), true)
})

test('recognizes legacy origin only on the corresponding internal address', () => {
  const legacy = { email: zaloOnly.email, user_metadata: { auth_origin: 'zalo_mini_app' } }
  assert.equal(isZaloOnlyAccount(legacy, zaloId), true)
  assert.equal(isZaloOnlyAccount({ ...legacy, email: 'player@example.com' }, zaloId), false)
  assert.equal(isZaloOnlyAccount({ ...legacy, app_metadata: { auth_origin: 'phone' } }, zaloId), false)
})

function operations(calls: string[], failingOperation?: string) {
  function result(operation: string) {
    calls.push(operation)
    return Promise.resolve({ error: operation === failingOperation ? new Error('temporarily unavailable') : null })
  }
  return {
    revokeIdentity: () => result('revoke identity'),
    invalidateHandoffs: () => result('invalidate handoffs'),
    disableAccount: (duration: string) => {
      assert.equal(duration, '876000h')
      return result('disable account')
    },
  }
}

test('withdrawal disables a Zalo-only account and marks its identity and handoffs without deleting records', async () => {
  const calls: string[] = []
  assert.equal(await withdrawZaloConsent(zaloOnly, zaloId, operations(calls)), true)
  assert.deepEqual(calls, ['revoke identity', 'invalidate handoffs', 'disable account'])
})

test('withdrawal preserves an alternate login and cleans up orphan Zalo links', async () => {
  for (const account of [
    { ...zaloOnly, phone: '+84123456789' },
    { ...zaloOnly, identities: [{ provider: 'google' }] },
    { ...zaloOnly, email: 'linked@example.com' },
    null,
  ]) {
    const calls: string[] = []
    assert.equal(await withdrawZaloConsent(account, zaloId, operations(calls)), true)
    assert.deepEqual(calls, ['revoke identity', 'invalidate handoffs'])
  }
})

test('reports an incomplete withdrawal so the webhook may retry', async () => {
  const calls: string[] = []
  const succeeded = await withdrawZaloConsent(zaloOnly, zaloId, operations(calls, 'disable account'))
  assert.equal(succeeded, false)
  assert.deepEqual(calls, ['revoke identity', 'invalidate handoffs', 'disable account'])
})
