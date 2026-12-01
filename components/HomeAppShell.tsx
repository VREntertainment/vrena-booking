'use client'

import { centreMallVenue } from '../lib/centreMallEvent'

import dynamic from 'next/dynamic'
import { usePathname, useSearchParams } from 'next/navigation'
import { Suspense, useCallback, useEffect, useRef } from 'react'
import { birthdayPackageById } from '../lib/birthdayPackages'
import { calendarNavigation } from '../lib/bookingCalendar'
import { appRouteForView, publicAppRoutes } from '../lib/appRoutes'
import BrandLoader from './BrandLoader'
import { getRequestedLanguage } from '../lib/i18n/detectLanguage'
import type { AppView } from './AppSidebar'

const BookingWidget = dynamic(() => import('./BookingWidget'), {
  ssr: false,
  loading: () => (
    <main className="app-route-loader">
      <BrandLoader />
    </main>
  ),
})

type HomeAppShellProps = {
  initialView?: AppView
}

export default function HomeAppShell({ initialView = 'tickets' }: HomeAppShellProps) {
  return <Suspense fallback={<main className="app-route-loader"><BrandLoader /></main>}><RoutedAppShell initialView={initialView} /></Suspense>
}

function RoutedAppShell({ initialView = 'tickets' }: HomeAppShellProps) {
  const pathname = usePathname()
  const search = useSearchParams()
  const hasHandledInitialViewRef = useRef(false)
  const restoringHistoryRef = useRef<string | null>(null)
  const pendingNavigationRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    // Let the workspace consume Back/Forward before writing its next URL.
    const restore = () => { restoringHistoryRef.current = window.location.pathname + window.location.search }
    window.addEventListener('popstate', restore, true)
    return () => {
      window.removeEventListener('popstate', restore, true)
      if (pendingNavigationRef.current) clearTimeout(pendingNavigationRef.current)
    }
  }, [])

  const handleActiveViewChange = useCallback((view: AppView, query?: string) => {
    if (!hasHandledInitialViewRef.current) {
      hasHandledInitialViewRef.current = true
      return
    }

    if (pendingNavigationRef.current) clearTimeout(pendingNavigationRef.current)
    // Next can flush effects inside its popstate listener. Wait for all history
    // listeners to restore the workspace before deciding whether to write a URL.
    pendingNavigationRef.current = setTimeout(() => {
      const nextPath = view === 'tickets' && new URLSearchParams(query).get('birthday') === '1' ? '/tickets/birthday' : appRouteForView(view)
      const nextSearch = new URLSearchParams(query)
      const requestedLanguage = getRequestedLanguage(window.location.search)
      if (requestedLanguage) nextSearch.set('lang', requestedLanguage)
      const nextUrl = nextSearch.size ? `${nextPath}?${nextSearch}` : nextPath
      if (restoringHistoryRef.current) {
        const restored = new URL(restoringHistoryRef.current, window.location.origin)
        const next = new URL(nextUrl, window.location.origin)
        const sameBirthday = restored.pathname === '/tickets/birthday' && next.pathname === restored.pathname
          && (restored.searchParams.get('package') || 'mini-mission') === next.searchParams.get('package')
          && (restored.searchParams.get('venue') || 'ha-do-centrosa') === next.searchParams.get('venue')
        if (nextUrl === restoringHistoryRef.current || sameBirthday) restoringHistoryRef.current = null
        return
      }
      if (nextPath !== window.location.pathname || (query !== undefined && window.location.search !== (nextSearch.size ? `?${nextSearch}` : ''))) {
        window.history.pushState(null, '', nextUrl)
      }
    }, 0)
  }, [])

  const routedInitialView = pathname === '/tickets/birthday'
    ? 'tickets'
    : Object.entries(publicAppRoutes).find(([, path]) => path === pathname)?.[0] as AppView | undefined

  return (
    <BookingWidget
      initialView={routedInitialView || initialView}
      initialCentreMallSelected={pathname === '/tickets' && search.get('venue') === centreMallVenue}
      initialBookingVenue={search.get('venue') === 'cafe-des-stagiaires' ? 'cafe-des-stagiaires' : 'ha-do-centrosa'}
      initialBirthdayPackageId={pathname === '/tickets/birthday' ? (birthdayPackageById(search.get('package'))?.id ?? (search.get('package') === 'custom' ? 'custom' : 'mini-mission')) : undefined}
      initialCalendarNavigation={calendarNavigation(search.toString())}
      onActiveViewChange={handleActiveViewChange}
      restoreStoredView={pathname === '/'}
    />
  )
}
