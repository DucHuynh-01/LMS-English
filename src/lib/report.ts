/** Báo cáo tháng: tính điểm kỹ năng từ bài nộp, nhận xét của giáo viên. */
import type { Auth } from 'firebase/auth'
import {
  endAt,
  equalTo,
  get,
  onValue,
  orderByChild,
  query,
  ref,
  set,
  startAt,
  type Database,
} from 'firebase/database'
import { useEffect, useState } from 'react'
import { callAi } from './ai'
import { flatSections } from './lesson'
import { withTimeout } from './retry'
import type {
  Assignment,
  Attempt,
  ReportComment,
  ReportFacts,
  ReportSkill,
  Skill,
  Student,
  Submission,
} from './types'

export const reportSkills: { skill: ReportSkill; label: string }[] = [
  { skill: 'listening', label: 'Nghe' },
  { skill: 'reading', label: 'Đọc' },
  { skill: 'writing', label: 'Viết' },
]

/** Dạng bài tính vào kỹ năng nào. Nói chưa chấm nên không tính. */
export function reportSkillOf(skill: Skill): ReportSkill | null {
  switch (skill) {
    case 'listening':
      return 'listening'
    case 'reading':
    case 'vocab':
    case 'grammar':
    case 'phonetics':
      return 'reading'
    case 'writing':
    case 'fill':
    case 'ordering':
      return 'writing'
    case 'speaking':
      return null
  }
}

/** Tháng đang chọn, dạng "2026-12", theo giờ máy */
export function currentMonth(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function isMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

/** Từ đầu ngày 1 đến hết ngày cuối tháng, giờ máy */
export function monthRange(month: string): { start: number; end: number } {
  const [year = 0, index = 1] = month.split('-').map(Number)
  return { start: new Date(year, index - 1, 1).getTime(), end: new Date(year, index, 1).getTime() }
}

/** "2026-12" → "12/2026" */
export function monthLabel(month: string): string {
  const [year, index] = month.split('-')
  return `${index}/${year}`
}

/** 7.5 → "7,5" */
export function formatScore(score: number): string {
  return score.toLocaleString('vi-VN', { maximumFractionDigits: 1 })
}

/** Bài phải nộp của em này (giao cả lớp hoặc giao riêng) */
export function isAssignedTo(assignment: Assignment, uid: string, student: Student): boolean {
  if (assignment.classId !== student.classId) return false
  return !assignment.targetStudentIds || Boolean(assignment.targetStudentIds[uid])
}

/** Điểm kỹ năng = số câu đúng / số câu của kỹ năng đó, thang 10. Câu viết đang chờ chấm thì chưa tính. */
export function computeFacts(
  month: string,
  submissions: Submission[],
  assignments: Record<string, Assignment>,
  missed: number,
): ReportFacts {
  const tally: Record<ReportSkill, { correct: number; total: number }> = {
    listening: { correct: 0, total: 0 },
    reading: { correct: 0, total: 0 },
    writing: { correct: 0, total: 0 },
  }
  for (const submission of submissions) {
    const assignment = assignments[submission.assignmentId]
    if (!assignment) continue
    const skillOf = new Map<string, Skill>()
    for (const section of flatSections(assignment.sections)) {
      for (const question of section.questions) skillOf.set(question.id, section.skill)
    }
    for (const item of submission.items ?? []) {
      const skill = skillOf.get(item.id)
      const group = skill ? reportSkillOf(skill) : null
      if (!group || item.pending) continue
      tally[group].total++
      if (item.correct) tally[group].correct++
    }
  }
  const score = ({ correct, total }: { correct: number; total: number }) =>
    total ? Math.round((correct / total) * 100) / 10 : null
  return {
    month,
    skills: { listening: score(tally.listening), reading: score(tally.reading), writing: score(tally.writing) },
    submitted: submissions.length,
    missed,
  }
}

export interface MonthData {
  /** Bài nộp trong tháng, khoá là mã học sinh */
  submissions: Record<string, Submission[]>
  /** Số bài hết hạn trong tháng mà em chưa nộp, khoá là mã học sinh */
  missed: Record<string, number>
  comments: Record<string, ReportComment>
}

/**
 * Số liệu một lớp trong một tháng. Chỉ tải bài nộp của tháng đó và các bài hết hạn trong tháng,
 * để đỡ tốn dung lượng tải xuống của Firebase.
 */
export function useMonthData(
  db: Database,
  classId: string,
  month: string,
  assignments: Record<string, Assignment> | null,
  students: [string, Student][],
): { data: MonthData | null; failed: boolean } {
  const key = `${classId}|${month}`
  const [submitted, setSubmitted] = useState<{ key: string; list: Submission[] }>()
  const [comments, setComments] = useState<{ key: string; value: Record<string, ReportComment> }>()
  const [missed, setMissed] = useState<{ key: string; value: Record<string, number> }>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!classId || !isMonth(month)) return
    const { start, end } = monthRange(month)
    const stopSubmissions = onValue(
      query(ref(db, 'submissions'), orderByChild('submittedAt'), startAt(start), endAt(end - 1)),
      (snapshot) => setSubmitted({ key, list: Object.values((snapshot.val() ?? {}) as Record<string, Submission>) }),
      () => setFailed(true),
    )
    const stopComments = onValue(
      ref(db, `monthly_reports/${classId}/${month}`),
      (snapshot) => setComments({ key, value: (snapshot.val() ?? {}) as Record<string, ReportComment> }),
      () => setFailed(true),
    )
    return () => {
      stopSubmissions()
      stopComments()
    }
  }, [db, classId, month, key])

  // Bài hết hạn trong tháng (đã qua hạn) của lớp: em nào chưa nộp, không được cho làm lại thì tính là chưa nộp.
  const { start, end } = isMonth(month) ? monthRange(month) : { start: 0, end: 0 }
  const now = Date.now()
  const due = Object.entries(assignments ?? {}).filter(
    ([, item]) => item.classId === classId && item.dueAt !== undefined && item.dueAt >= start && item.dueAt < end && item.dueAt < now,
  )
  const dueKey = due.map(([id]) => id).join(',')
  const studentKey = students.map(([uid]) => uid).join(',')

  useEffect(() => {
    if (!assignments || !classId) return
    let live = true
    const count: Record<string, number> = {}
    Promise.all(
      due.map(async ([id, assignment]) => {
        const [doneSnapshot, attemptSnapshot] = await Promise.all([
          get(query(ref(db, 'submissions'), orderByChild('assignmentId'), equalTo(id))),
          get(ref(db, `attempts/${id}`)),
        ])
        const done = new Set(
          Object.values((doneSnapshot.val() ?? {}) as Record<string, Submission>).map((item) => item.studentId),
        )
        const attempts = (attemptSnapshot.val() ?? {}) as Record<string, Attempt>
        for (const [uid, student] of students) {
          const dueAt = assignment.dueAt ?? 0
          if (!isAssignedTo(assignment, uid, student) || done.has(uid)) continue
          // Em vào học sau hạn nộp, hoặc đang được làm lại, thì không tính.
          if (student.createdAt > dueAt || attempts[uid]?.removedZero) continue
          count[uid] = (count[uid] ?? 0) + 1
        }
      }),
    ).then(
      () => live && setMissed({ key, value: count }),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
    // `due` và `students` đổi theo `dueKey`, `studentKey`.
  }, [db, key, dueKey, studentKey, Boolean(assignments)])

  if (submitted?.key !== key || comments?.key !== key || missed?.key !== key) return { data: null, failed }
  const inClass = new Set(students.map(([uid]) => uid))
  const byStudent: Record<string, Submission[]> = {}
  for (const submission of submitted.list) {
    if (!inClass.has(submission.studentId)) continue
    ;(byStudent[submission.studentId] ??= []).push(submission)
  }
  return { data: { submissions: byStudent, missed: missed.value, comments: comments.value }, failed }
}

export async function saveComment(
  db: Database,
  classId: string,
  month: string,
  studentId: string,
  comment: string,
): Promise<string | null> {
  try {
    const value: ReportComment = { comment: comment.trim(), updatedAt: Date.now() }
    await withTimeout(set(ref(db, `monthly_reports/${classId}/${month}/${studentId}`), value), 15_000)
    return null
  } catch {
    return 'Chưa lưu được nhận xét. Kiểm tra mạng và đã Publish luật Database mới chưa.'
  }
}

export const MAX_COMMENT = 1000

/** AI viết 3 câu nhận xét. Chỉ gửi điểm và số bài, không gửi tên học sinh. */
export async function writeComment(
  auth: Auth,
  facts: ReportFacts,
): Promise<{ ok: true; comment: string } | { ok: false; error: string; daily?: boolean }> {
  const result = await callAi(auth, { task: 'report-comment', facts })
  if (!result.ok) return result
  let sentences: string[] = []
  try {
    const parsed = JSON.parse(result.text) as { sentences?: unknown }
    if (Array.isArray(parsed.sentences)) {
      sentences = parsed.sentences.filter((item): item is string => typeof item === 'string')
    }
  } catch {
    // Không phải JSON: tách câu theo dấu chấm.
    sentences = result.text.split(/(?<=[.!?])\s+/)
  }
  const clean = sentences.map((item) => item.replace(/\s+/g, ' ').trim()).filter(Boolean)
  if (clean.length < 3) return { ok: false, error: 'AI trả thiếu câu. Bấm viết lại.' }
  return { ok: true, comment: clean.slice(0, 3).join(' ').slice(0, MAX_COMMENT) }
}
