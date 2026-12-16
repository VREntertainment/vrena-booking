'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '@/lib/supabase/client'
import AppLoadingState from './AppLoadingState'
import '../app/staff/staff.css'

type Employee = {
  id: string | null
  name: string
  personalEmail: string
  contractEnd: string
  role: 'manager' | 'staff'
  roleSaved: boolean
  kioskEligible: boolean
  pinConfigured: boolean
  staffOnly: boolean
  venues: string[]
}

type Feedback = {
  tone: 'success' | 'info' | 'danger'
  message: string
}

type Directory = {
  canEdit: boolean
  employees: Employee[]
  locations: { venue_key: string; name: string }[]
}

const directoryUrl = '/api/staff/employees/record'

const emptyEmployee: Employee = {
  id: null, name: '', personalEmail: '', contractEnd: '', role: 'staff', roleSaved: false,
  kioskEligible: false, pinConfigured: false, staffOnly: false, venues: [],
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${data.session?.access_token || ''}`, 'Content-Type': 'application/json' },
    cache: 'no-store',
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Request failed.')
  return result
}

function generateEmployeePin() {
  const sample = new Uint32Array(1)
  const limit = 4_294_000_000
  do {
    crypto.getRandomValues(sample)
  } while (sample[0] >= limit)
  return String(sample[0] % 1_000_000).padStart(6, '0')
}

function validPersonalEmail(value: string) {
  const email = value.trim()
  return email.length > 0 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function maskPersonalEmail(value: string) {
  const [localPart, domain] = value.trim().toLowerCase().split('@')
  if (!localPart || !domain) return ''
  const visible = localPart.slice(0, Math.min(2, localPart.length))
  return `${visible}${'•'.repeat(Math.max(3, localPart.length - visible.length))}@${domain}`
}

export default function StaffEmployeeAccess({ language }: { language: 'en' | 'vi' }) {
  const vi = language === 'vi'
  const [directory, setDirectory] = useState<Directory>()
  const [employee, setEmployee] = useState<Employee>(emptyEmployee)
  const [savedEmployee, setSavedEmployee] = useState<Employee>(emptyEmployee)
  const [pin, setPin] = useState('')
  const [feedback, setFeedback] = useState<Feedback>()
  const [fieldErrors, setFieldErrors] = useState({ name: false, personalEmail: false, pin: false })
  const [busy, setBusy] = useState(false)
  const [emailing, setEmailing] = useState(false)
  const [generatedPin, setGeneratedPin] = useState(false)

  const selectEmployee = useCallback((record: Employee) => {
    setEmployee(record)
    setSavedEmployee(record)
    setPin(record.id ? '' : generateEmployeePin())
    setGeneratedPin(!record.id)
    setFeedback(undefined)
    setFieldErrors({ name: false, personalEmail: false, pin: false })
  }, [])

  const hasUnsavedChanges = Boolean(pin)
    || employee.id !== savedEmployee.id
    || employee.name !== savedEmployee.name
    || employee.personalEmail !== savedEmployee.personalEmail
    || employee.contractEnd !== savedEmployee.contractEnd
    || employee.role !== savedEmployee.role
    || employee.venues.length !== savedEmployee.venues.length
    || employee.venues.some((venue) => !savedEmployee.venues.includes(venue))

  const load = useCallback(async (id?: string) => {
    const result = await request<Directory>(directoryUrl)
    setDirectory(result)
    selectEmployee(result.employees.find((record) => record.id === id) || result.employees[0] || emptyEmployee)
  }, [selectEmployee])

  useEffect(() => {
    let active = true
    request<Directory>(directoryUrl).then((result) => {
      if (!active) return
      setDirectory(result)
      selectEmployee(result.employees[0] || emptyEmployee)
    }).catch((error: Error) => {
      if (active) setFeedback({ tone: 'danger', message: error.message })
    })
    return () => { active = false }
  }, [selectEmployee])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!employee.name.trim()) {
      setFieldErrors((errors) => ({ ...errors, name: true }))
      event.currentTarget.querySelector<HTMLInputElement>('#hr-full-name')?.focus()
      return
    }
    if (employee.personalEmail.trim() && !validPersonalEmail(employee.personalEmail)) {
      setFieldErrors((errors) => ({ ...errors, personalEmail: true }))
      event.currentTarget.querySelector<HTMLInputElement>('#hr-personal-email')?.focus()
      return
    }
    setBusy(true)
    setFeedback(undefined)
    setFieldErrors({ name: false, personalEmail: false, pin: false })
    try {
      const saved = await request<{ id: string }>(directoryUrl, {
        method: 'POST',
        body: JSON.stringify({ ...employee, pin }),
      })
      setPin('')
      setGeneratedPin(false)
      await load(saved.id)
      window.dispatchEvent(new Event('staff-locations-updated'))
      setFeedback({ tone: 'success', message: vi ? 'Đã lưu quyền truy cập.' : 'Employee access saved.' })
    } catch (error) {
      setFeedback({ tone: 'danger', message: (error as Error).message })
    } finally {
      setBusy(false)
    }
  }

  async function emailNewPin() {
    if (!employee.id || hasUnsavedChanges || !employee.roleSaved || !employee.kioskEligible
      || !validPersonalEmail(employee.personalEmail)) return

    const recipient = maskPersonalEmail(employee.personalEmail)
    const confirmed = window.confirm(vi
      ? `Tạo và gửi PIN mới cho ${employee.name} đến ${recipient}?\n\nPIN trước đó sẽ ngừng hoạt động ngay lập tức. Bạn có muốn tiếp tục không?`
      : `Generate and email a new PIN for ${employee.name} to ${recipient}?\n\nThe previous PIN will stop working immediately. Continue?`)
    if (!confirmed) return

    setBusy(true)
    setEmailing(true)
    setFeedback(undefined)
    try {
      const result = await request<{ recipient: string }>('/api/staff/kiosk/pin/email', {
        method: 'POST',
        body: JSON.stringify({ profileId: employee.id }),
      })
      setEmployee((current) => ({ ...current, pinConfigured: true }))
      setSavedEmployee((current) => ({ ...current, pinConfigured: true }))
      setDirectory((current) => current ? {
        ...current,
        employees: current.employees.map((record) => record.id === employee.id
          ? { ...record, pinConfigured: true }
          : record),
      } : current)
      setFeedback({
        tone: 'success',
        message: vi
          ? `Đã tạo PIN mới và gửi đến ${result.recipient}. PIN trước đó không còn hiệu lực.`
          : `A new PIN was generated and emailed to ${result.recipient}. The previous PIN no longer works.`,
      })
    } catch (error) {
      const message = (error as Error).message
      setFeedback({
        tone: 'danger',
        message: !vi ? message
          : message.includes('PIN was reset, but email delivery failed')
            ? 'PIN đã được đặt lại nhưng gửi email thất bại. Hãy tạo và gửi PIN mới để thử lại; PIN trước đó không còn hiệu lực.'
            : message.includes('email is not configured')
              ? 'Chưa cấu hình dịch vụ gửi email PIN. Hãy cấu hình dịch vụ email trước khi đặt lại PIN.'
              : message.includes('reset recently')
                ? 'PIN này vừa được đặt lại. Vui lòng chờ trước khi thử lại.'
                : `Không thể tạo và gửi PIN mới. ${message}`,
      })
    } finally {
      setEmailing(false)
      setBusy(false)
    }
  }

  const locations = directory?.locations ?? []
  const employees = directory?.employees ?? []
  const groups = [
    ...locations.map((venue) => ({
      key: venue.venue_key,
      name: venue.name,
      records: employees.filter((record) => record.venues.includes(venue.venue_key)),
    })),
    {
      key: 'unassigned',
      name: vi ? 'Chưa được phân cửa hàng' : 'No active venue',
      records: employees.filter((record) => !locations.some((venue) => record.venues.includes(venue.venue_key))),
    },
  ].filter((group) => group.records.length > 0)
  const selectedGroup = groups.find((group) => group.records.some((record) => record.id === employee.id))
  const { name: nameError, personalEmail: personalEmailError, pin: pinError } = fieldErrors
  const savedEmailIsValid = validPersonalEmail(employee.personalEmail)
  const emailPinDisabled = busy || !employee.id || !savedEmailIsValid || !employee.roleSaved
    || !employee.kioskEligible || hasUnsavedChanges
  const emailPinHelp = !employee.id
    ? (vi ? 'Lưu hồ sơ nhân viên trước khi gửi PIN.' : 'Save the employee before emailing a PIN.')
    : !savedEmailIsValid
      ? (vi ? 'Nhập địa chỉ email cá nhân hợp lệ và lưu thay đổi trước.' : 'Enter a valid personal email and save it first.')
      : !employee.roleSaved
        ? (vi ? 'Đặt cấp quyền và PIN, sau đó lưu trước.' : 'Set an access level and PIN, then save first.')
        : !employee.kioskEligible
          ? (vi ? 'Nhân viên này chưa đủ điều kiện truy cập PIN tại cửa hàng.' : 'This employee is not eligible for store PIN access.')
          : hasUnsavedChanges
            ? (vi ? 'Lưu các thay đổi trước khi tạo PIN mới.' : 'Save pending changes before generating a new PIN.')
            : (vi
                ? `PIN mới sẽ được gửi đến ${maskPersonalEmail(employee.personalEmail)} và PIN trước đó sẽ ngừng hoạt động.`
                : `The new PIN will go to ${maskPersonalEmail(employee.personalEmail)} and the previous PIN will stop working.`)

  return (
    <section className="section staff-console hr-access" data-testid="staff-console" aria-labelledby="hr-access-title">
      <header className="hr-access-header">
        <div>
          <h2 id="hr-access-title">{vi ? 'Quyền truy cập của nhân viên' : 'Employee Access'}</h2>
          <p>{vi ? 'Quản lý cửa hàng, quyền truy cập và mã PIN của nhân viên.' : 'Manage employee venue assignments, access levels, and PINs.'}</p>
        </div>
        {directory?.canEdit && (
          <button type="button" className="secondary" disabled={busy} onClick={() => {
            selectEmployee(emptyEmployee)
            requestAnimationFrame(() => document.getElementById('hr-full-name')?.focus())
          }}>
            {vi ? 'Thêm nhân viên' : 'Add employee'}
          </button>
        )}
      </header>

      {!directory && !feedback && <AppLoadingState compact label={vi ? 'Đang tải nhân viên…' : 'Loading employees…'} />}
      {!directory && feedback && <p className="hr-access-feedback" data-tone={feedback.tone} role="alert">{feedback.message}</p>}

      {directory && (
        <div className="hr-access-layout">
          <section className="hr-access-panel hr-access-directory" aria-labelledby="hr-directory-title">
            <h3 id="hr-directory-title">{vi ? 'Nhân viên theo cửa hàng' : 'Employees by venue'}</h3>
            {groups.length === 0 ? (
              <p>{vi ? 'Chưa có nhân viên.' : 'No employees yet.'}</p>
            ) : (
              <>
                <div className="hr-access-roster">
                  {groups.map((group) => (
                    <div className="hr-access-roster-group" key={group.key}>
                      <h4>{group.name}</h4>
                      <ul>
                        {group.records.map((record) => (
                          <li key={record.id}>
                            <button type="button" disabled={busy} aria-current={record.id === employee.id || undefined}
                              onClick={() => { if (record.id !== employee.id) selectEmployee(record) }}>
                              {record.name}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
                <label className="hr-access-field hr-access-picker">
                  <span>{vi ? 'Nhân viên' : 'Employee'}</span>
                  <select disabled={busy} value={selectedGroup ? `${selectedGroup.key}/${employee.id}` : ''}
                    onChange={(event) => {
                      const id = event.target.value.split('/').at(-1)
                      const record = employees.find((entry) => entry.id === id)
                      if (record && record.id !== employee.id) selectEmployee(record)
                    }}>
                    {!employee.id && <option value="">{vi ? 'Nhân viên mới' : 'New employee'}</option>}
                    {groups.map((group) => <optgroup key={group.key} label={group.name}>
                      {group.records.map((record) => (
                        <option key={record.id} value={`${group.key}/${record.id}`}>{record.name}</option>
                      ))}
                    </optgroup>)}
                  </select>
                </label>
              </>
            )}
          </section>

          {(employee.id || directory.canEdit) && (
            <form className="hr-access-panel hr-access-editor" onSubmit={save} aria-labelledby="hr-record-title" aria-busy={busy}>
              <h3 id="hr-record-title">{employee.id ? employee.name : (vi ? 'Nhân viên mới' : 'New employee')}</h3>
              <fieldset className="hr-access-fields" disabled={busy}>
                <div className="hr-access-section">
                  <h4>{vi ? 'Thông tin nhân viên' : 'Employee details'}</h4>
                  <div className="hr-access-grid">
                    <label className="hr-access-field" htmlFor="hr-full-name">
                      <span>{vi ? 'Họ và tên' : 'Full name'}{directory.canEdit && ' *'}</span>
                      <input id="hr-full-name" required maxLength={120} value={employee.name} readOnly={!directory.canEdit}
                        aria-invalid={nameError || undefined} aria-describedby={nameError ? 'hr-name-error' : undefined}
                        onInvalid={() => setFieldErrors((errors) => ({ ...errors, name: true }))}
                        onChange={(event) => {
                          if (nameError) setFieldErrors((errors) => ({ ...errors, name: false }))
                          setEmployee({ ...employee, name: event.target.value })
                        }} />
                      {nameError && <span className="hr-access-error" id="hr-name-error">{vi ? 'Nhập họ và tên.' : 'Enter the employee’s full name.'}</span>}
                    </label>
                    {directory.canEdit && <label className="hr-access-field" htmlFor="hr-personal-email">
                      <span>{vi ? 'Email cá nhân (không bắt buộc)' : 'Personal email (optional)'}</span>
                      <input id="hr-personal-email" type="email" inputMode="email" autoComplete="email" maxLength={254}
                        value={employee.personalEmail} aria-invalid={personalEmailError || undefined}
                        aria-describedby={personalEmailError ? 'hr-personal-email-error' : 'hr-personal-email-help'}
                        onInvalid={() => setFieldErrors((errors) => ({ ...errors, personalEmail: true }))}
                        onChange={(event) => {
                          if (personalEmailError) setFieldErrors((errors) => ({ ...errors, personalEmail: false }))
                          setEmployee({ ...employee, personalEmail: event.target.value })
                        }} />
                      {personalEmailError
                        ? <span className="hr-access-error" id="hr-personal-email-error">{vi ? 'Nhập địa chỉ email hợp lệ hoặc để trống.' : 'Enter a valid email address or leave it blank.'}</span>
                        : <span className="hr-access-help" id="hr-personal-email-help">{vi ? 'PIN mới chỉ được gửi đến địa chỉ đã lưu này.' : 'New PINs are sent only to this saved address.'}</span>}
                    </label>}
                    <label className="hr-access-field">
                      <span>{vi ? 'Ngày hết hạn hợp đồng (không bắt buộc)' : 'Contract end date (optional)'}</span>
                      <input type="date" value={employee.contractEnd} readOnly={!directory.canEdit} aria-describedby="hr-contract-help"
                        onChange={(event) => setEmployee({ ...employee, contractEnd: event.target.value })} />
                      <span className="hr-access-help" id="hr-contract-help">{vi ? 'Ngày này cũng là ngày hết hạn PIN.' : 'The PIN also expires on this date.'}</span>
                    </label>
                  </div>
                </div>

                <div className="hr-access-section">
                  <h4>{vi ? 'Quyền truy cập cửa hàng' : 'Venue access'}</h4>
                  <label className="hr-access-field hr-access-role">
                    <span>{vi ? 'Cấp quyền truy cập' : 'Access level'}</span>
                    <select value={employee.role} disabled={!directory.canEdit || employee.staffOnly}
                      aria-describedby={employee.staffOnly ? 'hr-role-help' : undefined}
                      onChange={(event) => setEmployee({ ...employee, role: event.target.value === 'manager' ? 'manager' : 'staff' })}>
                      <option value="staff">{vi ? 'Nhân viên' : 'Staff'}</option>
                      <option value="manager">{vi ? 'Quản lý' : 'Manager'}</option>
                    </select>
                    {employee.staffOnly && <span className="hr-access-help" id="hr-role-help">{vi ? 'Nhân viên này chỉ có quyền Nhân viên.' : 'This employee is limited to Staff access.'}</span>}
                  </label>
                  <fieldset className="hr-access-venues">
                    <legend>{vi ? 'Cửa hàng được truy cập' : 'Store access'}</legend>
                    <div className="hr-access-grid">
                      {locations.map((venue) => (
                        <label key={venue.venue_key} className="hr-access-venue">
                          <input type="checkbox" disabled={!directory.canEdit} checked={employee.venues.includes(venue.venue_key)}
                            onChange={(event) => setEmployee({ ...employee, venues: event.target.checked
                              ? [...employee.venues, venue.venue_key]
                              : employee.venues.filter((key) => key !== venue.venue_key) })} />
                          <span>{venue.name}</span>
                        </label>
                      ))}
                    </div>
                    {locations.length === 0 && <p className="hr-access-help">{vi ? 'Không có cửa hàng đang hoạt động.' : 'No active venues available.'}</p>}
                  </fieldset>
                </div>

                {directory.canEdit && (
                  <div className="hr-access-section">
                    <h4>{vi ? 'Mã PIN đăng nhập' : 'Sign-in PIN'}</h4>
                    {directory.canEdit && (
                      <label className="hr-access-field hr-access-pin">
                        <span>{employee.pinConfigured ? (vi ? 'Đổi PIN (không bắt buộc)' : 'Replace PIN (optional)') : employee.id ? (vi ? 'PIN (không bắt buộc)' : 'PIN (optional)') : 'PIN *'}</span>
                        <input type={generatedPin ? 'text' : 'password'} inputMode="numeric" autoComplete="new-password"
                          maxLength={6} pattern="[0-9]{6}" required={!employee.id} value={pin}
                          aria-invalid={pinError || undefined} aria-describedby={pinError ? 'hr-pin-error' : 'hr-pin-help'}
                          onInvalid={() => setFieldErrors((errors) => ({ ...errors, pin: true }))}
                          onChange={(event) => {
                            if (pinError) setFieldErrors((errors) => ({ ...errors, pin: false }))
                            setGeneratedPin(false)
                            setPin(event.target.value.replace(/\D/g, ''))
                          }} />
                        {pinError
                          ? <span className="hr-access-error" id="hr-pin-error">{vi ? 'Nhập đúng 6 chữ số.' : 'Enter exactly 6 digits.'}</span>
                          : <span className="hr-access-help" id="hr-pin-help">{vi ? 'Dùng 6 chữ số.' : 'Use 6 digits.'}</span>}
                      </label>
                    )}
                    <div className="hr-access-actions">
                      {directory.canEdit && <button type="button" className="secondary" onClick={() => {
                        setPin(generateEmployeePin())
                        setGeneratedPin(true)
                        if (pinError) setFieldErrors((errors) => ({ ...errors, pin: false }))
                        setFeedback({ tone: 'info', message: vi ? 'Đã tạo PIN mới. Lưu để áp dụng.' : 'New PIN generated. Save to apply it.' })
                      }}>{vi ? 'Tạo PIN ngẫu nhiên' : 'Generate random PIN'}</button>}
                      <button type="button" className="secondary" disabled={emailPinDisabled}
                        aria-describedby="hr-pin-email-help" onClick={() => void emailNewPin()}>
                        {emailing
                          ? (vi ? 'Đang tạo và gửi…' : 'Generating and sending…')
                          : (vi ? 'Tạo và gửi PIN mới qua email' : 'Generate and email new PIN')}
                      </button>
                    </div>
                    <p className="hr-access-help" id="hr-pin-email-help">{emailPinHelp}</p>
                  </div>
                )}
                <div className="hr-access-footer">
                  <div role="status">
                    {feedback && <p className="hr-access-feedback" data-tone={feedback.tone}>{feedback.message}</p>}
                  </div>
                  {directory.canEdit && <button className="primary" type="submit">{vi ? 'Lưu quyền truy cập' : 'Save employee access'}</button>}
                </div>
              </fieldset>
            </form>
          )}
        </div>
      )}
    </section>
  )
}
