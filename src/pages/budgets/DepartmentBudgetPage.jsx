import { useCallback, useEffect } from 'react'
import { useNavigate } from 'react-router'
import { useDispatch, useSelector } from 'react-redux'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { CalendarDays, Download } from 'lucide-react'
import {
  AppAlert,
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
  fetchDepartmentBudget,
  selectBudgetPeriodId,
  selectDepartmentBudget,
  setBudgetPeriod,
} from '../../store/slices/budgetsSlice'
import { colors } from '../../theme/tokens'
import { formatDate, formatDateTime, formatMoney } from '../../utils/format'
import { LINE_CSV_HEADER, budgetAlert, downloadCsv, lineCsvRow, millions, millionsLabel, periodOptions } from '../../utils/budget'

// Màn 19 · Chi tiết ngân sách một phòng ban (trưởng phòng / nhân viên xem phòng mình; kế toán, lãnh đạo xem mọi phòng).
const LINE_COLUMNS = [
  { key: 'name', header: 'Khoản mục', render: (r) => <TwoLineText primary={r.name || r.categoryName} secondary={r.name ? r.categoryName : r.periodName} /> },
  { key: 'plan', header: 'Kế hoạch', align: 'right', render: (r) => formatMoney(r.plannedAmount, { unit: false }) },
  { key: 'spent', header: 'Thực chi', align: 'right', render: (r) => formatMoney(r.spentAmount, { unit: false }) },
  { key: 'committed', header: 'Cam kết chưa chi', align: 'right', render: (r) => formatMoney(r.committedAmount, { unit: false }) },
  { key: 'available', header: 'Còn khả dụng', align: 'right', render: (r) => formatMoney(r.availableAmount, { unit: false }) },
  {
    key: 'usage',
    header: '% sử dụng',
    align: 'right',
    width: 100,
    render: (r) => (
      <Typography
        sx={{ fontSize: 14, fontWeight: 600, color: r.status === 'HET_HAN_MUC' ? 'error.main' : r.status === 'GAN_VUOT' ? 'warning.main' : colors.primary }}
      >
        {r.usagePercent}%
      </Typography>
    ),
  },
]

export default function DepartmentBudgetPage({ departmentId = 'mine' }) {
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const { data, error } = useSelector(selectDepartmentBudget)
  const periodId = useSelector(selectBudgetPeriodId)
  // Dữ liệu trong store có thể là phòng khác vừa xem
  const current = data && (departmentId === 'mine' || data.department.id === departmentId) ? data : null

  const reload = useCallback(() => dispatch(fetchDepartmentBudget({ departmentId, periodId })), [dispatch, departmentId, periodId])
  useEffect(() => {
    reload()
  }, [reload])

  if (!current) {
    return error ? (
      <EmptyState
        variant={error.response?.status === 403 ? 'no-permission' : 'no-results'}
        title="Không xem được ngân sách phòng ban"
        description={error.message}
        action={<Button variant="outlined" onClick={() => navigate('/budgets')}>Về ngân sách</Button>}
      />
    ) : (
      <EmptyState variant="loading" />
    )
  }

  const { department, period, totals, lines, monthly, requests, log } = current
  const exportCsv = () =>
    downloadCsv(
      `ngan-sach-${period.code}-${department.name}.csv`,
      LINE_CSV_HEADER,
      lines.map((l) => lineCsvRow(l, STATUS[l.status]?.label ?? l.status)),
    )

  const requestColumns = [
    {
      key: 'code',
      header: 'Yêu cầu',
      render: (r) => <TwoLineText primary={`${r.code} · ${r.purpose ?? ''}`} secondary={`${r.requesterName ?? '—'} · ${formatDate(r.submittedAt)}`} />,
    },
    { key: 'amount', header: 'Số tiền', align: 'right', width: 110, render: (r) => formatMoney(r.amount, { unit: false }) },
    { key: 'status', header: 'Trạng thái', width: 130, render: (r) => <StatusBadge status={r.status} label={r.statusLabel} /> },
  ]
  const overLines = lines.filter((l) => l.status !== 'CON_KHA_DUNG')

  return (
    <>
      <PageHeader
        eyebrow="19 / NGÂN SÁCH PHÒNG"
        title={`Chi tiết ngân sách ${department.name}`}
        description="Theo dõi chi tiêu theo tháng, cam kết chưa chi và cảnh báo vượt hạn mức."
        actions={
          <>
            {current.companyWide && (
              <Button variant="outlined" onClick={() => navigate('/budgets')}>Về tổng quan</Button>
            )}
            <Button variant="contained" startIcon={<Download size={16} />} onClick={exportCsv} disabled={lines.length === 0}>
              Xuất báo cáo
            </Button>
          </>
        }
        tags={
          <>
            <StatusBadge label={`${department.name} · ${period.name}`} tone="primary" />
            <StatusBadge status={totals.status} />
          </>
        }
        toolbar={<FilterSelect value={period.id} options={periodOptions(current.periods)} onChange={(v) => dispatch(setBudgetPeriod(v))} icon={CalendarDays} />}
      />

      <StatGrid>
        <StatCard label="Ngân sách" value={formatMoney(totals.planned, { unit: false })} caption={`VND · ${lines.length} khoản mục · ${period.name}`} />
        <StatCard label="Đã chi" value={formatMoney(totals.spent, { unit: false })} caption="VND · Đã thanh toán" />
        <StatCard label="Cam kết chưa chi" value={formatMoney(totals.committed, { unit: false })} caption="VND · Đã duyệt nhưng chưa thanh toán" />
        <StatCard
          label="Còn khả dụng"
          value={formatMoney(totals.available, { unit: false })}
          tone={totals.status === 'CON_KHA_DUNG' ? 'success' : totals.status === 'GAN_VUOT' ? 'warning' : 'danger'}
          caption={`VND · Sử dụng ${totals.usagePercent}%`}
        />
      </StatGrid>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 360px' }, gap: 3, alignItems: 'start' }}>
        <Stack spacing={3}>
          <SectionCard title="Biểu đồ theo tháng" subtitle="Đã chi (theo ngày chi) và cam kết chưa chi (theo tháng duyệt cuối) · Đơn vị: triệu VND">
            <SpendingBarChart
              categories={monthly.labels}
              series={[
                { label: 'Đã chi', data: millions(monthly.spent) },
                { label: 'Cam kết chưa chi', data: millions(monthly.committed) },
              ]}
              note={`${formatDate(period.startDate)} – ${formatDate(period.endDate)}`}
              valueFormatter={millionsLabel}
            />
          </SectionCard>

          <SectionCard title="Bảng chi tiết theo khoản mục" subtitle="Kế hoạch / Thực chi / Cam kết chưa chi / Còn khả dụng / % sử dụng">
            <DataTable
              columns={LINE_COLUMNS}
              rows={lines}
              minWidth={720}
              emptyState={<EmptyState compact title="Chưa có khoản mục" description={`Phòng chưa được phân bổ ngân sách trong kỳ ${period.name}.`} />}
            />
          </SectionCard>
        </Stack>

        <Stack spacing={3}>
          <BudgetCard
            title="Khả dụng ngân sách"
            scope={`${department.name} · ${period.name}`}
            total={totals.planned}
            spent={totals.spent}
            committed={totals.committed}
            alert={budgetAlert(totals, period.warningThreshold)}
          />

          <SectionCard title="Yêu cầu chi liên quan" subtitle="Hồ sơ chi của phòng trên các khoản mục này">
            <DataTable
              columns={requestColumns}
              rows={requests}
              minWidth={320}
              onRowClick={(r) => navigate(`/expenses/${r.code}`)}
              emptyState={<EmptyState compact title="Chưa có yêu cầu chi" description="Chưa có hồ sơ chi nào dùng ngân sách của phòng trong kỳ." />}
            />
          </SectionCard>

          <SectionCard title="Cảnh báo và lịch sử điều chỉnh">
            <Stack spacing={1.5}>
              {current.dueSoon > 0 && (
                <AppAlert tone="warning" title={`${current.dueSoon} hồ sơ đến hạn chi trong 48 giờ`}>
                  Xem xét đúng bước để kế toán có đủ thời gian thẩm định. Duyệt cấp phòng chưa cho phép thanh toán.
                </AppAlert>
              )}
              {overLines.length > 0 && (
                <AppAlert tone={overLines.some((l) => l.status === 'HET_HAN_MUC') ? 'danger' : 'warning'} title={`${overLines.length} khoản mục vượt ngưỡng ${period.warningThreshold}%`}>
                  {overLines.map((l) => `${l.name || l.categoryName} (${l.usagePercent}%)`).join(' · ')}
                </AppAlert>
              )}
            </Stack>
            <Stack spacing={1.5} sx={{ mt: current.dueSoon > 0 || overLines.length > 0 ? 2.5 : 0 }}>
              {log.length === 0 ? (
                <Typography variant="body2" color="text.secondary">Chưa có biến động trong kỳ.</Typography>
              ) : (
                log.map((entry) => (
                  <Typography key={`${entry.type}-${entry.at}-${entry.text}`} variant="body2" color="text.secondary">
                    {formatDateTime(entry.at)} · {entry.text}
                  </Typography>
                ))
              )}
            </Stack>
          </SectionCard>
        </Stack>
      </Box>
    </>
  )
}
