import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import AttachmentItem from '../data/AttachmentItem'
import SectionCard from '../common/SectionCard'
import useToast from '../feedback/useToast'
import { TOAST_OPTIONS } from '../feedback/toastContext'
import { EXPENSE_ATTACHMENT_KIND_LABEL, formatFileSize, openExpenseAttachment } from '../../utils/expenseFiles'
import { formatDateTime } from '../../utils/format'

/**
 * Chứng từ đính kèm của một yêu cầu chi (chỉ xem): dùng ở chi tiết hồ sơ, các màn duyệt và thực chi.
 * expense: chi tiết từ GET /expenses/:idOrCode (có attachments).
 */
export default function ExpenseAttachmentsCard({ expense, sx }) {
  const showToast = useToast()
  const attachments = expense?.attachments ?? []

  const open = (file) =>
    openExpenseAttachment(expense.id, file.id).catch((error) =>
      showToast(error?.message || 'Không mở được chứng từ', 'error', TOAST_OPTIONS.fromError(error)),
    )

  return (
    <SectionCard title="Chứng từ đính kèm" subtitle={`${attachments.length} tệp`} sx={sx}>
      {attachments.length === 0 ? (
        <Typography variant="body2" color="text.secondary">Hồ sơ chưa có chứng từ đính kèm.</Typography>
      ) : (
        <Stack spacing={1}>
          {attachments.map((file) => (
            <AttachmentItem
              key={file.id}
              name={file.fileName}
              meta={`${EXPENSE_ATTACHMENT_KIND_LABEL[file.kind] ?? file.kind} · ${formatFileSize(file.size)} · ${file.uploadedByName ?? '—'} · ${formatDateTime(file.createdAt)}`}
              onDownload={() => open(file)}
            />
          ))}
        </Stack>
      )}
    </SectionCard>
  )
}
