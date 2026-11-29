import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { FormProvider, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { useDispatch, useSelector } from 'react-redux'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { CalendarDays, CalendarPlus, Download, Plus, Settings2, Trash2 } from 'lucide-react'
import {
  AppAlert,
  ConfirmDialog,
  CustomInput,
  CustomMoneyInput,
  CustomSelect,
  DataTable,
  DecisionDialog,
  DescriptionList,
  EmptyState,
  FilterSelect,
  FormFooter,
  FormGrid,
  PageHeader,
  SectionCard,
  StatCard,
  StatusBadge,
  TOAST_OPTIONS,
  TwoLineText,
  useToast,
} from '../../components'
import {
  createBudgetPeriod,
  decideAllocation,
  discardAllocation,
  fetchAllocationWorkspace,
  saveAllocation,
  selectAllocationWorkspace,
  selectBudgetActing,
  selectBudgetPeriodId,
  setBudgetPeriod,
  updateBudgetPeriod,
  withdrawAllocation,
} from '../../store/slices/budgetsSlice'
import { selectBudgetApprovalCount } from '../../store/slices/notificationsSlice'
import usePermission from '../../hooks/usePermission'
import useOnChange from '../../hooks/useOnChange'
import { PERMS } from '../../constants/permissions'
import { tones } from '../../theme/tokens'
import { formatDate, formatDateTime, formatMoney } from '../../utils/format'
import { downloadCsv, periodOptions, usageStatus } from '../../utils/budget'
import validationResolver from '../../utils/validationResolver'

// Màn 18 · Thiết lập và phân bổ ngân sách: kế toán soạn phiếu phân bổ theo phòng ban × khoản mục, lãnh đạo duyệt.
// Vượt hạn mức kỳ thì không lưu nháp được, chỉ gửi lãnh đạo duyệt điều chỉnh hạn mức kèm lý do.

const errorMessage = (error, fallback) => (error?.errors?.length ? error.errors.join(' · ') : error?.message || fallback)

/** Bảng phân bổ trên form: dòng ngân sách hiện có (áp số của phiếu đang mở nếu có) + dòng mới của phiếu */
function buildRows(ws) {
  const items = ws.open?.items ?? []
  const byLine = new Map(items.filter((i) => i.budgetLineId).map((i) => [i.budgetLineId, i]))
  const existing = ws.lines.map((l) => ({
    budgetLineId: l.id,
    departmentId: l.departmentId,
    categoryId: l.categoryId,
    departmentName: l.departmentName,
    itemName: l.name || l.categoryName,
    previous: l.plannedAmount,
    amount: byLine.get(l.id)?.amount ?? l.plannedAmount,
    used: l.spentAmount + l.committedAmount,
    isNew: false,
  }))
  const added = items
    .filter((i) => !i.budgetLineId)
    .map((i) => ({
      budgetLineId: '',
      departmentId: i.departmentId,
      categoryId: i.categoryId,
      departmentName: i.departmentName,
      itemName: i.categoryName,
      previous: 0,
      amount: i.amount,
      used: 0,
      isNew: true,
    }))
  return [...existing, ...added]
}

function validate({ rows }) {
  const errors = {}
  const seen = new Set(rows.filter((r) => !r.isNew).map((r) => `${r.departmentId}:${r.categoryId}`))
  rows.forEach((row, index) => {
    const at = (field, message) => {
      errors[`rows.${index}.${field}`] = message
    }
    if (row.isNew) {
      if (!row.departmentId) at('departmentId', 'Chọn phòng ban.')
      if (!row.categoryId) at('categoryId', 'Chọn khoản mục.')
      const key = `${row.departmentId}:${row.categoryId}`
      if (row.departmentId && row.categoryId) {
        if (seen.has(key)) at('categoryId', 'Phòng ban × khoản mục đã có.')
        seen.add(key)
      }
      if (!row.amount) at('amount', 'Nhập số phân bổ.')
    } else if (row.amount === null || row.amount === undefined) {
      at('amount', 'Nhập số phân bổ (có thể 0).')
    } else if (row.amount < row.used) {
      at('amount', `Không thấp hơn đã dùng ${formatMoney(row.used)}.`)
    }
  })
  return errors
}

// Lỗi theo đường dẫn "rows.0.amount" → object lồng nhau mà react-hook-form đọc được.
function nestedResolver(values, context, options) {
  const result = validationResolver(validate)(values, context, options)
  const errors = {}
  Object.entries(result.errors).forEach(([path, error]) => {
    const [, index, field] = path.split('.')
    errors.rows ??= []
    errors.rows[index] = { ...errors.rows[index], [field]: error }
  })
  return { values: result.values, errors }
}

function PolicyTile({ tone, label, value, caption, action }) {
  const color = tones[tone]
  return (
    <Box sx={{ bgcolor: color.bg, borderRadius: 2, px: 2.5, py: 2.25 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="body2" sx={{ color: color.fg }}>{label}</Typography>
        {action}
      </Stack>
      <Typography sx={{ fontSize: { xs: 24, lg: 30 }, fontWeight: 600, color: color.fg, my: 1 }}>{value}</Typography>
      <Typography variant="caption" component="p" sx={{ color: color.fg }}>{caption}</Typography>
    </Box>
  )
}

const PERIOD_FORM = { code: '', name: '', startDate: '', endDate: '', totalLimit: null, warningThreshold: '80', status: 'MO' }

function validatePeriod(v) {
  const errors = {}
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(v.code?.trim() ?? '')) errors.code = 'Mã 1–20 ký tự: chữ, số, - hoặc _.'
  if (!v.name?.trim()) errors.name = 'Nhập tên kỳ.'
  if (!v.startDate) errors.startDate = 'Chọn ngày bắt đầu.'
  if (!v.endDate) errors.endDate = 'Chọn ngày kết thúc.'
  else if (v.startDate && v.endDate < v.startDate) errors.endDate = 'Ngày kết thúc phải sau ngày bắt đầu.'
  if (v.totalLimit === null || v.totalLimit === undefined) errors.totalLimit = 'Nhập tổng hạn mức (0 = chưa đặt).'
  const threshold = Number(v.warningThreshold)
  if (!(threshold >= 1 && threshold <= 100)) errors.warningThreshold = 'Từ 1 đến 100.'
  return errors
}

export default function BudgetAllocationPage() {
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const showToast = useToast()
  const { data: ws, error } = useSelector(selectAllocationWorkspace)
  const periodId = useSelector(selectBudgetPeriodId)
  const acting = useSelector(selectBudgetActing)
  const pendingCount = useSelector(selectBudgetApprovalCount)
  const canAllocate = usePermission(PERMS.BUDGET_ALLOCATE)

  const [submitOpen, setSubmitOpen] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [decision, setDecision] = useState(null) // 'approve' | 'reject'
  const [periodOpen, setPeriodOpen] = useState(false)
  const [thresholdOpen, setThresholdOpen] = useState(false)
  const [statusOpen, setStatusOpen] = useState(null) // trạng thái kỳ muốn chuyển sang

  const methods = useForm({ defaultValues: { rows: [] }, resolver: nestedResolver })
  const { fields, append, remove } = useFieldArray({ control: methods.control, name: 'rows', keyName: 'key' })
  const rows = useWatch({ control: methods.control, name: 'rows' }) ?? []
  const reasonForm = useForm({ defaultValues: { reason: '' } })
  const periodForm = useForm({ defaultValues: PERIOD_FORM, resolver: validationResolver(validatePeriod) })
  const thresholdForm = useForm({ defaultValues: { warningThreshold: '' } })

  const reload = useCallback(() => dispatch(fetchAllocationWorkspace(periodId)), [dispatch, periodId])
  useEffect(() => {
    reload()
  }, [reload])
  useOnChange(pendingCount, reload)

  // Dữ liệu mới từ server (đổi kỳ / lưu / duyệt) → nạp lại bảng
  const version = ws ? `${ws.period.id}:${ws.open?.id ?? ''}:${ws.open?.updatedAt ?? ''}:${ws.lines.map((l) => l.plannedAmount).join(',')}` : ''
  useEffect(() => {
    if (ws) methods.reset({ rows: buildRows(ws) })
  }, [version]) // eslint-disable-line react-hooks/exhaustive-deps

  const departmentOptions = useMemo(() => (ws?.departments ?? []).map((d) => ({ value: d.id, label: d.name })), [ws])
  const categoryOptions = useMemo(() => (ws?.categories ?? []).map((c) => ({ value: c.id, label: c.name })), [ws])

  const showError = (err, fallback) => showToast(errorMessage(err, fallback), 'error', TOAST_OPTIONS.fromError(err))
  const run = async (action, success, fallback) => {
    try {
      const result = await dispatch(action).unwrap()
      if (success) showToast(typeof success === 'function' ? success(result) : success, 'success')
      reload()
      return result
    } catch (err) {
      showError(err, fallback)
      if (err?.response?.status === 409) reload()
      return null
    }
  }

  const createPeriod = periodForm.handleSubmit(async (v) => {
    const result = await run(
      createBudgetPeriod({
        code: v.code.trim(),
        name: v.name.trim(),
        startDate: v.startDate,
        endDate: v.endDate,
        totalLimit: v.totalLimit ?? 0,
        warningThreshold: Number(v.warningThreshold),
        status: v.status,
      }),
      (p) => `Đã tạo kỳ ${p.name}`,
      'Tạo kỳ thất bại',
    )
    if (result) {
      setPeriodOpen(false)
      periodForm.reset(PERIOD_FORM)
      dispatch(setBudgetPeriod(result.id))
    }
  })

  const periodDialog = (
    <ConfirmDialog
      open={periodOpen}
      title="Tạo kỳ ngân sách"
      description="Hạn mức có thể điều chỉnh sau qua phiếu phân bổ được lãnh đạo duyệt."
      confirmLabel="Tạo kỳ"
      loading={acting}
      onClose={() => setPeriodOpen(false)}
      onConfirm={createPeriod}
    >
      <FormProvider {...periodForm}>
        <FormGrid>
          <CustomInput name="code" label="Mã kỳ" required placeholder="Q1-2027" />
          <CustomInput name="name" label="Tên kỳ" required placeholder="Quý I/2027" />
          <CustomInput name="startDate" label="Từ ngày" required type="date" />
          <CustomInput name="endDate" label="Đến ngày" required type="date" />
          <CustomMoneyInput name="totalLimit" label="Tổng hạn mức (VND)" required />
          <CustomInput name="warningThreshold" label="Ngưỡng cảnh báo (%)" required type="number" />
          <Box sx={{ gridColumn: '1 / -1' }}>
            <CustomSelect
              name="status"
              label="Trạng thái"
              options={[
                { value: 'MO', label: 'Mở ngay (dùng được cho yêu cầu chi)' },
                { value: 'NHAP', label: 'Nháp (chuẩn bị phân bổ trước)' },
              ]}
            />
          </Box>
        </FormGrid>
      </FormProvider>
    </ConfirmDialog>
  )

  if (!ws) {
    return error ? (
      <>
      <EmptyState
        variant={error.response?.status === 403 ? 'no-permission' : 'network-error'}
        title="Không mở được phân bổ ngân sách"
        description={error.message}
        action={
          <Stack direction="row" spacing={1.5}>
            <Button variant="outlined" onClick={reload}>Thử lại</Button>
            {canAllocate && error.response?.status === 404 && (
              <Button variant="contained" onClick={() => setPeriodOpen(true)}>Tạo kỳ ngân sách</Button>
            )}
          </Stack>
        }
      />
      {periodDialog}
      </>
    ) : (
      <EmptyState variant="loading" />
    )
  }

  const { period, open } = ws
  const readOnly = !ws.canEdit
  const waiting = open?.status === 'CHO_DUYET'
  const limit = period.totalLimit
  const total = rows.reduce((n, r) => n + (Number(r.amount) || 0), 0)
  const used = rows.reduce((n, r) => n + (r.used ?? 0), 0)
  const overBy = limit > 0 ? total - limit : 0
  const overLimit = overBy > 0
  const overPercent = limit > 0 ? Math.round((overBy / limit) * 100) : 0
  const changedCount = rows.filter((r) => r.isNew || Number(r.amount) !== r.previous).length
  const departmentsInUse = [...new Set(rows.map((r) => r.departmentName || ws.departments.find((d) => d.id === r.departmentId)?.name).filter(Boolean))]

  const toBody = (values, reason) => ({
    periodId: period.id,
    items: values.rows.map((r) => ({
      ...(r.budgetLineId && { budgetLineId: r.budgetLineId }),
      departmentId: r.departmentId,
      categoryId: r.categoryId,
      amount: Number(r.amount) || 0,
    })),
    ...(reason && { reason }),
  })

  const saveDraft = methods.handleSubmit(async (values) => {
    if (overLimit) {
      showToast(`Không thể lưu nháp: tổng phân bổ vượt hạn mức ${formatMoney(overBy)}`, 'error')
      return
    }
    await run(saveAllocation({ submit: false, body: toBody(values) }), (r) => `Đã lưu nháp ${r.code}`, 'Lưu nháp thất bại')
  })

  const openSubmit = methods.handleSubmit(() => {
    if (changedCount === 0 && !overLimit) {
      showToast('Chưa có thay đổi nào so với phân bổ hiện hành', 'info')
      return
    }
    reasonForm.reset({ reason: open?.reason ?? '' })
    setSubmitOpen(true)
  })

  const submit = reasonForm.handleSubmit(async ({ reason }) => {
    setSubmitOpen(false)
    await run(
      saveAllocation({ submit: true, body: toBody(methods.getValues(), reason.trim()) }),
      (r) => (r.proposedLimit ? `Đã gửi lãnh đạo duyệt ${r.code} kèm đề nghị nâng hạn mức` : `Đã gửi lãnh đạo duyệt ${r.code}`),
      'Gửi duyệt thất bại',
    )
  })

  const confirmDecision = async ({ type, reason }) => {
    setDecision(null)
    await run(
      decideAllocation({ id: open.id, decision: type === 'approve' ? 'DUYET' : 'TU_CHOI', note: reason || undefined }),
      type === 'approve' ? `${open.code} đã có hiệu lực` : `Đã từ chối ${open.code}`,
      'Lưu quyết định thất bại',
    )
  }

  const saveThreshold = thresholdForm.handleSubmit(async ({ warningThreshold }) => {
    const value = Number(warningThreshold)
    if (!(value >= 1 && value <= 100)) {
      thresholdForm.setError('warningThreshold', { message: 'Từ 1 đến 100.' })
      return
    }
    setThresholdOpen(false)
    await run(updateBudgetPeriod({ id: period.id, warningThreshold: value }), `Ngưỡng cảnh báo ${period.name}: ${value}%`, 'Cập nhật thất bại')
  })

  const changePeriodStatus = async () => {
    const status = statusOpen
    setStatusOpen(null)
    await run(updateBudgetPeriod({ id: period.id, status }), status === 'DONG' ? `Đã đóng kỳ ${period.name}` : `Đã mở kỳ ${period.name}`, 'Cập nhật thất bại')
  }

  const exportCsv = () =>
    downloadCsv(
      `phan-bo-${period.code}.csv`,
      ['Phòng ban', 'Khoản mục', 'Kế hoạch hiện hành', 'Phân bổ', 'Đã dùng', 'Khả dụng sau phân bổ'],
      rows.map((r) => [
        r.departmentName || ws.departments.find((d) => d.id === r.departmentId)?.name,
        r.itemName || ws.categories.find((c) => c.id === r.categoryId)?.name,
        r.previous,
        Number(r.amount) || 0,
        r.used,
        (Number(r.amount) || 0) - r.used,
      ]),
    )

  const historyColumns = [
    {
      key: 'code',
      header: 'Phiếu',
      render: (h) => <TwoLineText primary={`${h.code} · ${formatMoney(h.totalAmount, { unit: false })}`} secondary={`${h.createdByName ?? '—'} · ${formatDate(h.submittedAt ?? h.createdAt)}`} />,
    },
    {
      key: 'decision',
      header: 'Quyết định',
      render: (h) => (h.decidedByName ? <TwoLineText primary={h.decidedByName} secondary={h.decisionNote || formatDate(h.decidedAt)} /> : '—'),
    },
    { key: 'status', header: 'Trạng thái', width: 110, render: (h) => <StatusBadge status={h.status} label={h.statusLabel} /> },
  ]

  const rowStatus = (r) => {
    if (r.isNew && !r.amount) return <StatusBadge status="NHAP" label="Dòng mới" />
    return <StatusBadge status={usageStatus(Number(r.amount) || 0, r.used, period.warningThreshold)} />
  }

  const columns = [
    {
      key: 'department',
      header: 'Phòng ban / Khoản mục',
      render: (r) =>
        r.isTotal ? (
          <Typography sx={{ fontWeight: 600 }}>Tổng</Typography>
        ) : rows[r.index]?.isNew && !readOnly ? (
          <Stack spacing={1} sx={{ minWidth: 220 }}>
            <CustomSelect name={`rows.${r.index}.departmentId`} size="small" placeholder="Chọn phòng ban" options={departmentOptions} />
            <CustomSelect name={`rows.${r.index}.categoryId`} size="small" placeholder="Chọn khoản mục" options={categoryOptions} />
          </Stack>
        ) : (
          <TwoLineText
            primary={rows[r.index]?.departmentName || ws.departments.find((d) => d.id === rows[r.index]?.departmentId)?.name}
            secondary={rows[r.index]?.itemName || ws.categories.find((c) => c.id === rows[r.index]?.categoryId)?.name}
          />
        ),
    },
    {
      key: 'previous',
      header: 'Hiện hành',
      align: 'right',
      width: 130,
      render: (r) => (
        <Typography sx={{ fontSize: 14, fontWeight: r.isTotal ? 600 : 400 }}>
          {formatMoney(r.isTotal ? rows.reduce((n, x) => n + x.previous, 0) : rows[r.index]?.previous, { unit: false })}
        </Typography>
      ),
    },
    {
      key: 'amount',
      header: 'Phân bổ',
      align: 'right',
      width: 190,
      render: (r) =>
        r.isTotal ? (
          <Typography sx={{ fontWeight: 600, color: overLimit ? tones.warning.fg : undefined }}>{formatMoney(total, { unit: false })}</Typography>
        ) : readOnly ? (
          <Typography sx={{ fontSize: 14, fontWeight: Number(rows[r.index]?.amount) !== rows[r.index]?.previous ? 600 : 400 }}>
            {formatMoney(rows[r.index]?.amount, { unit: false })}
          </Typography>
        ) : (
          <CustomMoneyInput name={`rows.${r.index}.amount`} size="small" slotProps={{ htmlInput: { style: { textAlign: 'right' } } }} />
        ),
    },
    {
      key: 'used',
      header: 'Đã dùng',
      align: 'right',
      width: 130,
      render: (r) => <Typography sx={{ fontSize: 14, fontWeight: r.isTotal ? 600 : 400 }}>{formatMoney(r.isTotal ? used : rows[r.index]?.used, { unit: false })}</Typography>,
    },
    {
      key: 'available',
      header: 'Khả dụng',
      align: 'right',
      width: 130,
      render: (r) => {
        const value = r.isTotal ? total - used : (Number(rows[r.index]?.amount) || 0) - (rows[r.index]?.used ?? 0)
        return <Typography sx={{ fontSize: 14, fontWeight: r.isTotal ? 600 : 400 }}>{formatMoney(value, { unit: false })}</Typography>
      },
    },
    {
      key: 'status',
      header: 'Trạng thái',
      width: 130,
      render: (r) => (r.isTotal ? <StatusBadge status={overLimit ? 'VUOT_HAN_MUC' : 'TRONG_HAN_MUC'} /> : rows[r.index] && rowStatus(rows[r.index])),
    },
    {
      key: 'remove',
      header: '',
      width: 48,
      render: (r) =>
        !r.isTotal &&
        rows[r.index]?.isNew &&
        !readOnly && (
          <IconButton size="small" aria-label="Xóa dòng phân bổ" onClick={() => remove(r.index)}>
            <Trash2 size={16} />
          </IconButton>
        ),
    },
  ]
  const tableRows = [...fields.map((field, index) => ({ id: field.key, index })), { id: 'total', isTotal: true }]

  return (
    <>
      <PageHeader
        eyebrow="18 / NGÂN SÁCH"
        title="Thiết lập và phân bổ ngân sách"
        description="Quản lý phân bổ theo phòng ban, khoản mục và ngưỡng cảnh báo. Kế toán kiểm soát trong hạn mức, lãnh đạo duyệt thay đổi."
        actions={
          <>
            <Button variant="outlined" onClick={() => navigate('/budgets')}>Về tổng quan</Button>
            <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportCsv} disabled={rows.length === 0}>
              Xuất báo cáo
            </Button>
            {canAllocate && (
              <Button variant="outlined" startIcon={<CalendarPlus size={16} />} onClick={() => setPeriodOpen(true)}>
                Kỳ mới
              </Button>
            )}
            {!readOnly && (
              <Button
                variant="contained"
                startIcon={<Plus size={16} />}
                onClick={() => append({ budgetLineId: '', departmentId: '', categoryId: '', departmentName: '', itemName: '', previous: 0, amount: null, used: 0, isNew: true })}
              >
                Thêm dòng phân bổ
              </Button>
            )}
          </>
        }
        tags={
          <>
            <StatusBadge label={`${period.name} · ${period.statusLabel}`} tone={period.status === 'MO' ? 'primary' : 'neutral'} />
            {open && <StatusBadge label={`${open.code} · ${open.statusLabel}`} tone={waiting ? 'warning' : 'neutral'} />}
            {overLimit && <StatusBadge label={`Tổng phân bổ vượt ${overPercent}%`} tone="warning" />}
          </>
        }
        toolbar={<FilterSelect value={period.id} options={periodOptions(ws.periods)} onChange={(v) => dispatch(setBudgetPeriod(v))} icon={CalendarDays} />}
      />

      {ws.blockedReason && (
        <AppAlert tone="warning" title="Không thao tác được" sx={{ mb: 3 }}>
          {ws.blockedReason}
        </AppAlert>
      )}

      <SectionCard sx={{ mb: 3 }}>
        <DescriptionList
          columns={4}
          items={[
            { label: 'Kỳ', value: `${period.name} (${formatDate(period.startDate)} – ${formatDate(period.endDate)})` },
            { label: 'Tổng hạn mức', value: limit > 0 ? formatMoney(limit) : 'Chưa đặt' },
            { label: 'Phòng ban', value: departmentsInUse.join(' · ') || '—' },
            { label: 'Phiếu đang mở', value: open ? `${open.code} · ${open.createdByName ?? '—'} · ${open.statusLabel}` : 'Không có' },
          ]}
        />
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, gap: 2, mt: 2.5 }}>
          <StatCard label="Tổng hạn mức" value={formatMoney(limit, { unit: false })} caption="VND · Đã duyệt" sx={{ border: 'none', bgcolor: 'background.default' }} />
          <StatCard
            label="Đã phân bổ"
            value={formatMoney(total, { unit: false })}
            tone={overLimit ? 'warning' : 'default'}
            caption={overLimit ? `VND · Vượt ${overPercent}% so với hạn mức` : 'VND · Trong hạn mức'}
            sx={{ border: 'none', bgcolor: 'background.default' }}
          />
          <StatCard
            label="Chưa phân bổ"
            value={formatMoney(Math.max(0, limit - total), { unit: false })}
            caption={overLimit ? 'VND · Cần lãnh đạo duyệt nâng hạn mức' : 'VND · Có thể phân bổ thêm'}
            sx={{ border: 'none', bgcolor: 'background.default' }}
          />
          <StatCard label="Khả dụng" value={formatMoney(total - used, { unit: false })} caption="VND · Phân bổ trừ đã chi và cam kết" sx={{ border: 'none', bgcolor: 'background.default' }} />
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2, mt: 2 }}>
          <PolicyTile
            tone="warning"
            label="Ngưỡng cảnh báo"
            value={`${period.warningThreshold}%`}
            caption={`Tự động cảnh báo khi đã dùng ${period.warningThreshold}% phần phân bổ`}
            action={
              canAllocate && (
                <IconButton
                  size="small"
                  aria-label="Sửa ngưỡng cảnh báo"
                  onClick={() => {
                    thresholdForm.reset({ warningThreshold: String(period.warningThreshold) })
                    setThresholdOpen(true)
                  }}
                  sx={{ color: tones.warning.fg }}
                >
                  <Settings2 size={16} />
                </IconButton>
              )
            }
          />
          <PolicyTile tone="success" label="Chặn vượt hạn mức" value="Bật" caption="Không cho lưu nháp nếu tổng phân bổ vượt hạn mức" />
          <PolicyTile tone="info" label="Ngoại lệ" value="Duyệt lãnh đạo" caption="Nếu vượt hạn mức, chỉ gửi duyệt thay đổi hạn mức kèm lý do" />
        </Box>
        {canAllocate && (
          <Stack direction="row" spacing={1.5} sx={{ mt: 2, alignItems: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              Trạng thái kỳ: <strong>{period.statusLabel}</strong>
              {period.status === 'DONG' ? ' · Yêu cầu chi mới không trừ vào kỳ này.' : period.status === 'NHAP' ? ' · Chưa dùng được cho yêu cầu chi.' : ''}
            </Typography>
            {period.status !== 'MO' && <Button size="small" onClick={() => setStatusOpen('MO')}>Mở kỳ</Button>}
            {period.status === 'MO' && <Button size="small" color="error" onClick={() => setStatusOpen('DONG')}>Đóng kỳ</Button>}
          </Stack>
        )}
      </SectionCard>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 420px' }, gap: 3, alignItems: 'start' }}>
        <SectionCard
          title="Bảng phân bổ theo phòng ban"
          subtitle={
            waiting
              ? `Đang hiển thị số đề nghị của ${open.code} (chờ lãnh đạo duyệt).`
              : overLimit
                ? 'Tổng phân bổ đang vượt hạn mức. Giảm phân bổ hoặc gửi duyệt điều chỉnh hạn mức.'
                : 'Tổng phân bổ nằm trong hạn mức. Không phân bổ thấp hơn phần đã dùng (đã chi + cam kết).'
          }
        >
          <FormProvider {...methods}>
            <DataTable
              columns={columns}
              rows={tableRows}
              minWidth={860}
              emptyState={<EmptyState compact title="Chưa có dòng phân bổ" description="Bấm “Thêm dòng phân bổ” để phân bổ cho phòng ban." />}
            />
          </FormProvider>
          {overLimit && (
            <AppAlert tone="danger" title={`Tổng phân bổ vượt ${formatMoney(overBy)}`} sx={{ mt: 2.5 }}>
              Giảm phân bổ của phòng ban, hoặc gửi lãnh đạo duyệt điều chỉnh hạn mức lên {formatMoney(total)} kèm lý do.
            </AppAlert>
          )}
        </SectionCard>

        <Stack spacing={3}>
          {waiting && (
            <SectionCard title={`Phiếu ${open.code} chờ duyệt`} subtitle={`${open.createdByName ?? '—'} gửi lúc ${formatDateTime(open.submittedAt)}`}>
              <DescriptionList
                columns={1}
                items={[
                  { label: 'Tổng phân bổ đề nghị', value: formatMoney(open.totalAmount) },
                  ...(open.proposedLimit ? [{ label: 'Nâng hạn mức kỳ', value: `${formatMoney(open.periodLimit)} → ${formatMoney(open.proposedLimit)}` }] : []),
                  { label: 'Lý do', value: open.reason || '—' },
                ]}
              />
              <Stack spacing={1} sx={{ mt: 2 }}>
                {(open.items ?? []).map((i) => (
                  <Typography key={i.id} variant="body2">
                    {i.departmentName} / {i.categoryName}: {formatMoney(i.previousAmount, { unit: false })} → <strong>{formatMoney(i.amount, { unit: false })}</strong>
                  </Typography>
                ))}
              </Stack>
              <Stack direction="row" spacing={1.5} useFlexGap sx={{ mt: 2.5, flexWrap: 'wrap' }}>
                {ws.canDecide && (
                  <>
                    <Button variant="contained" onClick={() => setDecision('approve')} disabled={acting}>Duyệt · Có hiệu lực</Button>
                    <Button variant="outlined" color="error" onClick={() => setDecision('reject')} disabled={acting}>Từ chối</Button>
                  </>
                )}
                {canAllocate && (
                  <Button variant="outlined" onClick={() => run(withdrawAllocation(open.id), `Đã rút ${open.code} về nháp`, 'Rút phiếu thất bại')} disabled={acting}>
                    Rút về nháp
                  </Button>
                )}
              </Stack>
            </SectionCard>
          )}

          <SectionCard title="Lịch sử điều chỉnh" subtitle="Các phiếu phân bổ của kỳ, mới nhất trước">
            <DataTable
              columns={historyColumns}
              rows={ws.history}
              minWidth={360}
              emptyState={<EmptyState compact title="Chưa có phiếu" description="Kỳ này chưa có phiếu phân bổ nào." />}
            />
          </SectionCard>

          <AppAlert tone="info" title="Quyền ngân sách">
            Kế toán quản lý phân bổ trong hạn mức. Lãnh đạo duyệt thay đổi hạn mức. Người lập phiếu không tự duyệt phiếu của mình.
          </AppAlert>

          {!readOnly && (
            <FormFooter note={changedCount > 0 ? `${changedCount} dòng thay đổi so với hiện hành.` : 'Chưa có thay đổi.'} sx={{ mt: 0 }}>
              {open?.status === 'NHAP' && (
                <Button color="error" onClick={() => setDiscardOpen(true)} disabled={acting}>Bỏ nháp</Button>
              )}
              <Button variant="outlined" onClick={saveDraft} disabled={acting || overLimit}>
                Lưu nháp
              </Button>
              <Button variant="contained" onClick={openSubmit} disabled={acting}>
                {overLimit ? 'Gửi duyệt điều chỉnh hạn mức' : 'Gửi duyệt'}
              </Button>
            </FormFooter>
          )}
        </Stack>
      </Box>

      <ConfirmDialog
        open={submitOpen}
        title={overLimit ? 'Gửi duyệt điều chỉnh hạn mức' : 'Gửi duyệt phân bổ'}
        description={
          overLimit
            ? `Tổng phân bổ ${formatMoney(total)} vượt hạn mức ${formatMoney(overBy)}. Lãnh đạo sẽ duyệt nâng hạn mức kỳ lên ${formatMoney(total)} trước khi phân bổ có hiệu lực.`
            : `${changedCount} dòng thay đổi, tổng phân bổ ${formatMoney(total)} sẽ được gửi lãnh đạo duyệt.`
        }
        confirmLabel="Gửi duyệt"
        loading={acting}
        onClose={() => setSubmitOpen(false)}
        onConfirm={submit}
      >
        <FormProvider {...reasonForm}>
          <CustomInput
            name="reason"
            label="Lý do điều chỉnh"
            required
            multiline
            minRows={2}
            rules={{ validate: (v) => Boolean(v.trim()) || 'Nhập lý do điều chỉnh.' }}
            placeholder="Bổ sung ngân sách đào tạo nhân sự quý IV"
          />
        </FormProvider>
      </ConfirmDialog>

      <ConfirmDialog
        open={discardOpen}
        title={`Bỏ phiếu nháp ${open?.code ?? ''}`}
        description="Các thay đổi chưa gửi duyệt sẽ bị xóa. Phân bổ hiện hành không đổi."
        confirmLabel="Bỏ nháp"
        tone="danger"
        loading={acting}
        onClose={() => setDiscardOpen(false)}
        onConfirm={async () => {
          setDiscardOpen(false)
          await run(discardAllocation(open.id), `Đã bỏ phiếu nháp ${open.code}`, 'Bỏ nháp thất bại')
        }}
      />

      <DecisionDialog
        type={decision}
        subject={open ? `${open.code} · ${formatMoney(open.totalAmount)}` : ''}
        approveLabel="Duyệt · Có hiệu lực"
        description={
          open?.proposedLimit
            ? `Duyệt sẽ ghi kế hoạch mới vào các dòng ngân sách và nâng hạn mức kỳ lên ${formatMoney(open.proposedLimit)}.`
            : 'Duyệt sẽ ghi kế hoạch mới vào các dòng ngân sách của kỳ.'
        }
        loading={acting}
        onClose={() => setDecision(null)}
        onConfirm={confirmDecision}
      />

      {periodDialog}

      <ConfirmDialog
        open={thresholdOpen}
        title={`Ngưỡng cảnh báo · ${period.name}`}
        description="Dòng ngân sách dùng (đã chi + cam kết) từ ngưỡng này trở lên được đánh dấu Gần vượt."
        confirmLabel="Lưu"
        loading={acting}
        onClose={() => setThresholdOpen(false)}
        onConfirm={saveThreshold}
      >
        <FormProvider {...thresholdForm}>
          <CustomInput name="warningThreshold" label="Ngưỡng (%)" required type="number" />
        </FormProvider>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(statusOpen)}
        title={statusOpen === 'DONG' ? `Đóng kỳ ${period.name}` : `Mở kỳ ${period.name}`}
        description={
          statusOpen === 'DONG'
            ? 'Sau khi đóng, không gửi được yêu cầu chi mới trừ vào kỳ này và không điều chỉnh phân bổ. Có thể mở lại sau.'
            : 'Mở kỳ để nhân viên gửi yêu cầu chi trừ vào ngân sách kỳ này.'
        }
        confirmLabel={statusOpen === 'DONG' ? 'Đóng kỳ' : 'Mở kỳ'}
        tone={statusOpen === 'DONG' ? 'danger' : 'primary'}
        loading={acting}
        onClose={() => setStatusOpen(null)}
        onConfirm={changePeriodStatus}
      />
    </>
  )
}
