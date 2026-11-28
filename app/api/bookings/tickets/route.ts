import { reservationPhone, officialReservationContact, guestEmailIsValid } from '@/lib/reservationContact'
import { createClient } from '@supabase/supabase-js'
import { after, NextRequest, NextResponse } from 'next/server'
import { isMinorBirthday } from '@/lib/agePolicy'
import { confirmedTicketBooking } from '@/lib/openAiAdsEvent'
import { sendOpenAiBooking } from '@/lib/server/openAiConversions'
import { isSameOriginRequest } from '@/lib/security/requestOrigin'

export const runtime = 'nodejs'
export const maxDuration = 30
const bookingRpcs = new Set(['create_ticket_booking', 'create_guest_ticket_booking', 'create_cafe_ticket_booking_request'])

export async function POST(request: NextRequest) {
  const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
  if (!isSameOriginRequest(request.headers, request.nextUrl.origin)) return reply({ error: { message: 'Same-origin booking required.' } }, 403)
  let body: { name?: unknown; args?: unknown; sourceUrl?: unknown; paymentVoucherCode?: unknown; paymentVoucherRequestId?: unknown }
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
  const authorization = request.headers.get('authorization')
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: authorization ? { Authorization: authorization } : {} },
  })
  const args = body.args as Record<string, unknown>
  const guest = body.name === 'create_guest_ticket_booking' || (body.name === 'create_cafe_ticket_booking_request' && !authorization)
  if (guest) {
    const phone = typeof args.p_guest_phone === 'string' ? reservationPhone(args.p_guest_phone) : null
    const email = typeof args.p_guest_email === 'string' ? args.p_guest_email.trim() : ''
    if (!phone) return reply({ error: { message: 'Enter a valid phone number for the selected country code.' } }, 400)
    if (!guestEmailIsValid(email)) return reply({ error: { message: 'A valid email address is required for guest booking.' } }, 400)
    if (officialReservationContact(email, phone)) return reply({ error: { message: 'Use your personal phone number and email, not VRena company contacts.' } }, 400)
    args.p_guest_phone = phone
    args.p_guest_email = email
  }
  const hasVoucher = typeof body.paymentVoucherCode === 'string' && body.paymentVoucherCode.length > 0
  if (hasVoucher && (!/^[A-Z2-9]{8}$/.test(body.paymentVoucherCode as string) || typeof body.paymentVoucherRequestId !== 'string')) return reply({ error: { message: 'Enter the 8-character voucher code.' } }, 400)
  const { data, error } = hasVoucher
    ? await client.rpc('book_ticket_with_payment_voucher', { p_name: body.name, p_args: body.args, p_code: body.paymentVoucherCode, p_request_id: body.paymentVoucherRequestId })
    : await client.rpc(body.name, body.args)
  if (error) return reply({ data: null, error: { message: error.message } }, 400)
  if (confirmedTicketBooking(data)) {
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
