import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import { ArrowRight, Plus } from 'lucide-react'
import { useNavigate } from 'react-router'
import { useSelector } from 'react-redux'
import {
  AppAlert,
  BudgetCard,
  DataTable,
  EmptyState,
  PageHeader,
  PeriodPicker,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
  TodoCard,
  TwoLineText,
} from '../components'
import { selectCurrentUser } from '../store/slices/sessionSlice'
import useDashboard from '../hooks/useDashboard'
import { formatDate, formatDateTime, formatMoney } from '../utils/format'
import { budgetAlert } from '../utils/budget'
import DashboardState from './dashboard/DashboardState'

// Màn 01 · Tổng quan của bạn (nhân viên): hồ sơ của chính mình + ngân sách phòng.
const RECENT_COLUMNS = [
  { key: 'code', header: 'Mã / Nội dung', render: (r) => <TwoLineText primary={r.code} secondary={r.purpose || '(Chưa nhập nội dung)'} /> },
  { key: 'amount', header: 'Số tiền', align: 'right', render: (r) => formatMoney(r.amount) },
  { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge status={r.status} label={r.statusLabel} /> },
  { key: 'dueDate', header: 'Cần chi', render: (r) => formatDate(r.dueDate) },
]

export default function EmployeeDashboard() {
  const navigate = useNavigate()
  const user = useSelector(selectCurrentUser)
  const { data, error, reload, month, monthOptions, setMonth } = useDashboard('employee')

  if (!data) return <DashboardState error={error} onRetry={reload} />

  const { stats, todo, budget } = data
  const monthLabel = `${month.slice(5)}/${month.slice(0, 4)}`
  const greeting =
    stats.needChanges.count > 0
      ? `Chào ${user.name}, bạn có ${stats.needChanges.count} yêu cầu cần bổ sung trước khi được xem xét tiếp.`
      : todo?.type === 'NHAP'
        ? `Chào ${user.name}, bạn còn bản nháp ${todo.code} chưa gửi.`
        : `Chào ${user.name}, hiện không có hồ sơ nào cần bạn xử lý.`

  return (
    <>
      <PageHeader
        eyebrow="01 / NHÂN VIÊN"
        title="Tổng quan của bạn"
        description={greeting}
        actions={
          <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => navigate('/expenses/new')}>
            Tạo yêu cầu chi
          </Button>
        }
        tags={
          <>
            <StatusBadge label="Phạm vi cá nhân" tone="primary" />
            {data.departmentName && <StatusBadge label={data.departmentName} tone="neutral" />}
          </>
        }
        toolbar={<PeriodPicker value={month} options={monthOptions} onChange={setMonth} />}
      />

      <StatGrid>
        <StatCard label={`Yêu cầu tháng ${monthLabel}`} value={stats.created.count} caption={`Tổng đề nghị ${formatMoney(stats.created.amount)}`} />
        <StatCard label="Đang xét duyệt" value={stats.inReview.count} caption={`${formatMoney(stats.inReview.amount)} · Chưa đồng nghĩa với đã thanh toán`} />
        <StatCard
          label="Cần bổ sung"
          value={stats.needChanges.count}
          tone={stats.needChanges.count > 0 ? 'warning' : 'default'}
          caption={stats.needChanges.latestCode ? `${stats.needChanges.latestCode} · Cần chi ${formatDate(stats.needChanges.latestDueDate)}` : 'Không có hồ sơ bị trả về'}
        />
        <StatCard
          label={`Đã thanh toán tháng ${monthLabel}`}
          value={formatMoney(stats.paid.amount, { unit: false })}
          tone="success"
          caption={`VND · ${stats.paid.count} yêu cầu đã chi`}
        />
      </StatGrid>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 372px' }, gap: 3, alignItems: 'start' }}>
        <Stack spacing={3}>
          <SectionCard
            title="Yêu cầu gần đây"
            action={
              <Link
                component="button"
                underline="hover"
                onClick={() => navigate('/expenses')}
                sx={{ fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
              >
                Xem tất cả <ArrowRight size={14} />
              </Link>
            }
          >
            <DataTable
              columns={RECENT_COLUMNS}
              rows={data.recent}
              onRowClick={(r) => navigate(`/expenses/${r.code}`)}
              emptyState={<EmptyState compact title="Chưa có yêu cầu chi" description="Bấm “Tạo yêu cầu chi” để gửi đề nghị đầu tiên." />}
            />
          </SectionCard>

          {data.latestIncome ? (
            <AppAlert tone="info" title="Đề nghị ghi nhận thu cũng được theo dõi riêng">
              {data.latestIncome.code} · {data.latestIncome.statusLabel}. Bạn chỉ gửi thông tin thu; kế toán mới xác nhận tiền thực nhận.
            </AppAlert>
          ) : (
            <AppAlert tone="info" title="Đề nghị ghi nhận thu được theo dõi riêng">
              Khi có tiền cần thu (hoàn ứng, khách hàng thanh toán), gửi đề nghị ở menu Quản lý thu; kế toán sẽ xác nhận tiền thực nhận.
            </AppAlert>
          )}
        </Stack>

        <Stack spacing={3}>
          {todo?.type === 'BO_SUNG' && (
            <TodoCard
              subtitle="Ưu tiên trong hôm nay"
              badge={{ label: `Cần bổ sung · ${todo.code}`, tone: 'warning' }}
              heading={todo.note || todo.purpose || 'Bổ sung hồ sơ theo yêu cầu'}
              description={`${todo.actorName ?? 'Người duyệt'} yêu cầu lúc ${formatDateTime(todo.requestedAt)}${todo.fields?.length ? ` · Cần sửa: ${todo.fields.join(', ')}` : ''}. Hồ sơ gửi lại sẽ bắt đầu từ trưởng phòng.`}
              actionLabel="Bổ sung hồ sơ"
              onAction={() => navigate(`/expenses/${todo.code}/resubmit`)}
            />
          )}
          {todo?.type === 'NHAP' && (
            <TodoCard
              subtitle="Bản nháp chưa gửi"
              badge={{ label: `Nháp · ${todo.code}`, tone: 'neutral' }}
              heading={todo.purpose || 'Yêu cầu chi chưa nhập nội dung'}
              description={`Cập nhật lần cuối ${formatDateTime(todo.updatedAt)}${todo.dueDate ? ` · Cần chi ${formatDate(todo.dueDate)}` : ''}.`}
              actionLabel="Tiếp tục soạn"
              onAction={() => navigate(`/expenses/${todo.code}/edit`)}
            />
          )}
          {!todo && (
            <SectionCard title="Việc cần làm">
              <EmptyState compact title="Không có việc cần xử lý" description="Các yêu cầu của bạn đang được xử lý đúng tiến độ." />
            </SectionCard>
          )}
          {budget ? (
            <BudgetCard
              scope={`${data.departmentName ?? ''} · ${budget.period.name}`}
              total={budget.totals.planned}
              spent={budget.totals.spent}
              committed={budget.totals.committed}
              alert={budgetAlert(budget.totals, budget.period.warningThreshold)}
            />
          ) : (
            <SectionCard title="Ngân sách liên quan">
              <EmptyState
                compact
                title={data.departmentName ? 'Chưa có kỳ ngân sách' : 'Chưa thuộc phòng ban'}
                description={data.departmentName ? 'Kế toán chưa mở kỳ ngân sách.' : 'Liên hệ quản trị viên để được gán phòng ban.'}
              />
            </SectionCard>
          )}
        </Stack>
      </Box>
    </>
  )
}
