import { useCallback, useEffect, useMemo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { fetchDashboard, selectDashboard, selectDashboardMonth, setDashboardMonth } from '../store/slices/dashboardSlice'
import {
  selectApprovalCount,
  selectBudgetApprovalCount,
  selectIncomeCheckCount,
  selectPendingPaymentCount,
} from '../store/slices/notificationsSlice'
import useOnChange from './useOnChange'

/** 12 tháng gần nhất (mới trước) cho PeriodPicker */
function monthOptions() {
  const now = new Date()
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const month = String(d.getMonth() + 1).padStart(2, '0')
    return { value: `${d.getFullYear()}-${month}`, label: `Tháng ${month}/${d.getFullYear()}` }
  })
}

/**
 * Dữ liệu một màn Tổng quan (kind: employee | department | accountant | executive).
 * Tự tải lại khi số trên menu đổi (hồ sơ vừa được gửi / duyệt / chi, khoản thu mới, phiếu phân bổ...).
 */
export default function useDashboard(kind) {
  const dispatch = useDispatch()
  const state = useSelector(selectDashboard)
  const month = useSelector(selectDashboardMonth)
  const counts = [
    useSelector(selectApprovalCount),
    useSelector(selectPendingPaymentCount),
    useSelector(selectIncomeCheckCount),
    useSelector(selectBudgetApprovalCount),
  ].join(':')

  const reload = useCallback(() => dispatch(fetchDashboard({ kind, month })), [dispatch, kind, month])
  useEffect(() => {
    reload()
  }, [reload])
  useOnChange(counts, reload)

  const options = useMemo(() => monthOptions(), [])
  const data = state.kind === kind ? state.data : null
  return {
    data,
    error: state.kind === kind ? state.error : null,
    loading: state.loading,
    reload,
    month: data?.month ?? month ?? options[0].value,
    monthOptions: options,
    setMonth: (value) => dispatch(setDashboardMonth(value)),
  }
}
