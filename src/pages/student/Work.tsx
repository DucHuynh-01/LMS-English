import { useCallback, useEffect, useRef, useState } from 'react'
import { AnswerInput } from '../../components/AnswerInput'
import { ListenButton } from '../../components/ListenButton'
import { Modal } from '../../components/Modal'
import { Marked } from '../../components/QuestionText'
import { card, errorBox, primaryButton, secondaryButton } from '../../components/ui'
import {
  afterHidden,
  afterReload,
  beforeUnload,
  clearRun,
  loadRun,
  storeRun,
  type Outcome,
  type RunState,
} from '../../lib/antiCheat'
import { formatDue } from '../../lib/assignments'
import type { FirebaseServices } from '../../lib/firebase'
import { flatSections } from '../../lib/lesson'
import { callSubmit, pushRun } from '../../lib/results'
import type { Assignment, Attempt, SubmitReason } from '../../lib/types'

const PUSH_DELAY_MS = 800
const HEARTBEAT_MS = 3000
/** setTimeout không nhận khoảng chờ dài hơn (khoảng 24 ngày) */
const MAX_TIMER_MS = 2 ** 31 - 1

interface WorkProps {
  services: FirebaseServices
  uid: string
  assignmentId: string
  assignment: Assignment
  attempt: Attempt & { startedAt: number }
  /** Vừa bấm Bắt đầu, không phải mở lại */
  fresh: boolean
}

/** Màn hình làm bài từng câu. Khi nộp xong, trang cha tự chuyển sang kết quả. */
export function Work({ services: { auth, db }, uid, assignmentId, assignment, attempt, fresh }: WorkProps) {
  const strict = assignment.testMode === true
  const dueAt = attempt.removedZero ? undefined : assignment.dueAt
  const entries = flatSections(assignment.sections).flatMap((section) =>
    section.questions.map((question) => ({ section, question })),
  )

  const [initial] = useState(() => loadRun(uid, assignmentId, attempt))
  const run = useRef<RunState>(initial)
  const [answers, setAnswers] = useState(initial.answers)
  const [index, setIndex] = useState(0)
  const [warned, setWarned] = useState(false)
  const [asking, setAsking] = useState(false)
  const [status, setStatus] = useState<'working' | 'sending' | 'failed'>('working')
  const [error, setError] = useState('')
  const sending = useRef(false)
  const entered = useRef(false)
  const pushTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const save = useCallback(
    (state: RunState) => {
      run.current = state
      storeRun(uid, assignmentId, state)
      clearTimeout(pushTimer.current)
      pushRun(db, assignmentId, uid, state)
    },
    [db, uid, assignmentId],
  )

  const send = useCallback(
    async (reason: SubmitReason) => {
      if (sending.current) return
      sending.current = true
      clearTimeout(pushTimer.current)
      setAsking(false)
      setError('')
      setStatus('sending')
      const result = await callSubmit(auth, { action: 'submit', assignmentId, answers: run.current.answers, reason })
      if (result.ok) {
        // Giữ `sending` để không ghi thêm gì; bài nộp hiện lên qua trang cha.
        clearRun(uid, assignmentId)
        return
      }
      sending.current = false
      setError(result.error)
      // Tự nộp mà lỗi thì khoá câu hỏi, chỉ cho bấm nộp lại.
      setStatus(reason === 'student' ? 'working' : 'failed')
    },
    [auth, uid, assignmentId],
  )

  /* ---------- Vào lại bài, và chống gian lận ---------- */
  useEffect(() => {
    const apply = ({ state, outcome }: { state: RunState; outcome: Outcome }) => {
      save(state)
      if (outcome === 'warn') setWarned(true)
      if (outcome === 'submit') void send(state.must ?? 'leftPage')
    }

    if (!entered.current) {
      entered.current = true
      if (strict && !fresh) apply(afterReload(run.current, Date.now()))
      else save({ ...run.current, seenAt: Date.now() })
    }
    if (!strict) return

    let unloading = false
    const locked = () => sending.current || run.current.must !== undefined

    // Chỉ nghe việc trang bị ẩn. Không nghe blur/focus.
    const onVisibility = () => {
      if (locked()) return
      if (document.visibilityState === 'visible') apply(afterHidden(run.current, Date.now()))
      else if (!unloading) save({ ...run.current, hiddenAt: Date.now(), seenAt: Date.now() })
    }
    const onPageHide = () => {
      unloading = true
      if (!locked()) save(beforeUnload(run.current, Date.now()))
    }
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      unloading = false
      if (!locked()) apply(afterReload(run.current, Date.now()))
    }
    const heartbeat = setInterval(() => {
      if (locked() || document.visibilityState !== 'visible') return
      run.current = { ...run.current, seenAt: Date.now() }
      storeRun(uid, assignmentId, run.current)
    }, HEARTBEAT_MS)

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      clearInterval(heartbeat)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', onPageShow)
      if (!locked()) save(beforeUnload(run.current, Date.now()))
    }
  }, [strict, fresh, save, send, uid, assignmentId])

  // Chặn kéo xuống để tải lại trang khi đang làm.
  useEffect(() => {
    const targets = [document.documentElement, document.body]
    targets.forEach((element) => (element.style.overscrollBehaviorY = 'contain'))
    return () => targets.forEach((element) => (element.style.overscrollBehaviorY = ''))
  }, [])

  // Hết hạn khi đang làm thì tự nộp phần đã làm.
  useEffect(() => {
    if (!dueAt || dueAt - Date.now() > MAX_TIMER_MS) return
    const timer = setTimeout(() => void send('deadline'), Math.max(0, dueAt - Date.now()))
    return () => clearTimeout(timer)
  }, [dueAt, send])

  function answer(id: string, value: string) {
    const next = { ...run.current.answers, [id]: value }
    run.current = { ...run.current, answers: next }
    setAnswers(next)
    storeRun(uid, assignmentId, run.current)
    clearTimeout(pushTimer.current)
    pushTimer.current = setTimeout(() => {
      if (!sending.current) pushRun(db, assignmentId, uid, run.current)
    }, PUSH_DELAY_MS)
  }

  if (status !== 'working') {
    return (
      <div className={`text-center ${card}`}>
        {status === 'sending' ? (
          <p role="status" className="text-lg font-semibold">
            Đang nộp và chấm bài…
          </p>
        ) : (
          <>
            <p role="alert" className={errorBox}>
              Bài phải nộp nhưng chưa gửi được: {error}
            </p>
            <button type="button" onClick={() => void send(run.current.must ?? 'deadline')} className={`mt-4 ${primaryButton}`}>
              Nộp lại
            </button>
          </>
        )}
      </div>
    )
  }

  const entry = entries[index]
  if (!entry) return <p className={errorBox}>Bài này chưa có câu hỏi. Hãy báo giáo viên.</p>
  const { section, question } = entry
  const isDone = (id: string) => Boolean(answers[id]?.trim())
  const missing = entries.filter((item) => !isDone(item.question.id)).length
  const last = index === entries.length - 1

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="min-w-0 truncate text-lg font-bold">{assignment.title}</h1>
        <p className="shrink-0 font-semibold">
          Câu {index + 1}/{entries.length}
        </p>
      </div>
      {dueAt && <p className="text-sm text-stone-600">Hạn nộp {formatDue(dueAt)}</p>}

      <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200">
        <div
          className="h-full rounded-full bg-brand"
          style={{ width: `${((entries.length - missing) / entries.length) * 100}%` }}
        />
      </div>

      {warned && (
        <div role="alert" className="mt-3 rounded-lg bg-brand p-3 text-white">
          <p className="font-bold">Em đã rời khỏi bài thi. Lần sau bài sẽ tự nộp</p>
          <button type="button" onClick={() => setWarned(false)} className="mt-1 font-semibold underline">
            Em hiểu rồi
          </button>
        </div>
      )}

      <section data-question className={`mt-4 ${card}`}>
        {section.part && <p className="text-sm font-bold text-brand-dark">{section.part}</p>}
        <p className="font-semibold italic">{section.instruction}</p>
        {section.passage && (
          <div className="mt-2 max-h-[45dvh] overflow-y-auto overscroll-contain rounded-lg bg-stone-50 p-3 whitespace-pre-line">
            {section.passage}
          </div>
        )}
        {question.prompt && (
          <p className="mt-3 text-lg break-words">
            <Marked text={question.prompt} />
          </p>
        )}
        {question.audioText && (
          <div className="mt-3">
            <ListenButton key={question.id} auth={auth} text={question.audioText} voice={question.voice} />
          </div>
        )}
        <div className="mt-4">
          <AnswerInput
            key={question.id}
            question={question}
            skill={section.skill}
            value={answers[question.id] ?? ''}
            onChange={(value) => answer(question.id, value)}
          />
        </div>
      </section>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
          className={`${secondaryButton} flex-1`}
        >
          Câu trước
        </button>
        {last ? (
          <button type="button" onClick={() => setAsking(true)} className={`${primaryButton} flex-1`}>
            Nộp bài
          </button>
        ) : (
          <button type="button" onClick={() => setIndex(index + 1)} className={`${primaryButton} flex-1`}>
            Câu tiếp
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className={`mt-3 ${errorBox}`}>
          {error}
        </p>
      )}

      <nav aria-label="Các câu" className="mt-6 grid grid-cols-6 gap-2 sm:grid-cols-10">
        {entries.map((item, i) => (
          <button
            key={item.question.id}
            type="button"
            aria-current={i === index}
            aria-label={`Câu ${i + 1}${isDone(item.question.id) ? ', đã làm' : ''}`}
            onClick={() => setIndex(i)}
            className={`rounded-lg border font-medium aria-[current=true]:ring-2 aria-[current=true]:ring-brand ${
              isDone(item.question.id) ? 'border-brand bg-brand-soft text-brand-dark' : 'border-stone-300 bg-white'
            }`}
          >
            {i + 1}
          </button>
        ))}
      </nav>
      {!last && (
        <button type="button" onClick={() => setAsking(true)} className={`${secondaryButton} mt-4 w-full`}>
          Nộp bài
        </button>
      )}

      {asking && (
        <Modal title="Nộp bài?" onClose={() => setAsking(false)}>
          <p className="mt-3">
            {missing ? `Em còn ${missing} câu chưa làm. ` : 'Em đã làm hết các câu. '}
            Nộp rồi thì không sửa được nữa.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={() => void send('student')} className={primaryButton}>
              Nộp luôn
            </button>
            <button type="button" onClick={() => setAsking(false)} className={secondaryButton}>
              Làm tiếp
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
