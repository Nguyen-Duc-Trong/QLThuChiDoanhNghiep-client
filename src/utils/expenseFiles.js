import expensesApi from '../services/expensesApi'

// Chứng từ yêu cầu chi: cùng giới hạn với chứng từ khoản thu (PDF / JPG / PNG, tối đa 10 MB / tệp)
export { INCOME_FILE_ACCEPT as EXPENSE_FILE_ACCEPT, incomeFileError as expenseFileError, formatFileSize } from './incomeFiles'

export const EXPENSE_ATTACHMENT_KIND_LABEL = { CHUNG_TU: 'Chứng từ', HOA_DON_VAT: 'Hóa đơn VAT' }

/** Mở chứng từ ở tab mới (tải qua axios để kèm cookie, tự refresh token). Mở tab trước để không bị chặn popup. */
export async function openExpenseAttachment(expenseId, attachmentId) {
  const win = window.open('', '_blank')
  try {
    const blob = await expensesApi.attachment(expenseId, attachmentId)
    const url = URL.createObjectURL(blob)
    if (win) win.location.href = url
    else window.location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (error) {
    win?.close()
    throw error
  }
}
