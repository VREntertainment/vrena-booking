import { venueDirections } from './venueDirections.ts'

function emailVenue(venueKey?: string | null, reference?: string | null) {
  const venue = venueKey || (reference?.startsWith('CM-') ? 'centre-mall-vo-van-kiet'
    : /^(?:TD|CS)-/.test(reference || '') ? 'cafe-des-stagiaires' : 'ha-do-centrosa')
  if (venue === 'cafe-des-stagiaires' || venue === 'ha-do-centrosa' || venue === 'centre-mall-vo-van-kiet') return venue
  throw new Error(`Unknown booking venue: ${venue}`)
}

/** Venue routing is explicit so a global environment override cannot leak bookings across shops. */
export function bookingEmailRecipients(venueKey?: string | null, reference?: string | null): string[] {
  return emailVenue(venueKey, reference) === 'cafe-des-stagiaires'
    ? ['vrena-thaodien@vre-vietnam.com', 'emile@vre-vietnam.com']
    : ['contact@vre-vietnam.com']
}

/** Centre Mall and Hà Đô share an inbox but have different display names. */
export function bookingEmailSender(venueKey?: string | null, reference?: string | null) {
  const venue = emailVenue(venueKey, reference)
  const email = bookingEmailRecipients(venue)[0]
  const name = venueDirections[venue].name
  return { name, email, from: `${name} <${email}>` }
}
