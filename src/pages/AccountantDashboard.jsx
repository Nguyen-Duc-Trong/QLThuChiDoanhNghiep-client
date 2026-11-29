import { useNavigate } from 'react-router'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { Download, Plus } from 'lucide-react'
import {
  AppAlert,
  ArrowLink,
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
import { formatDate, formatMoney } from '../utils/format'
import { downloadCsv, millions, millionsLabel } from '../utils/budget'
import DashboardState from './dashboard/DashboardState'
import Can from '../components/common/Can'
import { PERMS } from '../constants/permissions'

// Màn 03 · Tổng quan kế toán: tiền thực tế, khoản đến hạn, hồ sơ cần thẩm định toàn doanh nghiệp.
const DUE_COLUMNS = [
  { key: 'code', header: 'Mã / Nội dung', render: (r) => <TwoLineText primary={r.code} secondary={`${r.purpose ?? ''} · ${r.departmentName ?? ''}`} /> },
  { key: 'remaining', header: 'Còn phải chi', align: 'right', width: 160, render: (r) => formatMoney(r.remaining) },
  { key: 'dueDate', header: 'Ngày cần chi', width: 120, render: (r) => formatDate(r.dueDate) },
  {
    key: 'status',
    header: 'Trạng thái',
    width: 160,
    render: (r) => (r.overdue ? <StatusBadge label="Quá hạn chi" tone="danger" /> : <StatusBadge label="Đã duyệt chờ chi" tone="success" />),
  },
]

export default function AccountantDashboard() {
  const navigate = useNavigate()
  const { data, error, reload, month, monthOptions, setMonth } = useDashboard('accountant')

  if (!data) return <DashboardState error={error} onRetry={reload} />

  const { balance, receivable, cash } = data
  const monthLabel = `${month.slice(5)}/${month.slice(0, 4)}`

  const exportCsv = () =>
    downloadCsv(
      `tong-quan-ke-toan-${month}.csv`,
      ['Chỉ tiêu', 'Giá trị (VND)'],
      [
        ['Số dư đầu kỳ', balance.opening],
        ['Tổng thực thu (lũy kế)', balance.received],
        ['Tổng thực chi (lũy kế)', balance.paid],
        ['Số dư tiền hiện tại', balance.current],
        [`Thực thu tháng ${monthLabel}`, data.monthIncome],
        [`Thực chi tháng ${monthLabel}`, data.monthExpense],
        ['Còn phải thu', receivable.amount],
        ['Trong đó quá hạn', receivable.overdueAmount],
        ['Đến hạn chi trong 7 ngày', data.duePayments7.amount],
        [],
        ['Tháng', 'Thực thu', 'Thực chi'],
        ...cash.labels.map((l, i) => [l, cash.income[i], cash.expense[i]]),
      ],
    )

  return (
    <>
      <PageHeader
        eyebrow="03 / KẾ TOÁN"
        title="Tổng quan kế toán"
        description="Theo dõi tiền thực tế, khoản đến hạn và các hồ sơ cần thẩm định toàn doanh nghiệp."
        actions={
          <>
            <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportCsv}>
              Xuất báo cáo
            </Button>
            <Can permission={PERMS.INCOME_CREATE}>
              <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => navigate('/income/new')}>
                Ghi nhận thu
              </Button>
            </Can>
          </>
        }
        tags={<StatusBadge label="Toàn công ty · VND" tone="primary" />}
        toolbar={<PeriodPicker value={month} options={monthOptions} onChange={setMonth} />}
      />

      <StatGrid>
        <StatCard
          label="Số dư tiền hiện tại"
          value={formatMoney(balance.current, { unit: false })}
          tone={balance.current < 0 ? 'danger' : 'default'}
          caption={`VND · Đầu kỳ ${formatMoney(balance.opening, { unit: false })} + thu − chi`}
        />
        <StatCard
          label="Còn phải thu"
          value={formatMoney(receivable.amount, { unit: false })}
          tone="warning"
          caption={`VND · ${receivable.count} khoản, ${receivable.overdueCount} quá hạn`}
        />
        <StatCard
          label="Đến hạn chi trong 7 ngày"
          value={formatMoney(data.duePayments7.amount, { unit: false })}
          caption={`VND · ${data.duePayments7.count} yêu cầu đã duyệt cuối`}
        />
        <StatCard
          label="Chờ thẩm định / Thu chờ kiểm tra"
          value={`${data.accountingQueue.count} / ${data.incomesToCheck}`}
          tone="primary"
          caption="Cần kiểm tra trước khi thực hiện"
        />
      </StatGrid>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 420px' }, gap: 3, alignItems: 'start' }}>
        <Stack spacing={3}>
          <SectionCard
            title="Dòng tiền thực tế"
            subtitle={`Thực thu (ngày nhận) và thực chi (ngày chi) theo tháng · Tháng ${monthLabel}: thu ${formatMoney(data.monthIncome)}, chi ${formatMoney(data.monthExpense)}`}
          >
            <SpendingBarChart
              categories={cash.labels}
              series={[
                { label: 'Thực thu', data: millions(cash.income) },
                { label: 'Thực chi', data: millions(cash.expense) },
              ]}
              note="Đơn vị: triệu VND"
              valueFormatter={millionsLabel}
            />
          </SectionCard>

          <SectionCard
            title="Đến hạn thanh toán"
            subtitle="Chỉ các hồ sơ đã có đủ ba phê duyệt, sắp theo ngày cần chi"
            action={<ArrowLink onClick={() => navigate('/payments')}>Mở thực hiện chi</ArrowLink>}
          >
            <DataTable
              columns={DUE_COLUMNS}
              rows={data.duePayments}
              onRowClick={(r) => navigate(`/payments/${r.code}`)}
              emptyState={<EmptyState compact title="Không có hồ sơ chờ chi" description="Hồ sơ được lãnh đạo duyệt cuối sẽ hiện ở đây." />}
            />
          </SectionCard>
        </Stack>

        <Stack spacing={3}>
          <SectionCard title="Hàng chờ thẩm định" action={<StatusBadge label={`${data.accountingQueue.count} hồ sơ`} tone="primary" />}>
            {data.accountingQueue.rows.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Không có hồ sơ chờ thẩm định.</Typography>
            ) : (
              <Stack spacing={2}>
                {data.accountingQueue.rows.map((r) => (
                  <Box key={r.id} sx={{ cursor: 'pointer' }} onClick={() => navigate(`/approvals/${r.code}`)}>
                    <TwoLineText primary={`${r.code} · ${formatMoney(r.amount)}`} secondary={`${r.departmentName ?? '—'} · Đã duyệt cấp phòng`} />
                  </Box>
                ))}
              </Stack>
            )}
            <Button variant="contained" sx={{ mt: 2.5 }} onClick={() => navigate('/approvals')}>
              Mở thẩm định kế toán
            </Button>
          </SectionCard>

          {data.incomesToCheck > 0 && (
            <AppAlert tone="info" title={`${data.incomesToCheck} khoản thu chờ kiểm tra hồ sơ`}>
              Kiểm tra đề nghị thu để đưa vào theo dõi phải thu, hoặc yêu cầu bổ sung.{' '}
              <ArrowLink onClick={() => navigate('/income')}>Mở quản lý thu</ArrowLink>
            </AppAlert>
          )}
          {receivable.overdueCount > 0 && (
            <AppAlert tone="danger" title={`${receivable.overdueCount} khoản thu quá hạn`}>
              Tổng {formatMoney(receivable.overdueAmount)} chưa thu. Liên hệ đối tượng nộp trước khi ghi nhận đợt thu mới.
            </AppAlert>
          )}

          <SectionCard title="Khoản thu cần theo dõi">
            {data.receivablesToWatch.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Không có khoản thu đang chờ thu.</Typography>
            ) : (
              <Stack spacing={2}>
                {data.receivablesToWatch.map((r) => (
                  <Box key={r.id} sx={{ cursor: 'pointer' }} onClick={() => navigate(`/income/${r.code}`)}>
                    <TwoLineText
                      primary={`${r.code} · ${r.payerName ?? r.title ?? ''}`}
                      secondary={`Còn ${formatMoney(r.remaining)} · ${r.overdue ? `Quá hạn từ ${formatDate(r.dueDate)}` : `Hạn ${formatDate(r.dueDate)}`} · ${r.statusLabel}`}
                    />
                  </Box>
                ))}
              </Stack>
            )}
            <ArrowLink onClick={() => navigate('/income')} sx={{ mt: 2.5 }}>Mở quản lý thu</ArrowLink>
          </SectionCard>
        </Stack>
      </Box>
    </>
  )
}
