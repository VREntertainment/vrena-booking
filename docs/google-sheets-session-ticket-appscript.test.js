import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const scriptSource = readFileSync(
  new URL('./google-sheets-session-ticket-appscript.js', import.meta.url),
  'utf8'
)

function loadScript(useReceipts = false) {
  let sentEmail = null
  const sentEmails = []
  const context = vm.createContext({
    MailApp: { sendEmail() { throw new Error('Owner-address fallback must never be used') } },
    GmailApp: {
      sendEmail(to, subject, body, options) {
        sentEmail = { to, subject, body, ...options }
        sentEmails.push(sentEmail)
      },
    },
    Utilities: {
      formatDate() {
        return '2026-08-04 13:14:02'
      },
    },
  })
  vm.runInContext(scriptSource, context)
  if (!useReceipts) vm.runInContext('sendBookingEmailOnce = (payload, audience, send) => send()', context)
  return { context, sentEmail: () => sentEmail, sentEmails }
}

test('spreadsheet rows neutralize formula-like booking text and preserve typed cells', () => {
  const { context } = loadScript()
  const appendedRows = []
  context.getOrCreateSheet = () => ({ appendRow: (row) => appendedRows.push(row) })
  const receivedAt = new Date('2026-12-06T01:00:00Z')
  const payload = {
    event_type: '@event',
    session: {
      id: '\t=id',
      name: ' =HYPERLINK("https://example.invalid","open")',
      game_options: ['+game'],
      notes: '\u0000@note',
      ticket_reference: '\u007f-reference',
      ticket_unit_price: 190000,
    },
    owner: { name: '-owner', email: '=owner@example.invalid' },
    customer: { name: '+customer', phone: '@phone' },
    app_url: '=IMPORTDATA("https://example.invalid")',
  }

  context.appendEventRow(payload, receivedAt)
  context.appendRawRow(payload, receivedAt)

  assert.strictEqual(appendedRows[0][0], receivedAt)
  assert.equal(appendedRows[0][1], "'@event")
  assert.equal(appendedRows[0][2], "'\t=id")
  assert.equal(appendedRows[0][4], "' =HYPERLINK(\"https://example.invalid\",\"open\")")
  assert.equal(appendedRows[0][13], "'+game")
  assert.equal(appendedRows[0][16], "'\u0000@note")
  assert.equal(appendedRows[0][17], "'-owner")
  assert.equal(appendedRows[0][18], "'=owner@example.invalid")
  assert.equal(appendedRows[0][20], "'+customer")
  assert.equal(appendedRows[0][22], "'@phone")
  assert.strictEqual(appendedRows[0][25], 190000)
  assert.equal(appendedRows[0][28], "'\u007f-reference")
  assert.equal(appendedRows[0][29], "'=IMPORTDATA(\"https://example.invalid\")")
  assert.equal(appendedRows[1][1], "'@event")
  assert.equal(appendedRows[1][2], "'\t=id")
  assert.match(appendedRows[1][3], /^\{"event_type":"@event"/)
})

test('spreadsheet cell neutralization covers every formula marker without changing ordinary text', () => {
  const { context } = loadScript()
  for (const value of ['=1+1', '+123', '-2+3', '@SUM(A1)', ' \r=1+1', '\u001f+1', '\u0085-1']) {
    assert.equal(context.spreadsheetSafeCell(value), `'${value}`)
  }
  assert.equal(context.spreadsheetSafeCell('Nguyễn Văn A'), 'Nguyễn Văn A')
  assert.equal(context.spreadsheetSafeCell('{"formula":"=1+1"}'), '{"formula":"=1+1"}')
})

test('legacy Ha Do ticket notification is sent only to the contact address', () => {
  const { context, sentEmail } = loadScript()
  context.sendNotificationEmail({
    event_type: 'ticket_booked',
    session: { ticket_reference: 'TKT-TEST', game_options: [] },
  }, new Date('2026-08-04T06:14:02Z'))

  assert.equal(sentEmail().to, 'contact@vre-vietnam.com')
})

test('emails omit games even when selected', () => {
  const { context } = loadScript()
  const withoutGame = context.buildEmailHtml({
    event_type: 'ticket_booked',
    session: { game_options: [] },
  }, new Date('2026-08-04T06:14:02Z'))
  const withGame = context.buildEmailHtml({
    event_type: 'session_created',
    session: { game_options: ['laser-tag'] },
  }, new Date('2026-08-04T06:14:02Z'))

  assert.doesNotMatch(withoutGame, /Game options/)
  assert.doesNotMatch(withGame, /Game options/)
  assert.doesNotMatch(withGame, /Laser Tag/)
})

for (const [venueKey, shop] of [
  ['ha-do-centrosa', 'VRena Hà Đô Centrosa'],
  ['cafe-des-stagiaires', 'VRena Thảo Điền'],
]) {
  test(`notification identifies ${shop} in HTML and plain text`, () => {
    const { context, sentEmail } = loadScript()
    context.sendNotificationEmail({
      event_type: 'ticket_booked',
      session: { venue_key: venueKey, ticket_reference: 'TEST', game_options: [] },
    }, new Date())
    assert.ok(sentEmail().body.includes(`Venue: ${shop}`))
    assert.ok(sentEmail().htmlBody.includes(shop))
  })
}

test('shop uses the raw database venue when the older webhook omits it from session', () => {
  const { context } = loadScript()
  assert.equal(context.bookingShopName({ session: {}, raw_session: { venue_key: 'cafe-des-stagiaires' } }), 'VRena Thảo Điền')
  assert.equal(context.bookingShopName({ session: { venue_key: 'unexpected-shop' } }), 'Unknown shop (unexpected-shop)')
})

for (const eventType of ['ticket_booked', 'session_created', 'ticket_updated', 'session_cancelled']) {
  for (const venueKey of ['ha-do-centrosa', 'cafe-des-stagiaires']) {
    test(`${eventType} routes ${venueKey} to its own recipients`, () => {
      const { context, sentEmail } = loadScript()
      context.sendNotificationEmail({ event_type: eventType, session: { venue_key: venueKey } }, new Date())
      assert.equal(sentEmail().to, venueKey === 'cafe-des-stagiaires'
        ? 'vrena-thaodien@vre-vietnam.com'
        : 'contact@vre-vietnam.com')
    })
  }
}

test('legacy Thao Dien payloads use raw venue or CS reference without reaching Ha Do', () => {
  const { context } = loadScript()
  for (const payload of [
    { session: {}, raw_session: { venue_key: 'cafe-des-stagiaires' } },
    { session: { ticket_reference: 'CS-TEST' } },
  ]) {
    assert.equal(context.bookingEmailRecipients(payload).join(','), 'vrena-thaodien@vre-vietnam.com,emile@vre-vietnam.com')
  }
  assert.throws(() => context.bookingEmailRecipients({ session: { venue_key: 'unknown' } }), /Unknown booking venue/)
})


test('confirmation leads with the venue and visit instead of internal labels', () => {
  const { context, sentEmails } = loadScript()
  const payload = { event_type: 'ticket_booked', session: {
    venue_key: 'cafe-des-stagiaires', name: 'Cafe soft-opening request - Individual',
    date: '2026-09-29', start_time: '15:50:00', duration_minutes: 30,
    ticket_status: 'pending', ticket_reference: 'CS-TEST', ticket_total_price: 190000,
    game_options: ['laser-tag'], id: 'internal-id',
  }, customer: { name: 'Test Guest', email: 'test@example.com' }, owner: { name: 'Test Guest', email: 'test@example.com' } }
  context.sendNotificationEmail(payload, new Date())
  const email = sentEmails[0]
  assert.match(email.subject, /^\[VRena Thảo Điền\]/)
  assert.match(email.htmlBody, /Awaiting confirmation/)
  assert.match(email.body, /Date: 29 Sep 2026\nTime: 15:50/)
  assert.doesNotMatch(email.htmlBody, /Cafe soft-opening|ticket_booked|Booked by/)
  assert.doesNotMatch(email.htmlBody, /Your visit|Internal session ID|Booking details/)
  assert.match(email.htmlBody, /Total price/)
})

test('update labels and untrusted content remain clear and escaped', () => {
  const { context } = loadScript()
  const html = context.buildEmailHtml({ event_type: 'ticket_cancelled', session: {
    venue_key: 'ha-do-centrosa', notes: '<script>alert(1)</script>', ticket_status: 'cancelled',
  }, minor_warning: 'Parent confirmation required' }, new Date())
  assert.match(html, /Booking cancelled/)
  assert.match(html, /&lt;script&gt;/)
  assert.doesNotMatch(html, /<script>/)
  assert.match(html, /Parent confirmation required/)
})


test('Thao Dien email references use TD even for legacy payloads', () => {
  const { context, sentEmail } = loadScript()
  context.sendNotificationEmail({ event_type: 'ticket_booked', session: {
    venue_key: 'cafe-des-stagiaires', ticket_reference: 'CS-260929-ABC123',
    name: 'Cafe soft-opening request - Individual', notes: 'Cafe des Stagiaires',
  } }, new Date())
  assert.match(sentEmail().subject, /TD-260929-ABC123/)
  assert.match(sentEmail().body, /TD-260929-ABC123/)
  assert.doesNotMatch(sentEmail().subject + sentEmail().body + sentEmail().htmlBody, /CS-|cafe des stagiaires/i)
  assert.equal(context.bookingEmailRecipients({ session: { ticket_reference: 'TD-260929-ABC123' } }).join(','), 'vrena-thaodien@vre-vietnam.com,emile@vre-vietnam.com')
})


for (const venueKey of ['ha-do-centrosa', 'cafe-des-stagiaires']) {
  test(`separate branded customer confirmation for ${venueKey} excludes staff details`, () => {
    const { context, sentEmails } = loadScript()
    context.sendNotificationEmail({ event_type: 'ticket_booked', session: {
      venue_key: venueKey, ticket_reference: 'TD-TEST', ticket_status: 'pending',
      id: 'PRIVATE-INTERNAL-ID', notes: 'PRIVATE-STAFF-NOTE', invite_code: 'PRIVATE-CODE',
    }, customer: { name: 'Guest', email: 'guest@example.com' }, owner: { name: 'PRIVATE-STAFF' } }, new Date())
    assert.equal(sentEmails.length, 2)
    assert.equal(sentEmails[1].to, 'guest@example.com')
    assert.equal(sentEmails[1].bcc, undefined)
    assert.equal(sentEmails[0].bcc, venueKey === 'cafe-des-stagiaires' ? 'emile@vre-vietnam.com' : undefined)
    assert.equal(sentEmails[1].cc, undefined)
    assert.equal(sentEmails[0].from, venueKey === 'ha-do-centrosa' ? 'contact@vre-vietnam.com' : 'vrena-thaodien@vre-vietnam.com')
    assert.equal(sentEmails[0].replyTo, sentEmails[0].from)
    assert.equal(sentEmails[0].name, sentEmails[1].name)
    assert.equal(sentEmails[1].from, venueKey === 'ha-do-centrosa' ? 'contact@vre-vietnam.com' : 'vrena-thaodien@vre-vietnam.com')
    assert.equal(sentEmails[1].name, venueKey === 'ha-do-centrosa' ? 'VRena Hà Đô Centrosa' : 'VRena Thảo Điền')
    assert.equal(sentEmails[1].replyTo, venueKey === 'cafe-des-stagiaires' ? 'vrena-thaodien@vre-vietnam.com' : 'contact@vre-vietnam.com')
    const maps = venueKey === 'ha-do-centrosa' ? 'https://maps.app.goo.gl/u9WMHu8u825yhyru7' : 'https://maps.app.goo.gl/C8w2hgXa1auGpqZW9'
    const street = venueKey === 'ha-do-centrosa' ? '200 Đường 3 Tháng 2' : '8–10 Đường số 54'
    assert.ok(sentEmails[1].htmlBody.includes(`href="${maps}"`))
    assert.ok(sentEmails[1].body.includes(maps))
    assert.ok(sentEmails[1].htmlBody.includes(street) && sentEmails[1].body.includes(street))
    assert.doesNotMatch(sentEmails[0].htmlBody + sentEmails[0].body, /Google Maps/)
    assert.match(sentEmails[1].subject, /New booking/)
    assert.match(sentEmails[1].htmlBody, /vrena-logo-full-light.png/)
    assert.doesNotMatch(sentEmails[1].htmlBody + sentEmails[1].body, /PRIVATE-|Internal session|Received:|Booked by/)
    assert.match(sentEmails[1].body, /Awaiting confirmation/)
    assert.match(sentEmails[0].htmlBody, /vrena-logo-full-light.png/)
  })
}

test('customer emails skip absent, synthetic, malformed, and update addresses', () => {
  const { context } = loadScript()
  for (const email of ['', 'invalid', 'a@phone-login.vrena.invalid', 'a@b.local', 'a@b.com,c@d.com', 'a@b.com\nBcc:evil@example.com']) {
    assert.equal(context.bookingCustomerEmail({event_type:'ticket_booked', customer:{email}}), '')
  }
  assert.equal(context.bookingCustomerEmail({event_type:'ticket_updated', customer:{email:'guest@example.com'}}), '')
  assert.equal(context.bookingCustomerEmail({event_type:'ticket_booked', owner:{email:'staff@example.com'}}), '')
})

test('confirmed customer booking is clearly confirmed', () => {
  const { context } = loadScript()
  assert.match(context.buildEmailText({event_type:'ticket_booked',session:{venue_key:'ha-do-centrosa',ticket_status:'confirmed'}},new Date(),true), /Status: Confirmed/)
})

for (const venue_key of ['ha-do-centrosa', 'cafe-des-stagiaires']) {
  test(`successful online booking email says Status: Confirmed at ${venue_key}`, () => {
    const { context } = loadScript()
    const payload = { event_type: 'ticket_booked', session: { venue_key, booking_type: 'ticket', ticket_status: 'confirmed' } }
    const body = context.buildEmailText(payload, new Date(), true)
    const html = context.buildEmailHtml(payload, new Date(), true)
    assert.match(body, /Status: Confirmed/)
    assert.match(html, /Status: Confirmed/)
    assert.doesNotMatch(body + html, /awaiting confirmation|confirm.*Zalo|staff approval/i)
  })
}

for (const venue_key of ['ha-do-centrosa','cafe-des-stagiaires']) {
  const base = { venue_key, ticket_reference: 'TD-TEST', ticket_status:'confirmed', date:'2026-11-02', start_time:'17:30', ticket_player_count:4, ticket_total_price:960000, booking_source:'website', notes:'' }
  test(`concise creation and contact links at ${venue_key}`, () => {
    const { context } = loadScript()
    const html = context.buildEmailHtml({event_type:'ticket_booked',session:base,customer:{name:'Việt Anh',phone:'+84 986 480 619',email:'guest@example.com'}},new Date())
    assert.match(html,/Booking source/); assert.match(html,/Online/)
    assert.match(html,/href="tel:\+84986480619"/); assert.match(html,/href="mailto:guest@example.com"/)
    assert.doesNotMatch(html,/<del|>Notes<|Game|Booking details|Booked by/)
  })
  test(`modification compares price, players, notes, contacts, and preserves source at ${venue_key}`, () => {
    const { context } = loadScript()
    const payload = { event_type:'ticket_updated', session:{...base,start_time:'18:30',ticket_player_count:6,ticket_total_price:1440000,notes:'New note'}, previous_session:{...base,notes:'Old note'}, customer:{name:'New name',phone:'0900000002',email:'new@example.com'}, previous_customer:{name:'Old name',phone:'0900000001',email:'old@example.com'}, order:{booking_source:'walk_in'},previous_order:{booking_source:'walk_in'} }
    const html = context.buildEmailHtml(payload,new Date())
    assert.match(html,/Booking modified/)
    for (const old of ['17:30','4','960.000 ₫','Old note','Old name','0900000001','old@example.com']) assert.ok(html.includes(`>${old}</del>`),old)
    assert.match(html,/<strong>18:30<\/strong>/); assert.match(html,/<strong>6<\/strong>/)
    assert.doesNotMatch(html,/>Walk-in<\/del>|>2 Nov 2026<\/del>/)
    assert.match(html,/mailto:new@example.com/)
  })
  test(`source changes and note removal are explicit at ${venue_key}`, () => {
    const { context } = loadScript()
    const html = context.buildEmailHtml({event_type:'ticket_updated',session:base,previous_session:{...base,notes:'Remove me'},order:{booking_source:'phone'},previous_order:{booking_source:'zalo'},previous_customer:{},customer:{}},new Date())
    assert.match(html,/>Zalo<\/del><br><strong>Phone<\/strong>/)
    assert.match(html,/>Remove me<\/del><br><strong>—<\/strong>/)
  })
}

test('all actual categories and zero price are represented', () => {
  const { context } = loadScript()
  for (const [key,label] of Object.entries({walk_in:'Walk-in',website:'Online',phone:'Phone',zalo:'Zalo',whatsapp:'WhatsApp',other:'Other'})) assert.equal(context.bookingSourceLabel(key),label)
  assert.equal(context.bookingMoney(0),'0 ₫')
})

test('shared venue addresses never receive a second customer confirmation', () => {
  const { context } = loadScript()
  for (const email of ['contact@vre-vietnam.com','vrena-thaodien@vre-vietnam.com']) assert.equal(context.bookingCustomerEmail({event_type:'ticket_booked',customer:{email}}),'')
})

test('Centre Mall sends one staff notice and one private customer confirmation on repeated delivery', () => {
  const { context, sentEmails } = loadScript(true)
  const rows = []
  context.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }
  context.SpreadsheetApp = { flush() {} }
  context.getOrCreateSheet = () => ({
    getLastRow: () => rows.length,
    appendRow: row => rows.push(row),
    getRange(row, column) {
      return {
        createTextFinder(key) {
          return {
            matchEntireCell() { return this },
            useRegularExpression() { return this },
            findNext() {
              const index = rows.findIndex(entry => entry[0] === key)
              return index < 0 ? null : { getRow: () => index + 1 }
            },
          }
        },
        getValue: () => rows[row - 1][column - 1],
        setValues: values => { rows[row - 1][column - 1] = values[0][0] },
      }
    },
  })
  const payload = {
    event_type: 'ticket_booked',
    session: { id: 'centre-fixture', venue_key: 'centre-mall-vo-van-kiet', ticket_reference: 'CM-TEST',
      ticket_status: 'confirmed', date: '2027-01-01', start_time: '10:15', notes: 'Staff only' },
    customer: { email: 'guest@example.org', name: 'Guest' },
    order: { booking_source: 'website', total: 280000, players_count: 2 },
  }
  context.sendNotificationEmail(payload, new Date())
  context.sendNotificationEmail(payload, new Date())
  assert.deepEqual(sentEmails.map(mail => mail.to), ['contact@vre-vietnam.com', 'guest@example.org'])
  const [staff, customer] = sentEmails
  for (const mail of sentEmails) {
    assert.equal(mail.from, 'contact@vre-vietnam.com')
    assert.equal(mail.replyTo, mail.from)
    assert.equal(mail.name, 'Centre Mall Võ Văn Kiệt')
    assert.equal(mail.cc, undefined)
    assert.equal(mail.bcc, undefined)
    assert.match(mail.subject, /Centre Mall Võ Văn Kiệt.*CM-TEST/)
    assert.match(mail.body, /Status: Confirmed/)
  }
  assert.match(staff.body, /Staff only/)
  assert.doesNotMatch(customer.body + customer.htmlBody, /Staff only|Hà Đô|Thảo Điền/)
  assert.match(customer.body, /1466 Võ Văn Kiệt/)
  assert.match(customer.htmlBody, /href="https:\/\/www.google.com\/maps\/search\/\?api=1&amp;query=Centre\+Mall\+Vo\+Van\+Kiet\+1466"/)
})

test('Centre Mall uses the event name for older references and skips duplicate or absent customer addresses', () => {
  for (const email of ['', 'CONTACT@vre-vietnam.com']) {
    const { context, sentEmails } = loadScript()
    context.sendNotificationEmail({ event_type: 'ticket_booked', session: { ticket_reference: 'CM-TEST' }, customer: { email } }, new Date())
    assert.equal(sentEmails.length, 1)
    assert.equal(sentEmails[0].to, 'contact@vre-vietnam.com')
    assert.equal(sentEmails[0].name, 'Centre Mall Võ Văn Kiệt')
  }
})
