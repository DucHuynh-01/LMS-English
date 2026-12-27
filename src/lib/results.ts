import type { Auth } from 'firebase/auth'
import { equalTo, onValue, orderByChild, query, ref, update, type Database } from 'firebase/database'
import { useEffect, useState } from 'react'
import type { RunState } from './antiCheat'
import { callApi } from './api'
import { clean } from './assignments'
import { withTimeout } from './retry'
import { submissionId } from './scoring'
import type { Attempt, Submission, SubmitRequest, SubmitResponse } from './types'

type Submissions = Record<string, Submission>

/**
 * Bài nộp của một học sinh (khoá là mã bài giao) hoặc của một bài giao (khoá là mã học sinh).
 * Chỉ tải phần cần xem để đỡ tốn dung lượng tải xuống của Firebase.
 */
export function useSubmissions(
  db: Database,
  field: 'studentId' | 'assignmentId',
  value: string,
): { submissions: Submissions | null; failed: boolean } {
  const [loaded, setLoaded] = useState<{ value: string; submissions: Submissions | null }>()
  useEffect(() => {
    if (!value) return
    const key = field === 'studentId' ? 'assignmentId' : 'studentId'
    return onValue(
      query(ref(db, 'submissions'), orderByChild(field), equalTo(value)),
      (snapshot) => {
        const items = Object.values((snapshot.val() ?? {}) as Submissions)
        setLoaded({ value, submissions: Object.fromEntries(items.map((item) => [item[key], item])) })
      },
      () => setLoaded({ value, submissions: null }),
    )
  }, [db, field, value])
  const current = loaded?.value === value ? loaded : undefined
  return { submissions: current?.submissions ?? null, failed: current?.submissions === null }
}
/** Lượt làm của một em. `undefined` khi đang tải, `null` khi chưa có. */
export function useAttempt(db: Database, assignmentId: string, studentId: string): Attempt | null | undefined {
  const [loaded, setLoaded] = useState<{ path: string; attempt: Attempt | null }>()
  const path = `attempts/${assignmentId}/${studentId}`
  useEffect(
    () =>
      onValue(
        ref(db, path),
        (snapshot) => setLoaded({ path, attempt: snapshot.val() as Attempt | null }),
        () => setLoaded({ path, attempt: null }),
      ),
    [db, path],
  )
  return loaded?.path === path ? loaded.attempt : undefined
}

/** Lượt làm của mọi em trong một bài (giáo viên). */
export function useAttempts(db: Database, assignmentId: string): Record<string, Attempt> | null {
  const [loaded, setLoaded] = useState<{ id: string; attempts: Record<string, Attempt> }>()
  useEffect(() => {
    if (!assignmentId) return
    const store = (attempts: Record<string, Attempt>) => setLoaded({ id: assignmentId, attempts })
    return onValue(
      ref(db, `attempts/${assignmentId}`),
      (snapshot) => store((snapshot.val() ?? {}) as Record<string, Attempt>),
      () => store({}),
    )
  }, [db, assignmentId])
  return loaded?.id === assignmentId ? loaded.attempts : null
}

/** Ghi lượt làm lên Database. Lỗi mạng thì bản trong máy vẫn còn. */
export function pushRun(db: Database, assignmentId: string, studentId: string, state: RunState): void {
  update(ref(db, `attempts/${assignmentId}/${studentId}`), {
    hiddenAt: state.hiddenAt ?? null,
    hiddenCount: state.hiddenCount,
    reloads: state.reloads,
    leftAt: state.leftAt ?? null,
    answers: state.answers,
  }).catch(() => {})
}

export function startAttempt(db: Database, assignmentId: string, studentId: string, startedAt: number): Promise<void> {
  return withTimeout(update(ref(db, `attempts/${assignmentId}/${studentId}`), { startedAt }), 15_000)
}

export function callSubmit(auth: Auth, request: SubmitRequest): Promise<SubmitResponse> {
  return callApi<Extract<SubmitResponse, { ok: true }>>(auth, '/api/submit', request)
}

/* ---------- Cho làm lại ---------- */

async function save(db: Database, changes: Record<string, unknown>): Promise<string | null> {
  try {
    await withTimeout(update(ref(db), changes), 15_000)
    return null
  } catch {
    return 'Chưa lưu được. Kiểm tra mạng và đã Publish luật Database mới chưa.'
  }
}

/** Cất bài cũ (kể cả ô 0 vì quá hạn) sang `removedZero`, em bắt đầu lượt mới. */
export function allowRedo(
  db: Database,
  assignmentId: string,
  studentId: string,
  submission: Submission | undefined,
  attempt: Attempt | undefined,
): Promise<string | null> {
  return save(db, {
    [`submissions/${submissionId(assignmentId, studentId)}`]: null,
    [`attempts/${assignmentId}/${studentId}`]: clean({ removedZero: { at: Date.now(), submission, attempt } }),
  })
}

/** Trả lại điểm và lượt làm cũ, bỏ lượt làm lại đang dở. */
export function cancelRedo(
  db: Database,
  assignmentId: string,
  studentId: string,
  removed: NonNullable<Attempt['removedZero']>,
): Promise<string | null> {
  return save(db, {
    [`submissions/${submissionId(assignmentId, studentId)}`]: removed.submission ?? null,
    [`attempts/${assignmentId}/${studentId}`]: removed.attempt ?? null,
  })
}
