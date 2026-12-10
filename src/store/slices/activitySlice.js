import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import activityLogsApi from '../../services/activityLogsApi'
import { withApiError } from '../../utils/apiError'
import { logout } from './sessionSlice'

export const ACTIVITY_PAGE_SIZE = 15

/** Bỏ tham số rỗng để server không phải lọc */
export function toActivityParams(query) {
  const params = {}
  for (const key of ['actorId', 'module', 'action', 'from', 'to', 'search']) {
    const value = typeof query[key] === 'string' ? query[key].trim() : query[key]
    if (value) params[key] = value
  }
  return params
}

export const fetchActivityLogs = createAsyncThunk(
  'activity/fetchList',
  withApiError(async (query) => {
    const res = await activityLogsApi.list({ page: query.page, limit: query.limit, ...toActivityParams(query) })
    return { items: res.data ?? [], meta: res.meta }
  }),
)

export const fetchActivityOptions = createAsyncThunk(
  'activity/fetchOptions',
  withApiError(async () => (await activityLogsApi.options()).data),
)

const initialQuery = { page: 1, limit: ACTIVITY_PAGE_SIZE, actorId: '', module: '', action: '', from: '', to: '', search: '' }

const activitySlice = createSlice({
  name: 'activity',
  initialState: {
    items: [],
    total: 0,
    query: initialQuery,
    options: { actors: [], modules: [], actions: [], companyWide: false },
    loading: false,
    error: null,
    lastRequestId: null,
  },
  reducers: {
    /** Đổi bộ lọc / trang. Đổi bộ lọc (không phải page) thì quay về trang 1. */
    setActivityQuery(state, action) {
      const patch = action.payload
      const resetPage = Object.keys(patch).some((key) => key !== 'page')
      state.query = { ...state.query, ...patch, ...(resetPage && !('page' in patch) ? { page: 1 } : {}) }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(logout.pending, (state) => {
        state.items = []
        state.total = 0
        state.query = initialQuery
      })
      // Chỉ nhận kết quả của lần tải mới nhất (đổi bộ lọc liên tục thì kết quả cũ về sau bị bỏ qua)
      .addCase(fetchActivityLogs.pending, (state, action) => {
        state.lastRequestId = action.meta.requestId
        state.loading = true
        state.error = null
      })
      .addCase(fetchActivityLogs.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.lastRequestId) return
        state.loading = false
        state.items = action.payload.items
        state.total = action.payload.meta?.total ?? action.payload.items.length
      })
      .addCase(fetchActivityLogs.rejected, (state, action) => {
        if (action.meta.requestId !== state.lastRequestId) return
        state.loading = false
        state.error = action.payload?.message ?? 'Không tải được nhật ký'
      })
      .addCase(fetchActivityOptions.fulfilled, (state, action) => {
        state.options = { ...state.options, ...action.payload }
      })
  },
})

export const { setActivityQuery } = activitySlice.actions
export default activitySlice.reducer

export const selectActivity = (state) => state.activity
