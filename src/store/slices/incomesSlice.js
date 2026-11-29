import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import incomesApi from '../../services/incomesApi'
import { withApiError } from '../../utils/apiError'
import { logout } from './sessionSlice'

// Màn 05–07 · Khoản thu: danh sách + thống kê, form đề nghị, chi tiết (kiểm tra hồ sơ, ghi nhận đợt thu, chứng từ)

export const INCOMES_PAGE_SIZE = 8
const EMPTY_STAT = { count: 0, amount: 0 }
const EMPTY_VIEWS = { ALL: 0, CHO_KIEM_TRA: 0, CHO_THU: 0, THU_MOT_PHAN: 0, DA_THU: 0, QUA_HAN: 0, KHAC: 0 }
const EMPTY_STATS = { expected: EMPTY_STAT, received: EMPTY_STAT, outstanding: EMPTY_STAT, overdue: EMPTY_STAT, views: EMPTY_VIEWS }
const EMPTY_FORM_OPTIONS = { department: null, departments: [], categories: [], accounts: [], requesterName: '' }

/** Bộ lọc dùng chung cho danh sách và thống kê (thống kê bỏ tab / trang) */
const filterParams = (query) => {
  const params = {}
  if (query.search?.trim()) params.search = query.search.trim()
  if (query.departmentId) params.departmentId = query.departmentId
  if (query.account) params.account = query.account
  if (query.month) params.month = query.month
  return params
}

export const fetchIncomes = createAsyncThunk(
  'incomes/fetchList',
  withApiError(async (query) => {
    const params = { ...filterParams(query), page: query.page, limit: query.limit }
    if (query.view && query.view !== 'ALL') params.view = query.view
    const res = await incomesApi.list(params)
    return { items: res.data ?? [], meta: res.meta }
  }),
)
export const fetchIncomeStats = createAsyncThunk(
  'incomes/fetchStats',
  withApiError(async (query) => (await incomesApi.stats(filterParams(query))).data),
)
export const fetchIncomeFormOptions = createAsyncThunk(
  'incomes/fetchFormOptions',
  withApiError(async () => (await incomesApi.formOptions()).data ?? EMPTY_FORM_OPTIONS),
)
export const fetchIncomeDetail = createAsyncThunk(
  'incomes/fetchDetail',
  withApiError(async (idOrCode) => (await incomesApi.getById(idOrCode)).data),
)

/** Lưu nháp: chưa có id thì tạo mới (server cấp mã THU-...), có rồi thì cập nhật */
export const saveIncomeDraft = createAsyncThunk(
  'incomes/saveDraft',
  withApiError(async ({ id, body }) => (await (id ? incomesApi.updateDraft(id, body) : incomesApi.createDraft(body))).data),
)
/** Gửi cho kế toán; hồ sơ Cần bổ sung thì gửi lại */
export const submitIncome = createAsyncThunk(
  'incomes/submit',
  withApiError(async ({ id, body }) => (await (id ? incomesApi.submit(id, body) : incomesApi.createAndSubmit(body))).data),
)
export const cancelIncome = createAsyncThunk('incomes/cancel', withApiError(async (id) => (await incomesApi.cancel(id)).data))
/** { id, decision: 'DAT'|'BO_SUNG'|'HUY', note? } */
export const checkIncome = createAsyncThunk(
  'incomes/check',
  withApiError(async ({ id, decision, note }) => (await incomesApi.check(id, { decision, note })).data),
)
/** { id, amount, receivedDate, bankReference, note?, file } */
export const addIncomeReceipt = createAsyncThunk(
  'incomes/addReceipt',
  withApiError(async ({ id, ...receipt }) => (await incomesApi.addReceipt(id, receipt)).data),
)
/** { id, files: File[] } — trả về danh sách chứng từ hồ sơ */
export const uploadIncomeAttachments = createAsyncThunk(
  'incomes/uploadAttachments',
  withApiError(async ({ id, files }) => (await incomesApi.addAttachments(id, files)).data),
)
export const removeIncomeAttachment = createAsyncThunk(
  'incomes/removeAttachment',
  withApiError(async ({ id, attachmentId }) => (await incomesApi.removeAttachment(id, attachmentId)).data),
)

const setDetail = (state, action) => {
  state.acting = false
  state.saving = false
  if (action.payload) state.detail = action.payload
}

const incomesSlice = createSlice({
  name: 'incomes',
  initialState: {
    items: [],
    total: 0,
    query: { page: 1, limit: INCOMES_PAGE_SIZE, view: 'ALL', search: '', departmentId: '', account: '', month: '' },
    loading: false,
    error: null,
    stats: EMPTY_STATS,

    formOptions: EMPTY_FORM_OPTIONS,
    formOptionsLoading: false,
    formOptionsError: null,

    detail: null,
    detailLoading: false,
    detailError: null,

    saving: false,
    // Đang kiểm tra / ghi nhận đợt thu / hủy
    acting: false,
  },
  reducers: {
    /** Đổi bộ lọc thì về trang 1 (trừ khi chính là đổi trang) */
    setIncomesQuery: (state, action) => {
      state.query = { ...state.query, page: 1, ...action.payload }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchIncomes.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(fetchIncomes.fulfilled, (state, action) => {
        state.loading = false
        state.items = action.payload.items
        state.total = action.payload.meta?.total ?? action.payload.items.length
      })
      .addCase(fetchIncomes.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload ?? { message: action.error.message }
      })
      .addCase(fetchIncomeStats.fulfilled, (state, action) => {
        state.stats = action.payload ?? EMPTY_STATS
      })
      .addCase(fetchIncomeFormOptions.pending, (state) => {
        state.formOptionsLoading = true
        state.formOptionsError = null
      })
      .addCase(fetchIncomeFormOptions.fulfilled, (state, action) => {
        state.formOptionsLoading = false
        state.formOptions = action.payload
      })
      .addCase(fetchIncomeFormOptions.rejected, (state, action) => {
        state.formOptionsLoading = false
        state.formOptionsError = action.payload ?? { message: action.error.message }
      })
      .addCase(fetchIncomeDetail.pending, (state) => {
        state.detailLoading = true
        state.detailError = null
      })
      .addCase(fetchIncomeDetail.fulfilled, (state, action) => {
        state.detailLoading = false
        state.detail = action.payload
      })
      .addCase(fetchIncomeDetail.rejected, (state, action) => {
        state.detailLoading = false
        state.detail = null
        state.detailError = action.payload ?? { message: action.error.message }
      })
      .addCase(uploadIncomeAttachments.fulfilled, (state, action) => {
        if (state.detail?.id === action.meta.arg.id) state.detail.attachments = action.payload ?? []
      })
      .addCase(removeIncomeAttachment.fulfilled, (state, action) => {
        if (state.detail?.id === action.meta.arg.id) state.detail.attachments = action.payload ?? []
      })
      .addCase(logout.pending, (state) => {
        state.items = []
        state.total = 0
        state.stats = EMPTY_STATS
        state.detail = null
        state.formOptions = EMPTY_FORM_OPTIONS
      })

    for (const thunk of [saveIncomeDraft, submitIncome]) {
      builder
        .addCase(thunk.pending, (state) => {
          state.saving = true
        })
        .addCase(thunk.fulfilled, setDetail)
        .addCase(thunk.rejected, (state) => {
          state.saving = false
        })
    }
    for (const thunk of [cancelIncome, checkIncome, addIncomeReceipt]) {
      builder
        .addCase(thunk.pending, (state) => {
          state.acting = true
        })
        .addCase(thunk.fulfilled, setDetail)
        .addCase(thunk.rejected, (state) => {
          state.acting = false
        })
    }
  },
})

export const { setIncomesQuery } = incomesSlice.actions
export default incomesSlice.reducer

export const selectIncomes = (state) => state.incomes.items
export const selectIncomesTotal = (state) => state.incomes.total
export const selectIncomesQuery = (state) => state.incomes.query
export const selectIncomesLoading = (state) => state.incomes.loading
export const selectIncomesError = (state) => state.incomes.error
export const selectIncomeStats = (state) => state.incomes.stats
export const selectIncomeFormOptions = (state) => state.incomes.formOptions
export const selectIncomeFormOptionsLoading = (state) => state.incomes.formOptionsLoading
export const selectIncomeFormOptionsError = (state) => state.incomes.formOptionsError
export const selectIncomeDetail = (state) => state.incomes.detail
export const selectIncomeDetailLoading = (state) => state.incomes.detailLoading
export const selectIncomeDetailError = (state) => state.incomes.detailError
export const selectIncomeSaving = (state) => state.incomes.saving
export const selectIncomeActing = (state) => state.incomes.acting
