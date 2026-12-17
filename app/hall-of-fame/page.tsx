import { redirect } from 'next/navigation'

export default async function LegacyBookingLink({ searchParams }: { searchParams: Promise<{ venue?: string }> }) {
  const { venue } = await searchParams
  redirect('/tickets?venue=' + (venue === 'cafe-des-stagiaires' ? venue : 'ha-do-centrosa'))
}
