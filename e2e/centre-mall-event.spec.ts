import { expect, test } from '@playwright/test'

const venue = 'centre-mall-vo-van-kiet'
const url = '/tickets?venue=' + venue + '&lang=en'
const venueCard = /Centre Mall Võ Văn Kiệt/

test.beforeEach(async ({ page }) => {
  await page.context().addCookies([{ name: 'vrena-cookie-consent', value: 'essential', url: process.env.E2E_BASE_URL || 'http://localhost:3000' }])
  await page.route('**/rest/v1/rpc/centre_mall_availability', async route => {
    const opening = route.request().postDataJSON().p_date === '2027-01-01' ? '09:30:00' : '09:00:00'
    await route.fulfill({ json: [{ start_time: opening, remaining: 8 }] })
  })
})

test('Centre Mall uses the normal venue selector, ticket form and scoped game guide', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T05:00:00Z'))
  await page.goto('/tickets?lang=en')
  const venueButton = page.getByRole('radio', { name: venueCard })
  await venueButton.click()
  await expect(page).toHaveURL(/\/tickets\?[^#]*venue=centre-mall-vo-van-kiet/)
  await expect(venueButton).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('.ticket-form-panel')).toBeVisible()
  await expect(page.locator('#ticket-available-time')).toHaveValue('09:30')
  await expect(page.locator('#ticket-duration')).toHaveValue('15')
  const players = page.locator('#ticket-player-count')
  await expect(players.locator('option')).toHaveCount(8)
  await players.selectOption('8')
  await expect(page.locator('.ticket-form-panel')).toContainText(/1[.,\s]360[.,\s]000/)
  await page.getByRole('button', { name: 'Game guide', exact: true }).first().click()
  const guide = page.getByRole('dialog')
  for (const game of ['Spatial Ops', 'Laser Limbo', 'Party Games', 'Portal Zombie']) {
    await expect(guide.getByText(game, { exact: true }).first()).toBeVisible()
  }
  await expect(guide.getByText('Laser Tag', { exact: true })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
})

test('Centre Mall deep links open Tickets and expire after the event', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T05:00:00Z'))
  await page.goto('/events/' + venue + '?lang=en')
  await expect(page).toHaveURL(/\/tickets\?[^#]*venue=centre-mall-vo-van-kiet/)
  await expect(page.getByRole('radio', { name: venueCard })).toHaveAttribute('aria-checked', 'true')
  await page.clock.setFixedTime(new Date('2027-01-03T15:01:00Z'))
  await page.goto(url)
  await expect(page.locator('.ticket-form-panel')).toBeVisible()
  await expect(page.getByRole('radio', { name: venueCard })).toHaveCount(0)
})
