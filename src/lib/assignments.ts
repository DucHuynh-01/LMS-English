import { equalTo, onValue, orderByChild, push, query, ref, update, type Database } from 'firebase/database'
import { useEffect, useState } from 'react'
import { normalizeSection, studentSections } from './lesson'
import { withTimeout } from './retry'
import type { Assignment, Section } from './types'

export function normalizeAssignment(value: Assignment): Assignment {
  return { ...value, sections: Object.values(value.sections ?? {}).map(normalizeSection) }
}

export interface NewAssignment {
  title: string
  classId: string
  /** Trống = cả lớp */
  targetIds: string[]
  dueAt?: number
  testMode: boolean
  sections: Section[]
}

/** Bỏ các trường `undefined` mà Database không nhận */
export const clean = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

export async function createAssignment(db: Database, input: NewAssignment): Promise<{ id: string } | { error: string }> {
  const id = push(ref(db, 'assignments')).key
  if (!id) return { error: 'Không tạo được mã bài.' }
  const targeted = input.targetIds.length > 0
  const assignment: Assignment = {
    title: input.title,
    classId: input.classId,
    audience: targeted ? undefined : input.classId,
    targetStudentIds: targeted ? Object.fromEntries(input.targetIds.map((uid) => [uid, true as const])) : undefined,
    createdAt: Date.now(),
    dueAt: input.dueAt,
    testMode: input.testMode,
    sections: studentSections(input.sections),
  }
  try {
    await withTimeout(
      update(ref(db), {
        [`assignments/${id}`]: clean(assignment),
        [`assignment_keys/${id}`]: clean({ sections: input.sections }),
        ...Object.fromEntries(input.targetIds.map((uid) => [`student_inbox/${uid}/${id}`, true])),
      }),
      15_000,
    )
    return { id }
  } catch {
    return { error: 'Chưa giao được bài. Kiểm tra mạng và đã Publish luật Database mới chưa.' }
  }
}

export function assignmentLink(id: string): string {
  return `${location.origin}/hs/bai/${id}`
}

export function formatDue(dueAt: number): string {
  return new Date(dueAt).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function zaloMessage(id: string, assignment: Pick<Assignment, 'title' | 'dueAt' | 'audience'>, className: string): string {
  return [
    `📚 Bài tập lớp ${className}: ${assignment.title}`,
    assignment.audience ? '' : 'Dành cho các bạn được giao bài.',
    assignment.dueAt ? `⏰ Hạn nộp: ${formatDue(assignment.dueAt)}` : '',
    `Các em đăng nhập rồi vào làm tại: ${assignmentLink(id)}`,
  ]
    .filter(Boolean)
    .join('\n')
}

type Assignments = Record<string, Assignment>

/** Mọi bài đã giao (giáo viên). `null` khi đang tải. */
export function useAssignments(db: Database): { assignments: Assignments | null; failed: boolean } {
  const [assignments, setAssignments] = useState<Assignments | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(
    () =>
      onValue(
        ref(db, 'assignments'),
        (snapshot) => {
          const value = (snapshot.val() ?? {}) as Assignments
          setAssignments(Object.fromEntries(Object.entries(value).map(([id, item]) => [id, normalizeAssignment(item)])))
        },
        () => setFailed(true),
      ),
    [db],
  )
  return { assignments, failed }
}

/** Bài của một học sinh: bài giao cả lớp, cộng bài giao riêng. */
export function useStudentAssignments(db: Database, uid: string, classId: string) {
  const [shared, setShared] = useState<Assignments | null>(null)
  const [personal, setPersonal] = useState<Assignments>({})
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const stopShared = onValue(
      query(ref(db, 'assignments'), orderByChild('audience'), equalTo(classId)),
      (snapshot) => setShared((snapshot.val() ?? {}) as Assignments),
      () => setFailed(true),
    )
    let stops: (() => void)[] = []
    const stopInbox = onValue(ref(db, `student_inbox/${uid}`), (snapshot) => {
      stops.forEach((stop) => stop())
      setPersonal({})
      stops = Object.keys((snapshot.val() ?? {}) as Record<string, true>).map((id) =>
        onValue(
          ref(db, `assignments/${id}`),
          (item) => {
            const value = item.val() as Assignment | null
            if (value) setPersonal((old) => ({ ...old, [id]: value }))
          },
          // Em đã chuyển lớp thì bài riêng của lớp cũ không còn đọc được.
          () => {},
        ),
      )
    })
    return () => {
      stopShared()
      stopInbox()
      stops.forEach((stop) => stop())
    }
  }, [db, uid, classId])

  const list = shared
    ? Object.entries({ ...shared, ...personal }).sort(([, a], [, b]) => b.createdAt - a.createdAt)
    : null
  return { list, failed }
}
