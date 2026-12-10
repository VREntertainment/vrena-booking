import type { LanguageCode } from './i18n/languages'

export const centreMallPath = '/events/centre-mall-vo-van-kiet'
export const centreMallVenue = 'centre-mall-vo-van-kiet'
export const centreMallArenaId = 'centre-mall:arena-1'
export const centreMallName = 'Centre Mall Võ Văn Kiệt'
export const centreMallDays = ['2027-01-01', '2027-01-02', '2027-01-03'] as const
export const centreMallPrice = 140_000
export const centreMallCapacity = 8
export const centreMallDuration = 15
export const centreMallGames = [
  { id: 'spatial-ops', title: 'Spatial Ops', image: '/games/spatial-ops.webp', category: 'Pop-Up event', audience: ['teamwork', 'competitive'] },
  { id: 'laser-limbo', title: 'Laser Limbo', image: '/games/laser-limbo.avif', category: 'Pop-Up event', audience: ['teamwork', 'fun'] },
  { id: 'party-games', title: 'Party Games', image: '/games/party-games.png', category: 'Kid birthday', audience: ['familyFriendly', 'fun'] },
  { id: 'portal-zombie', title: 'Portal Zombie', image: '/games/portal-zombie.png', category: 'PVE', audience: ['scary', 'teamwork'] },
] satisfies Pick<import('./gameGuideCatalog').PublicGameGuideGame, 'id' | 'title' | 'image' | 'category' | 'audience'>[]
export const centreMallClosesAt = Date.parse('2027-01-03T15:00:00Z')
export type TicketVenue = 'ha-do-centrosa' | 'cafe-des-stagiaires' | typeof centreMallVenue

export function isCentreMallBookingOpen(now: number) {
  return now < centreMallClosesAt
}

export function firstCentreMallBookingDay(now: number) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const date = ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-')
  return centreMallDays.find(day => day >= date) ?? centreMallDays[0]
}

export function subscribeCentreMallBooking(update: () => void) {
  const refresh = window.setInterval(update, 30_000)
  window.addEventListener('focus', update)
  return () => {
    window.clearInterval(refresh)
    window.removeEventListener('focus', update)
  }
}

export const centreMallBookingSnapshot = () => isCentreMallBookingOpen(Date.now())
export const centreMallBookingServerSnapshot = () => false

type EventCopy = readonly [title: string, lobby: string, date: string, time: string, players: string, fullName: string, email: string, phone: string, pay: string, reserve: string, confirm: string, confirmed: string, total: string, minutes: string, unavailable: string, retry: string, back: string, language: string, walkIn: string]

export const centreMallCopy: Record<LanguageCode, EventCopy> = {
  en: ['Book your session', 'Ground-floor lobby', 'Date', 'Start time', 'Players', 'Full name', 'Email', 'Phone number', 'Pay at the VRena booth by cash or QR code only.', 'Reserve your slot', 'Confirm booking', 'Booking confirmed', 'Total', '15 minutes', 'No slots available', 'Could not complete the booking. Check your details and try again.', 'Back', 'Language', 'Record walk-in'],
  vi: ['Đặt lượt chơi', 'Sảnh tầng trệt', 'Ngày chơi', 'Giờ bắt đầu', 'Số người chơi', 'Họ và tên', 'Email', 'Số điện thoại', 'Chỉ thanh toán bằng tiền mặt hoặc mã QR tại quầy VRena.', 'Giữ chỗ', 'Xác nhận đặt chỗ', 'Đã xác nhận đặt chỗ', 'Tổng tiền', '15 phút', 'Không còn suất trống', 'Chưa thể đặt chỗ. Vui lòng kiểm tra thông tin và thử lại.', 'Quay lại', 'Ngôn ngữ', 'Ghi nhận khách tại quầy'],
  fr: ['Réserver une session', 'Hall du rez-de-chaussée', 'Date', 'Heure de début', 'Joueurs', 'Nom complet', 'Adresse e-mail', 'Téléphone', 'Paiement au stand VRena, uniquement en espèces ou par code QR.', 'Réserver votre créneau', 'Confirmer la réservation', 'Réservation confirmée', 'Total', '15 minutes', 'Aucun créneau disponible', 'La réservation a échoué. Vérifiez vos informations et réessayez.', 'Retour', 'Langue', 'Enregistrer un client sur place'],
  de: ['Spielzeit buchen', 'Eingangshalle im Erdgeschoss', 'Datum', 'Beginn', 'Spieler', 'Vollständiger Name', 'E-Mail', 'Telefonnummer', 'Zahlung am VRena-Stand nur bar oder per QR-Code.', 'Termin reservieren', 'Buchung bestätigen', 'Buchung bestätigt', 'Gesamt', '15 Minuten', 'Keine Termine verfügbar', 'Buchung fehlgeschlagen. Prüfen Sie Ihre Angaben und versuchen Sie es erneut.', 'Zurück', 'Sprache', 'Laufkundschaft erfassen'],
  it: ['Prenota una sessione', 'Atrio al piano terra', 'Data', 'Orario di inizio', 'Giocatori', 'Nome e cognome', 'Email', 'Numero di telefono', 'Pagamento allo stand VRena solo in contanti o tramite codice QR.', 'Prenota il tuo orario', 'Conferma la prenotazione', 'Prenotazione confermata', 'Totale', '15 minuti', 'Nessun orario disponibile', 'Prenotazione non riuscita. Verifica i tuoi dati e riprova.', 'Indietro', 'Lingua', 'Registra un cliente sul posto'],
  ja: ['プレイを予約', '1階ロビー', '日付', '開始時刻', '参加人数', '氏名', 'メールアドレス', '電話番号', 'VRenaブースで現金またはQRコードでのみお支払いいただけます。', '時間枠を予約', '予約を確定', '予約が確定しました', '合計', '15分', '予約可能な時間がありません', '予約できませんでした。入力内容を確認して再度お試しください。', '戻る', '言語', '当日受付を登録'],
  ko: ['플레이 예약', '1층 로비', '날짜', '시작 시간', '참가 인원', '이름', '이메일', '전화번호', 'VRena 부스에서는 현금 또는 QR 코드로만 결제할 수 있습니다.', '시간 예약', '예약 확정', '예약이 확정되었습니다', '합계', '15분', '예약 가능한 시간이 없습니다', '예약을 완료하지 못했습니다. 입력 내용을 확인하고 다시 시도하세요.', '뒤로', '언어', '현장 방문 등록'],
  zh: ['预约体验', '首层大厅', '日期', '开始时间', '玩家人数', '姓名', '电子邮箱', '电话号码', '请在 VRena 展位付款，仅支持现金或二维码支付。', '预订时段', '确认预约', '预约已确认', '总计', '15 分钟', '暂无可预约时段', '预约未完成。请检查信息后重试。', '返回', '语言', '登记现场顾客'],
}

export const centreMallPaymentText = (language: LanguageCode) => centreMallCopy[language][8]
