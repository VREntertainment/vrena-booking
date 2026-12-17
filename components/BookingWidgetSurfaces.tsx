'use client'

import dynamic from 'next/dynamic'
import AppLoadingState from './AppLoadingState'
import type { CreateSessionViewProps } from './CreateSessionView'
import type { TournamentControlPanelProps } from './TournamentControlPanel'


export const RichNotesEditor = dynamic(() => import('./RichNotesEditor'), { ssr: false })
export const ShortDateInput = dynamic(() => import('./ShortDateInput'), { ssr: false })
export const TicketBookingView = dynamic(() => import('./TicketBookingView'), {
  ssr: false,
  loading: () => <AppLoadingState className="section tickets-section" />,
})
export const GameGuideModal = dynamic(() => import('./GameGuideModal'), { ssr: false })
export const CreateSessionView = dynamic<CreateSessionViewProps>(() => import('./CreateSessionView'), {
  ssr: false,
  loading: () => <AppLoadingState />,
})
export const BookingProfileView = dynamic(() => import('./BookingProfileView'), {
  ssr: false,
  loading: () => <AppLoadingState className="section profile-section" />,
})
export const StaffCalendarBookingDialog = dynamic(() => import('./StaffCalendarBookingDialog'), { ssr: false })
export const StaffEmployeeAccess = dynamic(() => import('./StaffEmployeeAccess'), { ssr: false })

export const StaffConsole = dynamic(() => import('./StaffConsole'), {
  ssr: false,
  loading: () => <AppLoadingState className="section staff-console" />,
})
export const LoginPromptModal = dynamic(() => import('./SessionModals').then((module) => module.LoginPromptModal), { ssr: false })
export const TariffPaymentModal = dynamic(() => import('./SessionModals').then((module) => module.TariffPaymentModal), { ssr: false })
export const CheckInModal = dynamic(() => import('./SessionModals').then((module) => module.CheckInModal), { ssr: false })
export const TournamentControlPanel = dynamic<TournamentControlPanelProps>(() => import('./TournamentControlPanel'), {
  ssr: false,
  loading: () => <AppLoadingState className="tournament-desk" compact />,
})
