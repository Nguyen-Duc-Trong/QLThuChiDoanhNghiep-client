import Button from '@mui/material/Button'
import { EmptyState } from '../../components'

/** Đang tải / lỗi tải của một màn Tổng quan */
export default function DashboardState({ error, onRetry }) {
  if (!error) return <EmptyState variant="loading" />
  return (
    <EmptyState
      variant={error.response?.status === 403 ? 'no-permission' : 'network-error'}
      title="Không tải được tổng quan"
      description={error.message}
      action={<Button variant="outlined" onClick={onRetry}>Thử lại</Button>}
    />
  )
}
