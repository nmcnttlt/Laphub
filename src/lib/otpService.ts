export type OtpPurpose = 'REGISTER' | 'PASSWORD_RESET' | 'ACCOUNT_DELETE'

export interface OtpRequestResult {
  ok: boolean
  message: string
}

export interface OtpVerifyResult extends OtpRequestResult {
  purpose?: OtpPurpose
  username?: string
  email?: string
  userId?: string | null
  actionToken?: string
  reason?: 'INVALID' | 'EXPIRED' | 'LOCKED'
}

async function postJson<T extends OtpRequestResult>(url: string, body: Record<string, unknown>): Promise<T> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return (await response.json()) as T
  } catch {
    return { ok: false, message: 'Không kết nối được máy chủ.' } as T
  }
}

export const requestOtp = (email: string, purpose: OtpPurpose, username?: string) =>
  postJson<OtpRequestResult>('/api/otp/request', { email, purpose, username })

export const verifyOtp = (email: string, otp: string, purpose: OtpPurpose) =>
  postJson<OtpVerifyResult>('/api/otp/verify', { email, otp, purpose })
