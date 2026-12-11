export interface ResetOtpRequestResult {
  ok: boolean
  message: string
}

export interface ResetOtpVerifyResult extends ResetOtpRequestResult {
  resetToken?: string
  resetUrl?: string
  username?: string
  email?: string
}

export interface CompleteResetResult extends ResetOtpRequestResult {
  userId?: string
  username?: string
  email?: string
}

async function postJson<T extends ResetOtpRequestResult>(url: string, body: Record<string, unknown>): Promise<T> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = (await response.json()) as T
    return data
  } catch {
    return { ok: false, message: 'Không kết nối được máy chủ.' } as T
  }
}

export const requestResetOtp = (username: string) =>
  postJson<ResetOtpRequestResult>('/api/auth/request-reset-otp', { username })

export const verifyResetOtp = (username: string, code: string) =>
  postJson<ResetOtpVerifyResult>('/api/auth/verify-reset-otp', { username, code })

export const completePasswordReset = (resetToken: string, newPassword: string) =>
  postJson<CompleteResetResult>('/api/auth/complete-reset', { resetToken, newPassword })
