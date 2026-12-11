import type { LanguageCode } from './i18n/languages.ts'

export const spatialOpsTournamentDay = '2027-01-17'
export const spatialOpsTournamentStart = '16:00'
export const spatialOpsTournamentEnd = '21:00'
export const spatialOpsTournamentDate = new Date(`${spatialOpsTournamentDay}T${spatialOpsTournamentStart}:00+07:00`)
export const spatialOpsTournamentEndsAt = Date.parse(`${spatialOpsTournamentDay}T${spatialOpsTournamentEnd}:00+07:00`)
export const spatialOpsTournamentFormUrl = 'https://forms.gle/vDLqne1h4j41PCeM8'

export const spatialOpsTournamentCopy: Record<LanguageCode, { title: string; register: string }> = {
  en: { title: 'Spatial Ops 2v2 Tournament', register: 'Register your duo' },
  vi: { title: 'Giải đấu Spatial Ops 2 đấu 2', register: 'Đăng ký đội hai người' },
  fr: { title: 'Tournoi Spatial Ops 2 contre 2', register: 'Inscrire votre duo' },
  de: { title: 'Spatial Ops 2-gegen-2-Turnier', register: 'Duo anmelden' },
  it: { title: 'Torneo Spatial Ops 2 contro 2', register: 'Iscrivi il tuo duo' },
  ja: { title: 'Spatial Ops 2対2トーナメント', register: 'ペアで申し込む' },
  ko: { title: 'Spatial Ops 2대2 토너먼트', register: '2인 팀 등록' },
  zh: { title: 'Spatial Ops 2 对 2 锦标赛', register: '双人组队报名' },
}
