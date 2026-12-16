import assert from 'node:assert/strict'
import test from 'node:test'
import { canConfigureStaffKioskPin, canEnterStaffConsole, canRevealStaffKioskPin, canRevealStaffKioskPinForEmployee, canStaffKioskOperatorAccessHr, canStaffKioskOperatorAccessStaff, isCompleteStaffKioskPin, normalizedStaffKioskPin, requiresStaffKioskPin, shouldAutoUnlockStaffKioskPin, staffKioskCalendarLanding, STAFF_KIOSK_EMAIL } from './staffKioskScope.ts'

test('the shared store login requires an employee PIN', () => {
  assert.equal(requiresStaffKioskPin(STAFF_KIOSK_EMAIL), true)
  assert.equal(requiresStaffKioskPin('  CONTACT@VRE-VIETNAM.COM  '), true)
})

test('the sixth PIN digit completes the automatic unlock value', () => {
  assert.equal(normalizedStaffKioskPin('12 34-56'), '123456')
  assert.equal(normalizedStaffKioskPin('1234567'), '123456')
  assert.equal(isCompleteStaffKioskPin('12345'), false)
  assert.equal(isCompleteStaffKioskPin('123456'), true)
  assert.equal(shouldAutoUnlockStaffKioskPin('123456', false), false)
  assert.equal(shouldAutoUnlockStaffKioskPin('123456', true), true)
})

test('employee PIN landing opens the venue calendar on the current Vietnam date', () => {
  assert.deepEqual(staffKioskCalendarLanding('cafe-des-stagiaires', new Date('2026-11-29T17:01:00Z')), {
    mode: 'calendar',
    date: '2026-11-30',
    time: '',
    venue: 'cafe-des-stagiaires',
  })
  assert.equal(staffKioskCalendarLanding('ha-do-centrosa', new Date('2026-11-29T16:59:00Z')).date, '2026-11-29')
})

test('Staff and HR navigation follow the unlocked employee role', () => {
  assert.equal(canStaffKioskOperatorAccessStaff('staff'), true)
  assert.equal(canStaffKioskOperatorAccessStaff('manager'), true)
  assert.equal(canStaffKioskOperatorAccessStaff(null), false)
  assert.equal(canStaffKioskOperatorAccessHr('staff'), false)
  assert.equal(canStaffKioskOperatorAccessHr('manager'), true)
  assert.equal(canStaffKioskOperatorAccessHr(null), false)
})

test('privileged and individually named staff accounts bypass the employee PIN', () => {
  const individualAccounts = [
    'owner@vre-vietnam.com',
    'admin@vre-vietnam.com',
    'viewer@vre-vietnam.com',
    'accounting@vre-vietnam.com',
    'administration@vre-vietnam.com',
    'staff.member@vre-vietnam.com',
  ]

  for (const email of individualAccounts) {
    assert.equal(requiresStaffKioskPin(email), false, `${email} should bypass the shared-login PIN`)
  }

  assert.equal(requiresStaffKioskPin(null), false)
  assert.equal(requiresStaffKioskPin(undefined), false)
  assert.equal(requiresStaffKioskPin(''), false)
})

test('the shared store login can reach the PIN gate without account MFA', () => {
  assert.equal(canEnterStaffConsole({
    authEmail: STAFF_KIOSK_EMAIL,
    hasVerifiedMfaFactor: false,
    mfaAssuranceLevel: 'aal1',
    profileRank: 80,
  }), true)
  assert.equal(canEnterStaffConsole({
    authEmail: STAFF_KIOSK_EMAIL,
    hasVerifiedMfaFactor: false,
    mfaAssuranceLevel: 'aal1',
    profileRank: 0,
  }), true)
})

test('named accounts need a current web-app role and MFA to enter the console', () => {
  assert.equal(canEnterStaffConsole({
    authEmail: 'manager@vre-vietnam.com',
    hasVerifiedMfaFactor: false,
    mfaAssuranceLevel: 'aal1',
    profileRank: 0,
  }), false)
  assert.equal(canEnterStaffConsole({
    authEmail: 'office@vre-vietnam.com',
    hasVerifiedMfaFactor: true,
    mfaAssuranceLevel: 'aal2',
    profileRank: 20,
  }), true)
})

test('only individually authenticated owners and admins can configure employee PINs', () => {
  assert.equal(canConfigureStaffKioskPin(STAFF_KIOSK_EMAIL, 120), false)
  assert.equal(canConfigureStaffKioskPin('manager@vre-vietnam.com', 80), false)
  assert.equal(canConfigureStaffKioskPin('admin@vre-vietnam.com', 100), true)
  assert.equal(canConfigureStaffKioskPin('owner@vre-vietnam.com', 120), true)
})

test('owners, admins, and office staff can open employee access', () => {
  assert.equal(canRevealStaffKioskPin(STAFF_KIOSK_EMAIL, 'owner', 120), false)
  assert.equal(canRevealStaffKioskPin('owner@vre-vietnam.com', 'owner', 120), true)
  assert.equal(canRevealStaffKioskPin('admin@vre-vietnam.com', 'admin', 100), true)
  assert.equal(canRevealStaffKioskPin('office@vre-vietnam.com', 'cashier', 20), true)
  assert.equal(canRevealStaffKioskPin('manager@vre-vietnam.com', 'manager', 80), false)
  assert.equal(canRevealStaffKioskPin('viewer@vre-vietnam.com', 'viewer', 20), false)
})

test('office staff can support standard employees, while manager PIN visibility requires an admin', () => {
  const staff = { kiosk_access_role: 'staff', kiosk_manager_access_granted: false }
  const manager = { kiosk_access_role: 'manager', kiosk_manager_access_granted: true }
  assert.equal(canRevealStaffKioskPinForEmployee('office@vre-vietnam.com', 'cashier', 20, staff), true)
  assert.equal(canRevealStaffKioskPinForEmployee('office@vre-vietnam.com', 'cashier', 20, manager), false)
  assert.equal(canRevealStaffKioskPinForEmployee('office@vre-vietnam.com', 'cashier', 20, { ...staff, kiosk_manager_access_granted: true }), false)
  assert.equal(canRevealStaffKioskPinForEmployee('office@vre-vietnam.com', 'cashier', 20, {}), false)
  assert.equal(canRevealStaffKioskPinForEmployee('office@vre-vietnam.com', 'cashier', 0, staff), false)
  assert.equal(canRevealStaffKioskPinForEmployee('admin@vre-vietnam.com', 'admin', 100, manager), true)
  assert.equal(canRevealStaffKioskPinForEmployee(STAFF_KIOSK_EMAIL, 'owner', 120, manager), false)
})
