import { createHash, createHmac, randomBytes, randomInt, randomUUID } from 'node:crypto'

export const GUEST_EMAIL_PROOF_HEADER = 'x-vrena-guest-email-proof'
export const guestBookingEmailProofPattern = /^[0-9a-f]{64}$/
export const guestBookingChallengePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
export const guestBookingCodePattern = /^[0-9]{8}$/
export const normalizeGuestBookingEmail = (email: string) => email.trim().toLowerCase()
export const guestBookingEmailDigest = (value: string) => createHash('sha256').update(value).digest('hex')
export const guestBookingEmailCodeDigest = (key: string, id: string, code: string) =>
  createHmac('sha256', key).update(`guest-booking-email-code:${id}:${code}`).digest('hex')
export const guestBookingEmailClientDigest = (key: string, clientIp: string) =>
  createHmac('sha256', key).update(`guest-booking-email-client:${clientIp}`).digest('hex')

export function newGuestBookingEmailChallenge() {
  return { id: randomUUID(), code: String(randomInt(100_000_000)).padStart(8, '0') }
}

export function newGuestBookingEmailProof() {
  return randomBytes(32).toString('hex')
}

export function buildGuestBookingEmail(code: string) {
  if (!guestBookingCodePattern.test(code)) throw new Error('Invalid verification code format')
  return {
    subject: 'VRena: Booking verification code / Mã xác minh đặt chỗ',
    text: `Your VRena booking verification code is ${code}. It expires in 10 minutes. This does not make a booking or create an account. If you didn’t request it, ignore this email.\n\nMã xác minh đặt chỗ VRena của bạn là ${code}. Mã hết hạn sau 10 phút. Chưa có lịch đặt chỗ hoặc tài khoản nào được tạo. Nếu bạn không yêu cầu mã, hãy bỏ qua email này.`,
  }
}
