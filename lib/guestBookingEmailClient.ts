import { getRequestedLanguage, getStoredLanguage } from './i18n/detectLanguage'
import type { LanguageCode } from './i18n/languages'

export const guestEmailVerificationEvent = 'vrena:guest-email-verification'
export const guestEmailRequiredMessage = 'Guest email verification required.'
export type GuestEmailVerificationRequest = {
  email: string
  language: LanguageCode
  complete: (proof: string | null) => void
}
const pendingProof = new Map<string, { proof: string; expiresAt: number }>()

export function verifyGuestBookingEmail(email: string, language?: LanguageCode) {
  const normalized = email.trim().toLowerCase()
  const prior = pendingProof.get(normalized)
  if (prior && prior.expiresAt > Date.now()) return Promise.resolve(prior.proof)
  pendingProof.delete(normalized)
  return new Promise<string | null>(resolve => {
    const detail: GuestEmailVerificationRequest = {
      email: normalized,
      language: language || getRequestedLanguage(window.location.search) || getStoredLanguage() || 'en',
      complete: proof => {
        if (proof) pendingProof.set(normalized, { proof, expiresAt: Date.now() + 14 * 60_000 })
        resolve(proof)
      },
    }
    const handled = !window.dispatchEvent(new CustomEvent(guestEmailVerificationEvent, { detail, cancelable: true }))
    if (!handled) resolve(null)
  })
}

export function clearGuestBookingEmailProof(email: string, proof: string) {
  const normalized = email.trim().toLowerCase()
  if (pendingProof.get(normalized)?.proof === proof) pendingProof.delete(normalized)
}

export async function postGuestVerifiedBooking(input: {
  name: string
  args: Record<string, unknown>
  emailProof: string
  sourceUrl?: string
  paymentVoucherCode?: string
  paymentVoucherRequestId?: string
}) {
  const response = await fetch('/api/bookings/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  return response.json()
}
