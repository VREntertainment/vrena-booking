import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import vm from 'node:vm'
import { createRequire } from 'node:module'
const packageRequire = createRequire(import.meta.url)
import ts from 'typescript'

const calls = [], tasks = [], logs = []
let rpcResult = { data: null, error: null }
let clientOptions
let authLookups = 0
let anonymousAuth = false
let profile = { email: ' Booking@Example.com ', phone: '+84908765432', birthday: '1990-01-01' }
const env = { NEXT_PUBLIC_SUPABASE_URL: 'https://test.invalid', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test', OPENAI_ADS_CAPI_KEY: 'test-only', NEXT_PUBLIC_SITE_URL: 'https://booking.vre-vietnam.com', TRUSTED_CLIENT_IP_HEADER: 'x-vercel-forwarded-for' }
const context = vm.createContext({ URL, Headers, Response, AbortSignal, Date, Set, Promise,
  setTimeout: fn => setTimeout(fn, 0), fetch: async (...args) => { calls.push(args); return new Response('{}') },
  process: { env }, console: { info: (...args) => logs.push(args), warn: (...args) => logs.push(args) },
})
const modules = new Map()
function load(file) {
  file = resolve(file)
  if (modules.has(file)) return modules.get(file)
  const exports = {}; modules.set(file, exports)
  const require = name => {
    if (name === 'server-only') return {}
    if (name === 'node:net') return { isIP: value => value === '203.0.113.1' ? 4 : 0 }
    if (name === 'next/server') return { after: task => tasks.push(task), NextResponse: { json: (body, options) => Response.json(body, options) } }
    if (name === '@supabase/supabase-js') return { createClient: (_url, key, options) => {
      assert.equal(key, 'test'); clientOptions = options
      return {
        rpc: async (name, args) => { calls.push({ name, args }); return rpcResult },
        from: table => {
          assert.equal(table, 'profiles')
          return { select: () => ({ eq: (_column, id) => {
            assert.equal(id, 'Account-123')
            return { maybeSingle: async () => ({ data: profile }) }
          } }) }
        },
        auth: { getUser: async jwt => {
          assert.equal(jwt, 'user-jwt')
          authLookups += 1
          return { data: { user: { email: ' Account@Example.com ', id: 'Account-123', is_anonymous: anonymousAuth } }, error: null }
        } },
      }
    } }
    if (!name.startsWith('.') && !name.startsWith('@/')) return packageRequire(name)
    const target = name.startsWith('@/') ? resolve(name.slice(2)) : resolve(dirname(file), name)
    return load(target.endsWith('.ts') ? target : target + '.ts')
  }
  const source = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  vm.runInContext('(function(exports, require) {' + source + '\n})', context)(exports, require)
  return exports
}
const { POST } = load('app/api/bookings/tickets/route.ts')
const { sendOpenAiBooking } = load('lib/server/openAiConversions.ts')
const booking = { session_id: '00000000-0000-4000-8000-000000000993', ticket_reference: 'QA-UNIT', ticket_status: 'confirmed' }
const fixtureProof = 'a'.repeat(64)
function request(name, consent = 'all', extras = {}, bodyExtras = {}) {
  const guest = name === 'create_guest_ticket_booking' || (name === 'create_cafe_ticket_booking_request' && extras.authorization === '')
  const headers = new Headers({ origin: 'https://booking.vre-vietnam.com', cookie: `vrena-cookie-consent=${consent}; vrena-openai-ads-matching=1; __oppref=opaque%2Fvalue; __obref=browser-ref`, 'user-agent': 'QA', authorization: guest ? '' : 'Bearer user-jwt', 'x-vercel-forwarded-for': '203.0.113.1', ...extras })
  return { headers, nextUrl: new URL('https://booking.vre-vietnam.com/api/bookings/tickets'), text: async () => JSON.stringify({ name, args: { p_player_count: 2, p_guest_phone: '+84901234567', p_guest_email: 'customer@example.com' }, sourceUrl: 'https://booking.vre-vietnam.com/tickets?phone=secret#private', ...(guest ? { emailProof: fixtureProof } : {}), ...bodyExtras }) }
}
for (const [rpc, venue] of [['create_guest_ticket_booking','ha_do_centrosa'], ['create_ticket_booking','ha_do_centrosa'], ['create_cafe_ticket_booking_request','thao_dien']]) {
  for (const result of [{data:null,error:{message:'capacity unavailable'}}, {data:{...booking,ticket_status:'pending'},error:null}, {data:{...booking,session_id:''},error:null}, {data:{...booking,ticket_reference:''},error:null}]) {
    tasks.length = 0; rpcResult = result
    await POST(request(rpc))
    assert.equal(tasks.length, 0, 'failed or unconfirmed bookings never schedule CAPI')
  }
  for (const consent of ['essential','analytics','all']) {
    tasks.length = 0; calls.length = 0; rpcResult = {data:booking,error:null}
    const result = await POST(request(rpc, consent))
    assert.deepEqual((await result.json()).data, booking)
    assert.equal(calls.length,1,'booking response does not wait for conversion HTTP')
    const isGuest = rpc === 'create_guest_ticket_booking'
    assert.equal(clientOptions.global.headers.Authorization, isGuest ? undefined : 'Bearer user-jwt')
    assert.equal(clientOptions.global.headers['x-vrena-guest-email-proof'], isGuest ? fixtureProof : undefined)
    authLookups = 0
    await tasks[0]()
    assert.equal(authLookups, consent === 'all' && rpc !== 'create_guest_ticket_booking' ? 1 : 0)
    assert.equal(calls.length,consent === 'all' ? 2 : 1)
    if (consent === 'all') {
      const payload = JSON.parse(calls[1][1].body)
      const event = payload.events[0]
      assert.equal(event.id, `booking:${venue}:${booking.session_id}`)
      assert.equal(event.source_url,'https://booking.vre-vietnam.com/tickets')
      assert.equal(event.oppref,'opaque%2Fvalue')
      assert.equal(event.user.obref,'browser-ref')
      assert.equal(event.type,'appointment_scheduled')
      assert.equal(event.user.ip_address,'203.0.113.1')
      const guest = rpc === 'create_guest_ticket_booking'
      const digest = value => createHash('sha256').update(value).digest('hex')
      assert.equal(event.user.emails_sha256[0], digest(guest ? 'customer@example.com' : 'booking@example.com'))
      assert.equal(event.user.phone_numbers_sha256[0], digest(guest ? '84901234567' : '84908765432'))
      assert.equal(event.user.external_ids_sha256?.[0], guest ? undefined : digest('Account-123'))
      assert.equal(calls[1][1].body.includes('@example.com'), false)
      assert.equal(calls[1][1].body.includes('Account-123'), false)
      assert.equal(calls[1][1].body.includes(fixtureProof), false)
      assert.equal(payload.validate_only,undefined)
    }
  }
}
tasks.length = 0
calls.length = 0
await POST(request('create_cafe_ticket_booking_request', 'all', { authorization: '' }))
await tasks[0]()
assert.equal(JSON.parse(calls[1][1].body).events[0].user.emails_sha256[0], createHash('sha256').update('customer@example.com').digest('hex'))
tasks.length = 0
calls.length = 0
await POST(request('create_ticket_booking', 'all', { cookie: 'vrena-cookie-consent=all' }))
authLookups = 0
await tasks[0]()
assert.equal(authLookups, 0)
assert.equal(JSON.parse(calls[1][1].body).events[0].user.emails_sha256, undefined)

profile = { ...profile, birthday: '2011-01-01' }
tasks.length = 0
calls.length = 0
await POST(request('create_ticket_booking'))
await tasks[0]()
const minorUser = JSON.parse(calls[1][1].body).events[0].user
assert.equal(minorUser.emails_sha256, undefined)
assert.equal(minorUser.phone_numbers_sha256, undefined)
assert.equal(minorUser.external_ids_sha256, undefined)

calls.length = 0
tasks.length = 0
assert.equal((await POST(request('create_guest_ticket_booking', 'all', {}, { emailProof: undefined }))).status, 400)
assert.equal(calls.length, 0, 'an unverified guest does not call a booking RPC')
assert.equal(tasks.length, 0, 'an unverified guest does not generate measurement')

anonymousAuth = true
assert.equal((await POST(request('create_cafe_ticket_booking_request', 'essential', {}, { emailProof: fixtureProof }))).status, 200)
assert.equal(clientOptions.global.headers.Authorization, undefined, 'an anonymous Auth identity uses the guest checkout')
assert.equal(clientOptions.global.headers['x-vrena-guest-email-proof'], fixtureProof)
anonymousAuth = false
tasks.length = 0
calls.length = 0
assert.equal((await POST(request('delete_session'))).status,400)
assert.equal((await POST(request('create_ticket_booking','all',{origin:'https://evil.invalid'}))).status,403)
assert.equal(calls.length,0)
const input = { bookingId: booking.session_id, venue: 'thao_dien', timestampMs: Date.now(), headers:request('').headers, requestOrigin:'https://vrena-booking.vercel.app', sourceUrl:'https://evil.invalid/tickets?token=x' }
let attempts = []
await sendOpenAiBooking(input, async (_url, options) => { attempts.push(JSON.parse(options.body)); return new Response('{}', {status: attempts.length < 3 ? 503 : 200}) })
assert.equal(attempts.length,3)
assert.equal(JSON.stringify(attempts[0]),JSON.stringify(attempts[2]),'retries reuse event ID and timestamp')
assert.equal(attempts[0].events[0].source_url,'https://booking.vre-vietnam.com/tickets')
attempts = []
await sendOpenAiBooking(input, async () => { attempts.push(1); return new Response('{}',{status:401}) })
assert.equal(attempts.length,1,'auth rejection is not retried')
await assert.doesNotReject(sendOpenAiBooking(input,async()=>{throw Error('network failure')}))
env.OPENAI_ADS_CAPI_KEY = ''
await sendOpenAiBooking(input,async()=>{assert.fail('missing credential must skip')})
assert.equal(JSON.stringify(logs).includes('opaque'),false)
assert.equal(JSON.stringify(logs).includes('test-only'),false)
console.log('PASS: both venues, guest/account auth, committed-only dispatch, consent, matching, source sanitization, retry dedupe, failure isolation, RPC allowlist, origin protection')
