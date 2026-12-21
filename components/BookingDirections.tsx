import { MapPin } from 'lucide-react'
import type { TicketVenue } from '../lib/centreMallEvent'
import { venueDirections } from '../lib/venueDirections'

export default function BookingDirections({ venue }: { venue: TicketVenue }) {
  const { name, address, maps } = venueDirections[venue]
  return <div className="booking-directions">
    <strong>{name}</strong>
    <div lang="vi">{address}</div>
    <a href={maps} target="_blank" rel="noopener noreferrer" aria-label={`Google Maps · ${name}`}>
      <MapPin size={17} aria-hidden="true" /> Google Maps
    </a>
  </div>
}
