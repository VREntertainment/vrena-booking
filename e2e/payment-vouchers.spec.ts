import { createLocalGuestEmailProof, enterGuestEmailCode, stubGuestEmailDelivery } from './support/guestEmailVerification'
import { expect, test, type Locator } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { futureDate, loginAsAdmin, openAdmin } from './support/admin'

async function openVoucherActions(card: Locator) {
  const menu = card.locator('.payment-voucher-more')
  if (!await menu.evaluate(element => (element as HTMLDetailsElement).open)) await menu.getByText('More', { exact: true }).click()
}

test('phone: completed receipt becomes a ready short-code JPEG voucher and redeems in customer checkout', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'Phone and desktop viewports covered in one isolated money fixture.')
  test.setTimeout(120000)
  if (process.env.SUPABASE_URL !== 'http://127.0.0.1:56431') throw new Error('Local services required')
  const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
  const id = randomUUID(), receiptId = randomUUID()
  const guestPhone = `090${Date.now().toString().slice(-7)}`
  const date = futureDate(10)
  const orderNumber = `VOUCHER-E2E-${Date.now()}`
  const cancelledNumber = `CANCELLED-${Date.now()}`
  expect((await admin.from('staff_orders').insert({ id: randomUUID(), order_number: cancelledNumber, customer_name: 'Sample cancelled booking', booking_date: date, booking_time: '11:00', arena_id: 'arena-1', players_count: 1, subtotal: 300000, total: 300000, payment_method: 'unpaid', payment_status: 'unpaid', order_status: 'cancelled' })).error).toBeNull()
  const inserted = await admin.from('staff_orders').insert({ id, order_number: orderNumber, booking_date: date, booking_time: '10:00', arena_id: 'arena-1', players_count: 1, subtotal: 300000, total: 300000, payment_method: 'cash', payment_status: 'paid', order_status: 'completed' })
  expect(inserted.error).toBeNull()
  expect((await admin.from('staff_order_payments').insert({ id: receiptId, order_id: id, amount: 300000, payment_method: 'cash' })).error).toBeNull()
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await loginAsAdmin(page)
  await openAdmin(page)
  await page.setViewportSize({ width: 393, height: 852 })
  await page.getByRole('tab', { name: 'Orders', exact: true }).click()
  await page.getByRole('textbox', { name: 'Start date', exact: true }).fill(date)
  await page.getByRole('textbox', { name: 'End date', exact: true }).fill(date)
  await page.getByRole('button', { name: 'Show orders', exact: true }).click()
  const row = page.getByRole('row').filter({ has: page.getByText(orderNumber, { exact: true }) }).first()
  const cancelledRow = page.getByRole('row').filter({ has: page.getByText(cancelledNumber, { exact: true }) }).first()
  await expect(cancelledRow).toContainText('Cancelled')
  await expect(cancelledRow).toContainText('11:00')
  await expect(cancelledRow.getByRole('button', { name: 'Record payment', exact: true })).toHaveCount(0)
  expect((await cancelledRow.boundingBox())!.height).toBeLessThan(240)
  await cancelledRow.scrollIntoViewIfNeeded()
  await page.screenshot({ path: '/tmp/staff-cancelled-compact-mobile.png' })
  const startBox = await page.getByRole('textbox', { name: 'Start date', exact: true }).boundingBox()
  const endBox = await page.getByRole('textbox', { name: 'End date', exact: true }).boundingBox()
  expect(Math.abs(startBox!.y - endBox!.y)).toBeLessThan(2)
  await expect(page.getByText('Use Edit booking / Move shop to change', { exact: false })).toHaveCount(0)

  await row.locator('summary[aria-label="More actions"]').click()
  await row.getByRole('button', { name: /^Vouchers/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Payment vouchers', exact: true })
  await expect(dialog).toContainText('Available to convert: 300,000')
  await dialog.getByRole('textbox', { name: 'Conversion amount (VND)' }).fill('200000')
  await expect(dialog.getByRole('textbox', { name: 'Conversion amount (VND)' })).toHaveValue('200,000')
  await dialog.getByLabel('Voucher validity').selectOption('90')
  await expect(dialog.getByRole('checkbox', { name: 'VRena Hà Đô Centrosa', exact: true })).toBeChecked()
  await dialog.getByRole('checkbox', { name: 'VRena Thảo Điền', exact: true }).check()
  await dialog.getByRole('textbox', { name: 'Conversion reason' }).fill('Customer changes plans')
  let loseResponse = true
  await page.route('**/rpc/staff_convert_payment_to_voucher', async route => {
    const response = await route.fetch()
    if (loseResponse) { loseResponse = false; await route.abort('failed') } else await route.fulfill({ response })
  })
  await dialog.getByRole('button', { name: 'Confirm conversion to voucher' }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await dialog.getByRole('button', { name: 'Confirm conversion to voucher' }).click()
  await expect(dialog.locator('.payment-voucher-card')).toHaveCount(1)
  await expect(dialog.getByRole('textbox', { name: 'Conversion amount (VND)', exact: true })).not.toBeVisible()
  await expect(dialog.locator('.payment-voucher-card')).toContainText('VRena Hà Đô Centrosa')
  await expect(dialog.locator('.payment-voucher-card')).toContainText('VRena Thảo Điền')
  await expect(row.getByRole('button', { name: /^Vouchers/ })).toContainText('1 · 200,000')
  const code = await dialog.locator('.payment-voucher-card code').innerText()
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/)
  expect((await admin.from('staff_orders').select('total').eq('id', id).single()).data?.total).toBe(100000)
  expect((await admin.from('staff_order_payments').select('amount').eq('id', receiptId).single()).data?.amount).toBe(300000)
  await dialog.getByRole('button', { name: 'Share image', exact: true }).click()
  const shareDialog = page.getByRole('dialog', { name: 'Choose share language', exact: true })
  const downloaded = page.waitForEvent('download')
  await shareDialog.getByRole('button', { name: 'English (EN)', exact: true }).click()
  const file = await downloaded
  expect(file.suggestedFilename()).toBe(`${code}-en.jpg`)
  const bytes = await readFile((await file.path())!)
  expect(bytes.subarray(0, 3).toString('hex')).toBe('ffd8ff')
  await file.saveAs('/tmp/vrena-voucher-example.jpg')
  expect(await page.evaluate(() => document.fonts.check('700 76px Inter'))).toBe(true)
  await expect(shareDialog).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Share image', exact: true }).click()
  const vietnameseDownload = page.waitForEvent('download')
  await shareDialog.getByRole('button', { name: 'Tiếng Việt (VI)', exact: true }).click()
  const vietnameseFile = await vietnameseDownload
  expect(vietnameseFile.suggestedFilename()).toBe(`${code}-vi.jpg`)
  await vietnameseFile.saveAs('/tmp/vrena-voucher-example-vi.jpg')
  await expect(shareDialog).toHaveCount(0)
  const voucherCard = dialog.locator('.payment-voucher-card').filter({ has: page.locator('code', { hasText: code }) })
  await openVoucherActions(voucherCard)
  await voucherCard.getByRole('button', { name: 'Modify', exact: true }).click()
  const modifyDialog = page.getByRole('dialog', { name: 'Modify voucher', exact: true })
  await modifyDialog.getByRole('checkbox', { name: 'VRena Thảo Điền', exact: true }).uncheck()
  await modifyDialog.getByLabel('Valid until (Vietnam time)', { exact: true }).fill(futureDate(60))
  await modifyDialog.getByRole('textbox', { name: 'Reason for change', exact: true }).fill('Correct venue and expiry')
  await modifyDialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(modifyDialog).not.toBeVisible()
  await expect(voucherCard.locator('.payment-voucher-venues')).not.toContainText('VRena Thảo Điền')
  await voucherCard.getByRole('button', { name: 'Share image', exact: true }).click()
  await expect(shareDialog.getByRole('img')).toHaveCount(0)
  await shareDialog.getByRole('button', { name: 'Close', exact: true }).click()
  await openVoucherActions(voucherCard)
  await voucherCard.getByRole('button', { name: 'Modify', exact: true }).click()
  await modifyDialog.getByRole('checkbox', { name: 'VRena Thảo Điền', exact: true }).check()
  await modifyDialog.getByRole('textbox', { name: 'Reason for change', exact: true }).fill('Restore both valid venues')
  await modifyDialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(modifyDialog).not.toBeVisible()
  await dialog.getByText('Convert another payment', { exact: true }).click()
  await dialog.getByRole('textbox', { name: 'Conversion amount (VND)', exact: true }).fill('50000')
  await dialog.getByRole('textbox', { name: 'Conversion reason', exact: true }).fill('Extra voucher created by mistake')
  await dialog.getByRole('button', { name: 'Confirm conversion to voucher', exact: true }).click()
  await expect(dialog.locator('.payment-voucher-card')).toHaveCount(2)
  const extraCard = dialog.locator('.payment-voucher-card').filter({ has: page.getByText('Value voucher · 50,000 đ', { exact: true }) })
  const extraCode = await extraCard.locator('code').innerText()
  expect((await admin.from('staff_orders').select('total').eq('id', id).single()).data?.total).toBe(50000)
  await openVoucherActions(extraCard)
  await extraCard.getByRole('button', { name: 'Delete', exact: true }).click()
  const deleteDialog = page.getByRole('dialog', { name: 'Delete voucher', exact: true })
  await expect(deleteDialog).toContainText('No refund or money restored')
  await deleteDialog.getByRole('textbox', { name: 'Type voucher code to confirm', exact: true }).fill(extraCode)
  await deleteDialog.getByRole('textbox', { name: 'Reason for change', exact: true }).fill('Mistaken duplicate; keep money unchanged')
  let loseDeleteResponse = true
  await page.route('**/rpc/staff_manage_payment_voucher', async route => {
    const response = await route.fetch()
    if (loseDeleteResponse) { loseDeleteResponse = false; await route.abort('failed') } else await route.fulfill({ response })
  })
  await deleteDialog.getByRole('button', { name: 'Permanently delete voucher', exact: true }).click()
  await expect(deleteDialog.getByRole('alert')).toBeVisible()
  await deleteDialog.getByRole('button', { name: 'Permanently delete voucher', exact: true }).click()
  await expect(dialog.locator('.payment-voucher-card')).toHaveCount(1)
  expect((await admin.from('payment_vouchers').select('id').eq('code', extraCode)).data).toHaveLength(0)
  expect((await admin.from('staff_orders').select('total').eq('id', id).single()).data?.total).toBe(50000)
  expect((await admin.from('staff_order_payments').select('amount').eq('id', receiptId).single()).data?.amount).toBe(300000)
  await expect(dialog).toContainText('Available to convert: 50,000')

  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  for (const width of [320, 360, 375, 390, 430, 768]) {
    await page.setViewportSize({ width, height: 812 })
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  }
  await page.setViewportSize({ width: 393, height: 852 })
  await page.screenshot({ path: '/tmp/vrena-voucher-phone.png' })
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.screenshot({ path: '/tmp/vrena-voucher-desktop.png' })
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.setViewportSize({ width: 393, height: 852 })
  await row.scrollIntoViewIfNeeded()
  await page.screenshot({ path: '/tmp/staff-order-with-voucher-mobile.png' })
  // Guest checkout uses the exact short code from the JPEG. Its database RPC
  // commits reservation and debit together; no staff registration step occurs.
  await page.context().clearCookies()
  await page.evaluate(() => localStorage.clear())
  // The local Next runner canonicalizes loopback API origins to localhost.
  // Use that exact browser origin for the real OTP and voucher checkout POSTs.
  const guestOrigin = 'http://localhost:3000'
  await page.context().addCookies([{ name: 'vrena-cookie-consent', value: 'essential', url: guestOrigin }])
  await page.goto(new URL('/tickets', guestOrigin).href)
  await page.getByRole('button', { name: 'SIM Racing', exact: true }).click()
  const simulator = page.locator('.sim-racing-booking')
  await simulator.locator('input[type=date]').fill(futureDate(24))
  await expect(simulator.locator('select')).toBeEnabled()
  await simulator.locator('input[type=tel]').fill(guestPhone)
  const voucherGuestEmail = `guest-${randomUUID()}@example.org`
  await simulator.locator('input[type=email]').fill(voucherGuestEmail)
  await stubGuestEmailDelivery(page, { realVerification: true })
  await simulator.getByText('Payment voucher (8 characters)', { exact: true }).click()
  await simulator.getByRole('textbox', { name: '8-character voucher code' }).fill(code)
  await expect(simulator).toContainText('Voucher will pay: 150,000')
  await expect(simulator).toContainText('Remaining to pay at venue: 0')
  await page.setViewportSize({ width: 393, height: 852 })
  await page.screenshot({ path: '/tmp/vrena-voucher-checkout-phone.png' })
  await simulator.getByRole('button', { name: 'Book SIM Racing', exact: true }).click()
  await page.getByRole('dialog', { name: 'Confirm reservation', exact: true }).getByRole('button', { name: 'Confirm reservation', exact: true }).click()
  await enterGuestEmailCode(page)
  await expect(simulator).toContainText('SIM Racing booking confirmed')
  await expect(simulator).toContainText('Voucher applied: 150,000')
  const balance = await admin.from('payment_vouchers').select('balance').eq('code', code).single()
  expect(balance.data?.balance).toBe(50000)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  expect(errors).toEqual([])
  const guest = createClient(process.env.SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
  const raceDays = [25, 26]
  const raceTimes = await Promise.all(raceDays.map(async day => {
    const available = await guest.rpc('sim_racing_available_times', { p_date: futureDate(day) })
    expect(available.error).toBeNull()
    return available.data[0].start_time
  }))
  const raceGuests = await Promise.all(raceDays.map(async () => {
    const email = `guest-${randomUUID()}@example.org`
    const proof = await createLocalGuestEmailProof(email)
    const client = createClient(process.env.SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false }, global: { headers: { 'x-vrena-guest-email-proof': proof } },
    })
    return { client, email }
  }))
  const contenders = await Promise.all(raceDays.map(async (day, index) => {
    const client = raceGuests[index].client
    const voucher = { p_name: 'create_sim_racing_booking', p_code: code, p_request_id: randomUUID() }
    const admission = await client.rpc('admit_payment_voucher_booking', voucher)
    expect(admission.error).toBeNull()
    expect(admission.data).toBe(true)
    return client.rpc('book_ticket_with_payment_voucher', {
      ...voucher,
      p_args: { p_date: futureDate(day), p_start_time: raceTimes[index], p_guest_email: raceGuests[index].email, p_guest_phone: guestPhone, p_guest_name: 'Concurrent voucher check' },
    })
  }))
  expect(contenders.filter(result => !result.error), JSON.stringify(contenders.map(result => result.error))).toHaveLength(1)
  expect(contenders.filter(result => result.error)).toHaveLength(1)
  expect((await admin.from('payment_vouchers').select('balance').eq('code', code).single()).data?.balance).toBe(0)

})
