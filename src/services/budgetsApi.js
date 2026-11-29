import axiosInstance from '../utils/axiosInstance'
import { API_BUDGET_ALLOCATIONS, API_BUDGET_PERIODS, API_BUDGETS } from '../constants/urlConfig'

/**
 * Gọi API ngân sách (server/src/budgets).
 *
 * Period: { id, code, name, startDate, endDate, status: 'NHAP'|'MO'|'DONG', statusLabel, totalLimit, warningThreshold }
 * Totals: { planned, spent, committed, available, usagePercent, status: 'CON_KHA_DUNG'|'GAN_VUOT'|'HET_HAN_MUC' }
 * Line: { id, departmentId, departmentName, categoryId, categoryName, name, label, plannedAmount, spentAmount,
 *   committedAmount, availableAmount, usagePercent, status }
 * Monthly: { months: ['2026-10'], labels: ['T10/2026'], spent: [], committed: [], plan: [] }
 * Request: { id, code, purpose, amount, status, statusLabel, requesterName, departmentName, lineLabel, dueDate, submittedAt }
 * Allocation: { id, code, status, statusLabel, totalAmount, periodLimit, proposedLimit, reason, createdByName, submittedAt,
 *   decidedByName, decidedAt, decisionNote, items?: [{ budgetLineId, departmentId, departmentName, categoryId, categoryName, previousAmount, amount }] }
 */
const enc = encodeURIComponent

const budgetsApi = {
  periods: () => axiosInstance.get(API_BUDGET_PERIODS),
  /** { code, name, startDate, endDate, totalLimit, warningThreshold?, status? } */
  createPeriod: (body) => axiosInstance.post(API_BUDGET_PERIODS, body),
  /** { name?, status?, warningThreshold? } — hạn mức chỉ đổi qua phiếu phân bổ */
  updatePeriod: (id, body) => axiosInstance.patch(`${API_BUDGET_PERIODS}/${enc(id)}`, body),

  /** GET ?periodId&departmentId&categoryId — { period, periods, totals, paidTransactions, approvedWaiting, lines, departments, monthly, related, filters, pendingAllocation } */
  overview: (params) => axiosInstance.get(`${API_BUDGETS}/overview`, { params }),
  /** id = uuid hoặc 'mine' — { department, period, periods, totals, lines, monthly, requests, dueSoon, log, companyWide } */
  department: (id, params) => axiosInstance.get(`${API_BUDGETS}/departments/${enc(id)}`, { params }),

  /** { period, periods, lines, open: Allocation|null, history, departments, categories, canEdit, canDecide, blockedReason } */
  workspace: (params) => axiosInstance.get(`${API_BUDGET_ALLOCATIONS}/workspace`, { params }),
  /** body: { periodId, items: [{ budgetLineId?, departmentId, categoryId, amount }], reason? } */
  saveAllocation: (body) => axiosInstance.post(API_BUDGET_ALLOCATIONS, body),
  submitAllocation: (body) => axiosInstance.post(`${API_BUDGET_ALLOCATIONS}/submit`, body),
  withdrawAllocation: (id) => axiosInstance.post(`${API_BUDGET_ALLOCATIONS}/${enc(id)}/withdraw`),
  discardAllocation: (id) => axiosInstance.delete(`${API_BUDGET_ALLOCATIONS}/${enc(id)}`),
  /** { decision: 'DUYET'|'TU_CHOI', note? } */
  decideAllocation: (id, body) => axiosInstance.post(`${API_BUDGET_ALLOCATIONS}/${enc(id)}/decide`, body),
}

export default budgetsApi
