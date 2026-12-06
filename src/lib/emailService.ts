export type OtpPurpose = 'REGISTER' | 'PASSWORD_RESET' | 'EMAIL_CHANGE_OLD' | 'EMAIL_CHANGE_NEW' | 'ACCOUNT_DELETE'

export async function sendOtpEmail(
  to: string,
  code: string,
  purpose: OtpPurpose,
): Promise<{ ok: boolean; message: string }> {
  try {
    const response = await fetch('/api/email/otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, code, purpose }),
    })
    const data = (await response.json()) as { ok?: boolean; message?: string }
    if (!response.ok || !data.ok) {
      return { ok: false, message: data.message || 'Không gửi được email xác minh.' }
    }
    return { ok: true, message: data.message || 'Đã gửi email xác minh.' }
  } catch {
    return { ok: false, message: 'Không kết nối được dịch vụ gửi email.' }
  }
}
