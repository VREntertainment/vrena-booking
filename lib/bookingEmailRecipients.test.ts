import assert from 'node:assert/strict'
import test from 'node:test'
import { bookingEmailRecipients, bookingEmailSender } from './bookingEmailRecipients.ts'

test('booking updates use the correct venue recipients despite a global override', () => {
  const previous = process.env.BOOKING_UPDATE_EMAIL_TO
  process.env.BOOKING_UPDATE_EMAIL_TO = 'contact@vre-vietnam.com'
  try {
    assert.deepEqual(bookingEmailRecipients('cafe-des-stagiaires'), ['vrena-thaodien@vre-vietnam.com', 'emile@vre-vietnam.com'])
    assert.deepEqual(bookingEmailRecipients('ha-do-centrosa'), ['contact@vre-vietnam.com'])
    assert.deepEqual(bookingEmailRecipients(null, 'CS-TEST'), ['vrena-thaodien@vre-vietnam.com', 'emile@vre-vietnam.com'])
    assert.deepEqual(bookingEmailRecipients(null, 'TD-TEST'), ['vrena-thaodien@vre-vietnam.com', 'emile@vre-vietnam.com'])
    assert.throws(() => bookingEmailRecipients('unknown'), /Unknown booking venue/)
  } finally {
    if (previous === undefined) delete process.env.BOOKING_UPDATE_EMAIL_TO
    else process.env.BOOKING_UPDATE_EMAIL_TO = previous
  }
})

test('sender identity follows the booking venue and legacy venue references', () => {
  assert.equal(bookingEmailSender('ha-do-centrosa').from, 'VRena Hà Đô Centrosa <contact@vre-vietnam.com>')
  assert.equal(bookingEmailSender('cafe-des-stagiaires').email, 'vrena-thaodien@vre-vietnam.com')
  assert.equal(bookingEmailSender(null, 'TD-TEST').email, 'vrena-thaodien@vre-vietnam.com')
  assert.throws(() => bookingEmailSender('unknown'), /Unknown booking venue/)
})

test('Centre Mall backup notices use the contact inbox and event name', async () => {
  const { buildBookingUpdateEmail } = await import('./bookingUpdateEmail.ts')
  for (const venueKey of ['centre-mall-vo-van-kiet', null]) {
    assert.deepEqual(bookingEmailRecipients(venueKey, 'CM-TEST'), ['contact@vre-vietnam.com'])
    assert.equal(bookingEmailSender(venueKey, 'CM-TEST').from, 'Centre Mall Võ Văn Kiệt <contact@vre-vietnam.com>')
    const message = buildBookingUpdateEmail({ action: 'edited', bookingKind: 'ticket', venueKey, reference: 'CM-TEST' })
    assert.match(message.text, /Venue: Centre Mall Võ Văn Kiệt/)
    assert.doesNotMatch(message.html, /Hà Đô|Thảo Điền/)
  }
})
