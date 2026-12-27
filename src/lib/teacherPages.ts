/** Các mục trong menu trái của giáo viên, theo đúng thứ tự hiển thị. */
export const teacherPages = [
  { path: '/gv/tong-quan', label: 'Tổng quan', icon: 'overview' },
  { path: '/gv/soan-giao-bai', label: 'Soạn & giao bài', icon: 'compose' },
  { path: '/gv/bo-de-thi', label: 'Bộ đề thi', icon: 'exams' },
  { path: '/gv/lop-hoc-sinh', label: 'Lớp & học sinh', icon: 'classes' },
  { path: '/gv/ket-qua-bai-lam', label: 'Kết quả bài làm', icon: 'results' },
  { path: '/gv/cham-soc-tuan', label: 'Chăm sóc tuần', icon: 'care' },
  { path: '/gv/bang-diem', label: 'Bảng điểm', icon: 'scores' },
  { path: '/gv/bao-cao-thang', label: 'Báo cáo tháng', icon: 'reports' },
  { path: '/gv/cai-dat', label: 'Cài đặt', icon: 'settings' },
] as const

export const TEACHER_HOME = teacherPages[0].path
export const CLASSES_PATH = '/gv/lop-hoc-sinh'
export const COMPOSE_PATH = '/gv/soan-giao-bai'
export const EXAMS_PATH = '/gv/bo-de-thi'
export const RESULTS_PATH = '/gv/ket-qua-bai-lam'
export const SETTINGS_PATH = '/gv/cai-dat'
export const REPORTS_PATH = '/gv/bao-cao-thang'
