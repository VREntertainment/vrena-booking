export function GET() {
  return Response.json(
    { error: 'VRena Results Capture updates have been retired.' },
    { status: 410, headers: { 'Cache-Control': 'no-store' } },
  )
}
