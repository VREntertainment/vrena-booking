import { expect, test } from '@playwright/test'
import { localDay, shift, type ReputationData } from '../lib/reputation/metrics'
import { loginAsAdmin } from './support/admin'

test('staff reputation filters, chart navigation and exports work at desktop and mobile widths', async ({ page }) => {
  await loginAsAdmin(page)
  const today = localDay()
  const captured = { day: today, captured_at: today + 'T04:00:00Z',
    total: 10, rating: 4.9, stars: [0, 0, 0, 1, 9] as [number, number, number, number, number], complete: true }
  const data: ReputationData = { canRefresh: true, sources: [
    { venue: 'ha-do-centrosa', platform: 'google', state: 'current', lastAttempt: captured.captured_at,
      latest: captured, snapshots: [{ ...captured, day: shift(today, -7) }, captured],
      publication: { [today]: 3 }, imported: {}, historyFrom: shift(today, -365), log: [] },
    { venue: 'cafe-des-stagiaires', platform: 'tripadvisor', state: 'unverified', lastAttempt: null,
      latest: null, snapshots: [], publication: {}, imported: {}, historyFrom: null, log: [] },
  ] }
  await page.route('**/api/staff/reports/reputation*', async route => {
    expect(route.request().headers().authorization).toMatch(/^Bearer /)
    await route.fulfill({ json: data })
  })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/staff?lang=en')
  await page.getByRole('tab', { name: 'Report', exact: true }).click()
  await page.getByRole('tab', { name: 'Reviews & Reputation' }).click()
  await expect(page.getByRole('heading', { name: 'Hà Đô · Google' })).toBeVisible()
  await expect(page.getByText('Listing unverified', { exact: true })).toBeVisible()
  await page.getByLabel('Venue', { exact: true }).selectOption('ha-do-centrosa')
  await page.getByLabel('Platform', { exact: true }).selectOption('google')
  await expect(page.getByText('Listing unverified', { exact: true })).toHaveCount(0)
  await page.getByLabel('Group by').selectOption('day')
  const point = page.getByRole('slider').first()
  await point.press('ArrowRight')
  await expect(point).toHaveAttribute('aria-valuetext', shift(today, -28))
  await page.getByLabel('From', { exact: true }).fill(shift(today, -20))
  const request = page.waitForRequest(url => url.url().includes('reputation?start=' + shift(today, -20)))
  await page.getByRole('button', { name: 'Apply dates' }).click()
  await request
  await page.getByLabel('Compare with').selectOption('year')
  for (const [name, extension] of [['CSV', 'csv'], ['Excel', 'xlsx']]) {
    const promise = page.waitForEvent('download')
    await page.getByRole('button', { name, exact: true }).click()
    expect((await promise).suggestedFilename()).toMatch(new RegExp('\.' + extension + '$'))
  }
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 850 })
    await expect(page.getByRole('heading', { name: 'Reviews & Reputation', exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
})
