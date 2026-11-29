import { useParams } from 'react-router'
import { useSelector } from 'react-redux'
import { selectPermissions } from '../../store/slices/sessionSlice'
import { hasAnyPermission } from '../../constants/permissions'
import { BUDGET_COMPANY_PERMS } from '../../utils/budget'
import BudgetOverviewPage from './BudgetOverviewPage'
import DepartmentBudgetPage from './DepartmentBudgetPage'

/**
 * /budgets: người xem toàn công ty (kế toán, lãnh đạo, người thực chi) thấy tổng quan (màn 17);
 * còn lại (trưởng phòng, nhân viên) thấy ngân sách phòng mình (màn 19).
 * /budgets/:departmentId: chi tiết một phòng ban (màn 19) — server kiểm tra phạm vi xem.
 */
export default function BudgetsPage() {
  const { departmentId } = useParams()
  const permissions = useSelector(selectPermissions)
  const companyWide = hasAnyPermission(permissions, BUDGET_COMPANY_PERMS)

  if (!departmentId && companyWide) return <BudgetOverviewPage />
  return <DepartmentBudgetPage departmentId={departmentId ?? 'mine'} />
}
