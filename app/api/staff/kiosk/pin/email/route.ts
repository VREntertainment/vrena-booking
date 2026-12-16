import { randomInt } from 'node:crypto'
import type { NextRequest } from 'next/server'
import {
  authenticateStaffKioskRequest,
  staffKioskCurrentRank,
  staffKioskJsonError,
} from '@/lib/security/staffKioskServer'
import { canConfigureStaffKioskPin } from '@/lib/staffKioskScope'
import {
  isStaffPinEmailConfigured,
  isValidStaffPinEmailAddress,
  maskEmailAddress,
  sendStaffPinEmail,
} from '@/lib/staffPinEmail'
import {
  isStaffKioskEligibleEmployee,
  STAFF_KIOSK_ELIGIBILITY_MESSAGE,
} from '@/lib/staffKioskDirectory'

export const runtime = 'nodejs'

const PIN_EMAIL_LIMIT = 3
const PIN_EMAIL_WINDOW_SECONDS = 15 * 60
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

function cleanString(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

export async function POST(request: NextRequest) {
  const auth = await authenticateStaffKioskRequest(request)
  if (auth instanceof Response) return auth

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).length !== 1 || !Object.hasOwn(body, 'profileId')) {
    return staffKioskJsonError('Invalid employee PIN email request.', 400)
  }

  const profileId = cleanString((body as Record<string, unknown>).profileId)
  if (!uuid.test(profileId)) return staffKioskJsonError('Choose an employee HR file.', 400)

  try {
    const rank = await staffKioskCurrentRank(auth)
    if (!canConfigureStaffKioskPin(auth.user.email, rank)) {
      return staffKioskJsonError('Sign in with an individual Owner or Admin account to reset employee PINs.', 403)
    }

    const { data: employee, error: employeeError } = await auth.adminClient
      .from('staff_employee_profiles')
      .select('legal_name, personal_email, department, kiosk_staff_access_granted, kiosk_manager_access_granted, kiosk_access_role')
      .eq('profile_id', profileId)
      .eq('active', true)
      .is('deleted_at', null)
      .maybeSingle()
    if (employeeError) throw new Error(employeeError.message)
    if (!employee) return staffKioskJsonError('Active employee HR file not found.', 404)
    if (!isStaffKioskEligibleEmployee(employee)) {
      return staffKioskJsonError(STAFF_KIOSK_ELIGIBILITY_MESSAGE, 409)
    }

    const recipientEmail = cleanString(employee.personal_email).toLowerCase()
    if (!isValidStaffPinEmailAddress(recipientEmail)) {
      return staffKioskJsonError('Save a valid personal email in this employee HR file first.', 409)
    }
    if (employee.kiosk_access_role !== 'manager' && employee.kiosk_access_role !== 'staff') {
      return staffKioskJsonError('Choose Manager or Staff access before resetting this PIN.', 409)
    }
    if (!isStaffPinEmailConfigured()) {
      return staffKioskJsonError('Employee PIN email is not configured. Configure email delivery before resetting a PIN.', 503)
    }

    const { error: rateLimitError } = await auth.adminClient.rpc('consume_rate_limit', {
      p_action: 'employee_pin_email',
      p_limit: PIN_EMAIL_LIMIT,
      p_window_seconds: PIN_EMAIL_WINDOW_SECONDS,
      p_subject: `actor:${auth.user.id}:employee:${profileId}`,
    })
    if (rateLimitError) {
      const isRateLimited = rateLimitError.message.includes('Too many attempts')
      return staffKioskJsonError(
        isRateLimited
          ? 'This PIN was reset recently. Please wait before resetting it again.'
          : 'PIN email security checks are temporarily unavailable.',
        isRateLimited ? 429 : 503,
      )
    }

    const recipientDomain = recipientEmail.split('@')[1] || ''
    const { error: requestAuditError } = await auth.adminClient.from('audit_logs').insert({
      actor_user_id: auth.user.id,
      auth_user_id: auth.user.id,
      action: 'kiosk_pin_reset_email_requested',
      entity_type: 'staff_employee_profiles',
      entity_id: profileId,
      new_value: { recipient_domain: recipientDomain },
    })
    if (requestAuditError) throw new Error(requestAuditError.message)

    const pin = String(randomInt(1_000_000)).padStart(6, '0')
    const { error: configureError } = await auth.adminClient.rpc('staff_kiosk_configure_pin', {
      p_access_role: employee.kiosk_access_role,
      p_actor_profile_id: auth.user.id,
      p_actor_user_id: auth.user.id,
      p_operator_token_hash: null,
      p_pin: pin,
      p_profile_id: profileId,
    })
    if (configureError) return staffKioskJsonError(configureError.message, 400)

    try {
      await sendStaffPinEmail({
        accessRole: employee.kiosk_access_role,
        employeeName: cleanString(employee.legal_name) || 'VRena employee',
        pin,
        recipientEmail,
      })
    } catch {
      const { error: failedAuditError } = await auth.adminClient.from('audit_logs').insert({
        actor_user_id: auth.user.id,
        auth_user_id: auth.user.id,
        action: 'kiosk_pin_reset_email_failed',
        entity_type: 'staff_employee_profiles',
        entity_id: profileId,
        new_value: { recipient_domain: recipientDomain },
      })
      if (failedAuditError) {
        console.warn('Employee PIN email failed and failure audit could not be saved.', failedAuditError.code)
      }
      return staffKioskJsonError('The PIN was reset, but email delivery failed. Generate and email a new PIN to try again; the previous PIN no longer works.', 502)
    }

    const { error: deliveredAuditError } = await auth.adminClient.from('audit_logs').insert({
      actor_user_id: auth.user.id,
      auth_user_id: auth.user.id,
      action: 'kiosk_pin_reset_emailed',
      entity_type: 'staff_employee_profiles',
      entity_id: profileId,
      new_value: { recipient_domain: recipientDomain },
    })
    if (deliveredAuditError) {
      console.warn('Employee PIN email sent but completion audit failed.', deliveredAuditError.code)
    }

    return Response.json({ ok: true, recipient: maskEmailAddress(recipientEmail) }, {
      headers: { 'Cache-Control': 'no-store, private' },
    })
  } catch (error) {
    console.error('Employee PIN reset email request failed.', error instanceof Error ? error.name : 'UnknownError')
    return staffKioskJsonError('Could not reset and send the employee PIN.', 500)
  }
}
