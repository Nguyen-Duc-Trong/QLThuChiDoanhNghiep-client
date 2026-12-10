import axiosInstance from '../utils/axiosInstance'
import { API_NOTIFICATIONS } from '../constants/urlConfig'

/**
 * Thông báo (server/src/notifications).
 * - Số trên menu + chuông: kênh chính là SSE `${API_NOTIFICATIONS}/stream` (xem hooks/useNotificationStream);
 *   counts() dùng khi kết nối SSE bị từ chối: vừa lấy số, vừa để axios tự refresh phiên nếu access token hết hạn.
 * - Hộp thông báo: Notification { id, kind: 'action'|'due'|'info', tone, category, title, description, link, actionLabel, read, createdAt }
 */
const notificationsApi = {
  /** GET /notifications/counts — { approvals, payments, incomes, budgets, notifications } */
  counts: () => axiosInstance.get(`${API_NOTIFICATIONS}/counts`),
  streamUrl: `${API_NOTIFICATIONS}/stream`,
  /** GET /notifications?filter=unread|due|action&page&limit */
  list: (params) => axiosInstance.get(API_NOTIFICATIONS, { params }),
  /** { total, unread, due, action } */
  summary: () => axiosInstance.get(`${API_NOTIFICATIONS}/summary`),
  markRead: (id) => axiosInstance.patch(`${API_NOTIFICATIONS}/${encodeURIComponent(id)}/read`),
  /** { updated } */
  markAllRead: () => axiosInstance.patch(`${API_NOTIFICATIONS}/read-all`),
}

export default notificationsApi
