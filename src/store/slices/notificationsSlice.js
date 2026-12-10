import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import notificationsApi from '../../services/notificationsApi'
import { withApiError } from '../../utils/apiError'
import { logout } from './sessionSlice'

// Số trên menu do server đẩy qua SSE: approvals = hồ sơ chờ tôi duyệt, payments = hồ sơ chờ thực chi (chỉ người được thực chi),
// incomes = khoản thu chờ kế toán kiểm tra (chỉ người có quyền xác nhận thu), budgets = phiếu phân bổ chờ lãnh đạo duyệt,
// notifications = thông báo chưa đọc (số trên chuông)

const EMPTY = { approvals: 0, payments: 0, incomes: 0, budgets: 0, notifications: 0 }
const EMPTY_SUMMARY = { total: 0, unread: 0, due: 0, action: 0 }

export const NOTIFICATIONS_PAGE_SIZE = 20

/** filter: '' | 'unread' | 'due' | 'action' */
export const fetchNotifications = createAsyncThunk(
  'notifications/fetchList',
  withApiError(async ({ filter = '', page = 1, limit = NOTIFICATIONS_PAGE_SIZE } = {}) => {
    const params = { page, limit }
    if (filter) params.filter = filter
    const res = await notificationsApi.list(params)
    return { items: res.data ?? [], meta: res.meta }
  }),
)

export const fetchNotificationSummary = createAsyncThunk(
  'notifications/fetchSummary',
  withApiError(async () => (await notificationsApi.summary()).data),
)

export const markNotificationRead = createAsyncThunk(
  'notifications/markRead',
  withApiError(async (id) => (await notificationsApi.markRead(id)).data),
)

export const markAllNotificationsRead = createAsyncThunk(
  'notifications/markAllRead',
  withApiError(async () => (await notificationsApi.markAllRead()).data),
)

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState: {
    counts: EMPTY,
    inbox: { items: [], total: 0, loading: false, error: null },
    summary: EMPTY_SUMMARY,
  },
  reducers: {
    setMenuCounts: (state, action) => {
      state.counts = { ...EMPTY, ...action.payload }
    },
  },
  extraReducers: (builder) => {
    builder
      // Đăng xuất: bỏ dữ liệu của người cũ
      .addCase(logout.pending, (state) => {
        state.counts = EMPTY
        state.inbox = { items: [], total: 0, loading: false, error: null }
        state.summary = EMPTY_SUMMARY
      })
      .addCase(fetchNotifications.pending, (state) => {
        state.inbox.loading = true
        state.inbox.error = null
      })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.inbox.loading = false
        state.inbox.items = action.payload.items
        state.inbox.total = action.payload.meta?.total ?? action.payload.items.length
      })
      .addCase(fetchNotifications.rejected, (state, action) => {
        state.inbox.loading = false
        state.inbox.error = action.payload?.message ?? 'Không tải được thông báo'
      })
      .addCase(fetchNotificationSummary.fulfilled, (state, action) => {
        state.summary = { ...EMPTY_SUMMARY, ...action.payload }
      })
      .addCase(markNotificationRead.fulfilled, (state, action) => {
        const item = state.inbox.items.find((n) => n.id === action.payload.id)
        if (item && !item.read) {
          item.read = true
          state.summary.unread = Math.max(0, state.summary.unread - 1)
          if (item.kind === 'due' || item.kind === 'action') {
            state.summary[item.kind] = Math.max(0, state.summary[item.kind] - 1)
          }
        }
      })
      .addCase(markAllNotificationsRead.fulfilled, (state) => {
        state.inbox.items.forEach((n) => {
          n.read = true
        })
        state.summary = { ...EMPTY_SUMMARY, total: state.summary.total }
      })
  },
})

export const { setMenuCounts } = notificationsSlice.actions
export default notificationsSlice.reducer

export const selectMenuCounts = (state) => state.notifications.counts
export const selectApprovalCount = (state) => state.notifications.counts.approvals
export const selectPendingPaymentCount = (state) => state.notifications.counts.payments
export const selectIncomeCheckCount = (state) => state.notifications.counts.incomes
export const selectBudgetApprovalCount = (state) => state.notifications.counts.budgets
export const selectUnreadNotificationCount = (state) => state.notifications.counts.notifications
export const selectNotificationInbox = (state) => state.notifications.inbox
export const selectNotificationSummary = (state) => state.notifications.summary
