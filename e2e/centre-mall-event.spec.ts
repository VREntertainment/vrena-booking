import { expect, test } from '@playwright/test'
import { openBookingVenueOptions } from './support/admin'

const venue = 'centre-mall-vo-van-kiet'
const url = '/tickets?venue=' + venue + '&lang=en'
const venueCard = /Centre Mall Võ Văn Kiệt/

test.beforeEach(async ({ page }) => {
  const origin = new URL(test.info().project.use.baseURL!).origin
  await page.context().addCookies([{ name: 'vrena-cookie-consent', value: 'essential', url: origin }])
  await page.route('**/rest/v1/staff_games?**', route => route.fulfill({ json: [
    { slug: 'laser-tag', active: true, name: 'Laser Tag', game_type: 'pvp', duration_minutes: 30, max_players_per_arena: 8 },
    { slug: 'portal-mafia', active: true, name: 'Portal Mafia', game_type: 'pve', duration_minutes: 30, max_players_per_arena: 6 },
  ] }))
  await page.route('**/rest/v1/rpc/centre_mall_availability', async route => {
    const opening = '09:00:00'
    await route.fulfill({ json: [{ start_time: opening, remaining: 8 }] })
  })
})

test('Centre Mall uses the normal venue selector, ticket form and scoped game guide', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2026-12-10T05:00:00Z'))
  await page.goto('/tickets?lang=en')
  const options = await openBookingVenueOptions(page)
  const venueButton = options.getByRole('radio', { name: venueCard })
  const eventCard = options.locator('.booking-event-venue')
  await expect(eventCard).toContainText('1466 Võ Văn Kiệt, Bình Tiên, Ho Chi Minh City')
  await expect(eventCard.locator('.booking-event-ribbon')).toHaveText('Event')
  await expect(eventCard.locator('.booking-venue-map-external')).toHaveCount(1)
  await expect(eventCard.locator('.booking-venue-map')).toHaveAttribute('target', '_blank')
  expect(await eventCard.locator('.booking-event-ribbon > span').evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(220, 14, 49)')
  await venueButton.click()
  await expect(page).toHaveURL(/\/tickets\?[^#]*venue=centre-mall-vo-van-kiet/)
  await expect(page.getByRole('radio', { name: venueCard })).toHaveAttribute('aria-checked', 'true')
  await page.locator('.booking-venue-picker-row .booking-event-venue').screenshot({ path: `/tmp/calendar-event-card-${info.project.name}.png` })
  await expect(page.locator('.ticket-form-panel')).toBeVisible()
  await expect(page.locator('#ticket-available-time')).toHaveValue('09:00')
  await expect(page.locator('#ticket-duration')).toHaveValue('15')
  const players = page.locator('#ticket-player-count')
  await expect(players.locator('option')).toHaveCount(8)
  await expect(page.locator('.ticket-mobile-total strong')).toContainText(/140[.,\s]000/)
  await players.selectOption('8')
  await expect(page.locator('.ticket-form-panel')).toContainText(/1[.,\s]120[.,\s]000/)
  await page.getByRole('button', { name: 'Game guide', exact: true }).first().click()
  const guide = page.getByRole('dialog')
  for (const game of ['Spatial Ops', 'Laser Limbo', 'Party Games', 'Portal Zombie']) {
    await expect(guide.getByText(game, { exact: true }).first()).toBeVisible()
  }
  await expect(guide.getByText('Laser Tag', { exact: true })).toHaveCount(0)
  const location = guide.getByRole('combobox', { name: 'Location' })
  await expect(location).toHaveValue(venue)
  await location.selectOption('ha-do-centrosa')
  await expect(guide.getByRole('article', { name: 'Laser Tag' })).toBeVisible()
  await location.selectOption('cafe-des-stagiaires')
  await expect(guide.getByRole('article', { name: 'Portal Mafia' })).toBeVisible()
  await expect(guide.getByRole('article', { name: 'Laser Tag' })).toHaveCount(0)
  await location.selectOption(venue)
  await expect(guide.getByRole('article')).toHaveCount(4)
  await guide.getByRole('button', { name: 'Close game guide' }).click()

  const paymentNote = 'Pay at the VRena booth by cash or QR code only.'
  await expect(page.locator('.ticket-mobile-total')).toContainText(paymentNote)
  await page.getByText('Booking details & help', { exact: true }).click()
  await expect(page.locator('.ticket-help-content')).toContainText(paymentNote)
  await (await openBookingVenueOptions(page)).getByRole('radio', { name: /Hà Đô Centrosa/ }).click()
  await expect(page.locator('.ticket-mobile-total')).toContainText('Pay at the venue')
  await (await openBookingVenueOptions(page)).getByRole('radio', { name: /Thao Dien|Thảo Điền/ }).click()
  await expect(page.locator('.ticket-mobile-total')).toContainText('Pay at the venue')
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

test('Centre Mall staff calendar checks seat counts and submits the selected walk-in only', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T13:36:00Z'))
  await page.route('**/rest/v1/rpc/staff_access_locations', route => route.fulfill({ json: [{ venue_key: venue, name: 'Centre Mall' }] }))
  await page.route('**/rest/v1/rpc/centre_mall_availability', route => route.fulfill({
    json: [{ start_time: '10:30:00', remaining: 3 }, { start_time: '10:45:00', remaining: 0 }],
  }))
  let sent: Record<string, unknown> | undefined
  await page.route('**/rest/v1/rpc/reserve_centre_mall_ticket', route => {
    sent = route.request().postDataJSON()
    return route.fulfill({ json: { ticket_reference: 'CM-CALENDAR', ticket_status: 'confirmed' } })
  })
  await page.goto('/events/' + venue + '?staff=1&lang=en')
  await expect(page.getByRole('heading', { name: 'Staff calendar' })).toBeVisible()
  const slot = page.getByRole('button', { name: /10:30/ })
  await expect(slot).toContainText('3 / 8')
  await expect(page.getByRole('button', { name: /10:45/ })).toBeDisabled()
  await slot.click()
  await page.getByRole('combobox', { name: 'Players', exact: true }).selectOption({ label: '4' })
  await expect(page.getByRole('button', { name: 'Reserve your slot' })).toBeDisabled()
  await page.getByRole('combobox', { name: 'Players', exact: true }).selectOption({ label: '1' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.getByRole('button', { name: 'Reserve your slot' }).click()
  await page.getByLabel('Full name').fill('Calendar test')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByText('CM-CALENDAR')).toBeVisible()
  expect(sent).toMatchObject({ p_walk_in: true, p_players: 1, p_date: '2027-01-01', p_start_time: '10:30:00' })
})

test('Centre Mall guest contact needs a phone but permits blank email', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T13:36:00Z'))
  await page.goto(url)
  await expect(page.locator('#ticket-available-time')).toHaveValue('09:00')
  await page.getByRole('button', { name: /Reserve your slot/i }).first().click()
  await expect(page.locator('#guest-booking-email')).toBeVisible()
  await expect(page.locator('#guest-booking-email')).toHaveJSProperty('required', false)
  await expect(page.locator('#guest-booking-phone')).toHaveJSProperty('required', true)
})
