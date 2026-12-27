/** Chấm bằng code. Chạy trên máy chủ, vì học sinh không đọc được đáp án. */
import { isChoice, plain } from './lesson'
import type { Question, ResultItem, Skill } from './types'

/** So đáp án, không phân biệt hoa thường và dấu câu. Trắc nghiệm phải chọn đúng lựa chọn. */
export function matchesAnswer(question: Question, skill: Skill, given: string): boolean {
  if (!given.trim()) return false
  if (isChoice(skill)) return given === question.answer
  const key = plain(given)
  return [question.answer, ...(question.acceptable ?? [])].some((answer) => plain(answer) === key)
}

/** Tổng kết, điểm thang 10 làm tròn 1 số lẻ. Câu chờ chấm tạm tính là chưa đúng. */
export function summarize(items: ResultItem[]) {
  const correct = items.filter((item) => item.correct).length
  const pending = items.filter((item) => item.pending).length
  const total = items.length
  return { correct, total, pending, score: total ? Math.round((correct / total) * 100) / 10 : 0 }
}

/** Mỗi em chỉ có một bài nộp cho một bài giao */
export const submissionId = (assignmentId: string, studentId: string) => `${assignmentId}_${studentId}`

/** Nộp trễ tối đa chừng này vẫn nhận, để bù cho mạng chậm đúng lúc hết giờ */
export const DUE_GRACE_MS = 5 * 60_000

/** Rời trang lần thứ mấy thì tự nộp. iPhone cũng ẩn trang khi khoá màn hình hoặc có cuộc gọi, nên lần đầu chỉ cảnh báo. */
export const MAX_LEAVES = 2
