import { guestEmailIsValid, officialReservationContact, reservationPhone } from './reservationContact'

// Public constants shared by browser and server; never put credentials here.
export const OPENAI_ADS_PIXEL_ID = 'Y2uNue1R9VNaKHAjR1K9Ev'
export const OPENAI_ADS_MATCHING_CONSENT = 'vrena-openai-ads-matching'

export function hasOpenAiAdsMatchingConsent(cookies: string) {
  const choices = cookies.split(';').map(cookie => cookie.trim())
  return choices.includes('vrena-cookie-consent=all') && choices.includes(`${OPENAI_ADS_MATCHING_CONSENT}=1`)
}

export type BookingVenue = 'ha_do_centrosa' | 'thao_dien'

export function openAiBookingEventId(bookingId: string, venue: BookingVenue) {
  return `booking:${venue}:${bookingId}`
}

export function confirmedTicketBooking(value: unknown): value is { session_id: string; ticket_reference: string; ticket_status: 'confirmed' } {
  if (!value || typeof value !== 'object') return false
  const booking = value as Record<string, unknown>
  return booking.ticket_status === 'confirmed'
    && typeof booking.session_id === 'string' && Boolean(booking.session_id.trim())
    && typeof booking.ticket_reference === 'string' && Boolean(booking.ticket_reference.trim())
}

export type BookingMatchContact = {
  email?: string | null
  phone?: string | null
  id?: string | null
}

export function normalizeBookingMatchContact(contact: BookingMatchContact) {
  const email = contact.email?.trim().toLowerCase()
  const phone = contact.phone ? reservationPhone(contact.phone) : null
  if (officialReservationContact(email, phone ?? '')) return {}
  return {
    email: guestEmailIsValid(email) ? email : undefined,
    phone: phone && /^\+[1-9]\d{7,14}$/.test(phone) ? phone.slice(1) : undefined,
    id: contact.id?.trim() || undefined,
  }
}
