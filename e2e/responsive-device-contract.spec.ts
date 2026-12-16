import { expect, test, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { futureDate, loginAsAdmin } from './support/admin'

async function fitsPage(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}
test('public booking inputs remain readable and within the viewport', async ({ page }, info) => {
  const localOrigin = 'http://localhost:3000'
  if (process.env.E2E_PRODUCTION_BUILD === '1' && !process.env.E2E_BASE_URL &&
    process.env.E2E_LOCAL_HOST === 'localhost' && process.env.SUPABASE_URL === 'http://127.0.0.1:56431') {
    // This optimized build runs on a disposable HTTP-only server. WebKit
    // upgrades same-origin CSS/JS to HTTPS when the HTML carries this directive.
    // Verify the real response has it, then adapt only the local test response
    // so we can exercise the form without changing the app's production CSP.
    await page.route(url => url.origin === localOrigin && url.pathname === '/tickets', async route => {
      const response = await route.fetch({ maxRedirects: 0 })
      const headers = response.headers()
      const directives = (headers['content-security-policy'] ?? '').split(';').map(value => value.trim())
      expect(directives).toContain('upgrade-insecure-requests')
      headers['content-security-policy'] = directives.filter(value => value !== 'upgrade-insecure-requests').join('; ')
      await route.fulfill({ response, headers })
    })
  }
  await page.goto('/tickets?venue=ha-do-centrosa&lang=en')
  await expect(page.locator('.ticket-control select').first()).toBeVisible()
  await fitsPage(page)
  if (page.viewportSize()!.width <= 760) {
    const sizes = await page.locator('.ticket-control input, .ticket-control select, .ticket-special-note-field textarea').evaluateAll(els => els.filter(el => el.getBoundingClientRect().width > 0).map(el => parseFloat(getComputedStyle(el).fontSize)))
    for (const size of sizes) expect(size).toBeGreaterThanOrEqual(16)
  }
  await page.screenshot({ path: `/tmp/vrena-e2e-results/public-booking-${info.project.name}.png` })
  // The unused SIM form is deferred, but must still open normally when selected.
  await page.goto('/tickets?venue=ha-do-centrosa&lang=en#sim-racing')
  await expect(page.getByRole('heading', { name: 'SIM Racing', exact: true })).toBeVisible()
  await expect(page.locator('.sim-racing-booking input[type="tel"]')).toBeVisible()
  await fitsPage(page)
})
for (const venue of ['ha-do-centrosa', 'cafe-des-stagiaires']) {
  test(`responsive calendar, details and staff form: ${venue}`, async ({ page }, info) => {
    if (process.env.SUPABASE_URL !== 'http://127.0.0.1:56431') throw new Error('Responsive fixtures require isolated services.')
    const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
    const owner = await admin.from('profiles').select('id,full_name').eq('email', process.env.E2E_ADMIN_EMAIL!).single()
    if (owner.error) throw owner.error
    const id = crypto.randomUUID()
    const date = futureDate(247)
    const name = `Responsive calendar ${venue}`
    const fixture = {
      id, owner_id: owner.data.id, name, date, start_time: '16:30', duration_minutes: 30,
      max_players: 4, arena_count: 1, game_options: [], game_votes: {}, visibility: 'private',
      status: 'open', booking_type: 'ticket', ticket_type: 'individual', ticket_player_count: 4,
      ticket_status: 'confirmed', venue_key: venue,
    }
    const inserted = await admin.from('sessions').insert(fixture)
    if (inserted.error) throw inserted.error
    const employee = await admin.from('staff_employee_profiles').select('legal_name').eq('profile_id', owner.data.id).maybeSingle()
    if (employee.error) throw employee.error
    const creatorText = venue === 'ha-do-centrosa' ? employee.data?.legal_name || owner.data.full_name : 'Not recorded'
    const cleanupIds = [id]
    let paymentOrderId: string | undefined
    if (venue === 'ha-do-centrosa') {
      const parallelId = crypto.randomUUID()
      const parallel = await admin.from('sessions').insert({ ...fixture, id: parallelId, name: 'Parallel readability reservation' })
      if (parallel.error) throw parallel.error
      cleanupIds.push(parallelId)
    }
    try {
      if (venue === 'ha-do-centrosa') {
        const audit = await admin.from('audit_logs').insert({ actor_user_id: owner.data.id, operator_session_id: crypto.randomUUID(), action: 'kiosk_insert', entity_type: 'sessions', entity_id: id, new_value: { booking_operator_profile_id: owner.data.id } })
        if (audit.error) throw audit.error
      }
      if (venue === 'ha-do-centrosa') {
        const imported = await admin.from('staff_session_games_played').insert({ session_id: id, game_ids: ['laser-limbo', 'spatial-ops'], confirmed_by: null, recording_source: 'booked_game_backfill' })
        if (imported.error) throw imported.error
      }
      await loginAsAdmin(page)
      await page.goto(`/create-session?mode=calendar&date=${date}&venue=${venue}&lang=en`)
      await expect(page.locator('.calendar-panel')).toHaveAttribute('aria-busy', 'false')
      await fitsPage(page)
      const selector = page.locator('.booking-venue-selector')
      const moreVenues = selector.locator('.booking-venue-more')
      const mobilePicker = page.viewportSize()!.width <= 720
      if (mobilePicker) {
        await expect(moreVenues).toBeVisible()
        expect((await moreVenues.boundingBox())!.width).toBeGreaterThanOrEqual(44)
        await moreVenues.click()
      }
      const venueOptions = mobilePicker ? selector.getByRole('dialog') : selector.locator('.booking-venue-picker-row')
      if (mobilePicker) {
        await expect(venueOptions).toBeVisible()
        const pickerBounds = (await venueOptions.boundingBox())!
        expect(pickerBounds.x).toBeGreaterThanOrEqual(0)
        expect(pickerBounds.x + pickerBounds.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
        expect(pickerBounds.height).toBeLessThanOrEqual(page.viewportSize()!.height)
        await page.screenshot({ path: `/tmp/vrena-e2e-results/venue-picker-${venue}-${info.project.name}.png` })
      }
      const eventCard = venueOptions.locator('.booking-event-venue')
      await expect(eventCard).toContainText('1466 Võ Văn Kiệt')
      await expect(eventCard.locator('.booking-venue-map-external')).toHaveCount(1)
      await expect(eventCard.locator('a.booking-venue-option')).toHaveAttribute('href', /staff=1/)
      const otherVenueName = venue === 'ha-do-centrosa' ? 'Vrena Thao Dien' : 'VRena Hà Đô Centrosa'
      const originalVenueName = venue === 'ha-do-centrosa' ? 'VRena Hà Đô Centrosa' : 'Vrena Thao Dien'
      await venueOptions.getByRole('radio', { name: new RegExp(otherVenueName) }).click()
      if (mobilePicker) await expect(venueOptions).not.toBeVisible()
      await expect(selector.locator('.booking-venue-picker-row [aria-checked="true"]')).toContainText(otherVenueName)
      await expect(page.locator('.calendar-panel')).toHaveAttribute('aria-busy', 'false')
      if (mobilePicker) await moreVenues.click()
      await venueOptions.getByRole('radio', { name: new RegExp(originalVenueName) }).click()
      if (mobilePicker) await expect(venueOptions).not.toBeVisible()
      await expect(selector.locator('.booking-venue-picker-row [aria-checked="true"]')).toContainText(originalVenueName)
      await expect(page.locator('.calendar-panel')).toHaveAttribute('aria-busy', 'false')
      await fitsPage(page)
      await expect(page.locator('.calendar-actions a')).toHaveCount(0)
      if (page.viewportSize()!.width <= 960) {
        const sidebar = page.locator('.booking-focused-sidebar')
        await expect(sidebar.getByRole('link', { name: 'Book', exact: true })).toBeVisible()
        await expect(sidebar.locator('.sidebar-account-tab')).toBeHidden()
        const row = await sidebar.locator('.profile-chip, .language-picker > button, .sidebar-book-tab, .brand-logo').evaluateAll(items =>
          items.map(item => { const box = item.getBoundingClientRect(); return box.top + box.height / 2 }))
        expect(Math.max(...row) - Math.min(...row)).toBeLessThan(2)
        const header = await sidebar.evaluate(element => {
          const controls = [...element.querySelectorAll('.sidebar-book-tab, .profile-chip, .language-picker > button')]
            .map(control => control.getBoundingClientRect())
          return {
            bottomGap: element.getBoundingClientRect().bottom - Math.max(...controls.map(control => control.bottom)),
            minTarget: Math.min(...controls.map(control => control.height)),
          }
        })
        expect(header.bottomGap).toBeGreaterThanOrEqual(0)
        expect(header.bottomGap).toBeLessThanOrEqual(6)
        expect(header.minTarget).toBeGreaterThanOrEqual(44)
      }
      const card = page.locator('.calendar-session-block').filter({ hasText: name })
      await expect(card).not.toHaveAttribute('title')
      await expect(card).toHaveAccessibleName(new RegExp(name))
      await expect(card.locator('[title]')).toHaveCount(0)
      if (!info.project.use.isMobile) {
        await card.hover()
        await expect(card.locator('.calendar-session-popover')).toBeVisible()
        await expect(card.locator('.calendar-session-popover')).toContainText(name)
        await page.mouse.move(0, 0)
      }
      const readable = await card.locator('.calendar-session-compact').evaluate(el => {
        const parent = el.closest('button')!.getBoundingClientRect()
        return [...el.children].filter(row => getComputedStyle(row).display !== 'none').every(row => {
          const box = row.getBoundingClientRect()
          const font = parseFloat(getComputedStyle(row).fontSize)
          return box.height >= font && box.bottom <= parent.bottom - 2
        })
      })
      expect(readable).toBe(true)
      await expect(card).toHaveAttribute('data-calendar-density', 'time-only')
      await expect(card.locator('.calendar-session-compact > strong')).toBeHidden()
      await expect(card.locator('.calendar-booking-category')).toBeHidden()
      await expect(card.locator('.calendar-session-compact > small')).toBeHidden()
      expect(await card.locator('.calendar-session-time-range').first().evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      const controls = page.locator('.calendar-booking-controls')
      const arrows = controls.locator('.calendar-nav button')
      const bounds = await controls.locator('button').evaluateAll(els => els.map(el => {
        const r = el.getBoundingClientRect()
        return { x: r.x, right: r.right, y: r.y + r.height / 2, width: r.width, height: r.height }
      }))
      expect(Math.max(...bounds.map(r => r.y)) - Math.min(...bounds.map(r => r.y))).toBeLessThan(2)
      if (page.viewportSize()!.width <= 600) {
        for (const r of bounds) { expect(r.height).toBeGreaterThanOrEqual(44); expect(r.right).toBeLessThanOrEqual(page.viewportSize()!.width) }
        for (const r of bounds.slice(-2)) expect(r.width).toBeGreaterThanOrEqual(44)
      }
      // Exercise both week arrows, then reopen the fixture week.
      await arrows.last().click()
      await expect(page.locator('.calendar-panel')).toHaveAttribute('aria-busy', 'false')
      await arrows.first().click()
      await expect(page.locator('.calendar-session-block').filter({ hasText: name })).toBeVisible()
      const grid = page.locator('.calendar-scroll')
      await grid.evaluate(el => { el.scrollLeft = el.scrollWidth; el.scrollTop = 120 })
      await fitsPage(page)
      const fixedTime = await page.locator('.calendar-time-column').boundingBox()
      const gridBounds = await grid.boundingBox()
      expect(Math.abs(fixedTime!.x - gridBounds!.x)).toBeLessThan(3)
      await grid.evaluate(el => { el.scrollLeft = 0; el.scrollTop = 0 })
      await page.locator('.calendar-session-block').filter({ hasText: name }).click()
      await expect(page.locator('.calendar-booking-creator strong')).toHaveText(creatorText)
      await expect(page.locator('.calendar-booking-creator time')).toHaveAttribute('datetime', /T/)
      const dialog = page.getByRole('dialog', { name: 'Edit booking', exact: true })
      await expect(dialog.getByRole('checkbox', { name: 'Confirmed with client', exact: true })).toBeVisible()
      const box = await dialog.boundingBox()
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
      expect(box!.height).toBeLessThanOrEqual(page.viewportSize()!.height)
      await expect(dialog.getByRole('combobox', { name: 'Booked game', exact: true })).toHaveCount(0)
      await dialog.getByText('Record games played', { exact: true }).click()
      const playedGames = dialog.getByRole('region', { name: 'Games played', exact: true })
      if (venue === 'ha-do-centrosa') await expect(playedGames).toContainText('Copied from the booked game.')
      const searchPlayed = playedGames.getByRole('searchbox')
      for (const title of ['Laser Limbo', 'Spatial Ops']) {
        await searchPlayed.fill(title)
        await playedGames.getByRole('checkbox', { name: title, exact: true }).check()
        await playedGames.getByRole('checkbox', { name: 'Team Deathmatch · Mode', exact: true }).check()
      }
      await playedGames.getByRole('button', { name: 'Confirm games played', exact: true }).click()
      await expect(playedGames).toContainText('4 selected · Confirmed')
      await expect(playedGames).not.toContainText('Copied from the booked game.')
      const recorded = await admin.from('staff_session_games_played').select('game_ids,recording_source').eq('session_id', id).single()
      expect(recorded.error).toBeNull()
      expect(recorded.data?.recording_source).toBe('staff_confirmation')
      expect(recorded.data?.game_ids).toEqual(expect.arrayContaining(['laser-limbo', 'spatial-ops', 'laser-limbo:modes:team-deathmatch', 'spatial-ops:modes:team-deathmatch']))
      await dialog.getByText('Record games played', { exact: true }).click()
      const closeButton = dialog.getByRole('button', { name: 'Close', exact: true })
      await expect(closeButton).toHaveCount(1)
      await expect(dialog.getByRole('button', { name: 'Share', exact: true })).toHaveText('')
      // A tall tablet can show the entire collapsed form. Expand a real
      // section there so this still exercises scrolling and the sticky close.
      const heading = dialog.getByRole('heading', { name: 'Edit booking', exact: true })
      if (await dialog.evaluate(el => el.scrollHeight - el.clientHeight < 80)) {
        await dialog.getByText('Record games played', { exact: true }).click()
      }
      // Keep the scroll contract meaningful even if an expanded form still
      // fits a tall tablet: resize vertically without changing its breakpoint.
      const originalViewport = page.viewportSize()!
      const needsShorterViewport = await dialog.evaluate(el => el.scrollHeight - el.clientHeight < 80)
      if (needsShorterViewport) {
        await page.setViewportSize({ ...originalViewport, height: Math.min(originalViewport.height, 600) })
      }
      const scrollBox = (await dialog.boundingBox())!
      await dialog.evaluate(element => { element.scrollTop = element.scrollHeight })
      await expect.poll(() => dialog.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
      await expect.poll(async () => {
        const scrolledHeading = (await heading.boundingBox())!
        return scrolledHeading.y + scrolledHeading.height
      }).toBeLessThan(scrollBox.y)
      const scrolledClose = (await closeButton.boundingBox())!
      expect(scrolledClose.y).toBeGreaterThanOrEqual(scrollBox.y)
      expect(scrolledClose.y - scrollBox.y).toBeLessThan(48)
      if (needsShorterViewport) await page.setViewportSize(originalViewport)
      const remove = dialog.getByRole('button', { name: 'Delete booking', exact: true })
      await expect(remove).toHaveText('')
      await remove.click()
      const confirmDelete = page.getByRole('dialog', { name: 'Delete booking', exact: true })
      await confirmDelete.getByRole('button', { name: 'Keep booking', exact: true }).click()
      await expect(confirmDelete).toHaveCount(0)
      if (page.viewportSize()!.width <= 600) {
        const share = (await dialog.getByRole('button', { name: 'Share', exact: true }).boundingBox())!
        const save = (await dialog.getByRole('button', { name: 'Save', exact: true }).boundingBox())!
        expect(Math.abs(share.y - save.y)).toBeLessThan(1)
        expect(share.x + share.width).toBeLessThanOrEqual(save.x)
        expect(save.x + save.width).toBeLessThanOrEqual(box!.x + box!.width)
        expect(Math.min(share.height, save.height)).toBeGreaterThanOrEqual(44)
      }
      await dialog.getByRole('checkbox', { name: 'Confirmed with client', exact: true }).check()
      await dialog.getByRole('button', { name: 'Close', exact: true }).last().click()
      const unsaved = page.getByRole('dialog', { name: 'Save changes before closing?', exact: true })
      await expect(unsaved).toBeVisible()
      await unsaved.getByRole('button', { name: 'Keep editing', exact: true }).click()
      await expect(dialog.getByRole('checkbox', { name: 'Confirmed with client', exact: true })).toBeChecked()
      await page.keyboard.press('Escape')
      await expect(unsaved).toBeVisible()
      await unsaved.getByRole('button', { name: 'Discard changes', exact: true }).click()
      // Confirm is already persisted, even if unrelated edits are discarded.
      await expect(card.locator('.calendar-session-popover')).toContainText('Laser Limbo — Team Deathmatch')
      await expect(card).toHaveAccessibleName(/Spatial Ops — Team Deathmatch/)
      await expect(card).not.toContainText('Games not selected')
      if (venue === 'cafe-des-stagiaires') await expect(card.locator('.calendar-session-compact small')).toBeVisible()
      await fitsPage(page)
      const order = await admin.from('staff_orders').insert({
        order_number: `CAL-${id}`, session_id: id, booking_date: date, booking_time: fixture.start_time,
        players_count: 4, arena_id: venue === 'ha-do-centrosa' ? 'arena-1' : 'cafe:arena-1',
        subtotal: 100000, total: 100000, order_status: 'confirmed',
      }).select('id').single()
      if (order.error) throw order.error
      paymentOrderId = order.data.id
      // Unsaved dialog edits must not silently persist.
      await page.locator('.calendar-session-block').filter({ hasText: name }).click()
      await dialog.getByRole('button', { name: 'Delete booking', exact: true }).click()
      await confirmDelete.getByRole('button', { name: 'No-show', exact: true }).click()
      const noShow = page.getByRole('dialog', { name: 'No-show', exact: true })
      await expect(noShow).toBeVisible()
      await noShow.getByRole('button', { name: 'Keep booking', exact: true }).click()
      const unchangedOrder = await admin.from('staff_orders').select('order_status').eq('id', paymentOrderId).single()
      expect(unchangedOrder.data?.order_status).toBe('confirmed')

      await expect(page.locator('.calendar-booking-creator strong')).toHaveText(creatorText)
      await expect(page.locator('.calendar-booking-creator time')).toHaveAttribute('datetime', /T/)
      const confirmed = dialog.getByRole('checkbox', { name: 'Confirmed with client', exact: true })
      await expect(confirmed).not.toBeChecked()
      await confirmed.check()
      await dialog.getByRole('button', { name: 'Record payment', exact: true }).click()
      const payment = dialog.getByRole('form', { name: 'Record order payment', exact: true })
      const methods = payment.getByRole('combobox', { name: 'Order payment method', exact: true })
      const amounts = payment.getByRole('textbox', { name: 'Payment amount (VND)', exact: true })
      await methods.first().selectOption('bank_transfer')
      await amounts.first().fill('25000')
      await payment.getByRole('button', { name: 'Add split', exact: true }).click()
      await methods.nth(1).selectOption({ label: 'Loyalty points' })
      await amounts.nth(1).fill('15000')
      const savePayment = payment.getByRole('button', { name: 'Save order payment', exact: true })
      expect((await savePayment.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      await savePayment.click()
      await expect(dialog.getByText('Payment recorded.', { exact: true })).toBeVisible()
      await expect(confirmed).toBeChecked()
      await expect(dialog.getByText(/Remaining to pay: 60\.000/)).toBeVisible()
      const receipts = await admin.from('staff_order_payments').select('amount,payment_method').eq('order_id', paymentOrderId)
      expect(receipts.error).toBeNull()
      expect(receipts.data).toHaveLength(2)
      expect(receipts.data).toEqual(expect.arrayContaining([
        { amount: 25000, payment_method: 'bank_transfer' },
        { amount: 15000, payment_method: 'loyalty_points' },
      ]))
      const recordPayment = dialog.locator('.calendar-order-price').getByRole('button', { name: 'Record payment', exact: true })
      await recordPayment.click()
      await payment.getByRole('button', { name: 'Save order payment', exact: true }).click()
      await expect(dialog.getByText(/Remaining to pay: 0/)).toBeVisible()
      await recordPayment.click()
      const paymentDetails = dialog.getByRole('region', { name: 'Record payment', exact: true })
      await expect(paymentDetails.getByText('No balance due.', { exact: true })).toBeVisible()
      await expect(paymentDetails.getByText(/Loyalty points/)).toBeVisible()
      await expect(paymentDetails.getByRole('button', { name: 'Save order payment', exact: true })).toHaveCount(0)
      await paymentDetails.getByRole('button', { name: 'Edit payments', exact: true }).click()
      const editor = dialog.getByRole('form', { name: 'Edit payments', exact: true })
      await expect(editor.getByRole('combobox', { name: 'Order payment method', exact: true })).toHaveCount(3)
      const cash = editor.locator('.staff-payment-split-row').filter({ has: page.locator('select').filter({ has: page.locator('option[value="cash"]:checked') }) })
      await cash.getByRole('combobox').selectOption('card_manual')
      await editor.getByRole('textbox', { name: 'Reason for editing payments' }).fill('Corrected from the receipt')
      await editor.getByRole('button', { name: 'Save payment changes', exact: true }).click()
      await expect(dialog.getByText('Payment recorded.', { exact: true })).toBeVisible()
      const correction = await admin.from('staff_order_payments').select('amount,payment_method').eq('order_id', paymentOrderId)
      expect(correction.error).toBeNull()
      expect(correction.data).toContainEqual({ amount: 60000, payment_method: 'card_manual' })
      await closeButton.click()
      await unsaved.getByRole('button', { name: 'Discard changes', exact: true }).click()
      await card.click()
      await dialog.getByRole('checkbox', { name: 'Confirmed with client', exact: true }).check()
      await closeButton.click()
      await unsaved.getByRole('button', { name: 'Save changes', exact: true }).click()
      await expect(dialog).not.toBeVisible()
      await expect(card.locator('.calendar-client-confirmed')).toBeVisible()
      expect(await card.locator('.calendar-session-time-range').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      // No-show preserves receipts and history while releasing the calendar slot.
      const beforeReceipts = await admin.from('staff_order_payments').select('id,amount,payment_method').eq('order_id', paymentOrderId).order('id')
      await card.click()
      await dialog.getByRole('button', { name: 'No-show', exact: true }).click()
      await expect(noShow).toContainText('recorded payments are retained')
      const noShowBounds = (await noShow.boundingBox())!
      expect(noShowBounds.x).toBeGreaterThanOrEqual(0)
      expect(noShowBounds.x + noShowBounds.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
      await noShow.getByRole('button', { name: 'Confirm no-show', exact: true }).click()
      await expect(dialog).not.toBeVisible()
      await expect(card).toHaveCount(0)
      const afterOrder = await admin.from('staff_orders').select('order_status,total').eq('id', paymentOrderId).single()
      expect(afterOrder.data).toMatchObject({ order_status: 'no_show', total: 100000 })
      const afterSession = await admin.from('sessions').select('status,deleted_at').eq('id', id).single()
      expect(afterSession.data).toMatchObject({ status: 'cancelled', deleted_at: null })
      const afterReceipts = await admin.from('staff_order_payments').select('id,amount,payment_method').eq('order_id', paymentOrderId).order('id')
      expect(afterReceipts.data).toEqual(beforeReceipts.data)
      const pastDate = futureDate(-8)
      const openingTime = venue === 'ha-do-centrosa' ? '09:00' : '15:30'
      await page.goto(`/create-session?mode=calendar&date=${pastDate}&venue=${venue}&lang=en`)
      await expect(page.locator('.calendar-panel')).toHaveAttribute('aria-busy', 'false')
      const pastSlot = page.getByRole('button', { name: new RegExp(`^Empty slot: .* ${openingTime}$`) }).first()
      await expect(pastSlot).toHaveClass(/unavailable/)
      await expect(pastSlot).toBeEnabled()
      await pastSlot.click()
      await expect(page.getByTestId('staff-console')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Booking time', exact: true })).toHaveText(openingTime)
      await expect(page.getByRole('combobox', { name: 'Venue', exact: true })).toHaveValue(venue)
      await page.goto(`/create-session?mode=calendar&date=${date}&venue=${venue}&lang=en`)
      await expect(page.locator('.calendar-panel')).toHaveAttribute('aria-busy', 'false')
      await page.locator('.language-picker > button').click()
      await page.getByRole('button', { name: 'VI', exact: true }).click()
      await fitsPage(page)
      await controls.locator('button').first().click()
      await expect(page.getByTestId('staff-console')).toBeVisible()
      await fitsPage(page)
      const shop = page.getByRole('combobox', { name: /^(Venue|Địa điểm)$/ })
      await expect(shop).toHaveValue(venue)
      const outsideHours = page.getByRole('checkbox', { name: /^(Reserve outside of opening hours|Đặt chỗ ngoài giờ mở cửa)$/ })
      await expect(outsideHours).toBeEnabled()
      const fieldGrid = page.locator('.staff-new-fields').first()
      const columns = await fieldGrid.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)
      expect(columns).toBe(page.viewportSize()!.width <= 480 ? 1 : 2)
      await shop.selectOption('cafe-des-stagiaires')
      await expect(page.getByRole('combobox', { name: /^(Game|Trò chơi)$/ }).getByRole('option', { name: 'Laser Tag', exact: true })).toHaveCount(0)
      const country = page.locator('.staff-phone-control .country-button')
      if (page.viewportSize()!.width <= 760) {
        expect((await country.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        expect(await shop.evaluate(el => getComputedStyle(el).fontSize)).toBe('16px')
      }
      await country.click()
      await expect(page.locator('.country-menu')).toBeVisible()
      const menu = await page.locator('.country-menu').boundingBox()
      expect(menu!.x).toBeGreaterThanOrEqual(0)
      expect(menu!.x + menu!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
      await page.locator('.country-menu input').fill('Vietnam')
      await page.locator('.country-list button').first().click()
      await fitsPage(page)
      if (page.viewportSize()!.width <= 960) {
        // Scroll for the mobile sticky-navigation assertion; desktop needs no scroll.
        await page.locator('.staff-summary-export').scrollIntoViewIfNeeded()
        const nav = await page.locator('.staff-console-nav').boundingBox()
        const header = await page.locator('aside').boundingBox()
        const book = page.locator('.booking-focused-sidebar .sidebar-book-tab')
        await expect(book).toBeVisible()
        const shortcut = await book.boundingBox()
        expect(shortcut!.y).toBeGreaterThanOrEqual(header!.y)
        expect(shortcut!.y + shortcut!.height).toBeLessThanOrEqual(header!.y + header!.height)
        expect(nav!.y).toBeGreaterThanOrEqual(header!.y + header!.height - 1)
      }
      await page.screenshot({ path: `/tmp/vrena-e2e-results/responsive-${venue}-${info.project.name}.png` })
    } finally {
      if (paymentOrderId) {
        await admin.from('staff_order_payments').delete().eq('order_id', paymentOrderId)
        await admin.from('staff_orders').delete().eq('id', paymentOrderId)
      }
      await admin.from('audit_logs').delete().in('entity_id', cleanupIds)
      const removed = await admin.from('sessions').delete().in('id', cleanupIds)
      if (removed.error) throw removed.error
    }
  })
}
