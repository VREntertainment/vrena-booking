'use client'

import { X } from 'lucide-react'

import ContactChannels from './ContactChannels'

type LoginPromptModalProps = {
  closeText: string
  title: string
  message: string
  buttonText: string
  secondaryButtonText?: string
  onClose: () => void
  onLogin: () => void
  onSecondaryAction?: () => void
}

export function LoginPromptModal({
  closeText,
  title,
  message,
  buttonText,
  secondaryButtonText,
  onClose,
  onLogin,
  onSecondaryAction,
}: LoginPromptModalProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="login-prompt-title">
      <div className="login-modal">
        <button className="modal-close" type="button" onClick={onClose} aria-label={closeText}>
          <X aria-hidden="true" size={20} />
        </button>
        <h3 id="login-prompt-title">{title}</h3>
        <p>{message}</p>
        <div className="login-prompt-actions">
          <button className="primary create-button" type="button" onClick={onLogin}>
            {buttonText}
          </button>
          {secondaryButtonText && onSecondaryAction && (
            <button className="secondary create-button" type="button" onClick={onSecondaryAction}>
              {secondaryButtonText}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

type TariffPaymentModalProps = {
  venue: import('../lib/venueContacts').ContactVenue
  closeText: string
  title: string
  rates: string[]
  arenaText: string
  discounts: string[]
  offerLimit: string
  paymentText: string
  loyaltyTitle: string
  loyaltyText: string
  contactText: string
  disclaimer: string
  onClose: () => void
}

export function TariffPaymentModal({
  venue,
  closeText,
  title,
  rates,
  arenaText,
  discounts,
  offerLimit,
  paymentText,
  loyaltyTitle,
  loyaltyText,
  contactText,
  disclaimer,
  onClose,
}: TariffPaymentModalProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="tariff-payment-title">
      <div className="login-modal tariff-payment-modal">
        <button className="modal-close" type="button" onClick={onClose} aria-label={closeText}>
          <X aria-hidden="true" size={20} />
        </button>
        <h3 id="tariff-payment-title">{title}</h3>
        <div className="tariff-payment-scroll">
          <div className="tariff-payment-section">
            {rates.map((rate) => (
              <p key={rate}>{rate}</p>
            ))}
          </div>
          <div className="tariff-payment-section">
            <p>{arenaText}</p>
          </div>
          <div className="tariff-payment-section">
            {discounts.map((discount) => (
              <p key={discount}>{discount}</p>
            ))}
          </div>
          <div className="tariff-payment-section">
            <p>{offerLimit}</p>
            <p>{paymentText}</p>
            <ContactChannels venue={venue} className="tariff-contact-channels" label={contactText} />
          </div>
          <div className="tariff-payment-section tariff-loyalty-section">
            <h4>{loyaltyTitle}</h4>
            <p>{loyaltyText}</p>
          </div>
          <div className="tariff-payment-disclaimer">
            <p>{disclaimer}</p>
          </div>
        </div>
      </div>
    </div>
  )
}

type CheckInModalProps = {
  closeText: string
  title: string
  playerName: string
  paymentSplits: Array<{ id: string; payment_method: 'cash' | 'bank_transfer'; amount: string }>
  paymentSummary: string
  cashText: string
  bankTransferText: string
  freeText: string
  amountText: string
  addSplitText: string
  removeText: string
  saveText: string
  clearText: string
  checkedIn: boolean
  onClose: () => void
  onPaymentSplitMethodChange: (splitId: string, value: 'cash' | 'bank_transfer') => void
  onPaymentSplitAmountChange: (splitId: string, value: string) => void
  onAddPaymentSplit: () => void
  onRemovePaymentSplit: (splitId: string) => void
  onSaveFree: () => void
  onSavePaid: () => void
  onClear: () => void
}

export function CheckInModal({
  closeText,
  title,
  playerName,
  paymentSplits,
  paymentSummary,
  cashText,
  bankTransferText,
  freeText,
  amountText,
  addSplitText,
  removeText,
  saveText,
  clearText,
  checkedIn,
  onClose,
  onPaymentSplitMethodChange,
  onPaymentSplitAmountChange,
  onAddPaymentSplit,
  onRemovePaymentSplit,
  onSaveFree,
  onSavePaid,
  onClear,
}: CheckInModalProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="checkin-title">
      <div className="login-modal">
        <button className="modal-close" type="button" onClick={onClose} aria-label={closeText}>
          <X aria-hidden="true" size={20} />
        </button>
        <h3 id="checkin-title">{title}</h3>
        <p>{playerName}</p>
        <div className="payment-grid split-payment-grid">
          <div className="split-payment-head">
            <strong>{amountText}</strong>
            <button className="secondary" type="button" onClick={onAddPaymentSplit}>
              {addSplitText}
            </button>
          </div>
          {paymentSplits.map((split) => (
            <div className="payment-split-row" key={split.id}>
              <select
                aria-label={amountText}
                value={split.payment_method}
                onChange={(event) => onPaymentSplitMethodChange(split.id, event.target.value as 'cash' | 'bank_transfer')}
              >
                <option value="cash">{cashText}</option>
                <option value="bank_transfer">{bankTransferText}</option>
              </select>
              <label className="amount-field">
                <span>{amountText}</span>
                <div>
                  <input
                    inputMode="numeric"
                    value={split.amount}
                    onChange={(event) => onPaymentSplitAmountChange(split.id, event.target.value.replace(/[^\d]/g, ''))}
                    placeholder="0"
                  />
                  <strong>đ</strong>
                </div>
              </label>
              <button className="secondary" type="button" onClick={() => onRemovePaymentSplit(split.id)}>
                {removeText}
              </button>
            </div>
          ))}
          <p className="field-help">{paymentSummary}</p>
          <button className="primary" type="button" onClick={onSavePaid}>
            {saveText}
          </button>
          <button className="secondary" type="button" onClick={onSaveFree}>
            {freeText}
          </button>
          {checkedIn && (
            <button className="danger" type="button" onClick={onClear}>
              {clearText}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
