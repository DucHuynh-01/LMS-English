import { onValue, ref, type Database } from 'firebase/database'
import { useEffect, useState } from 'react'
import { useStudentAssignments } from './assignments'
import { useSubmissions } from './results'
import { sortSlots } from './schedule'
import type { Assignment, Attempt, ScheduleSlot, StudentWorkItem, Submission, WorkState } from './types'

function stateOf(assignment: Assignment, submission: Submission | undefined, attempt: Attempt | null | undefined): WorkState {
  if (submission) return 'done'
  if (attempt?.removedZero) return 'redo'
  if (assignment.dueAt && assignment.dueAt < Date.now()) return 'overdue'
  return attempt?.startedAt ? 'doing' : 'new'
}

/** Mọi bài của một học sinh kèm tình trạng. `items` là `null` khi đang tải. */
export function useStudentWork(
  db: Database,
  uid: string,
  classId: string,
): { items: StudentWorkItem[] | null; failed: boolean } {
  const { list, failed } = useStudentAssignments(db, uid, classId)
  const { submissions, failed: noScores } = useSubmissions(db, 'studentId', uid)
  const [attempts, setAttempts] = useState<Record<string, Attempt | null>>({})

  // Bài đã nộp thì không cần xem lượt làm.
  const unsent = list && submissions ? list.map(([id]) => id).filter((id) => !submissions[id]) : []
  const key = unsent.join(',')
  useEffect(() => {
    if (!key) return
    const stops = key.split(',').map((id) => {
      const store = (attempt: Attempt | null) => setAttempts((old) => ({ ...old, [id]: attempt }))
      return onValue(
        ref(db, `attempts/${id}/${uid}`),
        (snapshot) => store(snapshot.val() as Attempt | null),
        () => store(null),
      )
    })
    return () => stops.forEach((stop) => stop())
  }, [db, uid, key])

  const ready = list && submissions && unsent.every((id) => attempts[id] !== undefined)
  return {
    items: ready
      ? list.map(([id, assignment]) => ({
          id,
          assignment,
          submission: submissions[id],
          state: stateOf(assignment, submissions[id], attempts[id]),
        }))
      : null,
    failed: failed || noScores,
  }
}

/** Tên lớp và lịch học của lớp mình. `slots` là `null` khi đang tải. */
export function useOwnClass(
  db: Database,
  classId: string,
): { name: string; slots: ScheduleSlot[] | null; failed: boolean } {
  const [name, setName] = useState('')
  const [slots, setSlots] = useState<ScheduleSlot[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!classId) return
    const stopName = onValue(
      ref(db, `classes/${classId}/name`),
      (snapshot) => setName((snapshot.val() as string | null) ?? ''),
      () => {},
    )
    const stopSlots = onValue(
      ref(db, `class_schedules/${classId}`),
      // Firebase có thể trả danh sách dạng đối tượng.
      (snapshot) => setSlots(sortSlots(Object.values((snapshot.val() ?? {}) as Record<string, ScheduleSlot>))),
      () => setFailed(true),
    )
    return () => {
      stopName()
      stopSlots()
    }
  }, [db, classId])
  return { name, slots: classId ? slots : [], failed }
}
