/** Mọi kiểu dữ liệu của app nằm trong file này. */

export type Role = 'teacher' | 'student'

/** Nhánh `users/{uid}`. Học sinh luôn có `classId`. */
export interface UserProfile {
  role: Role
  name: string
  classId?: string
}

/** Nhánh `classes/{id}` */
export interface SchoolClass {
  name: string
  /** Mã chương trình trong src/lib/curriculum.ts */
  curriculumId?: string
  createdAt: number
}

/** 1 = Thứ Hai … 6 = Thứ Bảy, 7 = Chủ nhật */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7

/** Một buổi học trong tuần. Nhánh `class_schedules/{classId}` là danh sách các buổi. */
export interface ScheduleSlot {
  day: Weekday
  /** Dạng "18:00" */
  start: string
  end: string
  room?: string
}

export interface GlobalSuccessGrade {
  id: string
  program: 'global-success'
  label: string
  units: string[]
}

export interface CambridgeLevel {
  id: string
  program: 'cambridge'
  label: string
  topics: string[]
  /** Từng bài thi và các Part theo thứ tự */
  papers: { name: string; parts: string[] }[]
}

export type Curriculum = GlobalSuccessGrade | CambridgeLevel

/** Nhánh `students/{id}`, id chính là uid của Firebase Auth */
export interface Student {
  name: string
  englishName?: string
  classId: string
  username: string
  /** Số điện thoại của chính học sinh */
  phone?: string
  createdAt: number
}

/** Nhánh `deleted_students/{id}`: học sinh đã xoá mềm */
export interface DeletedStudent extends Student {
  deletedAt: number
}

export type Skill =
  | 'listening'
  | 'phonetics'
  | 'vocab'
  | 'grammar'
  | 'fill'
  | 'reading'
  | 'writing'
  | 'ordering'
  | 'speaking'

export type Level = 'basic' | 'medium' | 'advanced'

export type VoiceName = 'Kore' | 'Puck'

/** `device` = giáo viên chọn dùng giọng máy cho câu này */
export type VoiceChoice = VoiceName | 'device'

export interface Question {
  id: string
  prompt: string
  /** Câu trắc nghiệm */
  options?: string[]
  /** Câu sắp xếp từ: các từ đã xáo */
  words?: string[]
  /** Bản gửi cho học sinh để trống */
  answer: string
  /** Điền từ và viết câu: các đáp án khác cũng đúng */
  acceptable?: string[]
  explanation?: string
  /** Câu trích từ bài đọc hoặc lời băng chứng minh đáp án */
  evidence?: string
  /** Lời băng của câu nghe, không in ra đề */
  audioText?: string
  voice?: VoiceChoice
}

export interface Section {
  id: string
  skill: Skill
  title: string
  instruction: string
  /** Tên phần trong đề thi, ví dụ "PART A. LISTENING" */
  part?: string
  passage?: string
  questions: Question[]
  sections?: Section[]
}

export interface LessonPlan {
  title: string
  sections: Section[]
  /** Đã qua bước soát đề */
  audited: boolean
}

/** Một dòng chữ đọc từ file Word */
export interface WordLine {
  text: string
  /** Từng ký tự của `text` có gạch chân không */
  under: boolean[]
  /** Dòng có hình hoặc công thức */
  image: boolean
}

/** Bài tách từ file Word, chưa giao */
export interface WordImport {
  plan: LessonPlan
  /** Điều cần xem lại ở từng câu, khoá là id câu */
  notes: Record<string, string>
  warnings: string[]
  /** Các dòng không đưa vào bài */
  ignored: string[]
}

/** Yêu cầu soạn một nhóm câu cùng dạng */
export interface QuestionSpec {
  skill: Skill
  count: number
  level: Level
  /** Chương trình, Unit hoặc chủ đề */
  context: string
  /** Soạn bù câu đọc hiểu thì dùng lại bài đọc này */
  passage?: string
  /** Các câu đã có, không soạn trùng */
  avoid?: string[]
}

/** Nhánh `assignments/{id}`: phần học sinh đọc được, không có đáp án. Đáp án ở `assignment_keys/{id}`. */
export interface Assignment {
  title: string
  classId: string
  /** Bằng `classId` khi giao cả lớp; không có khi chỉ giao vài em */
  audience?: string
  targetStudentIds?: Record<string, true>
  createdAt: number
  dueAt?: number
  /** Chế độ kiểm tra: rời trang lần thứ hai thì tự nộp */
  testMode?: boolean
  sections: Section[]
}

export type ExamPeriod = 'mid1' | 'end1' | 'mid2' | 'end2'

/** Một dòng trong khung đề */
export interface FramePart {
  part: string
  skill: Skill
  count: number
  instruction: string
}

/** Nhánh `exams/{examId}` */
export interface Exam extends LessonPlan {
  level: Level
  updatedAt: number
}

/** `leftPage` = rời trang lần hai; `closed` = đóng rồi mở lại muộn hoặc tải lại quá số lần */
export type SubmitReason = 'student' | 'leftPage' | 'closed' | 'deadline'

/** Kết quả một câu, chỉ có sau khi nộp */
export interface ResultItem {
  id: string
  correct: boolean
  given: string
  expected: string
  explanation?: string
  /** Lời nhận xét của AI cho câu viết */
  comment?: string
  /** Câu viết chưa chấm được vì AI lỗi */
  pending?: boolean
}

/** Nhánh `submissions/{assignmentId}_{studentId}`, do máy chủ ghi */
export interface Submission {
  assignmentId: string
  studentId: string
  submittedAt: number
  reason: SubmitReason
  leftPage?: boolean
  hiddenCount?: number
  correct: number
  total: number
  /** Thang 10 */
  score: number
  /** Số câu viết chờ chấm */
  pending: number
  items: ResultItem[]
}

/** Nhánh `attempts/{assignmentId}/{studentId}`: lượt làm đang dở */
export interface Attempt {
  startedAt?: number
  hiddenAt?: number
  hiddenCount?: number
  reloads?: number
  leftAt?: number
  /** Câu trả lời đang làm, khoá là id câu */
  answers?: Record<string, string>
  /** Có khi giáo viên cho làm lại: bài cũ được cất ở đây, không tính điểm */
  removedZero?: { at: number; submission?: Submission; attempt?: Attempt }
}

export type SubmitRequest =
  | { action: 'submit'; assignmentId: string; answers: Record<string, string>; reason: SubmitReason }
  /** Giáo viên chấm lại câu viết đang chờ */
  | { action: 'regrade'; assignmentId: string; studentId: string }

export type SubmitResponse = { ok: true; submission: Submission } | { ok: false; error: string }

/** Kỹ năng trên phiếu báo cáo tháng. Chưa có Nói vì app chưa chấm nói. */
export type ReportSkill = 'listening' | 'reading' | 'writing'

/** Số liệu của một phiếu, tính từ bài nộp trong tháng. Không có tên học sinh để gửi được cho AI. */
export interface ReportFacts {
  /** Dạng "2026-12" */
  month: string
  /** Thang 10; `null` khi trong tháng không có câu nào của kỹ năng đó */
  skills: Record<ReportSkill, number | null>
  /** Số bài đã nộp trong tháng */
  submitted: number
  /** Số bài hết hạn trong tháng mà em chưa nộp */
  missed: number
}

/** Nhánh `monthly_reports/{classId}/{month}/{studentId}`: nhận xét trên phiếu, chỉ giáo viên đọc và ghi */
export interface ReportComment {
  comment: string
  updatedAt: number
}

export type AuthState =
  /** `retry` = đang thử lại lần thứ mấy vì mạng yếu (0 là lần đầu) */
  | { status: 'loading'; retry: number }
  | { status: 'signed-out'; reason?: 'network' }
  /** Đăng nhập được nhưng không có hồ sơ (chưa được cấp quyền hoặc đã bị xoá) */
  | { status: 'no-profile' }
  | { status: 'error' }
  | { status: 'signed-in'; uid: string; profile: UserProfile }

/** Các việc `/api/ai` được phép làm. Thêm tính năng AI mới thì thêm vào đây. */
export type AiRequest =
  | { task: 'compose'; prompt: string }
  | { task: 'check-key'; keyTail: string }
  | { task: 'models' }
  | { task: 'questions'; spec: QuestionSpec }
  | { task: 'audit'; level: Level; context: string; section: Section }
  | { task: 'tts'; text: string; voice: VoiceName }
  /** Nhận xét 3 câu cho phiếu báo cáo tháng */
  | { task: 'report-comment'; facts: ReportFacts }

/** Model mà một khoá nhìn thấy. Chỉ trả 4 ký tự cuối của khoá. */
export type KeyModels = { keyTail: string } & ({ models: string[] } | { error: string })

export type AiResponse =
  | { ok: true; text: string; report?: KeyModels[]; audio?: { data: string; mime: string } }
  /** `daily` = hết lượt trong ngày */
  | { ok: false; error: string; daily?: boolean }

/** Một khoá dự phòng trong `config/ai/keys/{id}` */
export interface BackupKey {
  key: string
  /** Khoá thuộc Google Cloud project khác nên có hạn mức riêng */
  otherProject: boolean
  addedAt: number
}

/** Nhánh `config/ai`, chỉ giáo viên đọc được */
export interface AiConfig {
  key?: string
  keys?: Record<string, BackupKey>
  /** Các cặp (project|model) đã hết lượt trong ngày `day` (giờ Thái Bình Dương) */
  exhausted?: { day: string; marks?: Record<string, boolean> }
}

/** Các việc quản trị tài khoản mà `/api/admin` được phép làm. */
export type AdminRequest = { action: 'reset-password'; uid: string }

export type AdminResponse = { ok: true } | { ok: false; error: string }

/** Toàn bộ lớp và học sinh, khoá là id */
export interface Roster {
  classes: Record<string, SchoolClass>
  schedules: Record<string, ScheduleSlot[]>
  students: Record<string, Student>
  deleted: Record<string, DeletedStudent>
}

/** Một ô đọc từ Excel hoặc từ danh sách dán */
export interface ImportCell {
  text: string
  /** Có khi Excel đã biến ô thành ngày: chữ gốc và cách đọc đảo ngày/tháng */
  date?: { shown: string; swapped: string }
}

/** Một học sinh đọc được từ file, chưa tạo tài khoản */
export interface ImportRow {
  /** Số dòng trong file, để giáo viên dò lại */
  line: number
  name: ImportCell
  englishName: string
  className: ImportCell
  phone: string
}

export interface ImportTable {
  rows: ImportRow[]
  /** Tên các cột phụ huynh đã bỏ qua */
  parentColumns: string[]
  /** Tên các cột khác không dùng đến */
  ignoredColumns: string[]
}

/** Dữ liệu để tạo một tài khoản học sinh */
export interface NewStudent {
  name: string
  englishName: string
  classId: string
  phone: string
}

export type CreateStudentResult =
  | { ok: true; username: string }
  /** `stop` = lỗi mạng hoặc bị giới hạn, tạo tiếp em sau cũng sẽ hỏng */
  | { ok: false; error: string; stop: boolean }

/** Tình trạng một bài giao đối với một học sinh */
export type WorkState = 'new' | 'doing' | 'redo' | 'overdue' | 'done'

/** Một bài trong danh sách của học sinh */
export interface StudentWorkItem {
  id: string
  assignment: Assignment
  state: WorkState
  submission?: Submission
}
