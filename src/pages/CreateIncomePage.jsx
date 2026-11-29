import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { useDispatch, useSelector } from 'react-redux'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { Send } from 'lucide-react'
import {
  AppAlert,
  AttachmentItem,
  ConfirmDialog,
  CustomFileUpload,
  CustomForm,
  CustomInput,
  CustomMoneyInput,
  CustomSelect,
  DescriptionList,
  EmptyState,
  FormFooter,
  FormGrid,
  PageHeader,
  SectionCard,
  StatusBadge,
  TOAST_OPTIONS,
  useToast,
} from '../components'
import {
  fetchIncomeDetail,
  fetchIncomeFormOptions,
  removeIncomeAttachment,
  saveIncomeDraft,
  selectIncomeDetail,
  selectIncomeDetailError,
  selectIncomeFormOptions,
  selectIncomeFormOptionsError,
  selectIncomeFormOptionsLoading,
  selectIncomeSaving,
  submitIncome,
  uploadIncomeAttachments,
} from '../store/slices/incomesSlice'
import { formatDateTime, formatMoney } from '../utils/format'
import { INCOME_FILE_ACCEPT, formatFileSize, incomeFileError, openIncomeAttachment } from '../utils/incomeFiles'
import validationResolver from '../utils/validationResolver'

// Màn 06 · Đề nghị ghi nhận khoản thu (/income/new). /income/:mã/edit tiếp tục sửa bản nháp
// hoặc bổ sung hồ sơ bị kế toán trả về rồi gửi lại.
const INITIAL_FORM = {
  payerName: '',
  categoryId: '',
  title: '',
  contractNumber: '',
  departmentId: '',
  expectedAmount: null,
  expectedDate: '',
  dueDate: '',
  receivingAccount: '',
  note: '',
  files: [],
}

const AFTER_SUBMIT = ['Kế toán kiểm tra hồ sơ.', 'Có thể yêu cầu bổ sung hoặc đưa vào chờ thu.', 'Xác nhận tiền thực nhận theo từng đợt.']

function validate(form) {
  const errors = {}
  if (!form.payerName?.trim()) errors.payerName = 'Nhập đối tượng nộp.'
  if (!form.categoryId) errors.categoryId = 'Chọn nguồn thu.'
  if (!form.title?.trim()) errors.title = 'Nhập nội dung khoản thu.'
  if (!form.departmentId) errors.departmentId = 'Chọn phòng ban.'
  if (!form.expectedAmount) errors.expectedAmount = 'Số tiền phải lớn hơn 0.'
  if (!form.expectedDate) errors.expectedDate = 'Chọn ngày dự kiến nhận.'
  if (!form.dueDate) errors.dueDate = 'Chọn ngày đến hạn.'
  else if (form.expectedDate && form.dueDate < form.expectedDate) errors.dueDate = 'Ngày đến hạn không trước ngày dự kiến.'
  if (!form.receivingAccount) errors.receivingAccount = 'Chọn tài khoản / quỹ nhận.'
  const fileError = (form.files ?? []).map((f) => incomeFileError(f)).find(Boolean)
  if (fileError) errors.files = fileError
  return errors
}

const toBody = (values) => ({
  payerName: values.payerName,
  categoryId: values.categoryId,
  title: values.title,
  contractNumber: values.contractNumber,
  departmentId: values.departmentId,
  expectedAmount: values.expectedAmount || null,
  expectedDate: values.expectedDate,
  dueDate: values.dueDate,
  receivingAccount: values.receivingAccount,
  note: values.note,
})

const toFormValues = (income) => ({
  ...INITIAL_FORM,
  payerName: income.payerName ?? '',
  categoryId: income.categoryId ?? '',
  title: income.title ?? '',
  contractNumber: income.contractNumber ?? '',
  departmentId: income.departmentId ?? '',
  expectedAmount: income.expectedAmount,
  expectedDate: income.expectedDate ?? '',
  dueDate: income.dueDate ?? '',
  receivingAccount: income.receivingAccount ?? '',
  note: income.note ?? '',
})

/** Lỗi API -> một dòng thông báo (lỗi kiểm tra trả về mảng errors) */
const errorMessage = (error, fallback) => (error?.errors?.length ? error.errors.join(' · ') : error?.message || fallback)

function SummaryItem({ label, value }) {
  return (
    <Box>
      <Typography variant="caption" component="p">{label}</Typography>
      <Typography sx={{ fontWeight: 600, mt: 0.5 }}>{value}</Typography>
    </Box>
  )
}

export default function CreateIncomePage() {
  const showToast = useToast()
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const { id: routeId } = useParams()
  const editing = Boolean(routeId)
  const options = useSelector(selectIncomeFormOptions)
  const optionsLoading = useSelector(selectIncomeFormOptionsLoading)
  const optionsError = useSelector(selectIncomeFormOptionsError)
  const saving = useSelector(selectIncomeSaving)
  const loaded = useSelector(selectIncomeDetail)
  const detailError = useSelector(selectIncomeDetailError)
  // Detail trong store có thể là khoản thu khác vừa xem → chỉ dùng khi đúng mã / id trên URL
  const existing = editing && loaded && (loaded.code === routeId.toUpperCase() || loaded.id === routeId) ? loaded : null

  const methods = useForm({ defaultValues: INITIAL_FORM, resolver: validationResolver(validate) })
  const { getValues, setValue } = methods
  const form = useWatch({ control: methods.control })
  const { isDirty, isSubmitted, errors } = methods.formState
  const [confirmOpen, setConfirmOpen] = useState(false)
  // Khoản thu đã lưu trên server ở màn này (có id + mã THU-...)
  const [saved, setSaved] = useState(null)
  const [savedAt, setSavedAt] = useState(null)
  const [removingId, setRemovingId] = useState(null)
  const current = saved ?? existing
  const resubmitting = current?.status === 'CAN_BO_SUNG'
  const initializedFor = useRef(null)

  useEffect(() => {
    dispatch(fetchIncomeFormOptions())
  }, [dispatch])

  useEffect(() => {
    if (routeId) dispatch(fetchIncomeDetail(routeId))
  }, [dispatch, routeId])

  useEffect(() => {
    if (!existing || initializedFor.current === existing.id) return
    initializedFor.current = existing.id
    methods.reset(toFormValues(existing))
  }, [existing, methods])

  // Tạo mới: điền sẵn phòng của người tạo, nguồn thu + tài khoản đầu tiên
  useEffect(() => {
    if (editing) return
    if (!getValues('departmentId') && options.department) setValue('departmentId', options.department.id)
    if (!getValues('categoryId') && options.categories[0]) setValue('categoryId', options.categories[0].id)
    if (!getValues('receivingAccount') && options.accounts[0]) setValue('receivingAccount', options.accounts[0])
  }, [options, editing, getValues, setValue])

  const showError = (error, fallback) => showToast(errorMessage(error, fallback), 'error', TOAST_OPTIONS.fromError(error))

  /** Lưu (tạo / cập nhật) rồi tải lên các tệp mới chọn; trả về khoản thu đã lưu */
  const persist = async () => {
    const values = getValues()
    const result = await dispatch(saveIncomeDraft({ id: current?.id, body: toBody(values) })).unwrap()
    const files = (values.files ?? []).map((f) => f.file).filter(Boolean)
    if (files.length > 0) {
      for (let i = 0; i < files.length; i += 5) {
        await dispatch(uploadIncomeAttachments({ id: result.id, files: files.slice(i, i + 5) })).unwrap()
      }
      setValue('files', [])
    }
    return result
  }

  const saveDraft = async () => {
    const fileError = (getValues('files') ?? []).map((f) => incomeFileError(f)).find(Boolean)
    if (fileError) {
      showToast(fileError, 'error')
      return
    }
    try {
      const result = await persist()
      const time = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      setSaved({ ...result, attachments: [...(result.attachments ?? [])] })
      setSavedAt(time)
      methods.reset({ ...getValues(), files: [] })
      if (!editing) navigate(`/income/${result.code}/edit`, { replace: true })
      showToast(`Đã lưu nháp ${result.code} lúc ${time}`, 'info')
    } catch (error) {
      showError(error, 'Lưu nháp thất bại')
    }
  }

  const showBlocked = () => showToast('Chưa thể gửi: cần xử lý các mục được đánh dấu', 'error')

  const submit = async () => {
    setConfirmOpen(false)
    try {
      const draft = await persist()
      const result = await dispatch(submitIncome({ id: draft.id, body: toBody(getValues()) })).unwrap()
      methods.reset({ ...getValues(), files: [] })
      showToast(`${resubmitting ? `Đã gửi lại ${result.code} v${result.version}` : `Đã gửi ${result.code}`} cho kế toán kiểm tra`, 'success')
      navigate(`/income/${result.code}`)
    } catch (error) {
      showError(error, 'Gửi đề nghị thất bại')
    }
  }

  const removeAttachment = async (attachment) => {
    setRemovingId(attachment.id)
    try {
      const attachments = await dispatch(removeIncomeAttachment({ id: current.id, attachmentId: attachment.id })).unwrap()
      if (saved) setSaved({ ...saved, attachments })
      showToast(`Đã xóa ${attachment.fileName}`, 'info')
    } catch (error) {
      showError(error, 'Xóa chứng từ thất bại')
    } finally {
      setRemovingId(null)
    }
  }

  const download = (attachment) =>
    openIncomeAttachment(current.id, attachment.id).catch((error) => showError(error, 'Không mở được chứng từ'))

  if (editing && !existing) {
    return detailError ? (
      <EmptyState
        variant="no-results"
        title={`Không mở được khoản thu ${routeId}`}
        description={detailError.message}
        action={<Button variant="outlined" onClick={() => navigate('/income')}>Về danh sách khoản thu</Button>}
      />
    ) : (
      <EmptyState variant="loading" />
    )
  }
  if (editing && !existing.canEdit) {
    return (
      <EmptyState
        variant="no-results"
        title={`${existing.code} không sửa được`}
        description={`Chỉ người tạo sửa được khoản thu ở trạng thái Nháp hoặc Cần bổ sung (hiện tại: ${existing.statusLabel}).`}
        action={<Button variant="outlined" onClick={() => navigate(`/income/${existing.code}`)}>Xem khoản thu</Button>}
      />
    )
  }

  // Ưu tiên danh sách chứng từ mới nhất trong store (sau khi tải lên / xóa)
  const attachments = (loaded?.id === current?.id ? loaded?.attachments : current?.attachments) ?? []
  const changeRequest = resubmitting ? current.changeRequest : null
  const categoryOptions = options.categories.map((c) => ({ value: c.id, label: c.name }))
  const departmentOptions = options.departments.map((d) => ({ value: d.id, label: d.name }))
  const accountOptions = options.accounts.map((a) => ({ value: a, label: a }))
  const busy = saving || optionsLoading

  return (
    <>
      <PageHeader
        eyebrow="06 / NHÂN VIÊN"
        title={resubmitting ? `${current.code} · Bổ sung và gửi lại` : current ? `Đề nghị ghi nhận thu ${current.code}` : 'Đề nghị ghi nhận khoản thu'}
        description={
          current
            ? `${resubmitting ? `Đang soạn phiên bản v${current.version + 1}` : 'Bản nháp của bạn'}${savedAt ? ` · Lưu lúc ${savedAt}` : ` · Cập nhật ${formatDateTime(current.updatedAt)}`}`
            : 'Mã khoản thu được cấp khi lưu lần đầu.'
        }
        actions={<Button variant="outlined" onClick={() => navigate('/income')}>Quay lại danh sách</Button>}
        tags={current && <StatusBadge status={current.status} label={current.statusLabel} />}
      />

      {changeRequest && (
        <SectionCard title="Kế toán yêu cầu bổ sung" sx={{ mb: 3 }}>
          <DescriptionList
            columns={3}
            items={[
              { label: 'Người yêu cầu', value: changeRequest.actorName ?? '—' },
              { label: 'Thời gian', value: formatDateTime(changeRequest.createdAt) },
              { label: 'Lý do', value: changeRequest.note },
            ]}
          />
        </SectionCard>
      )}

      {optionsError && (
        <AppAlert tone="danger" title="Không tải được dữ liệu" sx={{ mb: 3 }}>
          {optionsError.message}{' '}
          <Button size="small" onClick={() => dispatch(fetchIncomeFormOptions())}>Thử lại</Button>
        </AppAlert>
      )}

      <AppAlert tone="info" title="Đây là đề nghị ghi nhận thu, chưa phải tiền đã nhận" sx={{ mb: 3 }}>
        Kế toán sẽ kiểm tra thông tin và đối chiếu giao dịch thực tế. Không cần trưởng phòng hoặc lãnh đạo phê duyệt theo luồng chi.
      </AppAlert>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 350px' }, gap: 3, alignItems: 'start' }}>
        <CustomForm methods={methods} onSubmit={() => setConfirmOpen(true)} onInvalid={showBlocked}>
          <Stack spacing={3}>
            <SectionCard title="Thông tin khoản thu" subtitle="Các trường có dấu * là bắt buộc">
              <FormGrid>
                <CustomInput name="payerName" label="Đối tượng nộp" required placeholder="Khách hàng / nhân viên hoàn ứng" />
                <CustomSelect name="categoryId" label="Nguồn thu" required options={categoryOptions} placeholder="Chọn nguồn thu" />
                <Box sx={{ gridColumn: '1 / -1' }}>
                  <CustomInput name="title" label="Nội dung khoản thu" required />
                </Box>
                <CustomInput name="contractNumber" label="Số hợp đồng / chứng từ gốc" placeholder="Không bắt buộc" />
                <CustomSelect name="departmentId" label="Phòng ban" required options={departmentOptions} placeholder="Chọn phòng ban" />
                <CustomMoneyInput
                  name="expectedAmount"
                  label="Số tiền dự kiến (VND)"
                  required
                  helperText="Số tiền phải lớn hơn 0; không bao gồm ký tự chữ."
                />
                <CustomInput name="expectedDate" label="Ngày dự kiến nhận" required type="date" />
                <CustomInput name="dueDate" label="Ngày đến hạn" required type="date" helperText="Ngày đến hạn không trước ngày dự kiến." />
                <CustomSelect name="receivingAccount" label="Tài khoản / quỹ nhận" required options={accountOptions} placeholder="Chọn tài khoản" />
                <Box sx={{ gridColumn: '1 / -1' }}>
                  <CustomInput name="note" label="Ghi chú" multiline minRows={3} />
                </Box>
              </FormGrid>
            </SectionCard>

            <SectionCard title="Chứng từ" subtitle="PDF, JPG, PNG · Tối đa 10 MB / tệp · Tải lên khi lưu nháp hoặc gửi">
              <Stack spacing={1.5}>
                <CustomFileUpload
                  name="files"
                  placeholder="+ Tải hợp đồng, bảng quyết toán và chứng từ liên quan"
                  buttonLabel="Tải thêm chứng từ"
                  accept={INCOME_FILE_ACCEPT}
                />
                {attachments.map((file) => (
                  <AttachmentItem
                    key={file.id}
                    name={file.fileName}
                    meta={`${formatFileSize(file.size)} · ${file.uploadedByName ?? '—'} · ${formatDateTime(file.createdAt)}`}
                    onDownload={() => download(file)}
                    onRemove={() => removeAttachment(file)}
                    removeDisabled={removingId === file.id || busy}
                  />
                ))}
              </Stack>
            </SectionCard>
          </Stack>

          <FormFooter note={isDirty ? 'Có thay đổi chưa lưu · Dữ liệu chỉ được gửi khi hợp lệ.' : 'Dữ liệu chỉ được gửi khi hợp lệ.'}>
            <Button variant="outlined" onClick={saveDraft} disabled={busy}>Lưu nháp</Button>
            <Button variant="contained" type="submit" startIcon={<Send size={16} />} disabled={busy || (isSubmitted && Object.keys(errors).length > 0)}>
              {resubmitting ? 'Gửi lại' : 'Gửi ghi nhận'}
            </Button>
          </FormFooter>
        </CustomForm>

        <Stack spacing={3}>
          <SectionCard title="Tóm tắt">
            <Stack spacing={2}>
              <StatusBadge status={current?.status ?? 'NHAP'} label={current?.statusLabel} sx={{ alignSelf: 'flex-start' }} />
              <SummaryItem label="Mã tự sinh" value={current?.code ?? 'Cấp khi lưu lần đầu'} />
              <SummaryItem label="Người tạo" value={options.requesterName || '—'} />
              <SummaryItem label="Dự kiến thu" value={formatMoney(form.expectedAmount ?? 0)} />
              <SummaryItem label="Nơi nhận" value={form.receivingAccount ? form.receivingAccount.split(' · ')[0] : '—'} />
            </Stack>
          </SectionCard>

          <SectionCard title="Sau khi gửi">
            <Stack spacing={1.75}>
              {AFTER_SUBMIT.map((step, i) => (
                <Typography key={step} variant="body2">{i + 1}. {step}</Typography>
              ))}
            </Stack>
            <AppAlert tone="info" title="Bảo toàn dữ liệu" sx={{ mt: 2.5 }}>
              Gửi trùng được ngăn bằng mã hồ sơ. Kế toán không được tự kiểm tra khoản thu do chính mình tạo.
            </AppAlert>
          </SectionCard>
        </Stack>
      </Box>

      <ConfirmDialog
        open={confirmOpen}
        title={resubmitting ? 'Gửi lại đề nghị ghi nhận thu' : 'Gửi đề nghị ghi nhận thu'}
        description="Kế toán sẽ kiểm tra và đối chiếu giao dịch trước khi ghi nhận thực thu."
        confirmLabel={resubmitting ? 'Gửi lại' : 'Gửi ghi nhận'}
        loading={saving}
        onClose={() => setConfirmOpen(false)}
        onConfirm={submit}
      >
        <Typography variant="body2">
          <strong>{form.title}</strong>
          <br />
          {formatMoney(form.expectedAmount ?? 0)} · {form.receivingAccount}
        </Typography>
      </ConfirmDialog>
    </>
  )
}
