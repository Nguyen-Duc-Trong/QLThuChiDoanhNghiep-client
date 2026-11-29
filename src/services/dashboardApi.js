import axiosInstance from '../utils/axiosInstance'
import { API_DASHBOARD } from '../constants/urlConfig'

/**
 * Tổng quan theo vai trò (server/src/dashboard). kind: 'employee' | 'department' | 'accountant' | 'executive'.
 * params: { month?: 'YYYY-MM' } (mặc định tháng hiện tại). accountant / executive chỉ dành cho người xem toàn công ty.
 */
const dashboardApi = {
  get: (kind, params) => axiosInstance.get(`${API_DASHBOARD}/${kind}`, { params }),
}

export default dashboardApi
