import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import dashboardApi from '../../services/dashboardApi'
import { withApiError } from '../../utils/apiError'
import { logout } from './sessionSlice'

// Màn 01–04 · Tổng quan theo vai trò. Tháng đang xem dùng chung (rỗng = tháng hiện tại do server chọn).

/** { kind: 'employee'|'department'|'accountant'|'executive', month? } */
export const fetchDashboard = createAsyncThunk(
  'dashboard/fetch',
  withApiError(async ({ kind, month }) => (await dashboardApi.get(kind, month ? { month } : {})).data),
)

const dashboardSlice = createSlice({
  name: 'dashboard',
  initialState: { kind: null, data: null, loading: false, error: null, month: '' },
  reducers: {
    setDashboardMonth: (state, action) => {
      state.month = action.payload ?? ''
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchDashboard.pending, (state, action) => {
        state.loading = true
        state.error = null
        // Đổi sang màn khác thì bỏ dữ liệu cũ để không hiển thị nhầm cấu trúc
        if (state.kind !== action.meta.arg.kind) {
          state.kind = action.meta.arg.kind
          state.data = null
        }
      })
      .addCase(fetchDashboard.fulfilled, (state, action) => {
        state.loading = false
        state.data = action.payload
      })
      .addCase(fetchDashboard.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload ?? { message: action.error.message }
      })
      .addCase(logout.pending, (state) => {
        state.kind = null
        state.data = null
        state.month = ''
      })
  },
})

export const { setDashboardMonth } = dashboardSlice.actions
export default dashboardSlice.reducer

export const selectDashboard = (state) => state.dashboard
export const selectDashboardMonth = (state) => state.dashboard.month
