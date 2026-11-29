import { useNavigate } from 'react-router'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import {
  AppAlert,
  ArrowLink,
  BudgetCard,
  DataTable,
  EmptyState,
  PageHeader,
  PeriodPicker,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
  TwoLineText,
} from '../components'
import SpendingBarChart from '../components/data/SpendingBarChart'
import useDashboard from '../hooks/useDashboard'
import { formatDate, formatDateTime, formatMoney, toMillions } from '../utils/format'
import { budgetAlert, millions, millionsLabel } from '../utils/budget'
import DashboardState from './dashboard/DashboardState'

// Màn 02 · Tổng quan phòng ban (trưởng phòng / người phụ trách duyệt).
export default function DepartmentDashboard() {
  const navigate = useNavigate()
  const { data, error, reload, month, monthOptions, setMonth } = useDashboard('department')

  if (!data) return <DashboardState error={error} onRetry={reload} />

  const { department, queue, budget } = data
  const columns = [
    {
      key: 'code',
      header: 'Yêu cầu / Người tạo',
      render: (r) => <TwoLineText primary={`${r.code} · ${r.purpose ?? ''}`} secondary={`${r.requesterName ?? '—'} · ${formatDate(r.submittedAt)}`} />,
    },
    { key: 'amount', header: 'Số tiền', align: 'right', width: 150, render: (r) => formatMoney(r.amount) },
    { key: 'dueDate', header: 'Cần chi', width: 110, render: (r) => formatDate(r.dueDate) },
    { key: 'action', header: 'Thao tác', width: 110, render: (r) => <ArrowLink onClick={() => navigate(`/approvals/${r.code}`)}>Xem xét</ArrowLink> },
  ]

  if (!department) {
    return (
      <>
        <PageHeader eyebrow="02 / TRƯỞNG PHÒNG" title="Tổng quan phòng ban" description="Tài khoản chưa phụ trách hoặc thuộc phòng ban nào." />
        <EmptyState title="Chưa có phòng ban" description="Liên hệ quản trị viên để được gán làm trưởng phòng / người phụ trách duyệt." />
      </>
    )
  }

  const totals = budget?.totals

  return (
    <>
      <PageHeader
        eyebrow="02 / TRƯỞNG PHÒNG"
        title={`Tổng quan ${department.name}`}
        description="Kiểm soát chi tiêu của phòng và xử lý yêu cầu đang chờ bạn phê duyệt."
        actions={<Button variant="contained" onClick={() => navigate('/approvals')}>Mở hàng chờ duyệt</Button>}
        tags={
          <>
            <StatusBadge label={`${department.name} · ${department.staff} nhân sự`} tone="primary" />
            {totals && <StatusBadge status={totals.status} />}
          </>
        }
        toolbar={<PeriodPicker value={month} options={monthOptions} onChange={setMonth} />}
      />

      <StatGrid>
        <StatCard label="Chờ bạn duyệt" value={queue.count} tone="primary" caption={`Tổng ${formatMoney(queue.amount)}`} />
        <StatCard
          label={budget ? `Ngân sách ${budget.period.name}` : 'Ngân sách'}
          value={formatMoney(totals?.planned ?? 0, { unit: false })}
          caption={budget ? `VND · ${budget.lines.length} khoản mục` : 'VND · Chưa có kỳ ngân sách'}
        />
        <StatCard
          label="Đã chi / cam kết chưa chi"
          value={formatMoney((totals?.spent ?? 0) + (totals?.committed ?? 0), { unit: false })}
          caption={`VND · ${toMillions(totals?.spent ?? 0)} triệu / ${toMillions(totals?.committed ?? 0)} triệu`}
        />
        <StatCard
          label="Còn khả dụng"
          value={formatMoney(totals?.available ?? 0, { unit: false })}
          tone={!totals || totals.status === 'CON_KHA_DUNG' ? 'success' : totals.status === 'GAN_VUOT' ? 'warning' : 'danger'}
          caption={`VND · Sử dụng ${totals?.usagePercent ?? 0}%`}
        />
      </StatGrid>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 374px' }, gap: 3, alignItems: 'start' }}>
        <Stack spacing={3}>
          <SectionCard
            title="Hàng chờ cấp phòng"
            subtitle="Chỉ hồ sơ chờ trưởng phòng · Ưu tiên ngày cần chi"
            action={queue.count > 0 && <ArrowLink onClick={() => navigate('/approvals')}>Xem {queue.count} yêu cầu</ArrowLink>}
          >
            <DataTable
              columns={columns}
              rows={queue.rows}
              onRowClick={(r) => navigate(`/approvals/${r.code}`)}
              emptyState={<EmptyState compact title="Không có hồ sơ chờ duyệt" description="Hồ sơ mới của phòng sẽ hiện ở đây khi được gửi." />}
            />
          </SectionCard>

          <SectionCard title={`Chi tiêu ${department.name}`} subtitle="Đã chi (theo ngày chi) và cam kết chưa chi (theo tháng duyệt cuối) · Đơn vị: triệu VND">
            <SpendingBarChart
              categories={data.chart.labels}
              series={[
                { label: 'Đã chi', data: millions(data.chart.spent) },
                { label: 'Cam kết chưa chi', data: millions(data.chart.committed) },
              ]}
              note="6 tháng gần nhất"
              valueFormatter={millionsLabel}
            />
          </SectionCard>
        </Stack>

        <Stack spacing={3}>
          {budget ? (
            <BudgetCard
              title={`Khả dụng ${budget.period.name}`}
              scope={`${department.name} · Ngưỡng cảnh báo ${budget.period.warningThreshold}%`}
              total={totals.planned}
              spent={totals.spent}
              committed={totals.committed}
              alert={budgetAlert(totals, budget.period.warningThreshold)}
            />
          ) : (
            <SectionCard title="Ngân sách">
              <EmptyState compact title="Chưa có kỳ ngân sách" description="Kế toán chưa mở kỳ ngân sách cho phòng." />
            </SectionCard>
          )}
          {data.dueSoon > 0 && (
            <AppAlert tone="warning" title={`${data.dueSoon} hồ sơ đến hạn chi trong 48 giờ`}>
              Xem xét đúng bước để kế toán có đủ thời gian thẩm định. Duyệt cấp phòng chưa cho phép thanh toán.
            </AppAlert>
          )}
          <SectionCard title="Hoạt động gần đây" action={budget && <ArrowLink onClick={() => navigate(`/budgets/${department.id}`)}>Ngân sách phòng</ArrowLink>}>
            {data.activity.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Bạn chưa có quyết định duyệt nào.</Typography>
            ) : (
              <Stack spacing={1.5}>
                {data.activity.map((a) => (
                  <Box key={a.id} sx={{ cursor: 'pointer' }} onClick={() => navigate(`/expenses/${a.code}`)}>
                    <Typography variant="body2">
                      {formatDateTime(a.at)} · {a.decisionLabel} {a.code}, {formatMoney(a.amount)}.
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Hiện tại: {a.currentStatusLabel}</Typography>
                  </Box>
                ))}
              </Stack>
            )}
          </SectionCard>
        </Stack>
      </Box>
    </>
  )
}
