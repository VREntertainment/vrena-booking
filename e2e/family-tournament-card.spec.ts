import { expect, test } from '@playwright/test'

const formUrl = 'https://forms.gle/qgwPZPRjrYhg4D3s5'
const tournamentName = /Laser Limbo Family VR Tournament/i
const tournamentHold = '16:00–21:00 · Hosting VR tournament'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-11T10:00:00Z'))
  const origin = new URL(test.info().project.use.baseURL!).origin
  await page.context().addCookies([{ name: 'vrena-cookie-consent', value: 'essential', url: origin }])
  await page.route('**/rest/v1/rpc/booking_arena_occupancy', route => route.fulfill({
    json: [{
      venue_key: 'cafe-des-stagiaires',
      date: '2026-12-27',
      start_time: '16:00',
      duration_minutes: 300,
      arena_number: 1,
    }],
  }))
})

test('registration opens a new tab without changing the selected venue', async ({ page, context }) => {
  await context.route(formUrl, route => route.fulfill({
    contentType: 'text/html',
    body: '<h1>Family tournament registration</h1>',
  }))

  await page.goto('/tickets?venue=cafe-des-stagiaires&lang=en')
  const venue = page.getByRole('radio', { name: /Vrena Thao Dien/i })
  await expect(venue).toHaveAttribute('aria-checked', 'true')
  const more = page.getByRole('button', { name: /Where do you want to play.*\+3/ })
  const picker = page.getByRole('dialog')
  const mobile = (page.viewportSize()?.width ?? 0) <= 720
  if (mobile) {
    await more.click()
    await expect(picker.getByRole('radio')).toHaveCount(3)
    await expect(picker.getByRole('radio', { name: /Vrena Thao Dien/i })).toHaveAttribute('aria-checked', 'true')
  }
  const card = (mobile ? picker : page).getByRole('link', { name: tournamentName })
  await expect(card).toHaveAttribute('rel', 'noopener noreferrer')
  const [popup] = await Promise.all([context.waitForEvent('page'), card.click()])
  await expect(popup).toHaveURL(formUrl)
  await expect(popup.getByRole('heading', { name: 'Family tournament registration' })).toBeVisible()
  await popup.close()
  if (mobile) {
    await picker.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(more).toBeFocused()
  }
  await expect(venue).toHaveAttribute('aria-checked', 'true')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('only the Thảo Điền tournament date shows the disabled hold between available times', async ({ page }) => {
  await page.goto('/tickets?venue=cafe-des-stagiaires&lang=en')
  const date = page.locator('input[type=date]')
  await date.fill('2026-12-27')
  const times = page.locator('#ticket-available-time')
  await expect(times.locator('option').filter({ hasText: tournamentHold })).toBeDisabled()
  await expect(page.locator('#ticket-tournament-hold')).toHaveText(tournamentHold)
  await expect(times.locator('option[value="21:00"]')).toHaveCount(1)
  expect(await times.locator('option').evaluateAll(options => options.slice(1, 4).map(option => option.textContent?.trim())))
    .toEqual(['15:30-16:00', tournamentHold, '21:00-21:30'])
  await date.fill('2026-12-28')
  await expect(page.locator('#ticket-tournament-hold')).toHaveCount(0)

  await page.goto('/tickets?venue=ha-do-centrosa&lang=en')
  await page.locator('input[type=date]').fill('2026-12-27')
  await expect(page.locator('#ticket-tournament-hold')).toHaveCount(0)
})

test('the mobile venue picker updates its count after tournament registration closes', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) > 720, 'Mobile picker only')
  await page.clock.setFixedTime(new Date('2026-12-28T10:00:00Z'))
  await page.goto('/tickets?venue=cafe-des-stagiaires&lang=en')
  await page.getByRole('button', { name: /Where do you want to play.*\+2/ }).click()
  const picker = page.getByRole('dialog')
  await expect(picker.getByRole('link', { name: tournamentName })).toHaveCount(0)
  await picker.getByRole('radio', { name: /Hà Đô Centrosa/i }).click()
  await expect(picker).toBeHidden()
  await expect(page.getByRole('radio', { name: /Hà Đô Centrosa/i })).toHaveAttribute('aria-checked', 'true')
})
