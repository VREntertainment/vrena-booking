import assert from 'node:assert/strict'
import test from 'node:test'
import {
  AUTHENTICATED_ANALYTICS,
  UNVERIFIED_ANALYTICS,
  analyticsEventIdentity,
} from './analyticsReporting.ts'

const submittedClientId = '11111111-1111-4111-8111-111111111111'
const submittedSessionId = '22222222-2222-4222-8222-222222222222'
const profileId = '33333333-3333-4333-8333-333333333333'

test('keeps anonymous analytics explicitly unverified', () => {
  assert.deepEqual(analyticsEventIdentity({
    profileId: null,
    accessToken: '',
    submittedClientId,
    submittedSessionId,
  }), {
    clientId: submittedClientId,
    sessionId: submittedSessionId,
    reportingAuthenticity: UNVERIFIED_ANALYTICS,
  })
})

test('binds reportable analytics to authenticated identity', () => {
  const first = analyticsEventIdentity({
    profileId,
    accessToken: 'validated-access-token',
    submittedClientId,
    submittedSessionId,
  })
  const repeated = analyticsEventIdentity({
    profileId,
    accessToken: 'validated-access-token',
    submittedClientId: '44444444-4444-4444-8444-444444444444',
    submittedSessionId: '55555555-5555-4555-8555-555555555555',
  })
  const otherSession = analyticsEventIdentity({
    profileId,
    accessToken: 'other-validated-access-token',
    submittedClientId,
    submittedSessionId,
  })

  assert.equal(first.reportingAuthenticity, AUTHENTICATED_ANALYTICS)
  assert.equal(first.clientId, profileId)
  assert.match(first.sessionId, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.deepEqual(repeated, first)
  assert.notEqual(otherSession.sessionId, first.sessionId)
})

test('keeps the server-issued session across token refreshes', () => {
  const authSessionId = '66666666-6666-4666-8666-666666666666'
  const claims = Buffer.from(JSON.stringify({ session_id: authSessionId })).toString('base64url')
  const first = analyticsEventIdentity({
    profileId,
    accessToken: `first.${claims}.signature`,
    submittedClientId,
    submittedSessionId,
  })
  const refreshed = analyticsEventIdentity({
    profileId,
    accessToken: `refreshed.${claims}.signature`,
    submittedClientId,
    submittedSessionId,
  })

  assert.equal(first.sessionId, authSessionId)
  assert.equal(refreshed.sessionId, authSessionId)
})
