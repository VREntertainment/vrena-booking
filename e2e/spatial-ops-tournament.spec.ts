import { expect, test } from '@playwright/test'
import { openBookingVenueOptions } from './support/admin'

const cardTitle = /Spatial Ops 2v2 Tournament/
const formUrl = 'https://forms.gle/vDLqne1h4j41PCeM8'

test('Spatial Ops registration shows the time and opens in a new tab and the card expires after the event', async ({ page, context }, info) => {
  const origin = new URL(info.project.use.baseURL!).origin
  await context.addCookies([{ name: 'vrena-cookie-consent', value: 'essential', url: origin }])
  await context.route(formUrl, route => route.fulfill({ body: 'Spatial Ops registration' }))
  await page.clock.setFixedTime(new Date('2027-01-10T10:00:00Z'))
  await page.goto('/tickets?venue=cafe-des-stagiaires&lang=en')
  const options = await openBookingVenueOptions(page)
  const card = options.getByRole('link', { name: cardTitle })
  await expect(card).toContainText('Jan 17, 2027')
  await expect(card).toContainText(/4:00 PM–9:00 PM/)
  await expect(card).toHaveAttribute('target', '_blank')
  const [form] = await Promise.all([context.waitForEvent('page'), card.click()])
  await expect(form).toHaveURL(formUrl)
  await form.close()

  await page.clock.setFixedTime(new Date('2027-01-17T14:00:00Z'))
  await page.reload()
  const expiredOptions = await openBookingVenueOptions(page)
  await expect(expiredOptions.getByRole('link', { name: cardTitle })).toHaveCount(0)
})

test('the Spatial Ops arena hold is displayed between the adjacent bookable slots', async ({ page }, info) => {
  const origin = new URL(info.project.use.baseURL!).origin
  await page.context().addCookies([{ name: 'vrena-cookie-consent', value: 'essential', url: origin }])
  await page.clock.setFixedTime(new Date('2027-01-10T10:00:00Z'))
  await page.route('**/rest/v1/rpc/booking_arena_occupancy', route => route.fulfill({
    json: [{ venue_key: 'cafe-des-stagiaires', date: '2027-01-17', start_time: '16:00', duration_minutes: 300, arena_number: 1 }],
  }))
  await page.goto('/tickets?venue=cafe-des-stagiaires&lang=en')
  await page.locator('.ticket-control-date input[type=date]').fill('2027-01-17')
  const time = page.locator('#ticket-available-time')
  await expect(time.locator('option[value="15:30"]')).toHaveCount(1)
  await expect(time.locator('option[value="16:00"]')).toHaveCount(0)
  await expect(time.locator('option[value="21:00"]')).toHaveCount(1)
  await expect(time.locator('option').filter({ hasText: '16:00–21:00 · Hosting VR tournament' })).toBeDisabled()
})
