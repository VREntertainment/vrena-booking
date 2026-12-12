import assert from 'node:assert/strict'
import test from 'node:test'
import { isStaffKioskEligibleDepartment, isStaffKioskEligibleEmployee, staffKioskOperatorFromEmployee } from './staffKioskDirectory.ts'

test('only VRena and Manager employees are eligible for shared-device PIN access', () => {
  assert.equal(isStaffKioskEligibleDepartment('VRena'), true)
  assert.equal(isStaffKioskEligibleDepartment(' manager '), true)
  assert.equal(isStaffKioskEligibleDepartment('GC'), false)
  assert.equal(isStaffKioskEligibleDepartment('Gong Cha'), false)
  assert.equal(isStaffKioskEligibleDepartment('Office'), false)
  assert.equal(isStaffKioskEligibleDepartment(''), false)
})

test('independent HR employee remains available without a web-player profile', () => {
  const operator = staffKioskOperatorFromEmployee({
    profile_id: '11111111-1111-4111-8111-111111111111',
    department: 'Manager',
    employee_code: 'VRE-007',
    legal_name: 'Nguyen Van Tu',
    job_title: 'Manager',
    kiosk_access_role: 'manager',
    kiosk_pin_configured_at: '2026-08-05T00:00:00.000Z',
  })

  assert.equal(operator.name, 'Nguyen Van Tu')
  assert.equal(operator.accessRole, 'manager')
  assert.equal(operator.pinConfigured, true)
  assert.equal(operator.avatarInitials, 'NT')
})

test('employee is not marked PIN-ready without a valid kiosk role', () => {
  const operator = staffKioskOperatorFromEmployee({
    profile_id: '22222222-2222-4222-8222-222222222222',
    department: 'VRena',
    employee_code: 'VRE-008',
    legal_name: null,
    job_title: null,
    kiosk_access_role: null,
    kiosk_pin_configured_at: '2026-08-05T00:00:00.000Z',
  })

  assert.equal(operator.name, 'VRE-008')
  assert.equal(operator.accessRole, null)
  assert.equal(operator.pinConfigured, false)
})

test('Gong Cha employee without an explicit grant is not PIN-ready', () => {
  const operator = staffKioskOperatorFromEmployee({
    profile_id: '33333333-3333-4333-8333-333333333333',
    department: 'GC',
    employee_code: 'GC-001',
    legal_name: 'Gong Cha Employee',
    job_title: 'Barista',
    kiosk_access_role: 'staff',
    kiosk_pin_configured_at: '2026-08-05T00:00:00.000Z',
  })

  assert.equal(operator.accessRole, 'staff')
  assert.equal(operator.pinConfigured, false)
})


test('an explicit grant allows only the designated employee, without widening Office access', () => {
  assert.equal(isStaffKioskEligibleEmployee({ department: 'Office', kiosk_staff_access_granted: true }), true)
  assert.equal(isStaffKioskEligibleEmployee({ department: 'Office', kiosk_staff_access_granted: false }), false)
  assert.equal(isStaffKioskEligibleEmployee({ department: 'Office' }), false)
  assert.equal(isStaffKioskEligibleEmployee(undefined), false)
})

test('a Staff-only grant never makes a Manager credential usable', () => {
  const employee = {
    profile_id: '44444444-4444-4444-8444-444444444444',
    department: 'Office', kiosk_staff_access_granted: true,
    employee_code: 'TEST', legal_name: 'Test employee', job_title: null,
    kiosk_pin_configured_at: '2026-10-13T00:00:00Z',
  }
  assert.equal(staffKioskOperatorFromEmployee({ ...employee, kiosk_access_role: 'staff' }).pinConfigured, true)
  assert.equal(staffKioskOperatorFromEmployee({ ...employee, kiosk_access_role: 'manager' }).pinConfigured, false)
  assert.equal(staffKioskOperatorFromEmployee({ ...employee, kiosk_staff_access_granted: false, kiosk_access_role: 'staff' }).pinConfigured, false)
})

test('a separate Manager grant allows only the assigned role outside eligible departments', () => {
  const employee = {
    profile_id: '55555555-5555-4555-8555-555555555555',
    department: 'Office', kiosk_manager_access_granted: true,
    employee_code: 'TEST', legal_name: 'Test employee', job_title: null,
    kiosk_pin_configured_at: '2026-12-12T00:00:00Z',
  }
  assert.equal(staffKioskOperatorFromEmployee({ ...employee, kiosk_access_role: 'manager' }).pinConfigured, true)
  assert.equal(staffKioskOperatorFromEmployee({ ...employee, kiosk_access_role: 'staff' }).pinConfigured, false)
})
