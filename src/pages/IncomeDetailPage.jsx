import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { useDispatch, useSelector } from 'react-redux'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { Pencil, Plus } from 'lucide-react'
import {
  AppAlert,
  AttachmentItem,
  ConfirmDialog,
  CustomFileUpload,
  CustomForm,
  CustomInput,
  CustomMoneyInput,
  DataTable,
  DecisionDialog,
  DescriptionList,
  EmptyState,
  FormGrid,
  PageHeader,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
  TOAST_OPTIONS,
  useToast,
} from '../components'
import {
  addIncomeReceipt,
  cancelIncome,
  checkIncome,
  fetchIncomeDetail,
  selectIncomeActing,
  selectIncomeDetail,
  selectIncomeDetailError,
} from '../store/slices/incomesSlice'
import { colors } from '../theme/tokens'
import { formatDate, formatDateTime, formatMoney } from '../utils/format'
import { INCOME_FILE_ACCEPT, formatFileSize, incomeFileError, openIncomeAttachment } from '../utils/incomeFiles'
import validationResolver from '../utils/validationResolver'

// Màn 07 · Chi tiết khoản thu: kế toán kiểm tra hồ sơ, ghi nhận từng đợt thực thu (kèm sao kê / phiếu thu).
const today = () => new Date().toLocaleDateString('sv-SE')
const emptyReceipt = () => ({ amount: null, date: today(), reference: '', note: '', files: [] })
const DECISION = { approve: 'DAT', changes: 'BO_SUNG', reject: 'HUY' }

// context: { remaining, references } — truyền qua useForm({ context }) vì đổi sau mỗi đợt thu.
function validateReceipt(values, { remaining, references }) {
  const errors = {}
  const reference = values.reference?.trim().toUpperCase()
  if (!values.amount) errors.amount = 'Nhập số tiền nhận.'
  else if (values.amount > remaining) errors.amount = `Không vượt quá ${formatMoney(remaining)} còn phải thu.`
  if (!values.date) errors.date = 'Chọn ngày nhận.'
  else if (values.date > today()) errors.date = 'Ngày nhận không được ở tương lai.'
  if (!reference) errors.reference = 'Nhập mã giao dịch ngân hàng / số phiếu thu.'
  else if (!/^[A-Z0-9][A-Z0-9._/-]{2,49}$/.test(reference)) errors.reference = '3–50 ký tự chữ, số, dấu - _ . /'
  else if (references.includes(reference)) errors.reference = 'Mã giao dịch đã được ghi nhận.'
  if (values.files.length === 0) errors.files = 'Đính kèm sao kê / phiếu thu.'
  else if (incomeFileError(values.files[0])) errors.files = incomeFileError(values.files[0])
  return errors
}

const errorMessage = (error, fallback) => (error?.errors?.length ? error.errors.join(' · ') : error?.message || fallback)

export default function IncomeDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const showToast = useToast()
  const loaded = useSelector(selectIncomeDetail)
  const loadError = useSelector(selectIncomeDetailError)
  const acting = useSelector(selectIncomeActing)
  const income = loaded && (loaded.code === id.toUpperCase() || loaded.id === id) ? loaded : null

  const [pending, setPending] = useState(null) // đợt thu đã hợp lệ, chờ xác nhận trong dialog
  const [decision, setDecision] = useState(null) // 'approve' | 'changes' | 'reject'
  const [cancelOpen, setCancelOpen] = useState(false)

  const remaining = income?.remainingAmount ?? 0
  const methods = useForm({
    defaultValues: emptyReceipt(),
    resolver: validationResolver(validateReceipt),
    context: { remaining, references: income?.receipts.map((r) => r.bankReference) ?? [] },
  })

  useEffect(() => {
    dispatch(fetchIncomeDetail(id))
  }, [dispatch, id])

  const showError = (error, fallback) => showToast(errorMessage(error, fallback), 'error', TOAST_OPTIONS.fromError(error))
  // Hồ sơ đã đổi ở nơi khác (409) → tải lại để thấy trạng thái mới
  const refreshOnConflict = (error) => {
    if (error?.response?.status === 409) dispatch(fetchIncomeDetail(id))
  }

  if (!income) {
    return loadError ? (
      <EmptyState
        variant="no-results"
        title={`Không tìm thấy khoản thu ${id}`}
        description={loadError.message || 'Khoản thu không tồn tại hoặc bạn không có quyền xem.'}
        action={<Button variant="outlined" onClick={() => navigate('/income')}>Về danh sách khoản thu</Button>}
      />
    ) : (
      <EmptyState variant="loading" />
    )
  }

  const openFile = (attachment) =>
    openIncomeAttachment(income.id, attachment.id).catch((error) => showError(error, 'Không mở được chứng từ'))

  const confirmReceipt = async () => {
    const values = pending
    setPending(null)
    try {
      await dispatch(
        addIncomeReceipt({
          id: income.id,
          amount: values.amount,
          receivedDate: values.date,
          bankReference: values.reference.trim().toUpperCase(),
          note: values.note?.trim(),
          file: values.files[0].file,
        }),
      ).unwrap()
      showToast(`Đã ghi nhận ${formatMoney(values.amount)} cho ${income.code}`, 'success')
      methods.reset(emptyReceipt())
    } catch (error) {
      showError(error, 'Ghi nhận đợt thu thất bại')
      refreshOnConflict(error)
    }
  }

  const confirmDecision = async ({ type, reason, fields }) => {
    setDecision(null)
    const note = [reason, ...fields.map((f) => `- ${f}`)].filter(Boolean).join('\n')
    try {
      const result = await dispatch(checkIncome({ id: income.id, decision: DECISION[type], note: note || undefined })).unwrap()
      showToast(
        {
          DAT: `${result.code} đạt kiểm tra, chuyển Chờ thu`,
          BO_SUNG: `Đã yêu cầu bổ sung ${result.code}`,
          HUY: `Đã hủy ${result.code}`,
        }[DECISION[type]],
        DECISION[type] === 'HUY' ? 'info' : 'success',
      )
    } catch (error) {
      showError(error, 'Lưu kết quả kiểm tra thất bại')
      refreshOnConflict(error)
    }
  }

  const confirmCancel = async () => {
    setCancelOpen(false)
    try {
      await dispatch(cancelIncome(income.id)).unwrap()
      showToast(`Đã hủy ${income.code}`, 'info')
    } catch (error) {
      showError(error, 'Hủy khoản thu thất bại')
      refreshOnConflict(error)
    }
  }

  const showDueBadge = ['CHO_THU', 'THU_MOT_PHAN'].includes(income.status) && income.dueDate
  const receiptColumns = [
    { key: 'ref', header: 'Ngày / Mã giao dịch', render: (r) => `${formatDate(r.receivedDate)} · ${r.bankReference}` },
    { key: 'amount', header: 'Số tiền VND', align: 'right', width: 140, render: (r) => formatMoney(r.amount, { unit: false }) },
    { key: 'confirmedByName', header: 'Người xác nhận', width: 150, render: (r) => r.confirmedByName ?? '—' },
    {
      key: 'proof',
      header: 'Chứng từ',
      width: 120,
      render: (r) =>
        r.attachment ? (
          <Link component="button" underline="hover" sx={{ fontSize: 13, fontWeight: 600 }} onClick={() => openFile(r.attachment)}>
            Xem sao kê
          </Link>
        ) : (
          '—'
        ),
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow="07 / KẾ TOÁN"
        title={`${income.code} · ${income.title || '(Chưa nhập nội dung)'}`}
        description={[
          income.contractNumber && `Hợp đồng ${income.contractNumber}`,
          income.checkedAt && `Đã kiểm tra hồ sơ ${formatDate(income.checkedAt)}`,
          income.dueDate && `Hạn thu ${formatDate(income.dueDate)}`,
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <>
            <Button variant="outlined" onClick={() => navigate('/income')}>Về danh sách</Button>
            {income.canCancel && (
              <Button variant="outlined" color="error" onClick={() => setCancelOpen(true)} disabled={acting}>
                Hủy khoản thu
              </Button>
            )}
            {income.canEdit && (
              <Button variant="contained" startIcon={<Pencil size={16} />} onClick={() => navigate(`/income/${income.code}/edit`)}>
                {income.status === 'CAN_BO_SUNG' ? 'Bổ sung và gửi lại' : 'Tiếp tục sửa'}
              </Button>
            )}
            {income.canRecordReceipt && (
              <Button
                variant="contained"
                startIcon={<Plus size={16} />}
                onClick={() => document.getElementById('receipt-form')?.scrollIntoView({ behavior: 'smooth' })}
              >
                Ghi nhận đợt thu
              </Button>
            )}
          </>
        }
        tags={
          <>
            <StatusBadge status={income.status} label={income.statusLabel} />
            {showDueBadge && (
              <StatusBadge label={income.overdue ? 'Quá hạn' : 'Chưa đến hạn'} tone={income.overdue ? 'danger' : 'neutral'} />
            )}
            {income.version > 1 && <StatusBadge label={`Phiên bản v${income.version}`} tone="neutral" />}
          </>
        }
      />

      {income.blockedReason && (
        <AppAlert tone="warning" title="Không tự xử lý khoản thu của mình" sx={{ mb: 3 }}>
          {income.blockedReason}
        </AppAlert>
      )}
      {income.changeRequest && (
        <AppAlert tone="warning" title={`Kế toán yêu cầu bổ sung · ${income.changeRequest.actorName ?? ''}`} sx={{ mb: 3 }}>
          <Box component="span" sx={{ whiteSpace: 'pre-line' }}>{income.changeRequest.note}</Box>
        </AppAlert>
      )}

      <StatGrid columns={3}>
        <StatCard label="Tổng phải thu" value={formatMoney(income.expectedAmount ?? 0, { unit: false })} caption="VND · Theo đề nghị" />
        <StatCard
          label="Đã thực nhận"
          value={formatMoney(income.receivedAmount, { unit: false })}
          tone="success"
          caption={`VND · ${income.receipts.length} đợt đã xác nhận`}
        />
        <StatCard
          label="Còn phải thu"
          value={formatMoney(remaining, { unit: false })}
          tone="warning"
          caption={income.dueDate ? `VND · Hạn ${formatDate(income.dueDate)}` : 'VND'}
        />
      </StatGrid>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 384px' }, gap: 3, alignItems: 'start' }}>
        <Stack spacing={3}>
          <SectionCard title="Thông tin khoản thu">
            <DescriptionList
              columns={3}
              items={[
                { label: 'Đối tượng nộp', value: income.payerName || '—' },
                { label: 'Phòng phụ trách', value: income.departmentName || '—' },
                { label: 'Nguồn thu', value: income.categoryName || '—' },
                { label: 'Người đề nghị', value: income.requesterName || '—' },
                { label: 'Tài khoản nhận', value: income.receivingAccount || '—' },
                {
                  label: 'Ngày dự kiến / Đến hạn',
                  value: `${income.expectedDate ? formatDate(income.expectedDate) : '—'} / ${income.dueDate ? formatDate(income.dueDate) : '—'}`,
                },
                { label: 'Kế toán kiểm tra', value: income.checkedByName ? `${income.checkedByName} · ${formatDateTime(income.checkedAt)}` : '—' },
                { label: 'Ghi chú', value: income.note || '—' },
              ]}
            />
          </SectionCard>

          {income.canCheck && (
            <SectionCard title="Kiểm tra hồ sơ" subtitle="Đạt: chuyển Chờ thu · Bổ sung: trả người tạo sửa · Hủy: không theo dõi khoản thu này">
              <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <Button variant="contained" onClick={() => setDecision('approve')} disabled={acting}>Đạt · Chuyển chờ thu</Button>
                <Button variant="outlined" onClick={() => setDecision('changes')} disabled={acting}>Yêu cầu bổ sung</Button>
                <Button variant="outlined" color="error" onClick={() => setDecision('reject')} disabled={acting}>Hủy khoản thu</Button>
              </Stack>
            </SectionCard>
          )}

          <SectionCard title="Các đợt thực thu" subtitle="Giao dịch chỉ tăng thực nhận sau khi kế toán xác nhận">
            <DataTable
              columns={receiptColumns}
              rows={income.receipts}
              minWidth={560}
              emptyState={<EmptyState compact title="Chưa có đợt thu" description="Ghi nhận đợt đầu tiên khi tiền về tài khoản." />}
            />
          </SectionCard>

          <SectionCard title="Chứng từ hồ sơ">
            {income.attachments.length === 0 ? (
              <EmptyState compact title="Chưa có chứng từ" description="Khoản thu này chưa đính kèm tệp nào." />
            ) : (
              <Stack spacing={1.25}>
                {income.attachments.map((file) => (
                  <AttachmentItem
                    key={file.id}
                    name={file.fileName}
                    meta={`${formatFileSize(file.size)} · ${file.uploadedByName ?? '—'} · ${formatDateTime(file.createdAt)}`}
                    onDownload={() => openFile(file)}
                  />
                ))}
              </Stack>
            )}
          </SectionCard>
        </Stack>

        <Stack spacing={3}>
          {income.canRecordReceipt && (
            <SectionCard title="Ghi nhận đợt thu mới" subtitle="Quyền xác nhận thực thu">
              <CustomForm id="receipt-form" methods={methods} onSubmit={(values) => setPending(values)}>
                <Stack spacing={2}>
                  <CustomMoneyInput
                    name="amount"
                    label="Số tiền nhận (VND)"
                    required
                    placeholder={formatMoney(remaining, { unit: false })}
                    helperText={`Không vượt quá ${formatMoney(remaining)} còn phải thu.`}
                  />
                  <FormGrid>
                    <CustomInput name="date" label="Ngày nhận" required type="date" />
                    <CustomInput name="reference" label="Mã giao dịch / số phiếu" required placeholder="VD: VCB-2210-5532" />
                  </FormGrid>
                  <CustomInput name="note" label="Ghi chú" />
                  <CustomFileUpload
                    name="files"
                    label="Chứng từ giao dịch"
                    required
                    placeholder="+ Đính kèm sao kê / phiếu thu"
                    showButton={false}
                    multiple={false}
                    accept={INCOME_FILE_ACCEPT}
                  />
                  <Button type="submit" variant="contained" sx={{ alignSelf: 'flex-start' }} disabled={acting}>
                    Xác nhận thực thu
                  </Button>
                  <Typography variant="caption" component="p">
                    Kiểm tra trùng mã giao dịch, số tiền và tài khoản trước khi ghi sổ. Tiền chưa xác nhận không được cộng thực nhận.
                  </Typography>
                </Stack>
              </CustomForm>
            </SectionCard>
          )}

          <SectionCard title="Lịch sử xử lý">
            {income.history.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Chưa có lịch sử.</Typography>
            ) : (
              <Stack spacing={2}>
                {income.history.map((h) => (
                  <Box key={h.id}>
                    <Typography variant="body2" sx={{ color: h.type === 'TAO' ? colors.textSecondary : colors.text }}>
                      {formatDateTime(h.createdAt)} · {h.actorName ?? 'Hệ thống'}: {h.label}
                      {h.amount ? ` ${formatMoney(h.amount)}` : ''}
                      {h.version > 1 && ['GUI_LAI', 'DAT', 'BO_SUNG'].includes(h.type) ? ` (v${h.version})` : ''}
                    </Typography>
                    {h.note && (
                      <Typography variant="caption" component="p" sx={{ whiteSpace: 'pre-line', mt: 0.25 }}>
                        {h.note}
                      </Typography>
                    )}
                  </Box>
                ))}
              </Stack>
            )}
          </SectionCard>
        </Stack>
      </Box>

      <ConfirmDialog
        open={Boolean(pending)}
        title="Xác nhận thực thu"
        description="Sau khi xác nhận, số tiền được cộng vào thực nhận và ghi vào lịch sử. Đợt thu đã xác nhận không sửa / xóa được."
        confirmLabel="Xác nhận"
        loading={acting}
        onClose={() => setPending(null)}
        onConfirm={confirmReceipt}
      >
        {pending && (
          <Typography variant="body2">
            <strong>{formatMoney(pending.amount)}</strong> · {pending.reference.trim().toUpperCase()} · {formatDate(pending.date)}
          </Typography>
        )}
      </ConfirmDialog>

      <DecisionDialog
        type={decision}
        subject={`${income.code} · ${formatMoney(income.expectedAmount ?? 0)}`}
        approveLabel="Đạt · Chuyển chờ thu"
        description="Kết quả kiểm tra được lưu vào lịch sử khoản thu."
        loading={acting}
        onClose={() => setDecision(null)}
        onConfirm={confirmDecision}
      />

      <ConfirmDialog
        open={cancelOpen}
        title="Hủy khoản thu"
        description="Khoản thu bị hủy không được theo dõi phải thu nữa, chỉ giữ lại để tra cứu."
        confirmLabel="Hủy khoản thu"
        tone="danger"
        loading={acting}
        onClose={() => setCancelOpen(false)}
        onConfirm={confirmCancel}
      />
    </>
  )
}
