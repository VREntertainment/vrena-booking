import { expect, test, type Page } from '@playwright/test'
import { chooseCafeVenue, futureDate } from './support/admin'

async function expectContainedLayout(page: Page) {
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  )

  expect(hasHorizontalOverflow).toBe(false)
  await expect(page.locator('[data-nextjs-dialog], #webpack-dev-server-client-overlay')).toHaveCount(0)
}

async function keepConsentOutOfTheBookingFlow(page: Page) {
  await page.route('**/rest/v1/rpc/booking_arena_occupancy', route => route.fulfill({ json: [] }))
  await page.context().addCookies([{
    name: 'vrena-cookie-consent',
    value: 'essential',
    url: process.env.E2E_BASE_URL || 'http://127.0.0.1:3000',
  }])
}

test.describe('booking venue selection', () => {
  for (const route of [
    { path: '/sessions', activeSurface: '.tickets-section' },
    { path: '/create-session', activeSurface: '.tickets-section' },
  ] as const) {
    test(`${route.path} opens Cafe ticket booking without the obsolete opening notice`, async ({ page }) => {
      await keepConsentOutOfTheBookingFlow(page)
      await page.goto(route.path)
      await expect(page).toHaveURL(/\/tickets/)

      const venueSelector = page.locator('.booking-venue-selector')

      await expect(page.locator(route.activeSurface)).toBeVisible()
      await chooseCafeVenue(page)

      await expect(venueSelector).toContainText('Vrena Thao Dien')
      await expect(page.locator(route.activeSurface)).toBeVisible()
      await expect(page.locator('.booking-venue-coming-soon')).toHaveCount(0)
      await expect(page.locator('.ticket-form-panel')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Reserve your slot', exact: true })).toBeVisible()
      await expect(page).toHaveURL(/\/tickets/)
      await expect(page.getByRole('button', { name: 'Book at Hà Đô Centrosa' })).toHaveCount(0)
      await expectContainedLayout(page)
    })
  }

  test('Cafe tickets stay bookable without the removed soft-opening notices', async ({ page }) => {
    await keepConsentOutOfTheBookingFlow(page)
    await page.goto('/tickets')

    const venueSelector = page.locator('.booking-venue-selector')

    await chooseCafeVenue(page)

    await expect(venueSelector).toContainText('Vrena Thao Dien')
    await expect(page.locator('.ticket-form-panel')).toBeVisible()
    await expect(page.locator('.cafe-booking-notice')).toHaveCount(0)
    await expect(page.locator('.ticket-confirmation-requirement')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Reserve your slot' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Book at Hà Đô Centrosa' })).toHaveCount(0)
    await page.locator('.ticket-control-date input[type="date"]').fill(futureDate())
    await expect(page.locator('#ticket-available-time option')).toHaveCount(44)
    for (const eventIndex of [0, 1]) {
      await page.locator('.ticket-service-card').nth(eventIndex).click()
      await expect(page.locator('#ticket-player-count option').last()).toHaveAttribute('value', '16')
      await expect(page.locator('#ticket-player-count option[value="17"]')).toHaveCount(0)
      await expect(page.locator('#ticket-arena-count')).toHaveValue('1')
      await expect(page.locator('#ticket-arena-count')).toBeDisabled()
    }
    await expectContainedLayout(page)
  })
})


test('Thao Dien calendar offers continuous booking starts across all seven days', async ({ page }) => {
  await keepConsentOutOfTheBookingFlow(page)
  // This opening-hours assertion needs an empty week, regardless of fixtures
  // left by other suites. Calendar data loading has its own real-service tests.
  await page.route('**/rest/v1/rpc/booking_calendar_list_page', route =>
    route.fulfill({ json: { sessions: [], blockedTimes: [] } }))
  await page.goto(`/create-session?mode=calendar&date=${futureDate(30)}&venue=cafe-des-stagiaires`)
  const calendar = page.locator('.calendar-panel')
  await expect(calendar).toHaveAttribute('aria-busy', 'false')
  await expect(calendar.locator('.calendar-opening-hours, .calendar-shop-badge')).toHaveCount(0)
  const days = calendar.locator('.calendar-day-column')
  await expect(days).toHaveCount(7)
  for (let day = 0; day < 7; day++) {
    const slots = days.nth(day).locator('.calendar-slot')
    await expect(slots).toHaveCount(45)
    await expect(slots.nth(0)).toBeEnabled()
    await expect(slots.nth(1)).toBeEnabled()
    await expect(slots.nth(40)).toBeEnabled()
    await expect(slots.nth(42)).toBeEnabled()
    await expect(slots.nth(43)).toBeDisabled()
  }
  await days.nth(0).locator('.calendar-slot').nth(1).click()
  await expect(page.locator('#ticket-available-time')).toHaveValue('15:40')
  await expectContainedLayout(page)
})

test('booking venue selection: arena choice persists and recommendations follow the group', async ({ page }) => {
  await keepConsentOutOfTheBookingFlow(page)
  await page.goto('/tickets')
  await page.locator('.ticket-control-date input[type="date"]').fill(futureDate(40))
  const arenas = page.locator('#ticket-arena-count')
  const players = page.locator('#ticket-player-count')
  await players.selectOption('2')
  await arenas.selectOption('2')
  await expect(arenas).toHaveValue('2')
  await expect(page.locator('#ticket-arena-recommendation')).toContainText('1 arena is enough')
  await players.selectOption('8')
  await expect(arenas).toHaveValue('2')
  await expect(page.locator('#ticket-arena-recommendation')).toContainText('together across 2 arenas')
  await arenas.selectOption('1')
  await players.selectOption('9')
  await expect(arenas).toHaveValue('1')
  await expect(page.locator('#ticket-arena-recommendation')).toContainText('Choose 2 to reduce waiting')
  await expect(page.locator('#ticket-duration')).toHaveValue('60')
  await expect(page.locator('.ticket-checkout-action .ticket-mobile-total')).toContainText('Pay at the venue')
  await expect(page.locator('.ticket-checkout-action .ticket-mobile-total > strong')).toContainText(/[đ₫]/i)
  await page.setViewportSize({ width: 375, height: 667 })
  await expectContainedLayout(page)
  await page.locator('#ticket-arena-count').scrollIntoViewIfNeeded()
  await page.screenshot({ path: '/tmp/ticket-arena-choice-mobile.png', animations: 'disabled' })
})

test('venue changes preserve the mounted player workspace and browser history', async ({ page }) => {
  await keepConsentOutOfTheBookingFlow(page)
  await page.goto('/tickets?venue=ha-do-centrosa')
  await page.locator('.ticket-control-date input').fill(futureDate(40))
  await page.locator('#ticket-player-count').selectOption('3')
  const sidebar = await page.locator('.app aside').elementHandle()
  let authRequests = 0
  let documentRequests = 0
  page.on('request', request => {
    if (request.url().includes('/auth/v1/')) authRequests++
    if (request.isNavigationRequest()) documentRequests++
  })

  await chooseCafeVenue(page)
  await expect(page).toHaveURL(/\/tickets\?venue=cafe-des-stagiaires/)
  await expect(page.locator('.ticket-form-panel')).toBeVisible()
  expect(await sidebar!.evaluate(element => element.isConnected)).toBe(true)

  const changeVenue = page.locator('.booking-venue-selector').getByRole('button', { name: /change/i })
  if (await changeVenue.isVisible()) await changeVenue.click()
  await page.getByRole('radio', { name: /Hà Đô/ }).click()
  await expect(page).toHaveURL(/venue=ha-do-centrosa/)
  await page.goBack()
  await expect(page.locator('.booking-venue-option').filter({ hasText: 'Vrena Thao Dien' })).toHaveAttribute('aria-checked', 'true')
  await page.goBack()
  await expect(page).toHaveURL(/\/tickets\?venue=ha-do-centrosa/)
  await expect(page.locator('.ticket-control-date input')).toHaveValue(futureDate(40))
  await expect(page.locator('#ticket-player-count')).toHaveValue('3')
  expect(await sidebar!.evaluate(element => element.isConnected)).toBe(true)
  expect(authRequests).toBe(0)
  expect(documentRequests).toBe(0)
})


test('birthday booking from profile stays on tickets and preserves the selected package on mobile', async ({ page }) => {
  await keepConsentOutOfTheBookingFlow(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/profile')
  await page.getByRole('link', { name: /^Book(?: now)?$/ }).click()
  await page.locator('.ticket-service-card').first().click()
  await expect(page).toHaveURL(/\/tickets\/birthday/)
  await expect(page.locator('#birthday-package')).toBeVisible()
  await expect(page.locator('#birthday-package option[value="mini-mission"]')).toContainText('Mini Birthday · 1hr')
  await page.locator('#birthday-package').selectOption('birthday-squad')
  await page.locator('.ticket-control-date input[type="date"]').fill(futureDate(40))
  await page.locator('#ticket-available-time').selectOption({ index: 1 })
  const time = await page.locator('#ticket-available-time').inputValue()
  await page.locator('.ticket-service-card').first().click()
  await expect(page.locator('#birthday-package')).toHaveValue('birthday-squad')
  await expect(page.locator('#ticket-available-time')).toHaveValue(time)
  await expect(page).toHaveURL(/\/tickets\/birthday/)
})
