import type { AppView } from '../components/AppSidebar'

export function customerView(view: string): AppView {
  switch (view) {
    case 'create':
    case 'staff':
    case 'hr':
    case 'profile':
      return view
    default:
      return 'tickets'
  }
}
