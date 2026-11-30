import { ShareLanguageButton, type ShareLanguage } from './ShareLanguageButton'
import { BriefcaseBusiness, CalendarDays, Images, PanelLeftClose, PanelLeftOpen, ShieldCheck, Share, UserRound, Ticket, Trophy, UsersRound } from 'lucide-react'
import Link from 'next/link'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { CUSTOMER_SOCIAL_FEATURES_ENABLED } from '../lib/customerExperience'
import { bookingExperienceCopy } from '../lib/bookingExperienceCopy'
import { publicAppRoutes } from '../lib/appRoutes'
import { languageOptions, type LanguageCode } from '../lib/i18n/languages'
import { storeLanguage } from '../lib/i18n/detectLanguage'
import type { TranslationMap } from '../lib/i18n/loadTranslation'
import { vrenaGalleryUrl } from '../lib/siteMetadata'
import ContactChannels from './ContactChannels'

export type AppView = 'sessions' | 'tickets' | 'create' | 'leaderboard' | 'clubs' | 'profile' | 'hr' | 'staff'

type AppSidebarProps = {
  activeView: AppView
  canAccessHrConsole: boolean
  canAccessStaffConsole: boolean
  isChampion: boolean
  language: LanguageCode
  navigationCollapsed: boolean
  onLanguageChange: (language: LanguageCode) => void
  onNavigationCollapsedChange: (collapsed: boolean) => void
  onShareApp: (language: ShareLanguage) => void | Promise<void>
  onViewChange: (view: AppView) => void
  profileAvatar: ReactNode
  profileAvatarStyle?: CSSProperties
  profileSubtitle: string
  profileTitle: string
  sharedApp: boolean
  text: TranslationMap
}

function ShareSymbol() {
  return <Share aria-hidden="true" className="share-symbol-icon" size={26} strokeWidth={2.2} />
}

export default function AppSidebar({
  activeView,
  canAccessHrConsole,
  canAccessStaffConsole,
  isChampion,
  language,
  navigationCollapsed,
  onLanguageChange,
  onNavigationCollapsedChange,
  onShareApp,
  onViewChange,
  profileAvatar,
  profileAvatarStyle,
  profileSubtitle,
  profileTitle,
  sharedApp,
  text,
}: AppSidebarProps) {
  const bookingCopy = bookingExperienceCopy(language)
  const [languagePickerOpen, setLanguagePickerOpen] = useState(false)
  const collapseLabel = language === 'vi' ? 'Thu gọn menu' : 'Collapse navigation'
  const expandLabel = language === 'vi' ? 'Mở rộng menu' : 'Expand navigation'

  function selectLanguage(nextLanguage: LanguageCode) {
    onLanguageChange(nextLanguage)
    storeLanguage(nextLanguage)
    setLanguagePickerOpen(false)
  }

  return (
    <aside className={['console-sidebar', navigationCollapsed && 'console-sidebar-collapsed', !CUSTOMER_SOCIAL_FEATURES_ENABLED && 'booking-focused-sidebar'].filter(Boolean).join(' ')}>
      <button
        aria-expanded={!navigationCollapsed}
        aria-label={navigationCollapsed ? expandLabel : collapseLabel}
        className="console-sidebar-toggle"
        title={navigationCollapsed ? expandLabel : collapseLabel}
        type="button"
        onClick={() => onNavigationCollapsedChange(!navigationCollapsed)}
      >
        {navigationCollapsed ? <PanelLeftOpen aria-hidden="true" size={17} /> : <PanelLeftClose aria-hidden="true" size={17} />}
      </button>
      <div>
        <div className="app-title-row">
          <a className="brand-logo" href="https://www.vre-vietnam.com" target="_blank" rel="noreferrer" aria-label="VRena Vietnam">
            <picture className="brand-logo-full">
              <source media="(prefers-color-scheme: dark)" srcSet="/brand/vrena-logo-full-dark.svg" />
              <img src="/brand/vrena-logo-full-light.svg" alt="VRena" width="4886" height="1000" />
            </picture>
            <picture className="brand-logo-mark">
              <source media="(prefers-color-scheme: dark)" srcSet="/brand/vrena-mark-dark.svg" />
              <img src="/brand/vrena-mark-light.svg" alt="" width="1000" height="1000" />
            </picture>
          </a>
          <div className="language-picker">
            <button
              aria-expanded={languagePickerOpen}
              aria-label={text.language}
              type="button"
              onClick={() => setLanguagePickerOpen((open) => !open)}
            >
              {language.toUpperCase()}
            </button>
            {languagePickerOpen && (
              <div className="language-menu">
                {languageOptions.map((item) => (
                  <button
                    className={language === item ? 'active' : ''}
                    key={item}
                    aria-pressed={language === item}
                    type="button"
                    onClick={() => selectLanguage(item)}
                  >
                    {item.toUpperCase()}
                  </button>
                ))}
              </div>
            )}
          </div>
          {CUSTOMER_SOCIAL_FEATURES_ENABLED && <ShareLanguageButton
            language={language}
            aria-label={sharedApp ? text.shared : text.shareApp}
            className={sharedApp ? 'share-button app-share copied' : 'share-button app-share'}
            title={sharedApp ? text.shared : text.shareApp}
            onShare={onShareApp}
          >
            <ShareSymbol />
          </ShareLanguageButton>}
        </div>
        <h1 className="sr-only">VRena Booking</h1>
        <p className="muted">{text.tagline}</p>
      </div>

      <Link className={activeView === 'profile' ? 'profile-chip active' : 'profile-chip'} data-tour="profile-card" href={publicAppRoutes.profile} title={profileTitle} onClick={() => onViewChange('profile')}>
        <div className="avatar" style={profileAvatarStyle}>
          {profileAvatar}
          {CUSTOMER_SOCIAL_FEATURES_ENABLED && isChampion && <span className="champion-badge"><Trophy aria-hidden="true" size={16} /></span>}
        </div>
        <div>
          <strong>{profileTitle}</strong>
          <span>{CUSTOMER_SOCIAL_FEATURES_ENABLED ? profileSubtitle : bookingCopy.accountHint}</span>
        </div>
      </Link>

      <div className={CUSTOMER_SOCIAL_FEATURES_ENABLED ? "tabs" : "tabs booking-focused-tabs"}>
        {CUSTOMER_SOCIAL_FEATURES_ENABLED && <Link className={activeView === 'sessions' || activeView === 'create' ? 'tab active' : 'tab'} href={publicAppRoutes.sessions} title={text.sessions} onClick={() => onViewChange('sessions')}>
          <CalendarDays aria-hidden="true" className="sidebar-tab-icon" size={18} strokeWidth={2.3} />
          <span className="sidebar-tab-label">{text.sessions}</span>
        </Link>}
        <Link aria-current={activeView === 'tickets' ? 'page' : undefined} className={activeView === 'tickets' ? 'tab sidebar-book-tab active' : 'tab sidebar-book-tab'} data-tour="tickets-tab" href={publicAppRoutes.tickets} title={text.tickets} onClick={() => onViewChange('tickets')}>
          <Ticket aria-hidden="true" className="sidebar-tab-icon" size={18} strokeWidth={2.3} />
          <span className="sidebar-tab-label">{text.tickets}</span>
          {!CUSTOMER_SOCIAL_FEATURES_ENABLED && <span className="sidebar-mobile-book-label">{language === 'en' ? 'Book' : bookingCopy.book}</span>}
        </Link>
        {CUSTOMER_SOCIAL_FEATURES_ENABLED && <Link className={activeView === 'leaderboard' ? 'tab active' : 'tab'} data-tour="hall-of-fame-tab" href={publicAppRoutes.leaderboard} title={text.hallOfFame} onClick={() => onViewChange('leaderboard')}>
          <Trophy aria-hidden="true" className="sidebar-tab-icon" size={18} strokeWidth={2.3} />
          <span className="sidebar-tab-label">{text.hallOfFame}</span>
        </Link>}
        {CUSTOMER_SOCIAL_FEATURES_ENABLED && <Link className={activeView === 'clubs' ? 'tab active' : 'tab'} data-tour="clubs-tab" href={publicAppRoutes.clubs} title={text.clubs} onClick={() => onViewChange('clubs')}>
          <UsersRound aria-hidden="true" className="sidebar-tab-icon" size={18} strokeWidth={2.3} />
          <span className="sidebar-tab-label">{text.clubs}</span>
        </Link>}
        {CUSTOMER_SOCIAL_FEATURES_ENABLED && <a className="tab sidebar-gallery-tab" href={vrenaGalleryUrl} target="_blank" rel="noreferrer" title={text.galleryLink}>
          <Images aria-hidden="true" className="sidebar-tab-icon" size={18} strokeWidth={2.3} />
          <span className="sidebar-tab-label">{text.galleryLink}</span>
        </a>}
        {!CUSTOMER_SOCIAL_FEATURES_ENABLED && <Link aria-current={activeView === 'profile' ? 'page' : undefined} className={activeView === 'profile' ? 'tab sidebar-account-tab active' : 'tab sidebar-account-tab'} href={publicAppRoutes.profile} onClick={() => onViewChange('profile')}>
          <UserRound aria-hidden="true" className="sidebar-tab-icon" size={18} /><span className="sidebar-tab-label">{bookingCopy.account}</span>
        </Link>}
        {canAccessStaffConsole && (
          <Link className={activeView === 'staff' ? 'tab sidebar-staff-tab active' : 'tab sidebar-staff-tab'} href={publicAppRoutes.staff} title={language === 'vi' ? 'Nhân viên' : 'Staff'} onClick={() => onViewChange('staff')}>
            <ShieldCheck aria-hidden="true" className="sidebar-tab-icon" size={18} strokeWidth={2.3} />
            <span className="sidebar-tab-label">{language === 'vi' ? 'Nhân viên' : 'Staff'}</span>
          </Link>
        )}
        {canAccessHrConsole && (
          <Link className={activeView === 'hr' ? 'tab sidebar-staff-tab sidebar-hr-tab active' : 'tab sidebar-staff-tab sidebar-hr-tab'} href={publicAppRoutes.hr} title={language === 'vi' ? 'Quyền nhân viên' : 'Employee Access'} onClick={() => onViewChange('hr')}>
            <BriefcaseBusiness aria-hidden="true" className="sidebar-tab-icon" size={18} strokeWidth={2.3} />
            <span className="sidebar-tab-label">{language === 'vi' ? 'Quyền nhân viên' : 'Employee Access'}</span>
          </Link>
        )}
      </div>

      <div className="shop-contact">
        <strong>VRena Vietnam</strong>
        <a href="https://www.vre-vietnam.com" target="_blank" rel="noreferrer">www.vre-vietnam.com</a>
        <a href="mailto:contact@vre-vietnam.com">contact@vre-vietnam.com</a>
        <ContactChannels label={text.contactUs} />
        <span id="vrena-booking-privacy-choices-slot" />
      </div>
    </aside>
  )
}
