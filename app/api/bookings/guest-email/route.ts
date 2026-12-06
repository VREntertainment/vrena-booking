import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import {
  buildGuestBookingEmail,
  guestBookingChallengePattern,
  guestBookingCodePattern,
  guestBookingEmailClientDigest,
  guestBookingEmailCodeDigest,
  guestBookingEmailDigest,
  newGuestBookingEmailChallenge,
  newGuestBookingEmailProof,
  normalizeGuestBookingEmail,
} from '@/lib/guestBookingEmailVerification'
import { guestEmailIsValid, officialReservationContact } from '@/lib/reservationContact'
import { trustedClientIp } from '@/lib/security/requestIp'
import { isSameOriginRequest } from '@/lib/security/requestOrigin'

export const runtime = 'nodejs'

const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers, request.nextUrl.origin)) return reply({ status: 'invalid' }, 403)
  let body: { action?: unknown; email?: unknown; code?: unknown; id?: unknown }
  try {
    const raw = await request.text()
    if (raw.length > 1024) return reply({ status: 'invalid' }, 413)
    body = JSON.parse(raw)
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply({ status: 'invalid' }, 400)
  } catch { return reply({ status: 'invalid' }, 400) }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) return reply({ status: 'unavailable' }, 503)
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

  if (body.action === 'send') {
    const email = typeof body.email === 'string' ? normalizeGuestBookingEmail(body.email) : ''
    if (!guestEmailIsValid(email) || officialReservationContact(email, '')) return reply({ status: 'invalid' }, 400)
    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) return reply({ status: 'unavailable' }, 503)
    const { id, code } = newGuestBookingEmailChallenge()
    const { data, error } = await admin.rpc('issue_guest_booking_email_challenge', {
      p_id: id,
      p_email_digest: guestBookingEmailDigest(email),
      p_client_digest: guestBookingEmailClientDigest(serviceKey, trustedClientIp(request.headers)),
      p_code_digest: guestBookingEmailCodeDigest(serviceKey, id, code),
    })
    if (error) return reply({ status: 'unavailable' }, 503)
    if (data !== true) return reply({ status: 'wait' }, 429)
    try {
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: process.env.NOTIFICATION_FROM_EMAIL || process.env.RESEND_FROM_EMAIL || 'VRena <contact@vre-vietnam.com>',
          to: email,
          ...buildGuestBookingEmail(code),
        }),
        signal: AbortSignal.timeout(8000),
      })
      if (!result.ok) return reply({ status: 'unavailable' }, 503)
    } catch { return reply({ status: 'unavailable' }, 503) }
    return reply({ status: 'sent', id })
  }
  if (body.action === 'verify') {
    if (typeof body.id !== 'string' || !guestBookingChallengePattern.test(body.id) ||
        typeof body.code !== 'string' || !guestBookingCodePattern.test(body.code)) {
      return reply({ status: 'invalid' }, 400)
    }
    const proof = newGuestBookingEmailProof()
    const { data, error } = await admin.rpc('verify_guest_booking_email_challenge', {
      p_id: body.id,
      p_code_digest: guestBookingEmailCodeDigest(serviceKey, body.id, body.code),
      p_proof_digest: guestBookingEmailDigest(proof),
    })
    if (error) return reply({ status: 'unavailable' }, 503)
    if (data !== true) return reply({ status: 'invalid' }, 400)
    return reply({ status: 'verified', proof })
  }
  return reply({ status: 'invalid' }, 400)
}
