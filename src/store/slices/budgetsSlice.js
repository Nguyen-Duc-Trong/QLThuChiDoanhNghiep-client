import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import budgetsApi from '../../services/budgetsApi'
import { withApiError } from '../../utils/apiError'
import { logout } from './sessionSlice'

// Màn 17–19 · Ngân sách: tổng quan toàn công ty, chi tiết phòng ban, phiếu phân bổ (kế toán soạn, lãnh đạo duyệt)

const clean = (params) => Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => v !== '' && v !== undefined && v !== null))

export const fetchBudgetOverview = createAsyncThunk(
  'budgets/fetchOverview',
  withApiError(async (filters) => (await budgetsApi.overview(clean(filters))).data),
)
/** { departmentId: uuid | 'mine', periodId? } */
export const fetchDepartmentBudget = createAsyncThunk(
  'budgets/fetchDepartment',
  withApiError(async ({ departmentId, periodId }) => (await budgetsApi.department(departmentId, clean({ periodId }))).data),
)
export const fetchAllocationWorkspace = createAsyncThunk(
  'budgets/fetchWorkspace',
  withApiError(async (periodId) => (await budgetsApi.workspace(clean({ periodId }))).data),
)

/** { submit, body: { periodId, items, reason? } } — lưu nháp hoặc gửi lãnh đạo duyệt */
export const saveAllocation = createAsyncThunk(
  'budgets/saveAllocation',
  withApiError(async ({ submit, body }) => (await (submit ? budgetsApi.submitAllocation(body) : budgetsApi.saveAllocation(body))).data),
)
export const withdrawAllocation = createAsyncThunk('budgets/withdrawAllocation', withApiError(async (id) => (await budgetsApi.withdrawAllocation(id)).data))
export const discardAllocation = createAsyncThunk('budgets/discardAllocation', withApiError(async (id) => (await budgetsApi.discardAllocation(id)).data))
/** { id, decision: 'DUYET'|'TU_CHOI', note? } */
export const decideAllocation = createAsyncThunk(
  'budgets/decideAllocation',
  withApiError(async ({ id, decision, note }) => (await budgetsApi.decideAllocation(id, { decision, note })).data),
)
export const createBudgetPeriod = createAsyncThunk('budgets/createPeriod', withApiError(async (body) => (await budgetsApi.createPeriod(body)).data))
/** { id, ...{ name?, status?, warningThreshold? } } */
export const updateBudgetPeriod = createAsyncThunk(
  'budgets/updatePeriod',
  withApiError(async ({ id, ...body }) => (await budgetsApi.updatePeriod(id, body)).data),
)

const asyncState = () => ({ data: null, loading: false, error: null })

const budgetsSlice = createSlice({
  name: 'budgets',
  initialState: {
    overview: asyncState(),
    overviewFilters: { periodId: '', departmentId: '', categoryId: '' },
    department: asyncState(),
    workspace: asyncState(),
    // Kỳ đang xem dùng chung cho cả 3 màn (rỗng = kỳ hiện tại do server chọn)
    periodId: '',
    acting: false,
  },
  reducers: {
    setBudgetPeriod: (state, action) => {
      state.periodId = action.payload ?? ''
      state.overviewFilters = { ...state.overviewFilters, periodId: action.payload ?? '', departmentId: '', categoryId: '' }
    },
    setOverviewFilters: (state, action) => {
      state.overviewFilters = { ...state.overviewFilters, ...action.payload }
    },
  },
  extraReducers: (builder) => {
    const track = (thunk, key) =>
      builder
        .addCase(thunk.pending, (state) => {
          state[key].loading = true
          state[key].error = null
        })
        .addCase(thunk.fulfilled, (state, action) => {
          state[key].loading = false
          state[key].data = action.payload
        })
        .addCase(thunk.rejected, (state, action) => {
          state[key].loading = false
          state[key].error = action.payload ?? { message: action.error.message }
        })
    track(fetchBudgetOverview, 'overview')
    track(fetchDepartmentBudget, 'department')
    track(fetchAllocationWorkspace, 'workspace')

    for (const thunk of [saveAllocation, withdrawAllocation, discardAllocation, decideAllocation, createBudgetPeriod, updateBudgetPeriod]) {
      builder
        .addCase(thunk.pending, (state) => {
          state.acting = true
        })
        .addCase(thunk.fulfilled, (state) => {
          state.acting = false
        })
        .addCase(thunk.rejected, (state) => {
          state.acting = false
        })
    }
    builder.addCase(logout.pending, (state) => {
      state.overview = asyncState()
      state.department = asyncState()
      state.workspace = asyncState()
      state.periodId = ''
    })
  },
})

export const { setBudgetPeriod, setOverviewFilters } = budgetsSlice.actions
export default budgetsSlice.reducer

export const selectBudgetOverview = (state) => state.budgets.overview
export const selectOverviewFilters = (state) => state.budgets.overviewFilters
export const selectDepartmentBudget = (state) => state.budgets.department
export const selectAllocationWorkspace = (state) => state.budgets.workspace
export const selectBudgetPeriodId = (state) => state.budgets.periodId
export const selectBudgetActing = (state) => state.budgets.acting
