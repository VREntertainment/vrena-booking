import type { LanguageCode } from './i18n/languages.ts'

export const familyTournamentVenue = 'cafe-des-stagiaires'
export const familyTournamentDay = '2026-12-27'
export const familyTournamentStart = '16:00'
export const familyTournamentEnd = '21:00'
export const familyTournamentDate = new Date(`${familyTournamentDay}T${familyTournamentStart}:00+07:00`)
export const familyTournamentEndsAt = Date.parse(`${familyTournamentDay}T${familyTournamentEnd}:00+07:00`)
export const familyTournamentFormUrl = 'https://forms.gle/qgwPZPRjrYhg4D3s5'

type TournamentCopy = { title: string; register: string; hosting: string }

export const familyTournamentCopy: Record<LanguageCode, TournamentCopy> = {
  en: { title: 'Laser Limbo Family VR Tournament', register: 'Register your family team', hosting: 'Hosting VR tournament' },
  vi: { title: 'Giải đấu VR gia đình Laser Limbo', register: 'Đăng ký đội gia đình', hosting: 'Đang tổ chức giải đấu VR' },
  fr: { title: 'Tournoi familial de VR Laser Limbo', register: 'Inscrire votre équipe', hosting: 'Tournoi VR en cours' },
  de: { title: 'Laser Limbo Familien-VR-Turnier', register: 'Familienteam anmelden', hosting: 'VR-Turnier läuft' },
  it: { title: 'Torneo VR per famiglie Laser Limbo', register: 'Iscrivi la tua squadra', hosting: 'Torneo VR in corso' },
  ja: { title: 'Laser Limbo 親子VRトーナメント', register: '親子チームを登録', hosting: 'VRトーナメント開催中' },
  ko: { title: '레이저 림보 가족 VR 토너먼트', register: '가족 팀 등록', hosting: 'VR 토너먼트 진행 중' },
  zh: { title: 'Laser Limbo 家庭 VR 锦标赛', register: '报名参加家庭赛', hosting: '正在举办 VR 锦标赛' },
}
