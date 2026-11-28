// Browser-only, consent-gated OpenAI Ads measurement.
import { OPENAI_ADS_PIXEL_ID, hasOpenAiAdsMatchingConsent, normalizeBookingMatchContact, openAiBookingEventId, type BookingMatchContact, type BookingVenue } from './openAiAdsEvent'
export { OPENAI_ADS_PIXEL_ID } from './openAiAdsEvent'
type Pixel = ((...args: unknown[]) => void) & { q?: unknown[][] }
declare global {
  interface Window {
    oaiq?: Pixel
    __vrenaOpenAiInitialized?: boolean
    __vrenaOpenAiPage?: string
    __vrenaOpenAiTicket?: string
  }
}

const internalPath = /^\/(staff|hr|admin|content-studio|auth)(\/|$)/
function allowed() {
  return !internalPath.test(window.location.pathname) && document.cookie.split(';').some(c => c.trim() === 'vrena-cookie-consent=all')
}

export function syncOpenAiMeasurement(granted: boolean) {
  if (typeof window === 'undefined') return
  try {
    if (!granted || !allowed()) {
      window.oaiq?.('consent', false)
      window.__vrenaOpenAiPage = undefined
      window.__vrenaOpenAiTicket = undefined
      sessionStorage.removeItem('vrena:booking-attribution')
      return
    }
    if (!window.oaiq) {
      const queue: Pixel = (...args: unknown[]) => { queue.q?.push(args) }
      queue.q = []
      window.oaiq = queue
    }
    window.oaiq('consent', true)
    if (!window.__vrenaOpenAiInitialized) {
      window.oaiq('init', { pixelId: OPENAI_ADS_PIXEL_ID })
      window.__vrenaOpenAiInitialized = true
      const script = document.createElement('script')
      script.src = 'https://bzrcdn.openai.com/sdk/oaiq.min.js'
      script.async = true
      document.head.appendChild(script)
    }
    const page = window.location.origin + window.location.pathname
    if (window.__vrenaOpenAiPage !== page) {
      window.oaiq('measure', 'page_viewed', { type: 'contents', contents: [{ id: window.location.pathname, content_type: 'page' }] })
      window.__vrenaOpenAiPage = page
      window.__vrenaOpenAiTicket = undefined
    }
  } catch { /* Measurement must never interrupt booking. */ }
}

function ticketContent(venue: BookingVenue, ticketType: string) {
  return { type: 'contents', contents: [{ id: `ticket_${venue}_${ticketType}`, content_type: 'booking' }] }
}

export function measureOpenAiTicketView(venue: BookingVenue, ticketType: string) {
  try {
    if (!allowed()) return
    syncOpenAiMeasurement(true)
    const key = `${venue}:${ticketType}`
    if (window.__vrenaOpenAiTicket === key || !window.oaiq) return
    window.oaiq('measure', 'contents_viewed', ticketContent(venue, ticketType))
    window.__vrenaOpenAiTicket = key
  } catch { /* Measurement must never interrupt booking. */ }
}

async function hashBookingContact(contact?: BookingMatchContact) {
  const user: Record<string, string> = {}
  if (!contact || !globalThis.crypto?.subtle) return user
  const { email, phone, id } = normalizeBookingMatchContact(contact)
  const fields = { email_sha256: email, phone_number_sha256: phone, external_id_sha256: id }
  await Promise.all(Object.entries(fields).map(async ([field, value]) => {
    if (!value) return
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
    user[field] = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  }))
  return user
}

async function measureTicketEvent(
  event: 'checkout_started' | 'appointment_scheduled',
  data: object,
  contact?: BookingMatchContact,
  eventId?: string,
) {
  try {
    if (!allowed()) return
    const page = window.location.origin + window.location.pathname
    const user = contact && hasOpenAiAdsMatchingConsent(document.cookie)
      ? await hashBookingContact(contact).catch(() => ({}))
      : {}
    if (!allowed() || page !== window.location.origin + window.location.pathname) return
    syncOpenAiMeasurement(true)
    const pixel = window.oaiq
    if (!pixel) return
    const key = eventId ? 'vrena:openai:booking:' + eventId : undefined
    if (key && sessionStorage.getItem(key)) return
    const matched = Object.keys(user).length > 0 && hasOpenAiAdsMatchingConsent(document.cookie)
    try {
      if (matched) pixel('init', { user })
      if (eventId) pixel('measure', event, data, { event_id: eventId })
      else pixel('measure', event, data)
      if (key) sessionStorage.setItem(key, '1')
    } finally {
      if (matched) pixel('init', { user: {} })
    }
  } catch { /* Storage, hashing and SDK errors must stay out of the booking flow. */ }
}

export function measureOpenAiCheckout(venue: BookingVenue, ticketType: string, contact?: BookingMatchContact) {
  return measureTicketEvent('checkout_started', ticketContent(venue, ticketType), contact)
}

export function measureOpenAiBooking(bookingId: string, venue: BookingVenue, contact?: BookingMatchContact) {
  if (!bookingId.trim()) return
  return measureTicketEvent('appointment_scheduled', { type: 'customer_action' }, contact, openAiBookingEventId(bookingId, venue))
}
