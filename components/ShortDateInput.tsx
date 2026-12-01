'use client'

import { useId, useRef } from 'react'
import type { LanguageCode } from '../lib/i18n/languages'

function formatShortDate(dateValue: string, language: LanguageCode, includeYear: boolean) {
  if (!dateValue) return ''

  return new Date(`${dateValue}T00:00:00`).toLocaleDateString(language, {
    day: '2-digit',
    month: 'short',
    ...(includeYear ? { year: 'numeric' as const } : {}),
  })
}

export default function ShortDateInput({
  value,
  onChange,
  language,
  placeholder,
  ariaLabel,
  displayValueOverride,
  disabled = false,
  includeYear = false,
  min,
  max,
}: {
  value: string
  onChange: (value: string) => void
  language: LanguageCode
  placeholder: string
  ariaLabel: string
  displayValueOverride?: string
  disabled?: boolean
  includeYear?: boolean
  min?: string
  max?: string
}) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const displayValue = displayValueOverride || (value ? formatShortDate(value, language, includeYear) : placeholder)
  const openPicker = () => {
    if (disabled) return

    const input = inputRef.current
    if (!input) return

    input.focus({ preventScroll: true })
    try {
      input.showPicker?.()
    } catch {
      // Some browsers only allow showPicker during a trusted activation.
    }
  }

  return (
    <label
      className={disabled ? 'date-input-shell disabled' : 'date-input-shell'}
      htmlFor={inputId}
      onClick={openPicker}
    >
      <input
        aria-label={ariaLabel}
        className="date-input-native"
        disabled={disabled}
        id={inputId}
        ref={inputRef}
        type="date"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
      <span className={value ? 'date-input-display' : 'date-input-display placeholder'}>
        {displayValue}
      </span>
    </label>
  )
}
