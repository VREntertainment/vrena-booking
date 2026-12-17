'use client'

import { useCallback, type Dispatch, type SetStateAction } from 'react'
import { updateCaptchaTokenState, warmSupabaseClientState, type AuthCredentialsActionContext } from './authCredentials.actions'

type LifecycleInput = Pick<AuthCredentialsActionContext, 'captchaTokenRef' | 'setCaptchaToken' | 'warmedSupabaseClientRef'>
  & { setTicketStatus: Dispatch<SetStateAction<string>>; setTicketStatusVariant: Dispatch<SetStateAction<'info' | 'error'>> }

/** Stable lifecycle callbacks keep CAPTCHA and subscriptions mounted across ordinary form updates. */
export function useBookingLifecycleActions({
  captchaTokenRef,
  setCaptchaToken,
  warmedSupabaseClientRef,
  setTicketStatus,
  setTicketStatusVariant,
}: LifecycleInput) {
  const updateCaptchaToken = useCallback((token: string) => updateCaptchaTokenState({ captchaTokenRef, setCaptchaToken }, token), [captchaTokenRef, setCaptchaToken])
  const warmSupabaseClient = useCallback(() => warmSupabaseClientState({ warmedSupabaseClientRef }), [warmedSupabaseClientRef])
  const clearTicketStatus = useCallback(() => {
    setTicketStatus('')
    setTicketStatusVariant('info')
  }, [setTicketStatus, setTicketStatusVariant])
  return { updateCaptchaToken, warmSupabaseClient, clearTicketStatus }
}
