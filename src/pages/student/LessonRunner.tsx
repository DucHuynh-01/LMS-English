import { onValue, ref } from 'firebase/database'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { card, errorBox, primaryButton } from '../../components/ui'
import { formatDue, normalizeAssignment } from '../../lib/assignments'
import type { FirebaseServices } from '../../lib/firebase'
import { allQuestions } from '../../lib/lesson'
import { startAttempt, useAttempt, useSubmissions } from '../../lib/results'
import { DUE_GRACE_MS } from '../../lib/scoring'
import type { Assignment } from '../../lib/types'
import { ResultView } from './ResultView'
import { Work } from './Work'

const back = (
  <Link to="/hs" className="inline-flex min-h-11 items-center font-medium text-stone-600">
    ← Bài tập của em
  </Link>
)

/** Một bài của học sinh: giới thiệu, làm bài, rồi kết quả. */
export function LessonRunner({ services, uid }: { services: FirebaseServices; uid: string }) {
  const { db } = services
  const { assignmentId = '' } = useParams()
  const [loaded, setLoaded] = useState<{ id: string; assignment: Assignment | null }>()
  const attempt = useAttempt(db, assignmentId, uid)
  const { submissions, failed } = useSubmissions(db, 'studentId', uid)
  const [startedNow, setStartedNow] = useState(0)
  const [doneStart, setDoneStart] = useState(0)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')

  useEffect(
    () =>
      onValue(
        ref(db, `assignments/${assignmentId}`),
        (snapshot) => {
          const value = snapshot.val() as Assignment | null
          setLoaded({ id: assignmentId, assignment: value && normalizeAssignment(value) })
        },
        () => setLoaded({ id: assignmentId, assignment: null }),
      ),
    [db, assignmentId],
  )

  const submission = submissions?.[assignmentId]
  const startedAt = attempt?.startedAt
  // Khi giáo viên cho làm lại, bài nộp và lượt làm cũ biến mất lần lượt; đừng mở nhầm lượt đã nộp.
  useEffect(() => {
    if (submission && startedAt) setDoneStart(startedAt)
  }, [submission, startedAt])

  async function start() {
    const now = Date.now()
    setStarting(true)
    setError('')
    setStartedNow(now)
    try {
      await startAttempt(db, assignmentId, uid, now)
    } catch {
      setError('Chưa bắt đầu được. Kiểm tra mạng rồi bấm lại.')
    }
    setStarting(false)
  }

  if (failed) {
    return (
      <>
        {back}
        <p className={errorBox}>Chưa tải được bài. Hãy báo giáo viên.</p>
      </>
    )
  }
  if (loaded?.id !== assignmentId || attempt === undefined || !submissions) {
    return <p className="text-stone-600">Đang tải…</p>
  }
  const { assignment } = loaded
  if (!assignment) {
    return (
      <>
        {back}
        <p className={errorBox}>Không mở được bài này. Có thể bài không giao cho em.</p>
      </>
    )
  }
  if (submission) {
    return (
      <>
        {back}
        <ResultView assignment={assignment} submission={submission} />
      </>
    )
  }

  const now = Date.now()
  const dueAt = attempt?.removedZero ? undefined : assignment.dueAt
  if (startedAt && (!dueAt || now <= dueAt + DUE_GRACE_MS)) {
    if (startedAt === doneStart) return <p className="text-stone-600">Đang tải…</p>
    return (
      <Work
        key={startedAt}
        services={services}
        uid={uid}
        assignmentId={assignmentId}
        assignment={assignment}
        attempt={{ ...attempt, startedAt }}
        fresh={startedAt === startedNow}
      />
    )
  }

  return (
    <>
      {back}
      <div className={`mt-2 ${card}`}>
        <h1 className="text-2xl font-bold">{assignment.title}</h1>
        <p className="text-stone-600">
          {allQuestions(assignment.sections).length} câu
          {dueAt ? ` · Hạn nộp ${formatDue(dueAt)}` : ''}
        </p>
        {dueAt && now > dueAt ? (
          <p className={`mt-4 ${errorBox}`}>Bài đã quá hạn nên tính 0 điểm. Muốn làm lại, em hãy hỏi giáo viên.</p>
        ) : (
          <>
            {attempt?.removedZero && <p className="mt-4 font-semibold">Giáo viên cho em làm lại bài này.</p>}
            {assignment.testMode && (
              <div className="mt-4 rounded-lg bg-brand-soft p-3 text-brand-dark">
                <p className="font-bold">Đây là bài kiểm tra</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  <li>Không chuyển sang ứng dụng hay trang khác. Lần đầu được cảnh báo, lần hai bài tự nộp.</li>
                  <li>Đóng trang quá 90 giây, hoặc tải lại quá 5 lần, thì bài tự nộp.</li>
                  <li>Bấm loa và chỉnh âm lượng thì không sao.</li>
                </ul>
              </div>
            )}
            {error && (
              <p role="alert" className={`mt-4 ${errorBox}`}>
                {error}
              </p>
            )}
            <button
              type="button"
              disabled={starting}
              onClick={() => void start()}
              className={`mt-6 w-full sm:w-auto ${primaryButton}`}
            >
              Bắt đầu làm bài
            </button>
          </>
        )}
      </div>
    </>
  )
}
