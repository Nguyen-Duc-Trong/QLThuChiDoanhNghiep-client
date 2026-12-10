import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useDispatch, useSelector } from 'react-redux'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { CalendarDays, Download } from 'lucide-react'
import {
  CounterTile,
  CustomTab,
  DataTable,
  EmptyState,
  FilterBar,
  FilterChip,
  FilterSelect,
  NotificationItem,
  PageHeader,
  SearchInput,
  SectionCard,
  StateDiff,
  StatusBadge,
  TablePaginationBar,
  TOAST_OPTIONS,
  TwoLineText,
  useToast,
} from '../components'
import activityLogsApi from '../services/activityLogsApi'
import { selectCurrentUser } from '../store/slices/sessionSlice'
import {
  fetchActivityLogs,
  fetchActivityOptions,
  selectActivity,
  setActivityQuery,
  toActivityParams,
} from '../store/slices/activitySlice'
import {
  fetchNotificationSummary,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  selectNotificationInbox,
  selectNotificationSummary,
  selectUnreadNotificationCount,
} from '../store/slices/notificationsSlice'
import { tones } from '../theme/tokens'
import { formatDateTime } from '../utils/format'

// Màn 23 · Nhật ký hoạt động (bất biến) và trung tâm thông báo, dữ liệu theo phạm vi quyền (server quyết định).

const PERIOD_OPTIONS = [
  { value: '7d', label: '7 ngày gần nhất' },
  { value: '30d', label: '30 ngày gần nhất' },
  { value: 'month', label: 'Tháng này' },
  { value: '', label: 'Toàn bộ thời gian' },
]

const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Khoảng ngày { from, to } của lựa chọn thời gian */
function periodRange(period) {
  const today = new Date()
  if (period === '7d' || period === '30d') {
    const from = new Date(today)
    from.setDate(from.getDate() - (period === '7d' ? 6 : 29))
    return { from: isoDate(from), to: '' }
  }
  if (period === 'month') return { from: isoDate(new Date(today.getFullYear(), today.getMonth(), 1)), to: '' }
  return { from: '', to: '' }
}

const COUNTER_LABEL = { unread: 'Chưa đọc', due: 'Đến hạn', action: 'Cần xử lý' }

/** Ảnh chụp trạng thái → props của StateDiff */
function toDiff(log) {
  if (!log?.after && !log?.before) return null
  return {
    before: { caption: 'TRƯỚC', rows: log.before?.rows?.length ? log.before.rows : ['Chưa có (hồ sơ mới tạo)'] },
    after: { caption: `SAU · ${formatDateTime(log.createdAt)}`, rows: log.after?.rows?.length ? log.after.rows : ['Không còn dữ liệu'] },
  }
}

export default function ActivityPage() {
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const showToast = useToast()
  const user = useSelector(selectCurrentUser)
  const { items, total, query, options, loading } = useSelector(selectActivity)
  const inbox = useSelector(selectNotificationInbox)
  const summary = useSelector(selectNotificationSummary)
  const unreadFromStream = useSelector(selectUnreadNotificationCount)

  const [tab, setTab] = useState('log')
  const [period, setPeriod] = useState('7d')
  const [search, setSearch] = useState(query.search)
  const [selectedId, setSelectedId] = useState(null)
  const [counterFilter, setCounterFilter] = useState(null)
  const [exporting, setExporting] = useState(false)

  const showError = useCallback(
    (error, fallback) => showToast(error?.message || fallback, 'error', TOAST_OPTIONS.fromError(error)),
    [showToast],
  )

  // Bộ lọc thời gian → from / to
  useEffect(() => {
    dispatch(setActivityQuery(periodRange(period)))
  }, [dispatch, period])

  // Gõ tìm kiếm: chờ người dùng dừng gõ rồi mới lọc
  useEffect(() => {
    const timer = setTimeout(() => {
      if (search !== query.search) dispatch(setActivityQuery({ search }))
    }, 350)
    return () => clearTimeout(timer)
  }, [dispatch, search, query.search])

  useEffect(() => {
    dispatch(fetchActivityOptions())
  }, [dispatch])

  useEffect(() => {
    dispatch(fetchActivityLogs(query))
      .unwrap()
      .catch((error) => showError(error, 'Không tải được nhật ký hoạt động'))
  }, [dispatch, query, showError])

  // Thông báo: tải lại khi đổi nhóm lọc hoặc khi server báo số chưa đọc thay đổi (SSE)
  useEffect(() => {
    dispatch(fetchNotifications({ filter: counterFilter ?? '' }))
    dispatch(fetchNotificationSummary())
  }, [dispatch, counterFilter, unreadFromStream])

  const actorOptions = useMemo(
    () => [{ value: '', label: 'Tất cả người dùng' }, ...options.actors.map((a) => ({ value: a.id, label: a.name }))],
    [options.actors],
  )
  const moduleOptions = useMemo(
    () => [{ value: '', label: 'Tất cả module' }, ...options.modules.map((m) => ({ value: m, label: m }))],
    [options.modules],
  )
  const actionOptions = useMemo(
    () => [{ value: '', label: 'Hành động: Tất cả' }, ...options.actions.map((a) => ({ value: a, label: a }))],
    [options.actions],
  )

  const selected = items.find((e) => e.id === selectedId && toDiff(e)) ?? items.find((e) => toDiff(e))
  const selectedDiff = toDiff(selected)

  const openNotification = (notification) => {
    if (!notification.read) {
      dispatch(markNotificationRead(notification.id))
        .unwrap()
        .catch((error) => showError(error, 'Không cập nhật được thông báo'))
    }
    if (notification.link) navigate(notification.link)
  }

  const markAllRead = async () => {
    try {
      const { updated } = await dispatch(markAllNotificationsRead()).unwrap()
      setCounterFilter(null)
      showToast(`Đã đánh dấu ${updated} thông báo là đã đọc`, 'success')
    } catch (error) {
      showError(error, 'Không cập nhật được thông báo')
    }
  }

  const exportLog = async () => {
    setExporting(true)
    try {
      const blob = await activityLogsApi.export(toActivityParams(query))
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `nhat-ky-hoat-dong-${isoDate(new Date())}.csv`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      showToast(`Đã xuất ${Math.min(total, 5000)} bản ghi nhật ký`, 'success')
    } catch (error) {
      showError(error, 'Xuất nhật ký thất bại')
    } finally {
      setExporting(false)
    }
  }

  const toggleCounter = (key) => setCounterFilter((prev) => (prev === key ? null : key))

  const columns = [
    { key: 'time', header: 'Thời gian', width: 150, render: (e) => formatDateTime(e.createdAt) },
    { key: 'actor', header: 'Người thực hiện', width: 160, render: (e) => <TwoLineText primary={e.actorName} secondary={e.actorRole ?? '—'} /> },
    { key: 'module', header: 'Module / Đối tượng', width: 170, render: (e) => <TwoLineText primary={e.module} secondary={e.target ?? '—'} /> },
    {
      key: 'action',
      header: 'Hành động / Chi tiết',
      render: (e) => (
        <Box>
          <Typography sx={{ fontSize: 13, fontWeight: 600, color: e.tone ? tones[e.tone]?.fg : undefined }}>{e.actionLabel}</Typography>
          {e.detail && <Typography variant="caption" component="p">{e.detail}</Typography>}
        </Box>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      width: 140,
      render: (e) => (e.status ? <StatusBadge status={e.status} label={e.statusLabel ?? undefined} /> : <StatusBadge tone="success" label="Thành công" />),
    },
  ]

  const notificationList = (
    <Stack spacing={1.5}>
      {inbox.items.length === 0 ? (
        <EmptyState
          compact
          title="Không có thông báo"
          description={inbox.loading ? 'Đang tải...' : counterFilter ? 'Không có thông báo nào trong nhóm này.' : 'Bạn chưa có thông báo nào.'}
        />
      ) : (
        inbox.items.map((n) => (
          <NotificationItem
            key={n.id}
            tone={n.tone}
            category={n.category}
            time={formatDateTime(n.createdAt)}
            title={n.title}
            description={n.read ? undefined : n.description}
            actionLabel={n.read ? undefined : (n.actionLabel ?? (n.link ? 'Xem' : undefined))}
            onAction={() => openNotification(n)}
            read={n.read}
          />
        ))
      )}
      {inbox.total > inbox.items.length && (
        <Typography variant="caption" color="text.secondary">
          Đang hiển thị {inbox.items.length} / {inbox.total} thông báo mới nhất.
        </Typography>
      )}
    </Stack>
  )

  return (
    <>
      <PageHeader
        eyebrow={`23 / ${user.role.toUpperCase()}`}
        title="Nhật ký & thông báo"
        description="Toàn bộ hoạt động hệ thống, trạng thái hồ sơ và cảnh báo theo quyền."
        actions={
          <>
            <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportLog} disabled={exporting || total === 0}>
              {exporting ? 'Đang xuất...' : 'Xuất nhật ký'}
            </Button>
            <Button variant="contained" onClick={markAllRead} disabled={summary.unread === 0}>
              Đánh dấu tất cả đã đọc
            </Button>
          </>
        }
        tags={<StatusBadge label={`${options.companyWide ? 'Toàn công ty' : 'Dữ liệu trong phạm vi của bạn'} · ${user.role}`} tone="primary" />}
        toolbar={
          <>
            <FilterSelect value={query.actorId} options={actorOptions} onChange={(actorId) => dispatch(setActivityQuery({ actorId }))} />
            <FilterSelect value={query.module} options={moduleOptions} onChange={(module) => dispatch(setActivityQuery({ module }))} />
            <FilterSelect value={period} options={PERIOD_OPTIONS} onChange={setPeriod} icon={CalendarDays} />
          </>
        }
      />

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 380px' }, gap: 3, alignItems: 'start' }}>
        <Stack spacing={3}>
          <CustomTab
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'log', label: 'Nhật ký hoạt động' },
              { value: 'notifications', label: `Thông báo (${summary.unread} chưa đọc)` },
            ]}
          />

          {tab === 'log' ? (
            <>
              <FilterBar sx={{ mb: 0 }}>
                <SearchInput value={search} onChange={setSearch} placeholder="Tìm theo mã hồ sơ, người, nội dung" />
                <FilterSelect value={query.action} options={actionOptions} onChange={(action) => dispatch(setActivityQuery({ action }))} />
              </FilterBar>

              <SectionCard padding={0} contentSx={{ px: 1, pb: 1 }}>
                <DataTable
                  columns={columns}
                  rows={items}
                  loading={loading}
                  onRowClick={(e) => setSelectedId(e.id)}
                  getRowSx={(e) => (selected && e.id === selected.id ? { bgcolor: tones.primary.bg } : undefined)}
                  minWidth={820}
                  emptyState={<EmptyState compact variant="no-results" />}
                />
                <TablePaginationBar
                  page={query.page}
                  pageSize={query.limit}
                  total={total}
                  itemLabel="bản ghi"
                  onPageChange={(page) => dispatch(setActivityQuery({ page }))}
                  sx={{ px: 1.5, pb: 1 }}
                />
              </SectionCard>

              {selectedDiff && (
                <SectionCard
                  title="Xem trước trạng thái bất biến"
                  action={<StatusBadge label={[selected.target, selected.actionLabel].filter(Boolean).join(' · ')} tone="primary" />}
                >
                  <StateDiff before={selectedDiff.before} after={selectedDiff.after} />
                  <Typography variant="caption" component="p" sx={{ mt: 2 }}>
                    Dữ liệu lịch sử bất biến sau khi ghi nhận. Không ai có thể xóa hoặc sửa nhật ký.
                  </Typography>
                </SectionCard>
              )}
            </>
          ) : (
            notificationList
          )}
        </Stack>

        <Stack spacing={2}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5 }}>
            <CounterTile value={summary.unread} label="Chưa đọc" tone="primary" onClick={() => toggleCounter('unread')} />
            <CounterTile value={summary.due} label="Đến hạn" tone="warning" onClick={() => toggleCounter('due')} />
            <CounterTile value={summary.action} label="Cần xử lý" tone="danger" onClick={() => toggleCounter('action')} />
          </Box>
          {counterFilter && <FilterChip label={`Đang lọc: ${COUNTER_LABEL[counterFilter]}`} selected onDelete={() => setCounterFilter(null)} />}
          {tab === 'log' && notificationList}
        </Stack>
      </Box>
    </>
  )
}
