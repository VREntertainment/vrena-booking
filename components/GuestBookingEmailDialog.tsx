'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Mail, X } from 'lucide-react'
import { guestEmailVerificationEvent, type GuestEmailVerificationRequest } from '../lib/guestBookingEmailClient'
import type { LanguageCode } from '../lib/i18n/languages'

const copy = {
  en: ['Verify your email', 'We’ll send you a one-time code. No account or payment is needed to verify.', 'Send code', 'Send a new code', '8-digit code', 'Verify and book', 'Cancel', 'Enter the code sent to your email. Check spam if you don’t see it.', 'This code is invalid or expired. Try again or request a new one.', 'Please wait before requesting another code.', 'Email verification is unavailable. Please try again.'],
  vi: ['Xác minh email', 'Chúng tôi sẽ gửi mã dùng một lần. Không cần tài khoản hoặc thanh toán để xác minh.', 'Gửi mã', 'Gửi mã mới', 'Mã gồm 8 chữ số', 'Xác minh và đặt chỗ', 'Hủy', 'Nhập mã được gửi đến email. Hãy kiểm tra thư rác nếu không thấy.', 'Mã không hợp lệ hoặc đã hết hạn. Thử lại hoặc yêu cầu mã mới.', 'Vui lòng đợi trước khi yêu cầu mã khác.', 'Chưa thể xác minh email. Vui lòng thử lại.'],
  fr: ['Vérifiez votre e-mail', 'Nous vous enverrons un code à usage unique. Aucun compte ni paiement nécessaire.', 'Envoyer le code', 'Renvoyer un code', 'Code à 8 chiffres', 'Vérifier et réserver', 'Annuler', 'Saisissez le code reçu par e-mail. Vérifiez les indésirables si besoin.', 'Ce code est invalide ou expiré. Réessayez ou demandez un nouveau code.', 'Patientez avant de demander un autre code.', 'La vérification est indisponible. Réessayez.'],
  de: ['E-Mail-Adresse bestätigen', 'Wir senden Ihnen einen Einmalcode. Kein Konto und keine Zahlung erforderlich.', 'Code senden', 'Neuen Code senden', '8-stelliger Code', 'Bestätigen und buchen', 'Abbrechen', 'Geben Sie den per E-Mail gesendeten Code ein. Prüfen Sie ggf. den Spam-Ordner.', 'Der Code ist ungültig oder abgelaufen. Versuchen Sie es erneut.', 'Warten Sie, bevor Sie erneut einen Code anfordern.', 'Die E-Mail-Bestätigung ist nicht verfügbar. Versuchen Sie es erneut.'],
  it: ['Verifica la tua e-mail', 'Ti invieremo un codice monouso. Non servono un account o un pagamento.', 'Invia codice', 'Invia un nuovo codice', 'Codice di 8 cifre', 'Verifica e prenota', 'Annulla', 'Inserisci il codice ricevuto via e-mail. Controlla anche lo spam.', 'Codice non valido o scaduto. Riprova o richiedine uno nuovo.', 'Attendi prima di richiedere un altro codice.', 'Verifica e-mail non disponibile. Riprova.'],
  ja: ['メールを確認', 'ワンタイムコードを送信します。アカウント登録や支払いは不要です。', 'コードを送信', 'コードを再送信', '8桁のコード', '確認して予約', 'キャンセル', 'メールで受信したコードを入力してください。迷惑メールもご確認ください。', 'コードが無効か期限切れです。再試行するか、新しいコードを取得してください。', 'しばらくしてから再度コードを取得してください。', 'メール確認が利用できません。もう一度お試しください。'],
  ko: ['이메일 인증', '일회용 코드를 보내드립니다. 계정이나 결제가 필요하지 않습니다.', '코드 보내기', '새 코드 보내기', '8자리 코드', '인증하고 예약하기', '취소', '이메일로 받은 코드를 입력하세요. 없으면 스팸 폴더를 확인하세요.', '코드가 잘못되었거나 만료되었습니다. 다시 시도하거나 새 코드를 요청하세요.', '잠시 후 코드를 다시 요청하세요.', '이메일 인증을 사용할 수 없습니다. 다시 시도하세요.'],
  zh: ['验证邮箱', '我们会发送一次性验证码。无需注册账户或付款。', '发送验证码', '发送新验证码', '8 位验证码', '验证并预约', '取消', '请输入邮件中的验证码。如果未收到，请检查垃圾邮件。', '验证码无效或已过期。请重试或申请新验证码。', '请稍后再申请验证码。', '暂时无法验证邮箱，请重试。'],
} satisfies Record<LanguageCode, readonly string[]>

async function post(input: object) {
  const result = await fetch('/api/bookings/guest-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  return result.json() as Promise<{ status: string; id?: string; proof?: string }>
}

function EmailDialog({ request, finish }: { request: GuestEmailVerificationRequest; finish: (proof: string | null) => void }) {
  const [title, intro, send, resend, label, verify, cancel, sent, invalid, waiting, unavailable] = copy[request.language]
  const dialogRef = useRef<HTMLDialogElement>(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const lock = useRef(false)
  const [id, setId] = useState('')
  const [body, setBody] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  useEffect(() => { if (id && !busy) codeRef.current?.focus() }, [id, busy])

  async function submit(event: FormEvent, sendOnly = false) {
    event.preventDefault()
    if (lock.current) return
    const sending = !id || sendOnly
    lock.current = true
    setBusy(true)
    setBody('')
    try {
      const result = await post(sending
        ? { action: 'send', email: request.email }
        : { action: 'verify', id, code })
      if (sending && result.status === 'sent' && result.id) {
        setCode('')
        setId(result.id)
      } else if (!sending && result.status === 'verified' && result.proof && /^[0-9a-f]{64}$/.test(result.proof)) {
        finish(result.proof)
      } else {
        setBody(result.status === 'wait' ? waiting : !sending && result.status === 'invalid' ? invalid : unavailable)
      }
    } catch { setBody(unavailable) } finally { lock.current = false; setBusy(false) }
  }

  return <dialog ref={dialogRef} className="login-modal booking-phone-dialog" lang={request.language}
    aria-labelledby="guest-email-verification-title" aria-describedby="guest-email-verification-body"
    onCancel={event => { event.preventDefault(); if (!lock.current) finish(null) }}>
    <button type="button" className="modal-close" aria-label={cancel} disabled={busy} onClick={() => finish(null)}><X size={18} aria-hidden="true" /></button>
    <form onSubmit={submitEvent => void submit(submitEvent)}>
      <span className="booking-phone-icon"><Mail size={24} aria-hidden="true" /></span>
      <h2 id="guest-email-verification-title">{title}</h2>
      <p id="guest-email-verification-body">{id ? sent : intro} <strong>{request.email}</strong></p>
      {id && <><label className="booking-phone-label" htmlFor="guest-email-verification-code">{label}</label>
        <input ref={codeRef} id="guest-email-verification-code" autoComplete="one-time-code" inputMode="numeric"
          pattern="[0-9]{8}" maxLength={8} required value={code} disabled={busy}
          onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 8))} /></>}
      {body && <p className="notice ticket-status-error" role="alert">{body}</p>}
      <button className="primary create-button" type="submit" disabled={busy} aria-busy={busy}>{id ? verify : send}</button>
      {id && <button type="button" className="secondary" disabled={busy} onClick={event => void submit(event, true)}>{resend}</button>}
    </form>
  </dialog>
}

export default function GuestBookingEmailDialog() {
  const current = useRef<GuestEmailVerificationRequest | null>(null)
  const [request, setRequest] = useState<GuestEmailVerificationRequest | null>(null)
  useEffect(() => {
    const receive = (event: Event) => {
      const detail = (event as CustomEvent<GuestEmailVerificationRequest>).detail
      event.preventDefault()
      if (current.current) { detail.complete(null); return }
      current.current = detail
      setRequest(detail)
    }
    window.addEventListener(guestEmailVerificationEvent, receive)
    return () => {
      window.removeEventListener(guestEmailVerificationEvent, receive)
      current.current?.complete(null)
      current.current = null
    }
  }, [])
  if (!request) return null
  return <EmailDialog request={request} finish={proof => {
    current.current = null
    setRequest(null)
    request.complete(proof)
  }} />
}
