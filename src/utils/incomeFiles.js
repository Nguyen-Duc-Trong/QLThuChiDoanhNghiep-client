import incomesApi from '../services/incomesApi'

// Chứng từ khoản thu: cùng giới hạn với server (PDF / JPG / PNG, tối đa 10 MB / tệp)
export const INCOME_FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'
export const INCOME_FILE_MAX_SIZE = 10 * 1024 * 1024
const EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png']

/** Lỗi của một tệp trước khi gửi, hoặc null nếu hợp lệ */
export function incomeFileError(file) {
  const ext = file.name.split('.').pop()?.toLowerCase()
  if (!EXTENSIONS.includes(ext)) return `"${file.name}" phải là PDF, JPG hoặc PNG.`
  if (file.size > INCOME_FILE_MAX_SIZE) return `"${file.name}" vượt quá 10 MB.`
  return null
}

/** "1,2 MB" / "486 KB" */
export function formatFileSize(size) {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB`
  return `${Math.max(1, Math.round(size / 1024))} KB`
}

/** Mở chứng từ ở tab mới (tải qua axios để kèm cookie, tự refresh token). Mở tab trước để không bị chặn popup. */
export async function openIncomeAttachment(incomeId, attachmentId) {
  const win = window.open('', '_blank')
  try {
    const blob = await incomesApi.attachment(incomeId, attachmentId)
    const url = URL.createObjectURL(blob)
    if (win) win.location.href = url
    else window.location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (error) {
    win?.close()
    throw error
  }
}
