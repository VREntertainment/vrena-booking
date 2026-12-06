import assert from 'node:assert/strict'
import test from 'node:test'
import { OPTIONS, POST } from '../app/api/zalo/attendance/route.ts'

const attendanceEndpoint = 'https://booking.example.invalid/api/zalo/attendance'
const zaloOrigin = 'https://h5.zdn.vn'

test('retired attendance returns a terminal status to ordinary Zalo clients', async () => {
  const response = await POST(new Request(attendanceEndpoint, {
    method: 'POST',
    headers: { origin: zaloOrigin },
  }))
  assert.equal(response.status, 410)
  assert.deepEqual(await response.json(), {
    error: 'Employee attendance has been retired.',
    code: 'ATTENDANCE_RETIRED',
  })
  assert.equal(response.headers.get('access-control-allow-origin'), zaloOrigin)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('vary'), 'Origin')
})

test('legacy Zalo preflight still permits the client to receive the retirement status', async () => {
  const response = await OPTIONS(new Request(attendanceEndpoint, {
    method: 'OPTIONS',
    headers: { origin: zaloOrigin },
  }))
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('access-control-allow-origin'), zaloOrigin)
  assert.equal(response.headers.get('access-control-allow-methods'), 'POST, OPTIONS')
})

test('unrelated web origins do not receive CORS access', async () => {
  const headers = { origin: 'https://unrelated.example.invalid' }
  const preflight = await OPTIONS(new Request(attendanceEndpoint, { method: 'OPTIONS', headers }))
  const response = await POST(new Request(attendanceEndpoint, { method: 'POST', headers }))
  assert.equal(preflight.status, 403)
  assert.equal(response.status, 403)
  assert.equal(preflight.headers.get('access-control-allow-origin'), null)
  assert.equal(response.headers.get('access-control-allow-origin'), null)
})
