import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useDispatch, useSelector } from 'react-redux'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import { Download, Plus } from 'lucide-react'
import {
  AppAlert,
  CustomTab,
  DataTable,
  EmptyState,
  FilterBar,
  FilterSelect,
  PageHeader,
  SearchInput,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
  TablePaginationBar,
  TOAST_OPTIONS,
  TwoLineText,
  useToast,
} from '../components'
import {
  fetchIncomeFormOptions,
  fetchIncomeStats,
  fetchIncomes,
  selectIncomeFormOptions,
  selectIncomeStats,
  selectIncomes,
  selectIncomesError,
  selectIncomesLoading,
  selectIncomesQuery,
  selectIncomesTotal,
  setIncomesQuery,
} from '../store/slices/incomesSlice'
import { selectIncomeCheckCount } from '../store/slices/notificationsSlice'
import incomesApi from '../services/incomesApi'
import useOnChange from '../hooks/useOnChange'
import { formatDate, formatMoney } from '../utils/format'
import Can from '../components/common/Can'
import { PERMS } from '../constants/permissions'

// Màn 05 · Quản lý khoản thu. Kế toán / lãnh đạo thấy toàn công ty, trưởng phòng thấy phòng mình, nhân viên thấy khoản mình tạo.
const TABS = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'CHO_KIEM_TRA', label: 'Chờ kiểm tra' },
  { value: 'CHO_THU', label: 'Chờ thu' },
  { value: 'QUA_HAN', label: 'Quá hạn' },
  { value: 'THU_MOT_PHAN', label: 'Thu một phần' },
  { value: 'DA_THU', label: 'Đã thu' },
  { value: 'KHAC', label: 'Nháp / Bổ sung / Hủy' },
]

/** 12 tháng gần nhất (theo hạn thu) + "Tất cả kỳ" */
function monthOptions() {
  const now = new Date()
  const options = [{ value: '', label: 'Tất cả kỳ' }]
  for (let i = 0; i < 12; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    options.push({ value, label: `Hạn thu tháng ${d.getMonth() + 1}/${d.getFullYear()}` })
  }
  return options
}

// Đánh dấu UTF-8 để Excel đọc đúng tiếng Việt
const BOM = String.fromCharCode(0xfeff)
const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`

export default function IncomeListPage() {
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const showToast = useToast()
  const rows = useSelector(selectIncomes)
  const total = useSelector(selectIncomesTotal)
  const query = useSelector(selectIncomesQuery)
  const loading = useSelector(selectIncomesLoading)
  const loadError = useSelector(selectIncomesError)
  const stats = useSelector(selectIncomeStats)
  const options = useSelector(selectIncomeFormOptions)
  const toCheckCount = useSelector(selectIncomeCheckCount)
  const [search, setSearch] = useState(query.search)
  const [exporting, setExporting] = useState(false)
  const months = useMemo(() => monthOptions(), [])

  const reload = useCallback(() => {
    dispatch(fetchIncomes(query))
    dispatch(fetchIncomeStats(query))
  }, [dispatch, query])

  useEffect(() => {
    reload()
  }, [reload])

  useEffect(() => {
    dispatch(fetchIncomeFormOptions())
  }, [dispatch])

  // Có khoản thu mới chờ kiểm tra (server đẩy qua SSE) → tải lại
  useOnChange(toCheckCount, reload)

  // Chờ người dùng gõ xong 300ms mới gọi API tìm kiếm
  useEffect(() => {
    if (search === query.search) return undefined
    const timer = setTimeout(() => dispatch(setIncomesQuery({ search })), 300)
    return () => clearTimeout(timer)
  }, [search, query.search, dispatch])

  const setFilter = (key) => (value) => dispatch(setIncomesQuery({ [key]: value }))
  const filtered = Boolean(query.search || query.departmentId || query.account || query.month)

  const tabItems = TABS.map((t) => ({ ...t, count: stats.views?.[t.value] ?? 0 }))
  const departmentOptions = [{ value: '', label: 'Tất cả phòng ban' }, ...options.departments.map((d) => ({ value: d.id, label: d.name }))]
  const accountOptions = [{ value: '', label: 'Tất cả tài khoản / quỹ' }, ...options.accounts.map((a) => ({ value: a, label: a }))]

  const exportCsv = async () => {
    setExporting(true)
    try {
      const params = { limit: 100, page: 1 }
      if (query.view !== 'ALL') params.view = query.view
      for (const key of ['search', 'departmentId', 'account', 'month']) if (query[key]) params[key] = query[key]
      const res = await incomesApi.list(params)
      const header = ['Mã', 'Nội dung', 'Đối tượng nộp', 'Phòng ban', 'Dự kiến', 'Thực nhận', 'Còn phải thu', 'Hạn thu', 'Tài khoản', 'Trạng thái']
      const lines = (res.data ?? []).map((r) =>
        [r.code, r.title, r.payerName, r.departmentName, r.expectedAmount ?? 0, r.receivedAmount, r.remainingAmount, r.dueDate, r.receivingAccount, r.overdue ? `Quá hạn · ${r.statusLabel}` : r.statusLabel]
          .map(csvCell)
          .join(','),
      )
      const blob = new Blob([`${BOM}${[header.map(csvCell).join(','), ...lines].join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `khoan-thu-${new Date().toLocaleDateString('sv-SE')}.csv`
      a.click()
      URL.revokeObjectURL(url)
      if ((res.meta?.total ?? 0) > 100) showToast('Đã xuất 100 khoản thu đầu tiên theo bộ lọc', 'info')
    } catch (error) {
      showToast(error?.response?.data?.message || 'Xuất danh sách thất bại', 'error', TOAST_OPTIONS.fromError(error))
    } finally {
      setExporting(false)
    }
  }

  const columns = [
    { key: 'code', header: 'Mã / Nội dung', render: (r) => <TwoLineText primary={r.code} secondary={r.title || '(Chưa nhập nội dung)'} /> },
    { key: 'payer', header: 'Đối tượng nộp / Phòng', render: (r) => <TwoLineText primary={r.payerName || '—'} secondary={r.departmentName || '—'} /> },
    { key: 'expected', header: 'Dự kiến', align: 'right', render: (r) => formatMoney(r.expectedAmount ?? 0, { unit: false }) },
    { key: 'received', header: 'Thực nhận', align: 'right', render: (r) => formatMoney(r.receivedAmount, { unit: false }) },
    { key: 'remaining', header: 'Còn phải thu', align: 'right', render: (r) => formatMoney(r.remainingAmount, { unit: false }) },
    { key: 'dueDate', header: 'Hạn / Tài khoản', render: (r) => <TwoLineText primary={r.dueDate ? formatDate(r.dueDate) : '—'} secondary={r.receivingAccount || '—'} /> },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) =>
        r.overdue ? <StatusBadge label={`Quá hạn · ${r.statusLabel}`} tone="danger" /> : <StatusBadge status={r.status} label={r.statusLabel} />,
    },
    {
      key: 'action',
      header: '',
      width: 60,
      render: (r) => (
        <Link component="button" underline="hover" sx={{ fontSize: 13, fontWeight: 600 }} onClick={() => navigate(`/income/${r.code}`)}>
          Xem
        </Link>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow="05 / KẾ TOÁN"
        title="Quản lý khoản thu"
        description="Theo dõi phải thu và tiền đã thực nhận. Chỉ ghi nhận thực thu khi đã kiểm tra giao dịch."
        actions={
          <>
            <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportCsv} disabled={exporting || total === 0}>
              Xuất danh sách
            </Button>
            <Can permission={PERMS.INCOME_CREATE}>
              <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => navigate('/income/new')}>
                Tạo khoản thu
              </Button>
            </Can>
          </>
        }
      />

      <StatGrid>
        <StatCard label="Dự kiến thu" value={formatMoney(stats.expected.amount, { unit: false })} caption={`VND · ${stats.expected.count} khoản đã kiểm tra`} />
        <StatCard label="Đã thực nhận" value={formatMoney(stats.received.amount, { unit: false })} tone="success" caption={`VND · ${stats.received.count} khoản có tiền về`} />
        <StatCard label="Còn phải thu" value={formatMoney(stats.outstanding.amount, { unit: false })} caption={`VND · ${stats.outstanding.count} khoản đang theo dõi`} />
        <StatCard label="Quá hạn" value={formatMoney(stats.overdue.amount, { unit: false })} tone="danger" caption={`VND · ${stats.overdue.count} khoản cần theo dõi`} />
      </StatGrid>

      <SectionCard sx={{ mb: 3 }}>
        <CustomTab value={query.view} onChange={setFilter('view')} tabs={tabItems} sx={{ mb: 2.5 }} />

        <FilterBar
          search={<SearchInput value={search} onChange={setSearch} placeholder="Tìm mã, nội dung, đối tượng nộp, số hợp đồng..." width="100%" sx={{ flex: 1 }} />}
          sx={{ mb: 2.5 }}
        >
          <FilterSelect value={query.month} options={months} onChange={setFilter('month')} />
          <FilterSelect value={query.departmentId} options={departmentOptions} onChange={setFilter('departmentId')} />
          <FilterSelect value={query.account} options={accountOptions} onChange={setFilter('account')} />
        </FilterBar>

        {loadError ? (
          <EmptyState
            variant="network-error"
            description={loadError.message}
            action={<Button variant="outlined" onClick={reload}>Thử lại</Button>}
            compact
          />
        ) : (
          <DataTable
            columns={columns}
            rows={rows}
            loading={loading && rows.length === 0}
            minWidth={1000}
            onRowClick={(r) => navigate(`/income/${r.code}`)}
            emptyState={<EmptyState variant={filtered || query.view !== 'ALL' ? 'no-results' : 'empty'} compact />}
          />
        )}
        <StatusBadge label="Đơn vị: VND" tone="neutral" sx={{ mt: 2 }} />
        {total > 0 && (
          <TablePaginationBar page={query.page} pageSize={query.limit} total={total} onPageChange={(page) => dispatch(setIncomesQuery({ page }))} itemLabel="khoản thu" />
        )}
      </SectionCard>

      <AppAlert tone="info" title="Thu tiền không đi qua luồng phê duyệt chi">
        Nhân viên gửi đề nghị ghi nhận; kế toán kiểm tra, theo dõi phải thu và xác nhận từng đợt tiền thực nhận. Đã kiểm tra không có nghĩa là đã thu.
      </AppAlert>
    </>
  )
}
