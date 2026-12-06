import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildGuestBookingEmail,
  guestBookingChallengePattern,
  guestBookingCodePattern,
  guestBookingEmailCodeDigest,
  guestBookingEmailDigest,
  guestBookingEmailProofPattern,
  newGuestBookingEmailChallenge,
  newGuestBookingEmailProof,
  normalizeGuestBookingEmail,
} from './guestBookingEmailVerification.ts'

test('guest booking email verification preserves normalized destination and code format', () => {
  assert.equal(normalizeGuestBookingEmail('  Visitor@Example.org '), 'visitor@example.org')
  const first = newGuestBookingEmailChallenge()
  const second = newGuestBookingEmailChallenge()
  assert.match(first.id, guestBookingChallengePattern)
  assert.match(first.code, guestBookingCodePattern)
  assert.notEqual(first.id, second.id)
  assert.notEqual(
    guestBookingEmailCodeDigest('isolated-test-key', first.id, first.code),
    guestBookingEmailCodeDigest('isolated-test-key', second.id, first.code),
  )
  const proof = newGuestBookingEmailProof()
  assert.match(proof, guestBookingEmailProofPattern)
  assert.notEqual(proof, guestBookingEmailDigest(proof))
})

test('guest verification mail does not book, create an account, contain a tracking link or expose a booking proof', () => {
  const email = buildGuestBookingEmail('01234567')
  assert.match(email.text, /01234567/)
  assert.match(email.text, /expires in 10 minutes/)
  assert.match(email.text, /does not make a booking or create an account/)
  assert.doesNotMatch(email.text, /https?:\/\//i)
})
