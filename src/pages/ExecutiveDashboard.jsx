import { useNavigate } from 'react-router'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { LineChart } from '@mui/x-charts/LineChart'
import { Download } from 'lucide-react'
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
import { colors } from '../theme/tokens'
import { formatDate, formatDateTime, formatMoney, toMillions } from '../utils/format'
import { downloadCsv, millions, millionsLabel } from '../utils/budget'
import DashboardState from './dashboard/DashboardState'

// Màn 04 · Tổng quan điều hành (lãnh đạo): bức tranh tài chính và các quyết định cần duyệt cuối.
const changeCaption = (stat, label) =>
  stat.changePercent === null
    ? `VND · Tháng trước ${formatMoney(stat.previous, { unit: false })}`
    : `VND · ${stat.changePercent >= 0 ? 'Tăng' : 'Giảm'} ${Math.abs(stat.changePercent).toLocaleString('vi-VN')}% so với ${label}`

export default function ExecutiveDashboard() {
  const navigate = useNavigate()
  const { data, error, reload, month, monthOptions, setMonth } = useDashboard('executive')

  if (!data) return <DashboardState error={error} onRetry={reload} />

  const { cash, forecast, finalQueue, budget } = data
  const monthLabel = `${month.slice(5)}/${month.slice(0, 4)}`
  const prevLabel = cash.labels[cash.labels.length - 2] ?? 'tháng trước'
  const forecastMillions = millions(forecast.values)

  const exportCsv = () =>
    downloadCsv(
      `bao-cao-quan-tri-${month}.csv`,
      ['Chỉ tiêu', 'Giá trị (VND)'],
      [
        [`Thực thu tháng ${monthLabel}`, data.income.amount],
        [`Thực chi tháng ${monthLabel}`, data.expense.amount],
        ['Dòng tiền thuần tháng', data.net],
        ['Số dư tiền hiện tại', data.balance.current],
        [`Dự báo số dư ${formatDate(forecast.endDate)}`, forecast.closing],
        ...(budget
          ? [
              [`Ngân sách kế hoạch ${budget.period.name}`, budget.totals.planned],
              ['Đã chi', budget.totals.spent],
              ['Cam kết chưa chi', budget.totals.committed],
              ['Còn khả dụng', budget.totals.available],
            ]
          : []),
        ['Chờ duyệt cuối', finalQueue.amount],
        ['Khoản thu quá hạn', data.overdueIncome.amount],
        [],
        ['Tháng', 'Thực thu', 'Thực chi'],
        ...cash.labels.map((l, i) => [l, cash.income[i], cash.expense[i]]),
        [],
        ['Ngày', 'Dự báo số dư'],
        ...forecast.dates.map((d, i) => [formatDate(d), forecast.values[i]]),
      ],
    )

  const columns = [
    {
      key: 'code',
      header: 'Yêu cầu',
      render: (r) => <TwoLineText primary={`${r.code} · ${r.purpose ?? ''}`} secondary={`Cần chi ${formatDate(r.dueDate)} · ${r.requesterName ?? '—'}`} />,
    },
    { key: 'departmentName', header: 'Phòng ban', width: 140 },
    { key: 'amount', header: 'Số tiền', align: 'right', width: 150, render: (r) => formatMoney(r.amount) },
    {
      key: 'budget',
      header: 'Ngân sách',
      width: 140,
      render: (r) =>
        !r.budgetHealth ? '—' : r.budgetHealth === 'GAN_VUOT' ? <StatusBadge label="Gần ngưỡng" tone="warning" /> : <StatusBadge status={r.budgetHealth} />,
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow="04 / LÃNH ĐẠO"
        title="Tổng quan điều hành"
        description="Bức tranh tài chính doanh nghiệp và các quyết định cần phê duyệt cuối."
        actions={
          <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportCsv}>
            Xuất báo cáo quản trị
          </Button>
        }
        tags={<StatusBadge label="Toàn doanh nghiệp" tone="primary" />}
        toolbar={<PeriodPicker value={month} options={monthOptions} onChange={setMonth} />}
      />

      <StatGrid>
        <StatCard label={`Thực thu tháng ${monthLabel}`} value={formatMoney(data.income.amount, { unit: false })} tone="success" caption={changeCaption(data.income, prevLabel)} />
        <StatCard label={`Thực chi tháng ${monthLabel}`} value={formatMoney(data.expense.amount, { unit: false })} caption={changeCaption(data.expense, prevLabel)} />
        <StatCard
          label="Dòng tiền thuần"
          value={`${data.net > 0 ? '+' : ''}${formatMoney(data.net, { unit: false })}`}
          tone={data.net >= 0 ? 'primary' : 'danger'}
          caption="VND · Không gồm khoản chưa thu / chưa chi"
        />
        <StatCard
          label={budget ? `Ngân sách khả dụng ${budget.period.name}` : 'Ngân sách khả dụng'}
          value={formatMoney(budget?.totals.available ?? 0, { unit: false })}
          caption={
            budget
              ? `${toMillions(budget.totals.planned)} tr − ${toMillions(budget.totals.spent)} tr đã chi − ${toMillions(budget.totals.committed)} tr cam kết`
              : 'Chưa có kỳ ngân sách'
          }
        />
      </StatGrid>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 3, mb: 3 }}>
        <SectionCard title="Dòng tiền thực tế" subtitle="Thu và chi theo tháng · Đơn vị: triệu VND">
          <SpendingBarChart
            categories={cash.labels}
            series={[
              { label: 'Thực thu', data: millions(cash.income) },
              { label: 'Thực chi', data: millions(cash.expense) },
            ]}
            note="6 tháng gần nhất"
            valueFormatter={millionsLabel}
          />
        </SectionCard>

        <SectionCard
          title="Dự báo số dư cuối kỳ"
          subtitle={`Đến ${formatDate(forecast.endDate)} · Số dư hiện tại + khoản thu đến hạn − khoản chi đã duyệt đến hạn · Đơn vị: triệu VND`}
        >
          <Typography sx={{ fontSize: 28, fontWeight: 600, color: forecast.closing < 0 ? 'error.main' : undefined }}>
            {formatMoney(forecastMillions[forecastMillions.length - 1], { unit: false })} triệu VND
          </Typography>
          <LineChart
            height={230}
            hideLegend
            grid={{ horizontal: false }}
            xAxis={[{ scaleType: 'point', data: forecast.labels, disableLine: true, disableTicks: true }]}
            yAxis={[{ position: 'none' }]}
            series={[
              {
                data: forecastMillions,
                curve: 'linear',
                showMark: false,
                color: colors.primary,
                valueFormatter: (v) => `${formatMoney(v, { unit: false })} triệu`,
              },
            ]}
            margin={{ left: 8, right: 16, top: 16, bottom: 8 }}
          />
        </SectionCard>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 374px' }, gap: 3, alignItems: 'start' }}>
        <SectionCard
          title="Chờ phê duyệt cuối"
          subtitle={`${finalQueue.count} hồ sơ · ${formatMoney(finalQueue.amount)} · Đã qua trưởng phòng và kế toán`}
          action={<ArrowLink onClick={() => navigate('/approvals')}>Mở hàng chờ</ArrowLink>}
        >
          <DataTable
            columns={columns}
            rows={finalQueue.rows}
            onRowClick={(r) => navigate(`/approvals/${r.code}`)}
            emptyState={<EmptyState compact title="Không có hồ sơ chờ duyệt cuối" description="Hồ sơ kế toán đã thẩm định sẽ hiện ở đây." />}
          />
        </SectionCard>

        <Stack spacing={2}>
          {data.budgetWarnings.map((w) => (
            <AppAlert key={w.label} tone={w.status === 'HET_HAN_MUC' ? 'danger' : 'warning'} title={`${w.label} sử dụng ${w.usagePercent}% hạn mức`}>
              Còn {formatMoney(w.available)} khả dụng. Yêu cầu mới vượt khả dụng sẽ bị chặn cho tới khi phân bổ điều chỉnh được duyệt.
            </AppAlert>
          ))}
          {data.overdueIncome.count > 0 && (
            <AppAlert tone="danger" title={`${data.overdueIncome.count} khoản thu đã quá hạn`}>
              Tổng {formatMoney(data.overdueIncome.amount)}. Kế toán đang theo dõi với các đối tượng nộp liên quan.
            </AppAlert>
          )}
          {data.budgetWarnings.length === 0 && data.overdueIncome.count === 0 && (
            <AppAlert tone="success" title="Không có cảnh báo">
              Các dòng ngân sách đều dưới ngưỡng cảnh báo và không có khoản thu quá hạn.
            </AppAlert>
          )}
          <Typography variant="caption" component="p">
            Dữ liệu cập nhật lúc {formatDateTime(data.updatedAt)}. Số dư hiện tại {formatMoney(data.balance.current)}; dự báo không thay thế số dư thực tế.
          </Typography>
        </Stack>
      </Box>
    </>
  )
}
