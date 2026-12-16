import { expect, test } from '@playwright/test'
import { futureDate, loginAsAdmin, openAdmin } from './support/admin'

test('staff draft survives switching independently loaded workflows', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await loginAsAdmin(page)
  await openAdmin(page)
  const tabs = page.getByRole('tablist', { name: 'Staff Console', exact: true })
  await tabs.getByRole('tab', { name: 'New Booking', exact: true }).click()
  const draftDate = futureDate(4)
  await page.locator('#staff-booking-customer-name').fill('Unsaved workflow draft')
  await page.locator('.staff-console input[type="date"]').first().fill(draftDate)
  for (const name of ['Today', 'Orders', 'Report']) {
    await tabs.getByRole('tab', { name, exact: true }).click()
    await expect(tabs.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('.staff-console')).not.toContainText('Loading VRena')
  }
  await tabs.getByRole('tab', { name: 'New Booking', exact: true }).click()
  await expect(page.locator('#staff-booking-customer-name')).toHaveValue('Unsaved workflow draft')
  await expect(page.locator('.staff-console input[type="date"]').first()).toHaveValue(draftDate)
  expect(errors).toEqual([])
})

test('employee access keeps access fields and generates a six-digit PIN', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await loginAsAdmin(page)
  await page.goto('/hr')
  await expect(page.getByRole('heading', { name: 'Employee Access', exact: true })).toBeVisible()
  await expect(page.getByRole('textbox', { name: /^Full name(?: \*)?$/ })).toBeVisible()
  await expect(page.getByLabel(/Contract end date/)).toBeVisible()
  await expect(page.getByText('The PIN also expires on this date.', { exact: true })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Access level', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^(Attendance|Timesheet|Schedule|Shifts|Leave|Payroll)$/i })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: /^(Attendance|Timesheet|Schedule|Shifts|Leave)$/i })).toHaveCount(0)
  expect((await page.request.post('/api/zalo/attendance')).status()).toBe(404)
  // The Employee Access redesign intentionally removed this configuration shortcut.
  await expect(page.getByRole('button', { name: 'Zalo Mini App', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Add employee', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Store access', exact: true })).toBeVisible()
  await expect(page.locator('.hr-access-pin input')).toHaveValue(/^\d{6}$/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  expect(errors).toEqual([])
})
