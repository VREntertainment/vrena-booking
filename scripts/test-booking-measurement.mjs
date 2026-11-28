import assert from 'node:assert/strict'
import { createHash, webcrypto } from 'node:crypto'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

function browser(consent = 'all', path = '/tickets') {
  const calls = []; const scripts = []; const values = new Map()
  const context = vm.createContext({ console, URL, Map, Date, Set, TextEncoder, crypto: webcrypto,
    sessionStorage: { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v), removeItem: k => values.delete(k) },
    document: { cookie: `vrena-cookie-consent=${consent}; vrena-openai-ads-matching=1`, createElement: () => ({}), head: { appendChild: s => scripts.push(s) } },
    window: { location: { pathname: path, hostname: 'booking.vre-vietnam.com', origin: 'https://booking.vre-vietnam.com' }, gtag: (...args) => calls.push(args) },
  })
  const modules = new Map()
  function load(file) {
    if (modules.has(file)) return modules.get(file)
    const exports = {}; modules.set(file, exports)
    const source = ts.transpileModule(readFileSync(file,'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
    const require = name => load('lib/' + name.replace('./', '').replace(/\.ts$/, '') + '.ts')
    vm.runInContext('(function(exports, require) {' + source + '\n})', context, { filename: file })(exports, require)
    return exports
  }
  return { context, calls, scripts, load }
}
const input = { ticketType: 'individual', ticketLabel:'VR', venue:'thao_dien', date:'2026-10-20',time:'18:00',players:2,durationMinutes:30,totalPrice:480000,transactionId:'test-booking-unit',bookingId:'00000000-0000-4000-8000-000000000993' }
for (const consent of ['essential','analytics','all']) {
  const b = browser(consent); const analytics = b.load('lib/googleAnalytics.ts')
  analytics.trackTicketBookingCompleted(input)
  analytics.trackTicketBookingCompleted(input)
  assert.equal(b.calls.filter(c=>c[1]==='booking_completed').length, consent==='essential'?0:1)
  assert.equal(b.scripts.length, consent==='all'?1:0)
  if (consent==='all') {
    const events=b.context.window.oaiq.q.filter(c=>c[0]==='measure'&&c[1]==='appointment_scheduled')
    assert.equal(events.length,1)
    assert.equal(events[0][3].event_id,'booking:thao_dien:' + input.bookingId)
    assert.equal(JSON.stringify(events).includes(input.bookingId),true)
    assert.equal(events[0][2].amount,undefined) // Booking is not a payment.
    b.load('lib/openAiAds.ts').syncOpenAiMeasurement(false)
    assert.equal(b.context.window.oaiq.q.at(-1)[0],'consent')
    assert.equal(b.context.window.oaiq.q.at(-1)[1],false)
  }
}
for (const path of ['/staff','/hr','/admin','/auth/zalo']) {
  const b=browser('all',path); b.load('lib/openAiAds.ts').syncOpenAiMeasurement(true)
  assert.equal(b.scripts.length,0)
}
{
  const b=browser(); const a=b.load('lib/googleAnalytics.ts')
  a.trackTicketBookingCompleted({...input,transactionId:''})
  assert.equal(b.calls.length,0); assert.equal(b.scripts.length,0)
  b.context.window.gtag=()=>{throw Error('tracker unavailable')}
  assert.doesNotThrow(()=>a.trackTicketBookingCompleted(input))
}
console.log('PASS: booking success event, venue, consent, deduplication, private-route exclusion, revocation, and failure isolation')

for (const consent of ['essential','analytics','all']) {
 const b=browser(consent); const a=b.load('lib/googleAnalytics.ts');
 a.trackTicketCheckoutStarted(input);
 const events=(b.context.window.oaiq?.q??[]).filter(c=>c[0]==='measure'&&c[1]==='checkout_started');
 assert.equal(events.length,consent==='all'?1:0);
 if(consent==='all') {
  assert.equal(events[0][2].type,'contents');
  assert.equal(events[0][2].contents[0].id,'ticket_thao_dien_individual');
  assert.equal(events[0][2].amount,undefined);
 }
 assert.equal((b.context.window.oaiq?.q??[]).filter(c=>c[1]==='appointment_scheduled').length,0);
}
console.log('PASS: checkout consent, venue content, no payment claims or premature booking conversion');

{
  const b = browser()
  const pixel = b.load('lib/openAiAds.ts')
  pixel.measureOpenAiTicketView('thao_dien', 'birthday')
  pixel.measureOpenAiTicketView('thao_dien', 'birthday')
  pixel.measureOpenAiTicketView('ha_do_centrosa', 'individual')
  const queue = b.context.window.oaiq.q
  assert.equal(queue.filter(call => call[1] === 'contents_viewed').length, 2)

  const contact = { email: ' Customer@Example.com ', phone: '+84 901 234 567', id: 'Account-123' }
  const digest = value => createHash('sha256').update(value).digest('hex')
  await pixel.measureOpenAiCheckout('thao_dien', 'individual', contact)
  await Promise.all([
    pixel.measureOpenAiBooking(input.bookingId, 'thao_dien', contact),
    pixel.measureOpenAiBooking(input.bookingId, 'thao_dien', contact),
  ])
  for (const event of ['checkout_started', 'appointment_scheduled']) {
    const index = queue.findIndex(call => call[1] === event)
    const user = queue[index - 1][1].user
    assert.equal(user.email_sha256, digest('customer@example.com'))
    assert.equal(user.phone_number_sha256, digest('84901234567'))
    assert.equal(user.external_id_sha256, digest('Account-123'))
    assert.equal(queue[index - 1][1].pixelId, undefined)
    assert.equal(Object.keys(queue[index + 1][1].user).length, 0)
    assert.equal(queue.filter(call => call[1] === event).length, 1)
  }
  assert.equal(JSON.stringify(queue).includes('Example.com'), false)
  assert.equal(JSON.stringify(queue).includes('Account-123'), false)
  const pending = pixel.measureOpenAiCheckout('thao_dien', 'individual', contact)
  b.context.document.cookie = 'vrena-cookie-consent=analytics'
  await pending
  assert.equal(queue.filter(call => call[1] === 'checkout_started').length, 1)
  b.context.document.cookie = 'vrena-cookie-consent=all'
  await pixel.measureOpenAiCheckout('thao_dien', 'individual', contact)
  assert.equal(queue.filter(call => call[1] === 'checkout_started').length, 2)
  assert.equal(queue.filter(call => call[0] === 'init' && call[1].user?.email_sha256).length, 2)
}
console.log('PASS: ticket views, scoped browser matching, hashing, concurrent deduplication, and consent revocation')
