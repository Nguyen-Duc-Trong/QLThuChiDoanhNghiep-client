import { PERMS } from '../constants/permissions'
import { formatMoney, toMillions } from './format'

/** Quyền xem ngân sách toàn công ty (khớp BUDGET_COMPANY_PERMISSIONS ở server) */
export const BUDGET_COMPANY_PERMS = [PERMS.BUDGET_ALLOCATE, PERMS.APPROVAL_ACCOUNTING, PERMS.APPROVAL_FINAL, PERMS.PAYMENT_EXECUTE]

/** Kỳ ngân sách → lựa chọn cho FilterSelect */
export const periodOptions = (periods = []) =>
  periods.map((p) => ({ value: p.id, label: p.status === 'MO' ? p.name : `${p.name} · ${p.statusLabel}` }))

/** Tình trạng sử dụng (cùng cách tính với server): hết / gần vượt (≥ ngưỡng %) / còn khả dụng */
export function usageStatus(planned, used, threshold) {
  if (!planned) return used > 0 ? 'HET_HAN_MUC' : 'CON_KHA_DUNG'
  if (used >= planned) return 'HET_HAN_MUC'
  if ((used / planned) * 100 >= threshold) return 'GAN_VUOT'
  return 'CON_KHA_DUNG'
}

/** Cảnh báo cho BudgetCard theo tình trạng tổng */
export function budgetAlert(totals, threshold) {
  if (totals.status === 'HET_HAN_MUC') {
    return { tone: 'danger', title: 'Hết hạn mức', message: `Đã dùng ${totals.usagePercent}% kế hoạch. Yêu cầu chi mới sẽ bị chặn khi vượt khả dụng.` }
  }
  if (totals.status === 'GAN_VUOT') {
    return {
      tone: 'warning',
      title: `Đã vượt ngưỡng cảnh báo ${threshold}%`,
      message: `Đã dùng ${totals.usagePercent}% kế hoạch, còn ${formatMoney(totals.available)}. Cân nhắc điều chỉnh phân bổ.`,
    }
  }
  return {
    tone: 'success',
    title: 'Trong hạn mức',
    message: `Đã dùng ${totals.usagePercent}% kế hoạch (ngưỡng cảnh báo ${threshold}%). Khả dụng không tính trùng phần cam kết đã chi.`,
  }
}

/** Số VND → triệu (số) cho biểu đồ */
export const millions = (values = []) => values.map((v) => Math.round(v / 100_000) / 10)
export const millionsLabel = (v) => `${v.toLocaleString('vi-VN')} triệu`
export { toMillions }

const BOM = String.fromCharCode(0xfeff)
const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`

/** Tải file CSV (UTF-8 có BOM để Excel đọc đúng tiếng Việt) */
export function downloadCsv(fileName, header, rows) {
  const content = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([`${BOM}${content}`], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

export const LINE_CSV_HEADER = ['Phòng ban', 'Khoản mục', 'Kế hoạch', 'Đã chi', 'Cam kết', 'Còn khả dụng', '% sử dụng', 'Tình trạng']
export const lineCsvRow = (l, statusLabel) => [
  l.departmentName,
  l.name || l.categoryName,
  l.plannedAmount,
  l.spentAmount,
  l.committedAmount,
  l.availableAmount,
  `${l.usagePercent}%`,
  statusLabel,
]
