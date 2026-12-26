'use client'

import type { GuestTicketContact } from '../lib/guestTicketBooking'
import { PhoneNumberInput } from './CountryCodePicker'

type GuestTicketContactPanelProps = {
  emailOptional?: boolean
  contact: GuestTicketContact
  disabled: boolean
  estimatedLoyaltyPointsEarned: number
  onChange: (contact: GuestTicketContact) => void
  onPromptLogin: () => void
  text: Record<string, string>
}

export default function GuestTicketContactPanel({
  emailOptional = false,
  contact,
  disabled,
  estimatedLoyaltyPointsEarned,
  onChange,
  onPromptLogin,
  text,
}: GuestTicketContactPanelProps) {
  const loyaltyPointsText = String(Math.max(0, Math.floor(Number(estimatedLoyaltyPointsEarned) || 0)))

  return (
    <div className="guest-ticket-contact" aria-label={text.guestTicketTitle}>
      <div className="guest-ticket-copy">
        <strong>{text.guestTicketTitle}</strong>
        <span>{text.guestTicketBody}</span>
      </div>
      <div className="guest-ticket-phone-field">
        <label htmlFor="guest-booking-phone">{text.phoneNumber} <span className="required" aria-hidden="true">*</span></label>
        <PhoneNumberInput
          inputId="guest-booking-phone"
          required
          autoComplete="tel-national"
          buttonLabel={text.countryCode}
          className="guest-ticket-phone-control"
          disabled={disabled}
          inputLabel={`${text.phoneNumber} *`}
          onChange={(phone) => onChange({ ...contact, phone })}
          placeholder="0901234567"
          searchPlaceholder={text.searchCountry}
          value={contact.phone}
        />
      </div>
      <label>
        <span>{text.email} {emailOptional ? <small>{text.optional}</small> : <span aria-hidden="true">*</span>}</span>
        <input id="guest-booking-email" type="email" required={!emailOptional} autoComplete="email" maxLength={254}
          disabled={disabled} value={contact.email || ''} onChange={event => onChange({ ...contact, email: event.target.value })} />
      </label>
      <label>
        <span>{text.name} <small>{text.optional}</small></span>
        <input
          autoComplete="name"
          disabled={disabled}
          onChange={(event) => onChange({ ...contact, name: event.target.value })}
          placeholder={text.guestTicketNamePlaceholder}
          type="text"
          value={contact.name}
        />
      </label>
      <p>{text.guestTicketAccountHint.replace('{points}', loyaltyPointsText)}</p>
      <button className="link-button" disabled={disabled} onClick={onPromptLogin} type="button">
        {text.guestTicketLoginLink}
      </button>
    </div>
  )
}
