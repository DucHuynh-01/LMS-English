import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { AssignDialog } from '../../components/AssignDialog'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { PlanEditor } from '../../components/PlanEditor'
import { errorBox, inputClass, listCard, noteBox, primaryButton, secondaryButton } from '../../components/ui'
import { auditExam, composePlan } from '../../lib/compose'
import { examContext, examFrame, examLabel, examMinutes, examTitle, parseExamId, saveExam, type ExamKind } from '../../lib/exams'
import type { FirebaseServices } from '../../lib/firebase'
import { allQuestions, skillLabels } from '../../lib/lesson'
import { EXAMS_PATH } from '../../lib/teacherPages'
import type { Exam, LessonPlan } from '../../lib/types'
import { ExportPanel } from './ExportPanel'

interface ExamDetailProps {
  services: FirebaseServices
  exams: Record<string, Exam>
}

export function ExamDetail({ services, exams }: ExamDetailProps) {
  const { examId = '' } = useParams()
  const kind = parseExamId(examId)
  if (!kind) return <Navigate to={EXAMS_PATH} replace />
  // `key` để đổi đề thì trạng thái cũ không theo sang.
  return <ExamView key={examId} services={services} examId={examId} kind={kind} exam={exams[examId]} />
}

interface ExamViewProps {
  services: FirebaseServices
  examId: string
  kind: ExamKind
  exam?: Exam
}

function ExamView({ services, examId, kind, exam }: ExamViewProps) {
  const frame = examFrame(kind)
  const [counts, setCounts] = useState(() => frame.map((row) => row.count))
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')
  const [dialog, setDialog] = useState<'assign' | 'redo' | null>(null)
  const [redo, setRedo] = useState(false)

  const context = examContext(kind)
  const title = examTitle(kind)

  async function store(plan: LessonPlan) {
    const message = await saveExam(services.db, examId, { ...plan, level: kind.level, updatedAt: Date.now() })
    setError(message ?? '')
  }

  async function compose() {
    const items = frame
      .map((row, index) => ({ ...row, count: counts[index] ?? 0 }))
      .filter((row) => row.count > 0)
    if (!items.length || items.some((row) => !Number.isInteger(row.count) || row.count > 40)) {
      return setError('Số câu mỗi phần từ 0 đến 40, và phải có ít nhất một phần.')
    }
    setError('')
    setWarning('')
    try {
      const result = await composePlan(services.auth, title, items, kind.level, context, setProgress)
      setWarning(result.warning)
      await store(result.plan)
      setRedo(false)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Chưa soạn được đề.')
    }
    setProgress('')
  }

  async function auditAgain() {
    if (!exam) return
    setWarning('')
    const result = await auditExam(services.auth, exam, kind.level, context, setProgress)
    setWarning(result.warning)
    await store(result.plan)
    setProgress('')
  }

  const showFrame = !exam || redo

  return (
    <>
      <Link to={EXAMS_PATH} className="inline-flex min-h-11 items-center font-medium text-stone-600">
        ← Tất cả đề
      </Link>
      <h1 className="text-2xl font-bold">{examLabel(kind)}</h1>

      {showFrame && (
        <div className="mt-4 max-w-xl">
          <p className="text-stone-600">Khung đề: sửa số câu nếu cần, đặt 0 để bỏ phần đó.</p>
          <ul className={`mt-2 ${listCard}`}>
            {frame.map((row, index) => (
              <li key={index}>
                <label className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-sm text-stone-600">{row.part}</span>
                    {skillLabels[row.skill]}
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={40}
                    value={counts[index]}
                    onChange={(e) => setCounts((old) => old.map((n, i) => (i === index ? Number(e.target.value) : n)))}
                    className={`${inputClass} mt-0! w-20! shrink-0`}
                  />
                </label>
              </li>
            ))}
          </ul>
          <p className="mt-2 font-medium">Tổng: {counts.reduce((sum, n) => sum + n, 0)} câu</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={progress !== ''} onClick={() => void compose()} className={primaryButton}>
              {progress || 'Soạn đề'}
            </button>
            {redo && (
              <button type="button" disabled={progress !== ''} onClick={() => setRedo(false)} className={secondaryButton}>
                Giữ đề cũ
              </button>
            )}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className={`mt-4 max-w-xl ${errorBox}`}>
          {error}
        </p>
      )}
      {warning && <p className={`mt-4 max-w-xl ${noteBox}`}>{warning}</p>}

      {exam && !redo && (
        <>
          <p className="mt-2">
            <b>{allQuestions(exam.sections).length} câu</b> · {exam.audited ? 'Đã soát đề ✓' : 'Chưa soát đề'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setDialog('assign')} className={primaryButton}>
              Giao làm trực tuyến
            </button>
            {!exam.audited && (
              <button type="button" disabled={progress !== ''} onClick={() => void auditAgain()} className={secondaryButton}>
                {progress || 'Soát lại'}
              </button>
            )}
            <button type="button" onClick={() => setDialog('redo')} className={secondaryButton}>
              Soạn lại cả đề
            </button>
          </div>
          <div className="mt-6 grid gap-8 xl:grid-cols-2">
            <div className="min-w-0">
              <ExportPanel
                title={title}
                minutes={examMinutes(kind)}
                fileName={`de-${examId}`}
                sections={exam.sections}
                defaultPages={kind.grade <= 5 && !kind.special ? 2 : 4}
              />
            </div>
            <div className="min-w-0">
              <PlanEditor
                services={services}
                plan={exam}
                level={kind.level}
                context={context}
                onChange={(plan) => void store(plan)}
              />
            </div>
          </div>
        </>
      )}

      {dialog === 'assign' && exam && (
        <AssignDialog services={services} title={title} sections={exam.sections} onClose={() => setDialog(null)} />
      )}
      {dialog === 'redo' && (
        <ConfirmDialog
          title="Soạn lại cả đề?"
          confirmLabel="Soạn lại"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            setRedo(true)
            return null
          }}
        >
          <p>Đề đang có sẽ bị thay khi đề mới soạn xong. Bài đã giao cho học sinh không đổi.</p>
        </ConfirmDialog>
      )}
    </>
  )
}
