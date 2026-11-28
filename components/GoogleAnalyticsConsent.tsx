'use client'

import Script from 'next/script'
import { syncOpenAiMeasurement } from '../lib/openAiAds'
import { hasOpenAiAdsMatchingConsent } from '../lib/openAiAdsEvent'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import {
  CONSENT_CHANGE_EVENT,
  GOOGLE_ANALYTICS_ID,
  consentStates,
  readConsentChoice,
  writeConsentChoice,
  type ConsentChoice,
} from '../lib/googleAnalytics'
import { LANGUAGE_CHANGE_EVENT, getInitialLanguage } from '../lib/i18n/detectLanguage'
import type { LanguageCode } from '../lib/i18n/languages'
import styles from './google-analytics-consent.module.css'

const INTERNAL_PATH = /^\/(staff|hr|admin)(\/|$)/
const TICKET_SETTINGS_SLOT_ID = 'vrena-ticket-privacy-choices-slot'
const DESKTOP_FOOTER_SETTINGS_SLOT_ID = 'vrena-booking-privacy-choices-slot'
const MOBILE_FOOTER_SETTINGS_SLOT_ID = 'vrena-booking-mobile-privacy-choices-slot'

type ConsentCopy = {
  title: string
  body: string
  essential: string
  analytics: string
  all: string
  settings: string
  privacy: string
  privacyHref: string
}

const matchingDisclosure: Record<LanguageCode, string> = {
  en: 'If you allow all, VRena may share hashed email, phone number and account ID with OpenAI to measure whether its ads lead to bookings.',
  vi: 'Nếu bạn cho phép tất cả, VRena có thể chia sẻ mã băm của email, số điện thoại và ID tài khoản với OpenAI để đo lường lượt đặt chỗ từ quảng cáo.',
  zh: '如果您选择全部允许，VRena 可能会向 OpenAI 提供经过哈希处理的电子邮件地址、电话号码和账户 ID，以衡量广告带来的预约。',
  ko: '모두 허용하면 VRena는 광고를 통한 예약을 측정하기 위해 해시 처리된 이메일 주소, 전화번호 및 계정 ID를 OpenAI와 공유할 수 있습니다.',
  ja: 'すべて許可すると、VRena は広告経由の予約を測定するため、ハッシュ化したメールアドレス、電話番号、アカウント ID を OpenAI に共有する場合があります。',
  fr: 'Si vous autorisez tout, VRena peut transmettre à OpenAI votre e-mail, votre numéro de téléphone et votre identifiant de compte sous forme hachée pour mesurer les réservations issues de ses publicités.',
  de: 'Wenn Sie alles erlauben, kann VRena Ihre E-Mail-Adresse, Telefonnummer und Konto-ID in gehashter Form an OpenAI weitergeben, um Buchungen über dessen Anzeigen zu messen.',
  it: 'Se consenti tutto, VRena può condividere con OpenAI email, numero di telefono e ID dell’account in forma di hash per misurare le prenotazioni generate dalle sue inserzioni.',
}

const consentCopy: Record<LanguageCode, ConsentCopy> = {
  zh: {"title": "隐私设置", "body": "我们使用必要的 Cookie 确保预约正常运行。您可以选择允许分析和营销 Cookie，也可随时更改设置。", "essential": "仅必要 Cookie", "analytics": "仅分析 Cookie", "all": "全部允许", "settings": "隐私设置", "privacy": "隐私政策", "privacyHref": "https://www.vre-vietnam.com/zh-cn/privacy-policy"},
  en: {
    title: 'Help us improve VRena',
    body: 'Allow analytics and advertising cookies to improve booking and keep offers relevant. You can change this anytime.',
    essential: 'Essential only',
    analytics: 'Analytics only',
    all: 'Allow all',
    settings: 'Privacy choices',
    privacy: 'Learn more',
    privacyHref: 'https://vre-vietnam.com/en/privacy-policy',
  },
  vi: {
    title: 'Giúp VRena tốt hơn',
    body: 'Cho phép cookie phân tích và quảng cáo để cải thiện việc đặt chỗ và hiển thị ưu đãi phù hợp. Bạn có thể thay đổi bất cứ lúc nào.',
    essential: 'Chỉ cần thiết',
    analytics: 'Chỉ phân tích',
    all: 'Cho phép tất cả',
    settings: 'Tùy chọn riêng tư',
    privacy: 'Tìm hiểu thêm',
    privacyHref: 'https://vre-vietnam.com/vi/chinh-sach-bao-mat',
  },
  ko: {
    title: '더 나은 VRena를 위해',
    body: '분석 및 광고 쿠키를 허용하면 예약을 개선하고 더 알맞은 혜택을 안내하는 데 도움이 됩니다. 언제든 변경할 수 있습니다.',
    essential: '필수만',
    analytics: '분석만',
    all: '모두 허용',
    settings: '개인정보 설정',
    privacy: '자세히 보기',
    privacyHref: 'https://vre-vietnam.com/ko/privacy-policy',
  },
  ja: {
    title: 'VRenaの改善にご協力ください',
    body: '分析・広告Cookieを許可すると、予約体験の改善や、より関連性の高いご案内に役立ちます。設定はいつでも変更できます。',
    essential: '必須のみ',
    analytics: '分析のみ',
    all: 'すべて許可',
    settings: 'プライバシー設定',
    privacy: '詳しく見る',
    privacyHref: 'https://vre-vietnam.com/ja/privacy-policy',
  },
  fr: {
    title: 'Aidez-nous à améliorer VRena',
    body: 'Autorisez les cookies d’analyse et publicitaires pour améliorer la réservation et proposer des offres pertinentes. Modifiez votre choix à tout moment.',
    essential: 'Essentiels uniquement',
    analytics: 'Analyse uniquement',
    all: 'Tout autoriser',
    settings: 'Choix de confidentialité',
    privacy: 'En savoir plus',
    privacyHref: 'https://vre-vietnam.com/fr/politique-de-confidentialite',
  },
  de: {
    title: 'Helfen Sie uns, VRena zu verbessern',
    body: 'Erlauben Sie Analyse- und Werbe-Cookies, um Buchungen zu verbessern und passende Angebote zu zeigen. Sie können Ihre Auswahl jederzeit ändern.',
    essential: 'Nur erforderlich',
    analytics: 'Nur Analyse',
    all: 'Alle erlauben',
    settings: 'Datenschutzauswahl',
    privacy: 'Mehr erfahren',
    privacyHref: 'https://vre-vietnam.com/en/privacy-policy',
  },
  it: {
    title: 'Aiutaci a migliorare VRena',
    body: 'Consenti i cookie analitici e pubblicitari per migliorare la prenotazione e mostrare offerte pertinenti. Puoi cambiare scelta in qualsiasi momento.',
    essential: 'Solo essenziali',
    analytics: 'Solo analisi',
    all: 'Consenti tutti',
    settings: 'Scelte privacy',
    privacy: 'Scopri di più',
    privacyHref: 'https://vre-vietnam.com/en/privacy-policy',
  },
}

function subscribeToConsent(listener: () => void) {
  window.addEventListener(CONSENT_CHANGE_EVENT, listener)
  return () => window.removeEventListener(CONSENT_CHANGE_EVENT, listener)
}

function readServerConsent() {
  return 'pending' as const
}

function subscribeToLanguage(listener: () => void) {
  window.addEventListener(LANGUAGE_CHANGE_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(LANGUAGE_CHANGE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}

function readServerLanguage(): LanguageCode {
  return 'en'
}

function subscribeToFooterTarget(listener: () => void) {
  let currentTicketTarget = readTicketTarget()
  let currentDesktopTarget = readDesktopFooterTarget()
  let currentMobileTarget = readMobileFooterTarget()
  const observer = new MutationObserver(() => {
    const nextTicketTarget = readTicketTarget()
    const nextDesktopTarget = readDesktopFooterTarget()
    const nextMobileTarget = readMobileFooterTarget()
    if (nextTicketTarget === currentTicketTarget && nextDesktopTarget === currentDesktopTarget && nextMobileTarget === currentMobileTarget) return
    currentTicketTarget = nextTicketTarget
    currentDesktopTarget = nextDesktopTarget
    currentMobileTarget = nextMobileTarget
    listener()
  })
  observer.observe(document.body, { childList: true, subtree: true })
  return () => observer.disconnect()
}

function readTicketTarget() {
  return document.getElementById(TICKET_SETTINGS_SLOT_ID)
}

function readDesktopFooterTarget() {
  return document.getElementById(DESKTOP_FOOTER_SETTINGS_SLOT_ID)
}

function readMobileFooterTarget() {
  return document.getElementById(MOBILE_FOOTER_SETTINGS_SLOT_ID)
}

function readServerFooterTarget() {
  return null
}

function ensureGoogleAnalytics() {
  window.dataLayer = window.dataLayer ?? []
  window.gtag = window.gtag ?? function gtag() {
    // Google's command queue requires Arguments objects, not rest-parameter arrays.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments)
  }

  if (window.__vrenaGoogleAnalyticsConfigured) return

  window.__vrenaGoogleAnalyticsConfigured = true
  window.gtag('consent', 'default', {
    ad_personalization: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    analytics_storage: 'denied',
    wait_for_update: 500,
  })
  window.gtag('js', new Date())
  window.gtag('config', GOOGLE_ANALYTICS_ID, {
    anonymize_ip: true,
    send_page_view: false,
  })
}

function updateGoogleConsent(analyticsAllowed: boolean, marketingAllowed: boolean) {
  const analyticsConsent = analyticsAllowed ? 'granted' : 'denied'
  const advertisingConsent = marketingAllowed ? 'granted' : 'denied'

  window.gtag?.('consent', 'update', {
    analytics_storage: analyticsConsent,
    ad_storage: advertisingConsent,
    ad_user_data: advertisingConsent,
    ad_personalization: advertisingConsent,
  })
}

function trackInitialPageView(pathname: string) {
  window.gtag?.('event', 'page_view', {
    page_location: window.location.href,
    page_path: pathname,
    page_title: document.title,
  })
}

export default function GoogleAnalyticsConsent() {
  const pathname = usePathname()
  const isPublicPage = !INTERNAL_PATH.test(pathname)
  const consentChoice = useSyncExternalStore(subscribeToConsent, readConsentChoice, readServerConsent)
  const language = useSyncExternalStore(subscribeToLanguage, getInitialLanguage, readServerLanguage)
  const ticketTarget = useSyncExternalStore(subscribeToFooterTarget, readTicketTarget, readServerFooterTarget)
  const desktopFooterTarget = useSyncExternalStore(subscribeToFooterTarget, readDesktopFooterTarget, readServerFooterTarget)
  const mobileFooterTarget = useSyncExternalStore(subscribeToFooterTarget, readMobileFooterTarget, readServerFooterTarget)
  const previousAnalyticsConsent = useRef<boolean | null>(null)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const hasStoredConsent = consentChoice !== null && consentChoice !== 'pending'
  const matchingAllowed = useSyncExternalStore(
    subscribeToConsent,
    () => hasOpenAiAdsMatchingConsent(document.cookie),
    () => false,
  )
  const analyticsAllowed = isPublicPage && hasStoredConsent && consentStates[consentChoice].analytics
  const marketingAllowed = isPublicPage && hasStoredConsent && consentStates[consentChoice].marketing
  const copy = consentCopy[language]

  useEffect(() => {
    if (!isPublicPage) {
      updateGoogleConsent(false, false)
      return
    }

    ensureGoogleAnalytics()
  }, [isPublicPage])

  useEffect(() => {
    if (!window.gtag) return

    updateGoogleConsent(analyticsAllowed, marketingAllowed)
    if (analyticsAllowed && previousAnalyticsConsent.current !== true) {
      trackInitialPageView(pathname)
    }
    previousAnalyticsConsent.current = analyticsAllowed
  }, [analyticsAllowed, marketingAllowed, pathname])

  useEffect(() => {
    syncOpenAiMeasurement(marketingAllowed)
  }, [marketingAllowed, pathname])

  function saveConsent(choice: ConsentChoice) {
    writeConsentChoice(choice)
    setIsSettingsOpen(false)
  }

  const needsMatchingChoice = consentChoice === 'all' && !matchingAllowed && /^\/tickets(?:\/|$)/.test(pathname)
  const showConsentPanel = isPublicPage && (consentChoice === null || needsMatchingChoice || isSettingsOpen)
  const showSettings = isPublicPage && hasStoredConsent && !showConsentPanel
  function settingsButton(className: string) {
    return showSettings ? (
      <button className={className} onClick={() => setIsSettingsOpen(true)} type="button">
        {copy.settings}
      </button>
    ) : null
  }

  return (
    <>
      {isPublicPage ? (
        <Script
          id="vrena-booking-google-analytics"
          src={`https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ANALYTICS_ID}`}
          strategy="afterInteractive"
        />
      ) : null}

      {showConsentPanel ? (
        <section aria-labelledby="booking-cookie-consent-title" className={styles.panel} role="dialog">
          <div className={styles.copy}>
            <h2 id="booking-cookie-consent-title">{copy.title}</h2>
            <p>{copy.body} {matchingDisclosure[language]}</p>
            <a href={copy.privacyHref} rel="noreferrer" target="_blank">{copy.privacy}</a>
          </div>
          <div className={styles.actions}>
            <button className={styles.primaryButton} onClick={() => saveConsent('all')} type="button">{copy.all}</button>
            <button className={styles.secondaryButton} onClick={() => saveConsent('analytics')} type="button">{copy.analytics}</button>
            <button className={styles.secondaryButton} onClick={() => saveConsent('essential')} type="button">{copy.essential}</button>
          </div>
        </section>
      ) : null}

      {ticketTarget ? createPortal(settingsButton(styles.ticketSettingsButton), ticketTarget) : null}
      {!ticketTarget && desktopFooterTarget ? createPortal(settingsButton(styles.footerSettingsButton), desktopFooterTarget) : null}
      {!ticketTarget && mobileFooterTarget ? createPortal(settingsButton(styles.mobileFooterSettingsButton), mobileFooterTarget) : null}
      {showSettings && !ticketTarget && !desktopFooterTarget && !mobileFooterTarget ? (
        <button className={styles.fallbackSettingsButton} onClick={() => setIsSettingsOpen(true)} type="button">{copy.settings}</button>
      ) : null}
    </>
  )
}
