import { expect, test } from '@playwright/test'

const eventPath = '/events/centre-mall-vo-van-kiet'
const reserveLabels = {
  en: 'Reserve your slot', vi: 'Giữ chỗ', fr: 'Réserver votre créneau', de: 'Termin reservieren',
  it: 'Prenota il tuo orario', ko: '시간 예약', ja: '時間枠を予約', zh: '预订时段',
}

test('Centre Mall booking keeps the action on screen in every language', async ({ page }) => {
  await page.route('**/rest/v1/rpc/centre_mall_availability', async route => {
    const payload = route.request().postDataJSON()
    const opening = payload.p_date === '2027-01-01' ? '09:30:00' : '09:00:00'
    await route.fulfill({ json: [{ start_time: opening, remaining: 8 }] })
  })
  for (const [language, label] of Object.entries(reserveLabels)) {
    await page.goto(eventPath + '?lang=' + language)
    const reserve = page.getByRole('button', { name: label, exact: true })
    await expect(reserve).toBeInViewport()
    await expect(reserve).toBeEnabled()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  }
})

test('Centre Mall shows per-day opening, eight players, and confirms a pay-at-booth reservation', async ({ page }) => {
  await page.route('**/rest/v1/rpc/centre_mall_availability', async route => {
    const payload = route.request().postDataJSON()
    const opening = payload.p_date === '2027-01-01' ? '09:30:00' : '09:00:00'
    await route.fulfill({ json: [{ start_time: opening, remaining: 8 }] })
  })
  await page.route('**/rest/v1/rpc/reserve_centre_mall_ticket', async route => {
    expect(route.request().postDataJSON()).toMatchObject({ p_date: '2027-01-03', p_start_time: '09:00:00', p_players: 8, p_walk_in: false })
    await route.fulfill({ json: { ticket_reference: 'CM-TEST', ticket_status: 'confirmed', ticket_total_price: 1_360_000 } })
  })
  await page.goto(eventPath + '?lang=en')
  await expect(page.getByLabel('Start time', { exact: true })).toHaveValue('09:30:00')
  await page.getByLabel('Date', { exact: true }).selectOption('2027-01-03')
  await expect(page.getByLabel('Start time', { exact: true })).toHaveValue('09:00:00')
  await page.getByLabel('Players', { exact: true }).selectOption('8')
  await expect(page.getByText('Pay at the VRena booth', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Reserve your slot' }).click()
  await page.getByLabel('Full name').fill('Event test')
  await page.getByLabel('Email').fill('event-test@example.com')
  await page.getByLabel('Phone number').fill('+12025550123')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible()
  await expect(page.getByText('CM-TEST')).toBeVisible()
})
