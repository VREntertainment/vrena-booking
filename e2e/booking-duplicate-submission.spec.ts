import { enterGuestEmailCode, stubGuestEmailDelivery } from './support/guestEmailVerification'
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { chooseCafeVenue } from './support/admin'

for (const venue of ['ha-do-centrosa', 'cafe-des-stagiaires'] as const) {
  test(`${venue}: repeated guest clicks send one booking and recover after a failed check`, async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', error => pageErrors.push(error.message))
    let rateChecks = 0
    let bookingRequests = 0
    let failNextCheck = true
    const appUrl = process.env.E2E_BASE_URL || (process.env.E2E_LOCAL_HOST === 'localhost' ? 'http://localhost:3000' : 'http://127.0.0.1:3000')
    await page.context().addCookies([{ name: 'vrena-cookie-consent', value: 'all', url: appUrl }])
    await page.route('**/*.google-analytics.com/**', route => route.abort())
    await page.route('https://www.googletagmanager.com/**', route => route.fulfill({ contentType: 'application/javascript', body: '' }))
    await page.route('https://bzrcdn.openai.com/**', route => route.fulfill({ contentType: 'application/javascript', body: '' }))
    await page.route('https://bzr.openai.com/**', route => route.abort())
    const conversions = () => page.evaluate(() => window.oaiq?.q?.filter(call => call[1] === 'appointment_scheduled') || [])
    await stubGuestEmailDelivery(page)
    // Intercept all booking writes: this regression never creates a real reservation.
    await page.route('**/api/bookings/tickets', async (route) => {
      if (venue === 'cafe-des-stagiaires') {
        expect(route.request().postDataJSON().args.p_special_note).toBe('Voucher requested (pending staff confirmation): SUMMER25')
      }
      bookingRequests += 1
      await route.fulfill({ json: { data: { session_id: '00000000-0000-4000-8000-000000000993', ticket_reference: 'QA-SINGLE-BOOKING', ticket_total_price: 440000, ticket_status: 'confirmed' }, error: null } })
    })
    await page.route('**/rest/v1/rpc/consume_booking_attempt_rate_limit', async (route) => {
      rateChecks += 1
      await new Promise((resolve) => setTimeout(resolve, 600))
      if (failNextCheck) {
        failNextCheck = false
        await route.fulfill({ status: 429, json: { message: 'QA temporary booking check failure' } })
      } else {
        await route.fulfill({ json: { allowed: true } })
      }
    })
    await page.route('**/rest/v1/rpc/booking_arena_occupancy', route => route.fulfill({ json: [] }))
    await page.goto('/tickets')
    const privacy = page.getByRole('dialog', { name: 'Help us improve VRena' })
    await expect(privacy).toContainText('hashed email, phone number and account ID with OpenAI')
    await privacy.getByRole('button', { name: 'Allow all' }).click()
    await expect(privacy).not.toBeVisible()
    if (venue === 'cafe-des-stagiaires') {
      await chooseCafeVenue(page)
      await page.locator('.ticket-voucher-details summary').filter({ hasText: /^Voucher \/ discount code$/ }).click()
      await page.getByPlaceholder('Enter code', { exact: true }).fill('summer25')
      await expect(page.getByPlaceholder('Enter code', { exact: true })).toHaveValue('SUMMER25')
      await expect(page.locator('.ticket-group-pricing-note')).toHaveCount(0)
      await expect(page.getByText('Voucher codes and loyalty redemption are confirmed by our team before payment.', { exact: true })).toBeVisible()
    }
    await page.locator('.ticket-control-date input[type="date"]').fill(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10))
    await page.locator('#ticket-available-time').selectOption(venue === 'cafe-des-stagiaires' ? '17:10' : '12:00')
    await page.getByRole('button', { name: 'Reserve your slot', exact: true }).click()
    await page.getByRole('button', { name: 'Confirm reservation', exact: true }).click()
    await expect(page.getByRole('dialog').getByText('Phone number is required.', { exact: true })).toBeVisible()
    expect(bookingRequests).toBe(0)
    await page.locator('#guest-booking-phone').fill('123')
    await page.getByRole('button', { name: 'Confirm reservation', exact: true }).click()
    await expect(page.getByRole('dialog').getByText('Enter a valid phone number.', { exact: true })).toBeVisible()
    expect(bookingRequests).toBe(0)
    await page.locator('#guest-booking-phone').fill('0900000993')
    await page.locator('#guest-booking-email').fill('guest@example.org')
    const confirm = page.getByRole('button', { name: 'Confirm reservation', exact: true })
    await confirm.dblclick()
    await expect(page.getByRole('dialog').getByText('QA temporary booking check failure', { exact: true })).toBeVisible()
    expect(rateChecks).toBe(1)
    expect(bookingRequests).toBe(0)
    expect(await conversions()).toHaveLength(0)
    await expect(confirm).toBeEnabled()
    await confirm.dblclick()
    expect(bookingRequests).toBe(0)
    await enterGuestEmailCode(page)
    const calendar = page.getByRole('dialog', { name: 'Your booking is confirmed' })
    await expect(calendar).toBeVisible()
    const bounds = await calendar.boundingBox()
    expect(Math.abs(bounds!.x + bounds!.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(2)
    await expect(calendar.getByAltText('VRena')).toBeVisible()
    await expect(calendar).toContainText('Congratulations!')
    const maps = venue === 'ha-do-centrosa' ? 'https://maps.app.goo.gl/u9WMHu8u825yhyru7' : 'https://maps.app.goo.gl/C8w2hgXa1auGpqZW9'
    const street = venue === 'ha-do-centrosa' ? '200 Đường 3 Tháng 2' : '8–10 Đường số 54'
    await expect(calendar).toContainText(street)
    await expect(calendar.getByRole('link', { name: /Google Maps/ })).toHaveAttribute('href', maps)
    await calendar.screenshot({ path: `/tmp/vrena-e2e-results/calendar-${venue}-${test.info().project.name}.png` })
    const downloaded = page.waitForEvent('download')
    await calendar.getByRole('button', { name: 'Add to calendar', exact: true }).click()
    const file = await downloaded
    expect(file.suggestedFilename()).toBe('vrena-booking.ics')
    const event = (await readFile((await file.path())!, 'utf8')).replace(/\r\n /g, '')
    expect(event).toContain(street)
    expect(event).toContain(maps)
    expect(event).toContain('TRIGGER:-PT1H')
    expect(event).toContain(venue === 'ha-do-centrosa' ? '0981152315' : '0981157039')
    expect(event).toContain('URL:https://booking.vre-vietnam.com/')
    await calendar.getByRole('button', { name: 'Not now' }).click()
    await expect(calendar).not.toBeVisible()
    await expect(page.locator('.ticket-confirmation > .booking-directions a')).toHaveAttribute('href', maps)
    await expect(page.getByText('QA-SINGLE-BOOKING', { exact: true })).toBeVisible()
    if (venue === 'cafe-des-stagiaires') await expect(page.locator('.ticket-confirmation')).toContainText('SUMMER25')
    await expect(page.locator('.ticket-confirmation')).toContainText('Booking confirmed')
    await expect(page.locator('.ticket-confirmation')).not.toContainText('Pending')
    expect(rateChecks).toBe(2)
    expect(bookingRequests).toBe(1)
    await expect.poll(async () => (await conversions()).length).toBe(1)
    const events = await conversions()
    expect(events).toHaveLength(1)
    expect(events[0][3]).toEqual({ event_id: `booking:${venue === 'cafe-des-stagiaires' ? 'thao_dien' : 'ha_do_centrosa'}:00000000-0000-4000-8000-000000000993` })
    await expect(page.locator('.guest-ticket-modal')).toHaveCount(0)
    await expect(page.locator('[data-nextjs-dialog]')).toHaveCount(0)
    expect(pageErrors).toEqual([])
    await expect(page).toHaveURL(/\/tickets/)
    await page.locator('.ticket-confirmation').scrollIntoViewIfNeeded()
    await page.screenshot({ path: `/tmp/booking-dedupe-${venue}-${test.info().project.name}.png` })
  })
}
