import type { Page, Route } from '@playwright/test'
import { expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import {
  guestBookingEmailCodeDigest,
  guestBookingEmailDigest,
  newGuestBookingEmailProof,
  normalizeGuestBookingEmail,
} from '../../lib/guestBookingEmailVerification'

const testCode = '01234567'

function localAdmin() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (url !== 'http://127.0.0.1:56431' || !key) throw new Error('Guest proof fixtures require isolated local services.')
  return { key, admin: createClient(url, key, { auth: { persistSession: false } }) }
}

async function issueLocalChallenge(email: string) {
  const { key, admin } = localAdmin()
  const id = randomUUID()
  const { data, error } = await admin.rpc('issue_guest_booking_email_challenge', {
    p_id: id,
    p_email_digest: guestBookingEmailDigest(normalizeGuestBookingEmail(email)),
    p_client_digest: guestBookingEmailDigest(id),
    p_code_digest: guestBookingEmailCodeDigest(key, id, testCode),
  })
  expect(error).toBeNull()
  expect(data).toBe(true)
  return id
}

export async function createLocalGuestEmailProof(email: string) {
  const id = await issueLocalChallenge(email)
  const { key, admin } = localAdmin()
  const proof = newGuestBookingEmailProof()
  const { data, error } = await admin.rpc('verify_guest_booking_email_challenge', {
    p_id: id,
    p_code_digest: guestBookingEmailCodeDigest(key, id, testCode),
    p_proof_digest: guestBookingEmailDigest(proof),
  })
  expect(error).toBeNull()
  expect(data).toBe(true)
  return proof
}

export async function stubGuestEmailDelivery(page: Page, { realVerification = false } = {}) {
  const issue = async (route: Route) => {
    const { action, email, code } = route.request().postDataJSON()
    if (action === 'send') {
      const id = realVerification ? await issueLocalChallenge(email) : randomUUID()
      await route.fulfill({ json: { status: 'sent', id } })
    } else if (realVerification) {
      await route.fallback()
    } else {
      expect(code).toBe(testCode)
      await route.fulfill({ json: { status: 'verified', proof: newGuestBookingEmailProof() } })
    }
  }
  await page.route('**/api/bookings/guest-email', issue)
}

export async function enterGuestEmailCode(page: Page) {
  const dialog = page.locator('dialog[aria-labelledby=guest-email-verification-title]')
  await expect(dialog).toBeVisible()
  await dialog.locator('button[type=submit]').click()
  await dialog.locator('#guest-email-verification-code').fill(testCode)
  const responsePromise = page.waitForResponse(response =>
    new URL(response.url()).pathname === '/api/bookings/guest-email'
    && response.request().method() === 'POST')
  await dialog.locator('button[type=submit]').click()
  const response = await responsePromise
  expect(response.ok(), `Guest code verification returned HTTP ${response.status()}`).toBe(true)
  await expect(dialog).toHaveCount(0)
}
