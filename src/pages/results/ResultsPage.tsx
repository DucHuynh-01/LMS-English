import { useState } from 'react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { errorBox, inputClass, listCard, secondaryButton } from '../../components/ui'
import { formatDue, useAssignments } from '../../lib/assignments'
import type { FirebaseServices } from '../../lib/firebase'
import { allowRedo, callSubmit, cancelRedo, useAttempts, useSubmissions } from '../../lib/results'
import { useRoster } from '../../lib/roster'
import type { Attempt, Student, Submission } from '../../lib/types'
import { studentsOfClass } from '../classes/rosterView'

export function ResultsPage({ services }: { services: FirebaseServices }) {
  const { db } = services
  const { assignments, failed } = useAssignments(db)
  const { roster, failed: rosterFailed } = useRoster(db)
  const [picked, setPicked] = useState('')

  const list = Object.entries(assignments ?? {}).sort(([, a], [, b]) => b.createdAt - a.createdAt)
  const id = assignments?.[picked] ? picked : (list[0]?.[0] ?? '')
  const assignment = assignments?.[id]
  const { submissions, failed: noScores } = useSubmissions(db, 'assignmentId', id)
  const attempts = useAttempts(db, id)

  const students =
    roster && assignment
      ? assignment.targetStudentIds
        ? Object.keys(assignment.targetStudentIds).flatMap((uid): [string, Student][] => {
            const student = roster.students[uid]
            return student ? [[uid, student]] : []
          })
        : studentsOfClass(roster, assignment.classId)
      : []

  return (
    <>
      <h1 className="text-2xl font-bold">Kết quả bài làm</h1>
      {failed || rosterFailed || noScores ? (
        <p className={`mt-4 ${errorBox}`}>Không đọc được kết quả. Kiểm tra đã Publish luật Database mới chưa.</p>
      ) : !assignments || !roster ? (
        <p className="mt-4 text-stone-600">Đang tải…</p>
      ) : !assignment ? (
        <p className="mt-4 text-stone-600">Chưa giao bài nào.</p>
      ) : (
        <>
          <label className="mt-4 block max-w-xl font-medium">
            Bài đã giao
            <select value={id} onChange={(event) => setPicked(event.target.value)} className={inputClass}>
              {list.map(([key, item]) => (
                <option key={key} value={key}>
                  {roster.classes[item.classId]?.name ?? 'Lớp đã xoá'} – {item.title}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-2 text-stone-600">
            {assignment.dueAt ? `Hạn nộp ${formatDue(assignment.dueAt)}` : 'Không có hạn nộp'}
            {assignment.testMode ? ' · Kiểm tra' : ''}
          </p>
          {!submissions || !attempts ? (
            <p className="mt-4 text-stone-600">Đang tải…</p>
          ) : students.length === 0 ? (
            <p className="mt-4 text-stone-600">Không có học sinh nào.</p>
          ) : (
            <ul className={`mt-4 max-w-3xl ${listCard}`}>
              {students.map(([uid, student]) => (
                <ScoreRow
                  key={`${id}/${uid}`}
                  services={services}
                  assignmentId={id}
                  dueAt={assignment.dueAt}
                  uid={uid}
                  student={student}
                  submission={submissions[uid]}
                  attempt={attempts[uid]}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  )
}

interface ScoreRowProps {
  services: FirebaseServices
  assignmentId: string
  dueAt?: number
  uid: string
  student: Student
  submission?: Submission
  attempt?: Attempt
}

function ScoreRow({ services: { auth, db }, assignmentId, dueAt, uid, student, submission, attempt }: ScoreRowProps) {
  const [dialog, setDialog] = useState<'allow' | 'cancel' | null>(null)
  const [grading, setGrading] = useState(false)
  const [error, setError] = useState('')

  const removed = submission ? undefined : attempt?.removedZero
  const late = !submission && !removed && dueAt !== undefined && dueAt < Date.now()
  // Em vào học sau khi bài đã hết hạn thì không tính 0.
  const joinedLater = late && student.createdAt > dueAt
  const missed = late && !joinedLater

  const notes: string[] = []
  if (submission) {
    notes.push(`Đúng ${submission.correct}/${submission.total}`)
    if (submission.leftPage) notes.push('Tự nộp vì rời trang')
    else if (submission.hiddenCount) notes.push(`Rời trang ${submission.hiddenCount} lần`)
    if (submission.reason === 'closed') notes.push('Tự nộp vì đóng trang hoặc tải lại quá nhiều')
    if (submission.reason === 'deadline') notes.push('Tự nộp khi hết hạn')
    if (submission.pending) notes.push(`${submission.pending} câu viết chờ chấm, điểm tạm tính`)
  } else if (removed) {
    notes.push(attempt?.startedAt ? 'Đang làm lại, chưa tính điểm' : 'Đã cho làm lại, chưa tính điểm')
  } else if (missed) notes.push('Quá hạn, chưa nộp')
  else if (joinedLater) notes.push('Vào học sau khi bài hết hạn')
  else notes.push(attempt?.startedAt ? 'Đang làm' : 'Chưa làm')

  async function gradeWriting() {
    setGrading(true)
    setError('')
    const result = await callSubmit(auth, { action: 'regrade', assignmentId, studentId: uid })
    setGrading(false)
    if (!result.ok) setError(result.error)
  }

  return (
    <li data-student={student.name} className="py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{student.name}</p>
          <p className="text-sm text-stone-600">{notes.join(' · ')}</p>
        </div>
        <p data-score className="shrink-0 text-xl font-bold">
          {submission ? submission.score : missed ? 0 : '–'}
        </p>
      </div>
      <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
        {(submission || missed) && (
          <button type="button" onClick={() => setDialog('allow')} className={secondaryButton}>
            Cho làm lại
          </button>
        )}
        {removed && (
          <button type="button" onClick={() => setDialog('cancel')} className={secondaryButton}>
            Huỷ cho làm lại
          </button>
        )}
        {submission && submission.pending > 0 && (
          <button type="button" disabled={grading} onClick={() => void gradeWriting()} className={secondaryButton}>
            {grading ? 'Đang chấm…' : 'Chấm câu viết'}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className={`mt-2 ${errorBox}`}>
          {error}
        </p>
      )}

      {dialog === 'allow' && (
        <ConfirmDialog
          title={`Cho ${student.name} làm lại?`}
          confirmLabel="Cho làm lại"
          onClose={() => setDialog(null)}
          onConfirm={() => allowRedo(db, assignmentId, uid, submission, attempt)}
        >
          <p>
            Điểm {submission ? submission.score : 0} được cất riêng và không tính nữa. Em làm lại từ đầu, kể cả khi bài đã
            quá hạn.
          </p>
        </ConfirmDialog>
      )}
      {dialog === 'cancel' && removed && (
        <ConfirmDialog
          title={`Huỷ cho ${student.name} làm lại?`}
          confirmLabel="Huỷ cho làm lại"
          onClose={() => setDialog(null)}
          onConfirm={() => cancelRedo(db, assignmentId, uid, removed)}
        >
          <p>Điểm cũ ({removed.submission?.score ?? 0}) được trả về.</p>
          {attempt?.startedAt && <p>Phần em đang làm lại sẽ bị bỏ.</p>}
        </ConfirmDialog>
      )}
    </li>
  )
}
