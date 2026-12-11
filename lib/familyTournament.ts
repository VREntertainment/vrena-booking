import type { LanguageCode } from './i18n/languages.ts'

export const familyTournamentDate = new Date('2026-12-27T16:00:00+07:00')
export const familyTournamentEndsAt = Date.parse('2026-12-27T21:00:00+07:00')
export const familyTournamentFormUrl = 'https://forms.gle/qgwPZPRjrYhg4D3s5'
export const familyTournamentFormFrameSource = 'https://docs.google.com/forms/d/e/1FAIpQLSdsufAtYzDgWHI56IhvmqLEsZiHc1BaImZVWYM3sJ5h82Mebw/'
export const familyTournamentFormEmbedUrl = familyTournamentFormFrameSource + 'viewform?embedded=true'

type TournamentCopy = { title: string; register: string; openForm: string; close: string }

export const familyTournamentCopy: Record<LanguageCode, TournamentCopy> = {
  en: { title: 'Laser Limbo Family VR Tournament', register: 'Register your family team', openForm: 'Open Google Form in a new tab', close: 'Close registration' },
  vi: { title: 'Giải đấu VR gia đình Laser Limbo', register: 'Đăng ký đội gia đình', openForm: 'Mở Google Biểu mẫu trong thẻ mới', close: 'Đóng biểu mẫu đăng ký' },
  fr: { title: 'Tournoi familial de VR Laser Limbo', register: 'Inscrire votre équipe', openForm: 'Ouvrir le formulaire Google dans un nouvel onglet', close: 'Fermer l’inscription' },
  de: { title: 'Laser Limbo Familien-VR-Turnier', register: 'Familienteam anmelden', openForm: 'Google-Formular in einem neuen Tab öffnen', close: 'Anmeldung schließen' },
  it: { title: 'Torneo VR per famiglie Laser Limbo', register: 'Iscrivi la tua squadra', openForm: 'Apri il modulo Google in una nuova scheda', close: 'Chiudi iscrizione' },
  ja: { title: 'Laser Limbo 親子VRトーナメント', register: '親子チームを登録', openForm: 'Googleフォームを新しいタブで開く', close: '申込画面を閉じる' },
  ko: { title: '레이저 림보 가족 VR 토너먼트', register: '가족 팀 등록', openForm: '새 탭에서 Google 양식 열기', close: '등록 닫기' },
  zh: { title: 'Laser Limbo 家庭 VR 锦标赛', register: '报名参加家庭赛', openForm: '在新标签页中打开 Google 表单', close: '关闭报名' },
}
