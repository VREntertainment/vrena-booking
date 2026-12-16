import { GUEST_EMAIL_PROOF_HEADER, guestBookingEmailProofPattern } from '@/lib/guestBookingEmailVerification'
import { reservationPhone, officialReservationContact, guestEmailIsValid } from '@/lib/reservationContact'
import { createClient } from '@supabase/supabase-js'
import { after, NextRequest, NextResponse } from 'next/server'
import { isMinorBirthday } from '@/lib/agePolicy'
import { confirmedTicketBooking } from '@/lib/openAiAdsEvent'
import { sendOpenAiBooking } from '@/lib/server/openAiConversions'
import { isSameOriginRequest } from '@/lib/security/requestOrigin'

export const runtime = 'nodejs'
export const maxDuration = 30
const bookingRpcs = new Set(['create_ticket_booking', 'create_guest_ticket_booking', 'create_cafe_ticket_booking_request', 'create_sim_racing_booking', 'reserve_centre_mall_ticket'])

export async function POST(request: NextRequest) {
  const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
  if (!isSameOriginRequest(request.headers, request.nextUrl.origin)) return reply({ error: { message: 'Same-origin booking required.' } }, 403)
  let body: { name?: unknown; args?: unknown; sourceUrl?: unknown; paymentVoucherCode?: unknown; paymentVoucherRequestId?: unknown; emailProof?: unknown }
  try {
    const raw = await request.text()
    if (raw.length > 16384) return reply({ error: { message: 'Booking request too large.' } }, 413)
    body = JSON.parse(raw)
    if (!body || typeof body !== 'object') throw new Error('Invalid body')
  } catch { return reply({ error: { message: 'Invalid booking request.' } }, 400) }
  if (typeof body.name !== 'string' || !bookingRpcs.has(body.name)
    || !body.args || typeof body.args !== 'object' || Array.isArray(body.args)) {
    return reply({ error: { message: 'Invalid booking request.' } }, 400)
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) return reply({ error: { message: 'Booking unavailable.' } }, 503)
  // Preserve the caller's JWT and existing database validation/RLS. Never use a service-role key.
  let authorization = request.headers.get('authorization')
  if (authorization) {
    const jwt = authorization.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!jwt) return reply({ error: { message: 'Sign in again or book as a guest.' } }, 401)
    const authClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: { user }, error } = await authClient.auth.getUser(jwt)
    if (error || !user) return reply({ error: { message: 'Sign in again or book as a guest.' } }, 401)
    if (user.is_anonymous) authorization = null
  }
  const args = body.args as Record<string, unknown>
  const centreMall = body.name === 'reserve_centre_mall_ticket'
  const simRacing = body.name === 'create_sim_racing_booking'
  if (centreMall && args.p_walk_in !== false) return reply({ error: { message: 'Invalid online booking.' } }, 400)
  if (body.name === 'create_ticket_booking' && !authorization) {
    return reply({ error: { message: 'Sign in again or book as a guest.' } }, 401)
  }
  const guest = body.name === 'create_guest_ticket_booking'
    || (!authorization && (body.name === 'create_cafe_ticket_booking_request' || centreMall || simRacing))
  if (guest) {
    const phoneKey = centreMall ? 'p_phone' : 'p_guest_phone'
    const emailKey = centreMall ? 'p_email' : 'p_guest_email'
    const phone = typeof args[phoneKey] === 'string' ? reservationPhone(args[phoneKey]) : null
    const email = typeof args[emailKey] === 'string' ? args[emailKey].trim() : ''
    if (!phone) return reply({ error: { message: 'Enter a valid phone number for the selected country code.' } }, 400)
    if (!guestEmailIsValid(email)) return reply({ error: { message: 'A valid email address is required for guest booking.' } }, 400)
    if (officialReservationContact(email, phone)) return reply({ error: { message: 'Use your personal phone number and email, not VRena company contacts.' } }, 400)
    if (typeof body.emailProof !== 'string' || !guestBookingEmailProofPattern.test(body.emailProof)) {
      return reply({ error: { message: 'Guest email verification required.' } }, 400)
    }
    args[phoneKey] = phone
    args[emailKey] = email
  }
  const headers: Record<string,string> = authorization ? { Authorization: authorization } : {}
  if (typeof body.emailProof === 'string' && guestBookingEmailProofPattern.test(body.emailProof)) {
    headers[GUEST_EMAIL_PROOF_HEADER] = body.emailProof
  }
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers },
  })
  const hasVoucher = typeof body.paymentVoucherCode === 'string' && body.paymentVoucherCode.length > 0
  if (hasVoucher && (centreMall || !/^[A-Z2-9]{8}$/.test(body.paymentVoucherCode as string) || typeof body.paymentVoucherRequestId !== 'string')) {
    return reply({ error: { message: 'Enter a valid voucher code for this booking.' } }, 400)
  }
  if (hasVoucher) {
    const admission = await client.rpc('admit_payment_voucher_booking', {
      p_name: body.name, p_code: body.paymentVoucherCode, p_request_id: body.paymentVoucherRequestId,
    })
    if (admission.error || admission.data !== true) {
      return reply({ data: null, error: { message: 'Unable to apply the voucher right now. Please try again.' } }, 400)
    }
  }
  const { data, error } = hasVoucher
    ? await client.rpc('book_ticket_with_payment_voucher', { p_name: body.name, p_args: args, p_code: body.paymentVoucherCode, p_request_id: body.paymentVoucherRequestId })
    : await client.rpc(body.name, args)
  if (error) return reply({ data: null, error: { message: error.message } }, 400)
  if (!centreMall && !simRacing && confirmedTicketBooking(data)) {
    try {
      const input = {
        bookingId: data.session_id,
        venue: body.name === 'create_cafe_ticket_booking_request' ? 'thao_dien' as const : 'ha_do_centrosa' as const,
        timestampMs: Date.now(),
        headers: new Headers(request.headers),
        requestOrigin: request.nextUrl.origin,
        sourceUrl: body.sourceUrl,
        getCustomer: async () => {
          if (guest) return {
            email: typeof args.p_guest_email === 'string' ? args.p_guest_email : undefined,
            phone: typeof args.p_guest_phone === 'string' ? args.p_guest_phone : undefined,
          }
          const jwt = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1]
          if (!jwt) return
          const { data: { user }, error: authError } = await client.auth.getUser(jwt)
          if (authError || !user || user.is_anonymous) return
          const { data: profile } = await client.from('profiles')
            .select('email,phone,birthday').eq('id', user.id).maybeSingle()
          if (!profile || isMinorBirthday(profile.birthday)) return
          return { email: profile.email || user.email, phone: profile.phone, id: user.id }
        },
      }
      after(() => sendOpenAiBooking(input))
    } catch { console.warn('OpenAI booking conversion scheduling unavailable') }
  }
  return reply({ data, error: null })
}
