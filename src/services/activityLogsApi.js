import axiosInstance from '../utils/axiosInstance'
import { API_ACTIVITY_LOGS } from '../constants/urlConfig'

/**
 * Nhật ký hoạt động (server/src/activity-logs) — bất biến, chỉ đọc. Phạm vi dữ liệu do server quyết định theo quyền.
 *
 * Log: { id, createdAt, actorId, actorName, actorRole, module, entityType, entityId, target, action, actionLabel,
 *   detail, status, statusLabel, tone, before: Snapshot|null, after: Snapshot|null }
 * Snapshot: { status, statusLabel, rows: string[] }
 * Query: { page, limit, actorId, module, action (nhãn), from: 'YYYY-MM-DD', to: 'YYYY-MM-DD', search }
 */
const activityLogsApi = {
  list: (params) => axiosInstance.get(API_ACTIVITY_LOGS, { params }),
  /** { actors: [{ id, name }], modules: string[], actions: string[], companyWide } */
  options: () => axiosInstance.get(`${API_ACTIVITY_LOGS}/options`),
  /** CSV (Blob) theo cùng bộ lọc */
  export: (params) => axiosInstance.get(`${API_ACTIVITY_LOGS}/export`, { params, responseType: 'blob', timeout: 60000 }),
}

export default activityLogsApi
