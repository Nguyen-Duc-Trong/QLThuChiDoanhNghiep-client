import { useCallback, useEffect } from 'react'
import { useNavigate } from 'react-router'
import { useDispatch, useSelector } from 'react-redux'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { CalendarDays, Download, SlidersHorizontal } from 'lucide-react'
import {
  ArrowLink,
  BudgetCard,
  DataTable,
  EmptyState,
  FilterSelect,
  PageHeader,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
  TwoLineText,
} from '../../components'
import SpendingBarChart from '../../components/data/SpendingBarChart'
import { STATUS } from '../../constants/status'
import {
  fetchBudgetOverview,
  selectBudgetOverview,
  selectOverviewFilters,
  setBudgetPeriod,
  setOverviewFilters,
} from '../../store/slices/budgetsSlice'
import { selectBudgetApprovalCount } from '../../store/slices/notificationsSlice'
import useOnChange from '../../hooks/useOnChange'
import { formatDate, formatMoney } from '../../utils/format'
import { LINE_CSV_HEADER, budgetAlert, downloadCsv, lineCsvRow, millions, millionsLabel, periodOptions } from '../../utils/budget'
import Can from '../../components/common/Can'
import { PERMS } from '../../constants/permissions'

// Màn 17 · Tổng quan ngân sách (kế toán, lãnh đạo xem toàn công ty).
export default function BudgetOverviewPage() {
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const { data, loading, error } = useSelector(selectBudgetOverview)
  const filters = useSelector(selectOverviewFilters)
  const pendingCount = useSelector(selectBudgetApprovalCount)

  const reload = useCallback(() => dispatch(fetchBudgetOverview(filters)), [dispatch, filters])
  useEffect(() => {
    reload()
  }, [reload])
  // Phiếu phân bổ vừa được gửi / duyệt → số liệu có thể đổi
  useOnChange(pendingCount, reload)

  if (!data) {
    return error ? (
      <EmptyState
        variant="network-error"
        title="Không tải được tổng quan ngân sách"
        description={error.message}
        action={<Button variant="outlined" onClick={reload}>Thử lại</Button>}
      />
    ) : (
      <EmptyState variant="loading" />
    )
  }

  const { period, totals, lines, monthly, related } = data
  const departmentOptions = [{ value: '', label: 'Tất cả phòng ban' }, ...data.filters.departments.map((d) => ({ value: d.id, label: d.name }))]
  const categoryOptions = [{ value: '', label: 'Tất cả khoản mục' }, ...data.filters.categories.map((c) => ({ value: c.id, label: c.name }))]
  const scopeLabel = filters.departmentId
    ? `${data.filters.departments.find((d) => d.id === filters.departmentId)?.name ?? ''} · ${period.name}`
    : `${data.departments.length} phòng ban · ${period.name}`

  const exportCsv = () =>
    downloadCsv(
      `ngan-sach-${period.code}.csv`,
      LINE_CSV_HEADER,
      lines.map((l) => lineCsvRow(l, STATUS[l.status]?.label ?? l.status)),
    )

  const columns = [
    { key: 'department', header: 'Phòng ban / Khoản mục', render: (b) => <TwoLineText primary={b.departmentName} secondary={b.name || b.categoryName} /> },
    { key: 'planned', header: 'Ngân sách', align: 'right', render: (b) => formatMoney(b.plannedAmount, { unit: false }) },
    { key: 'spent', header: 'Đã chi', align: 'right', render: (b) => formatMoney(b.spentAmount, { unit: false }) },
    { key: 'committed', header: 'Cam kết', align: 'right', render: (b) => formatMoney(b.committedAmount, { unit: false }) },
    { key: 'available', header: 'Còn khả dụng', align: 'right', render: (b) => formatMoney(b.availableAmount, { unit: false }) },
    { key: 'usage', header: '% dùng', align: 'right', width: 80, render: (b) => `${b.usagePercent}%` },
    { key: 'status', header: 'Tình trạng', render: (b) => <StatusBadge status={b.status} /> },
  ]

  return (
    <>
      <PageHeader
        eyebrow="17 / NGÂN SÁCH"
        title="Tổng quan ngân sách"
        description="Theo dõi ngân sách theo kỳ, phòng ban, khoản mục và các yêu cầu liên quan đang xử lý."
        actions={
          <>
            <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportCsv} disabled={lines.length === 0}>
              Xuất báo cáo
            </Button>
            <Can permission={[PERMS.BUDGET_ALLOCATE, PERMS.APPROVAL_FINAL]}>
              <Button variant="contained" startIcon={<SlidersHorizontal size={16} />} onClick={() => navigate('/budgets/allocation')}>
                Mở phân bổ
              </Button>
            </Can>
          </>
        }
        tags={
          <>
            <StatusBadge label="Toàn công ty · VND" tone="primary" />
            <StatusBadge label={`${period.name} · ${period.statusLabel}`} tone={period.status === 'MO' ? 'success' : 'neutral'} />
            {data.pendingAllocation && (
              <StatusBadge
                label={`Phiếu ${data.pendingAllocation.code} · ${STATUS[data.pendingAllocation.status]?.label ?? data.pendingAllocation.status}`}
                tone="warning"
              />
            )}
          </>
        }
        toolbar={
          <>
            <FilterSelect value={period.id} options={periodOptions(data.periods)} onChange={(v) => dispatch(setBudgetPeriod(v))} icon={CalendarDays} />
            <FilterSelect value={filters.departmentId} options={departmentOptions} onChange={(v) => dispatch(setOverviewFilters({ departmentId: v }))} />
            <FilterSelect value={filters.categoryId} options={categoryOptions} onChange={(v) => dispatch(setOverviewFilters({ categoryId: v }))} />
          </>
        }
      />

      <StatGrid>
        <StatCard label="Ngân sách kế hoạch" value={formatMoney(totals.planned, { unit: false })} caption={`VND · ${scopeLabel}`} />
        <StatCard label="Đã chi thực tế" value={formatMoney(totals.spent, { unit: false })} caption={`VND · ${data.paidTransactions} giao dịch đã thanh toán`} />
        <StatCard label="Cam kết chưa chi" value={formatMoney(totals.committed, { unit: false })} caption={`VND · ${data.approvedWaiting} hồ sơ đã duyệt chờ chi`} />
        <StatCard
          label="Còn khả dụng"
          value={formatMoney(totals.available, { unit: false })}
          tone={totals.available > 0 ? 'primary' : 'danger'}
          caption={`VND · Đã dùng ${totals.usagePercent}%`}
        />
      </StatGrid>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 420px' }, gap: 3, alignItems: 'start' }}>
        <Stack spacing={3}>
          <SectionCard title="Biểu đồ thực tế so kế hoạch" subtitle="Chi thực tế theo tháng so với kế hoạch chia đều theo tháng của kỳ · Đơn vị: triệu VND">
            <SpendingBarChart
              categories={monthly.labels}
              series={[
                { label: 'Thực tế', data: millions(monthly.spent) },
                { label: 'Kế hoạch', data: millions(monthly.plan) },
              ]}
              note={`${formatDate(period.startDate)} – ${formatDate(period.endDate)}`}
              valueFormatter={millionsLabel}
            />
          </SectionCard>

          <SectionCard title="Bảng phân bổ phòng ban" subtitle="Bấm một dòng để xem chi tiết ngân sách phòng ban">
            <DataTable
              columns={columns}
              rows={lines}
              loading={loading && lines.length === 0}
              onRowClick={(b) => navigate(`/budgets/${b.departmentId}`)}
              minWidth={760}
              emptyState={
                <EmptyState
                  compact
                  title="Chưa có dòng ngân sách"
                  description={`Kỳ ${period.name} chưa được phân bổ cho phòng ban nào${filters.departmentId || filters.categoryId ? ' theo bộ lọc hiện tại' : ''}.`}
                />
              }
            />
          </SectionCard>
        </Stack>

        <Stack spacing={3}>
          <BudgetCard
            title="Ngưỡng ngân sách"
            scope={`${scopeLabel} · Ngưỡng cảnh báo ${period.warningThreshold}%`}
            total={totals.planned}
            spent={totals.spent}
            committed={totals.committed}
            alert={budgetAlert(totals, period.warningThreshold)}
          />

          {period.totalLimit > 0 && (
            <SectionCard title="Hạn mức kỳ">
              <Typography variant="body2" color="text.secondary">
                Tổng hạn mức {formatMoney(period.totalLimit)} · Đã phân bổ {formatMoney(totals.planned)}
                {filters.departmentId || filters.categoryId ? ' (theo bộ lọc)' : ''}
              </Typography>
              {!filters.departmentId && !filters.categoryId && (
                <Typography sx={{ fontWeight: 600, mt: 1 }}>
                  Chưa phân bổ {formatMoney(Math.max(0, period.totalLimit - totals.planned))}
                </Typography>
              )}
            </SectionCard>
          )}

          <SectionCard title="Yêu cầu liên quan" subtitle="Hồ sơ chi đang chờ duyệt hoặc đã duyệt chờ chi trên các khoản mục này">
            {related.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Không có yêu cầu đang xử lý.</Typography>
            ) : (
              <Stack spacing={2}>
                {related.map((r) => (
                  <Box key={r.id} sx={{ cursor: 'pointer' }} onClick={() => navigate(`/expenses/${r.code}`)}>
                    <TwoLineText primary={`${r.code} · ${formatMoney(r.amount)}`} secondary={`${r.lineLabel} · ${r.statusLabel}`} />
                  </Box>
                ))}
              </Stack>
            )}
            <ArrowLink onClick={() => navigate('/approvals')} sx={{ mt: 2.5 }}>Mở danh sách phê duyệt</ArrowLink>
          </SectionCard>
        </Stack>
      </Box>
    </>
  )
}
