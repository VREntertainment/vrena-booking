import { expect, test } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { futureDate, loginAsAdmin } from './support/admin'

test('calendar close guards drafts, validation failures, played games and unsaved payments', async ({ page }) => {
  test.setTimeout(90_000)
  if (process.env.SUPABASE_URL !== 'http://127.0.0.1:56431') throw new Error('Isolated services required')
  const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
  const owner = await admin.from('profiles').select('id').eq('email', process.env.E2E_ADMIN_EMAIL!).single()
  if (owner.error) throw owner.error
  const id = crypto.randomUUID()
  const date = futureDate(251)
  const name = `Unsaved calendar ${id}`
  let orderId = ''
  const fixture = await admin.from('sessions').insert({ id, owner_id: owner.data.id, name, date, start_time: '16:30', duration_minutes: 30, max_players: 4, arena_count: 1, game_options: [], game_votes: {}, visibility: 'private', status: 'open', booking_type: 'ticket', ticket_type: 'individual', ticket_player_count: 4, ticket_status: 'confirmed', venue_key: 'cafe-des-stagiaires' })
  if (fixture.error) throw fixture.error
  try {
    const order = await admin.from('staff_orders').insert({ order_number: `GUARD-${id}`, session_id: id, booking_date: date, booking_time: '16:30', players_count: 4, arena_id: 'cafe:arena-1', subtotal: 100000, total: 100000, order_status: 'confirmed' }).select('id').single()
    if (order.error) throw order.error
    orderId = order.data.id
    await loginAsAdmin(page)
    await page.goto(`/create-session?mode=calendar&date=${date}&venue=cafe-des-stagiaires&lang=en`)
    const card = page.locator('.calendar-session-block').filter({ hasText: name })
    const editor = page.getByRole('dialog', { name: 'Edit booking', exact: true })
    const prompt = page.getByRole('dialog', { name: 'Save changes before closing?', exact: true })
    const close = () => editor.getByRole('button', { name: 'Close', exact: true }).first().click()
    await card.click()
    const bookingName = editor.getByRole('textbox', { name: 'Booking name', exact: true })
    await bookingName.fill('')
    await close()
    await prompt.getByRole('button', { name: 'Save changes', exact: true }).click()
    await expect(editor).toBeVisible()
    expect(await bookingName.evaluate(input => (input as HTMLInputElement).validity.valueMissing)).toBe(true)
    await bookingName.fill(name)
    await close()
    await expect(editor).toHaveCount(0)

    await card.click()
    await editor.getByRole('button', { name: 'Edit client details', exact: true }).click()
    await editor.getByRole('textbox', { name: 'Name', exact: true }).fill('Unsaved client name')
    await close()
    await expect(prompt).toBeVisible()
    await prompt.getByRole('button', { name: 'Discard changes', exact: true }).click()

    await card.click()
    const notes = editor.getByRole('textbox', { name: 'Internal note', exact: true })
    await notes.fill('Saved from close prompt')
    await page.route('**/rest/v1/rpc/staff_update_booking_details', route => route.fulfill({ status: 503, json: { message: 'Temporary save failure' } }), { times: 1 })
    await close()
    await prompt.getByRole('button', { name: 'Save changes', exact: true }).click()
    await expect(editor.getByRole('alert')).toContainText('Temporary save failure')
    await expect(notes).toHaveValue('Saved from close prompt')
    const unchanged = await admin.from('sessions').select('notes').eq('id', id).single()
    expect(unchanged.data?.notes).not.toBe('Saved from close prompt')
    await close()
    await prompt.getByRole('button', { name: 'Save changes', exact: true }).click()
    await expect(editor).toHaveCount(0)

    await card.click()
    await editor.getByText('Record games played', { exact: true }).click()
    await editor.getByRole('region', { name: 'Games played', exact: true }).getByRole('checkbox', { name: 'Revolta', exact: true }).check()
    await close()
    await prompt.getByRole('button', { name: 'Save changes', exact: true }).click()
    await expect(editor).toHaveCount(0)
    const played = await admin.from('staff_session_games_played').select('game_ids').eq('session_id', id).single()
    expect(played.data?.game_ids).toContain('revolta')

    await card.click()
    await editor.getByRole('textbox', { name: 'Internal note', exact: true }).fill('Booking and payment saved together')
    await editor.getByRole('button', { name: 'Record payment', exact: true }).click()
    const payment = editor.getByRole('form', { name: 'Record order payment', exact: true })
    await payment.getByRole('textbox', { name: 'Payment amount (VND)', exact: true }).fill('20000')
    await close()
    await prompt.getByRole('button', { name: 'Save changes', exact: true }).click()
    await expect(editor).toHaveCount(0)
    const savedTogether = await admin.from('sessions').select('notes').eq('id', id).single()
    expect(savedTogether.data?.notes).toBe('Booking and payment saved together')
    const receipts = await admin.from('staff_order_payments').select('amount').eq('order_id', orderId)
    expect(receipts.data).toEqual([{ amount: 20000 }])

    await card.click()
    await page.route('**/rest/v1/rpc/staff_set_order_status', route => route.fulfill({ status: 400, json: { message: 'This order has changed. Refresh it before saving.' } }), { times: 1 })
    await editor.getByRole('button', { name: 'No-show', exact: true }).click()
    const noShow = page.getByRole('dialog', { name: 'No-show', exact: true })
    await noShow.getByRole('button', { name: 'Confirm no-show', exact: true }).click()
    await expect(noShow.getByRole('alert')).toContainText('This order has changed')
    await noShow.getByRole('button', { name: 'Keep booking', exact: true }).click()
    const active = await admin.from('sessions').select('status').eq('id', id).single()
    expect(active.data?.status).toBe('open')
  } finally {
    if (orderId) {
      await admin.from('staff_order_payments').delete().eq('order_id', orderId)
      await admin.from('staff_orders').delete().eq('id', orderId)
    }
    await admin.from('sessions').delete().eq('id', id)
  }
})
