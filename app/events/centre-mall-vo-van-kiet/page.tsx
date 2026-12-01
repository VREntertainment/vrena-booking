import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { detectLanguageFromLocale } from '@/lib/i18n/detectLanguage'
import { isLanguageCode } from '@/lib/i18n/languages'
import CentreMallBooking from './CentreMallBooking'

export const metadata: Metadata = {
  title: 'Centre Mall Võ Văn Kiệt | VRena Booking',
  description: 'Reserve a 15-minute VRena session at Centre Mall Võ Văn Kiệt, 1–3 January 2027.',
}

export default async function CentreMallPage({ searchParams }: {
  searchParams: Promise<{ lang?: string | string[]; staff?: string }>
}) {
  const { lang, staff } = await searchParams
  const requested = typeof lang === 'string' ? lang.toLowerCase().split('-')[0] : null
  const detected = detectLanguageFromLocale((await headers()).get('accept-language')?.split(',')[0])
  return <CentreMallBooking language={requested && isLanguageCode(requested) ? requested : detected} explicitLanguage={Boolean(isLanguageCode(requested))} staff={staff === '1'} />
}
