import type { AppView } from '../components/AppSidebar'

export const publicAppRoutes = {
  tickets: '/tickets',
  create: '/create-session',
  profile: '/profile',
  hr: '/hr',
  staff: '/staff',
} satisfies Record<AppView, string>

export const indexableAppViews: AppView[] = ['tickets']

export function appRouteForView(view: AppView) {
  return publicAppRoutes[view]
}
