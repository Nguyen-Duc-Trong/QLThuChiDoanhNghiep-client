// Phạm vi dữ liệu của vai trò — khớp cột Roles.scope ở server (server/src/roles/roles.constants.ts)
export const ROLE_SCOPES = ['Cá nhân', 'Phòng ban', 'Toàn công ty', 'Cấu hình hệ thống']

// Luồng chi 5 bước hiển thị ở màn Vai trò & phân quyền (21) — khớp ApprovalWorkflowService ở server
export const SPEND_FLOW = [
  { title: 'Nhân viên gửi yêu cầu', description: 'Tạo hồ sơ và gửi cho trưởng phòng' },
  { title: 'Trưởng phòng duyệt phòng', description: 'Phê duyệt theo kế hoạch và ngân sách' },
  { title: 'Kế toán thẩm định', description: 'Kiểm tra chứng từ, tài khoản và ngân sách' },
  { title: 'Lãnh đạo duyệt cuối', description: 'Quyết định cuối cùng trước khi chi' },
  { title: 'Kế toán thực chi', description: 'Thực hiện thanh toán sau đủ ba phê duyệt' },
]
