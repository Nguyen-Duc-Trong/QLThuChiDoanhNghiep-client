import axiosInstance from '../utils/axiosInstance'
import { API_INCOMES } from '../constants/urlConfig'

/**
 * Gọi API khoản thu (server/src/incomes). Thu không đi qua luồng duyệt chi:
 * nhân viên gửi đề nghị → kế toán kiểm tra (Đạt / Bổ sung / Hủy) → kế toán ghi nhận từng đợt tiền thực nhận.
 *
 * Body lưu / gửi (mọi trường có thể rỗng khi lưu nháp):
 * { title, contractNumber, categoryId, departmentId, payerName, receivingAccount, expectedAmount,
 *   expectedDate: 'YYYY-MM-DD', dueDate: 'YYYY-MM-DD', note }
 *
 * ListItem: { id, code, title, payerName, departmentName, categoryName, receivingAccount, expectedAmount, receivedAmount,
 *   remainingAmount, dueDate, overdue, status, statusLabel, requesterName, updatedAt }
 * Detail: ListItem + { contractNumber, categoryId, departmentId, requesterId, expectedDate, note, version, submittedAt,
 *   checkedByName, checkedAt, receipts: Receipt[], attachments: Attachment[], history: History[], changeRequest: History|null,
 *   canEdit, canCancel, canCheck, canRecordReceipt, blockedReason }
 * Receipt: { id, amount, receivedDate, bankReference, receivingAccount, confirmedByName, confirmedAt, note, attachment }
 * Attachment: { id, fileName, mimeType, size, uploadedByName, createdAt }
 * History: { id, type, label, version, actorName, amount, note, createdAt }
 */
const enc = encodeURIComponent

const incomesApi = {
  /** { department, departments, categories, accounts, requesterName } */
  formOptions: () => axiosInstance.get(`${API_INCOMES}/form-options`),
  /** GET /incomes?page&limit&search&view&departmentId&account&month */
  list: (params) => axiosInstance.get(API_INCOMES, { params }),
  /** { expected, received, outstanding, overdue: { count, amount }, views: { ALL, CHO_KIEM_TRA, ... } } */
  stats: (params) => axiosInstance.get(`${API_INCOMES}/stats`, { params }),
  getById: (idOrCode) => axiosInstance.get(`${API_INCOMES}/${enc(idOrCode)}`),
  createDraft: (body) => axiosInstance.post(API_INCOMES, body),
  updateDraft: (id, body) => axiosInstance.patch(`${API_INCOMES}/${enc(id)}`, body),
  createAndSubmit: (body) => axiosInstance.post(`${API_INCOMES}/submit`, body),
  /** Lưu + gửi; hồ sơ Cần bổ sung thì gửi lại thành phiên bản mới */
  submit: (id, body) => axiosInstance.post(`${API_INCOMES}/${enc(id)}/submit`, body),
  cancel: (id) => axiosInstance.post(`${API_INCOMES}/${enc(id)}/cancel`),
  /** decision: 'DAT' | 'BO_SUNG' | 'HUY'; note bắt buộc khi Bổ sung / Hủy */
  check: (id, body) => axiosInstance.post(`${API_INCOMES}/${enc(id)}/check`, body),
  /** { amount, receivedDate, bankReference, note?, file } — file: sao kê / phiếu thu (bắt buộc) */
  addReceipt: (id, { amount, receivedDate, bankReference, note, file }) => {
    const form = new FormData()
    form.append('amount', String(amount))
    form.append('receivedDate', receivedDate)
    form.append('bankReference', bankReference)
    if (note) form.append('note', note)
    form.append('file', file)
    return axiosInstance.post(`${API_INCOMES}/${enc(id)}/receipts`, form, { timeout: 60000 })
  },
  /** files: File[] (tối đa 5 / lần) — trả về danh sách chứng từ hồ sơ */
  addAttachments: (id, files) => {
    const form = new FormData()
    files.forEach((file) => form.append('files', file))
    return axiosInstance.post(`${API_INCOMES}/${enc(id)}/attachments`, form, { timeout: 60000 })
  },
  removeAttachment: (id, attachmentId) => axiosInstance.delete(`${API_INCOMES}/${enc(id)}/attachments/${enc(attachmentId)}`),
  /** Nội dung file (Blob) */
  attachment: (id, attachmentId) =>
    axiosInstance.get(`${API_INCOMES}/${enc(id)}/attachments/${enc(attachmentId)}`, { responseType: 'blob' }),
}

export default incomesApi
