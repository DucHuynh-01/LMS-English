/** Khung đề mặc định. Số câu sửa được ngay trên trang trước khi soạn; đặt 0 là bỏ phần đó. */
import { onValue, ref, set, type Database } from 'firebase/database'
import { useEffect, useState } from 'react'
import { clean } from './assignments'
import { globalSuccess } from './curriculum'
import { levelLabels, lessonInstructions, normalizeLessonPlan } from './lesson'
import { withTimeout } from './retry'
import type { Exam, ExamPeriod, FramePart, Level, Skill } from './types'

export const periods: { value: ExamPeriod; short: string; label: string }[] = [
  { value: 'mid1', short: 'GK1', label: 'Giữa học kì 1' },
  { value: 'end1', short: 'CK1', label: 'Cuối học kì 1' },
  { value: 'mid2', short: 'GK2', label: 'Giữa học kì 2' },
  { value: 'end2', short: 'CK2', label: 'Cuối học kì 2' },
]

export const specialExams = [
  { value: 'entry10', label: 'Ôn thi vào lớp 10' },
  { value: 'thpt', label: 'Thi tốt nghiệp THPT' },
] as const

export interface ExamKind {
  /** 1–12; thi vào 10 tính là 9, tốt nghiệp tính là 12 */
  grade: number
  period?: ExamPeriod
  special?: 'entry10' | 'thpt'
  level: Level
}

/** "g3-mid1-basic", "entry10-medium", "thpt-advanced" */
export function parseExamId(id: string): ExamKind | null {
  const match = /^(?:g(\d{1,2})-(mid1|end1|mid2|end2)|(entry10|thpt))-(basic|medium|advanced)$/.exec(id)
  if (!match) return null
  const level = match[4] as Level
  if (match[3]) {
    const special = match[3] as 'entry10' | 'thpt'
    return { grade: special === 'entry10' ? 9 : 12, special, level }
  }
  const grade = Number(match[1])
  return grade >= 1 && grade <= 12 ? { grade, period: match[2] as ExamPeriod, level } : null
}

const row = (part: string, skill: Skill, count: number, instruction = lessonInstructions[skill]): FramePart => ({
  part,
  skill,
  count,
  instruction,
})

export function examFrame({ grade, special }: ExamKind): FramePart[] {
  if (special === 'thpt') {
    const vocab = 'PART A. VOCABULARY AND GRAMMAR'
    const reading = 'PART B. READING'
    return [
      row(vocab, 'vocab', 8),
      row(vocab, 'grammar', 8),
      row(reading, 'reading', 8),
      row(reading, 'reading', 8),
      row(reading, 'reading', 8),
    ]
  }
  if (grade <= 5) {
    return [
      row('PART A. LISTENING', 'listening', 8),
      row('PART B. VOCABULARY AND GRAMMAR', 'vocab', 6),
      row('PART B. VOCABULARY AND GRAMMAR', 'grammar', 6),
      row('PART C. READING', 'reading', 5),
      row('PART D. WRITING', 'ordering', 3),
      row('PART D. WRITING', 'writing', 2),
      row('PART E. SPEAKING', 'speaking', 4),
    ]
  }
  const entry = special === 'entry10'
  return [
    row('PART A. LISTENING', 'listening', entry ? 0 : 8),
    row('PART B. PHONETICS', 'phonetics', 4),
    row('PART C. VOCABULARY AND GRAMMAR', 'vocab', entry ? 8 : 6),
    row('PART C. VOCABULARY AND GRAMMAR', 'grammar', entry ? 12 : 10),
    row('PART D. READING', 'reading', 5),
    row('PART D. READING', 'reading', 5),
    row('PART E. WRITING', 'ordering', entry ? 4 : 3),
    row('PART E. WRITING', 'writing', entry ? 4 : 3),
    row('PART F. SPEAKING', 'speaking', entry ? 0 : 4),
  ]
}

export function examTitle({ grade, period, special }: ExamKind): string {
  if (special === 'entry10') return 'ĐỀ ÔN THI VÀO LỚP 10 – TIẾNG ANH'
  if (special === 'thpt') return 'ĐỀ ÔN THI TỐT NGHIỆP THPT – TIẾNG ANH'
  const label = periods.find((item) => item.value === period)?.label ?? ''
  return `ĐỀ KIỂM TRA ${label.toUpperCase()} – TIẾNG ANH ${grade}`
}

export function examMinutes({ grade, special }: ExamKind): number {
  if (special) return special === 'thpt' ? 50 : 60
  return grade <= 5 ? 40 : 60
}

export function examLabel(kind: ExamKind): string {
  const special = specialExams.find((item) => item.value === kind.special)?.label
  const period = periods.find((item) => item.value === kind.period)?.label
  return `${special ?? `Lớp ${kind.grade} · ${period}`} · ${levelLabels[kind.level]}`
}

function unitList(grade: number, from = 0, to = 100): string {
  const units = globalSuccess[grade - 1]?.units ?? []
  return units
    .map((unit, index) => `Unit ${index + 1}: ${unit}`)
    .slice(from, to)
    .join('; ')
}

/** Phạm vi kiến thức gửi cho AI */
export function examContext({ grade, period, special }: ExamKind): string {
  if (special) {
    const grades = special === 'entry10' ? [6, 7, 8, 9] : [10, 11, 12]
    const name = special === 'entry10' ? 'grade 10 entrance exam' : 'high school graduation exam'
    return `Vietnam ${name} practice paper. Review of Global Success: ${grades
      .map((g) => `grade ${g} (${unitList(g)})`)
      .join('; ')}`
  }
  const count = globalSuccess[grade - 1]?.units.length ?? 0
  const quarter = Math.ceil(count / 4)
  const half = Math.ceil(count / 2)
  const [from, to] = {
    mid1: [0, quarter],
    end1: [0, half],
    mid2: [half, half + quarter],
    end2: [half, count],
  }[period ?? 'mid1'] as [number, number]
  const label = periods.find((item) => item.value === period)?.short
  return `Global Success grade ${grade}, school test ${label}. Units covered: ${unitList(grade, from, to)}`
}

function normalizeExam(value: Exam): Exam {
  return { ...normalizeLessonPlan(value), level: value.level, updatedAt: value.updatedAt }
}

/** Mọi đề đã soạn. `null` khi đang tải. */
export function useExams(db: Database): { exams: Record<string, Exam> | null; failed: boolean } {
  const [exams, setExams] = useState<Record<string, Exam> | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(
    () =>
      onValue(
        ref(db, 'exams'),
        (snapshot) => {
          const value = (snapshot.val() ?? {}) as Record<string, Exam>
          setExams(Object.fromEntries(Object.entries(value).map(([id, exam]) => [id, normalizeExam(exam)])))
        },
        () => setFailed(true),
      ),
    [db],
  )
  return { exams, failed }
}

export async function saveExam(db: Database, id: string, exam: Exam): Promise<string | null> {
  try {
    await withTimeout(set(ref(db, `exams/${id}`), clean({ ...exam, updatedAt: Date.now() })), 15_000)
    return null
  } catch {
    return 'Chưa lưu được đề. Kiểm tra mạng và đã Publish luật Database mới chưa.'
  }
}
