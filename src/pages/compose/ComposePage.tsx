import { useEffect, useState, type FormEvent } from 'react'
import { AssignDialog } from '../../components/AssignDialog'
import { CopyButton } from '../../components/CopyButton'
import { PlanEditor } from '../../components/PlanEditor'
import { Tabs } from '../../components/Tabs'
import { card, errorBox, inputClass, listCard, noteBox, primaryButton, secondaryButton } from '../../components/ui'
import { formatDue, useAssignments, zaloMessage } from '../../lib/assignments'
import { auditExam, composePlan } from '../../lib/compose'
import { cambridge, findCurriculum, globalSuccess } from '../../lib/curriculum'
import type { FirebaseServices } from '../../lib/firebase'
import {
  allQuestions,
  lessonInstructions,
  lessonSkills,
  levelLabels,
  normalizeLessonPlan,
  planSections,
  skillLabels,
} from '../../lib/lesson'
import { useRoster } from '../../lib/roster'
import type { Curriculum, LessonPlan, Level, Skill } from '../../lib/types'
import { sortedClasses } from '../classes/rosterView'
import { WordImporter } from './WordImporter'

interface Draft {
  plan: LessonPlan
  classId: string
  level: Level
  context: string
}

const DRAFT_KEY = 'compose-draft'

/** Giữ bài đang soạn khi lỡ tải lại trang */
function loadDraft(): Draft | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as Draft | null
    return draft && { ...draft, plan: normalizeLessonPlan(draft.plan) }
  } catch {
    return null
  }
}

const unitsOf = (curriculum: Curriculum) =>
  curriculum.program === 'global-success'
    ? curriculum.units.map((unit, index) => `Unit ${index + 1}: ${unit}`)
    : curriculum.topics

export function ComposePage({ services }: { services: FirebaseServices }) {
  const [tab, setTab] = useState<'compose' | 'word' | 'assigned'>('compose')
  return (
    <>
      <h1 className="text-2xl font-bold">Soạn & giao bài</h1>
      <Tabs
        tabs={[
          { value: 'compose', label: 'Soạn bài' },
          { value: 'word', label: 'Nhập từ Word' },
          { value: 'assigned', label: 'Bài đã giao' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'compose' && <Composer services={services} />}
      {tab === 'word' && <WordImporter services={services} />}
      {tab === 'assigned' && <AssignedList services={services} />}
    </>
  )
}

function Composer({ services }: { services: FirebaseServices }) {
  const { roster, failed } = useRoster(services.db)
  const [draft, setDraft] = useState(loadDraft)
  const [classId, setClassId] = useState(draft?.classId ?? '')
  const [curriculumId, setCurriculumId] = useState('')
  const [unit, setUnit] = useState(0)
  const [skills, setSkills] = useState<Skill[]>(['vocab', 'grammar'])
  const [total, setTotal] = useState('10')
  const [level, setLevel] = useState<Level>(draft?.level ?? 'medium')
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')
  const [assigning, setAssigning] = useState(false)

  useEffect(() => {
    if (draft) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  }, [draft])

  const curriculum = findCurriculum(curriculumId || roster?.classes[classId]?.curriculumId)
  const units = curriculum ? unitsOf(curriculum) : []
  const count = Number(total)

  async function compose(event: FormEvent) {
    event.preventDefault()
    if (!curriculum) return setError('Hãy chọn lớp và chương trình sách.')
    if (!skills.length) return setError('Hãy chọn ít nhất một dạng bài.')
    if (!Number.isInteger(count) || count < 1 || count > 50) return setError('Số câu từ 1 đến 50.')

    const topic = units[unit] ?? units[0] ?? ''
    const context = `${curriculum.label}, ${topic}`
    const items = planSections(count, lessonSkills.filter((skill) => skills.includes(skill))).map((item) => ({
      ...item,
      instruction: lessonInstructions[item.skill],
    }))

    setError('')
    setWarning('')
    try {
      const result = await composePlan(services.auth, topic, items, level, context, setProgress)
      setDraft({ plan: result.plan, classId, level, context })
      setWarning(result.warning)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Chưa soạn được bài.')
    }
    setProgress('')
  }

  async function auditAgain() {
    if (!draft) return
    setWarning('')
    const result = await auditExam(services.auth, draft.plan, draft.level, draft.context, setProgress)
    setDraft({ ...draft, plan: result.plan })
    setWarning(result.warning)
    setProgress('')
  }

  if (failed) return <p className={`mt-4 ${errorBox}`}>Không đọc được danh sách lớp. Kiểm tra luật Database.</p>
  if (!roster) return <p className="mt-4 text-stone-600">Đang tải…</p>

  return (
    <>
      <form onSubmit={(event) => void compose(event)} className={`mt-4 grid max-w-2xl gap-4 sm:grid-cols-2 ${card}`}>
        <label className="block font-medium">
          Lớp
          <select
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value)
              setCurriculumId('')
              setUnit(0)
            }}
            className={inputClass}
          >
            <option value="">Chọn lớp</option>
            {sortedClasses(roster).map(([id, item]) => (
              <option key={id} value={id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block font-medium">
          Chương trình sách
          <select
            value={curriculum?.id ?? ''}
            onChange={(e) => {
              setCurriculumId(e.target.value)
              setUnit(0)
            }}
            className={inputClass}
          >
            <option value="">Chưa chọn</option>
            {[...globalSuccess, ...cambridge].map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="block font-medium sm:col-span-2">
          {curriculum?.program === 'cambridge' ? 'Chủ đề' : 'Unit'}
          <select value={unit} onChange={(e) => setUnit(Number(e.target.value))} className={inputClass}>
            {units.map((label, index) => (
              <option key={label} value={index}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="sm:col-span-2">
          <legend className="font-medium">Dạng bài</legend>
          <div className="grid grid-cols-2 sm:grid-cols-3">
            {lessonSkills.map((skill) => (
              <label key={skill} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={skills.includes(skill)}
                  onChange={(e) =>
                    setSkills((old) => (e.target.checked ? [...old, skill] : old.filter((item) => item !== skill)))
                  }
                  className="size-5 min-h-0 shrink-0 accent-brand"
                />
                {skillLabels[skill]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block font-medium">
          Tổng số câu
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={50}
            value={total}
            onChange={(e) => setTotal(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block font-medium">
          Mức độ
          <select value={level} onChange={(e) => setLevel(e.target.value as Level)} className={inputClass}>
            {Object.entries(levelLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={progress !== ''} className={`${primaryButton} sm:col-span-2`}>
          {progress || (draft ? 'Soạn bài mới (thay bài đang xem)' : 'Soạn bài')}
        </button>
      </form>

      {error && (
        <p role="alert" className={`mt-4 max-w-xl ${errorBox}`}>
          {error}
        </p>
      )}

      {draft && (
        <div className="mt-8 max-w-3xl">
          <h2 className="text-xl font-bold">{draft.context}</h2>
          <p className="mt-1">
            <b>{allQuestions(draft.plan.sections).length} câu</b> ·{' '}
            {draft.plan.audited ? 'Đã soát đề ✓' : 'Chưa soát đề'}
          </p>
          {warning && <p className={`mt-2 ${noteBox}`}>{warning}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setAssigning(true)} className={primaryButton}>
              Giao bài
            </button>
            {!draft.plan.audited && (
              <button type="button" disabled={progress !== ''} onClick={() => void auditAgain()} className={secondaryButton}>
                Soát lại
              </button>
            )}
          </div>
          <div className="mt-6">
            <PlanEditor
              services={services}
              plan={draft.plan}
              level={draft.level}
              context={draft.context}
              onChange={(plan) => setDraft({ ...draft, plan })}
            />
          </div>
        </div>
      )}

      {assigning && draft && (
        <AssignDialog
          services={services}
          title={draft.plan.title}
          sections={draft.plan.sections}
          classId={draft.classId}
          onClose={() => setAssigning(false)}
        />
      )}
    </>
  )
}

function AssignedList({ services: { db } }: { services: FirebaseServices }) {
  const { assignments, failed } = useAssignments(db)
  const { roster } = useRoster(db)

  if (failed) return <p className={`mt-4 ${errorBox}`}>Không đọc được bài đã giao. Kiểm tra luật Database.</p>
  if (!assignments || !roster) return <p className="mt-4 text-stone-600">Đang tải…</p>

  const list = Object.entries(assignments).sort(([, a], [, b]) => b.createdAt - a.createdAt)
  if (!list.length) return <p className="mt-4 text-stone-600">Chưa giao bài nào.</p>

  return (
    <ul className={`mt-4 ${listCard}`}>
      {list.map(([id, item]) => {
        const className = roster.classes[item.classId]?.name ?? 'Lớp đã xoá'
        const targets = Object.keys(item.targetStudentIds ?? {}).length
        return (
          <li key={id} className="py-3 sm:flex sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <p className="font-medium">{item.title}</p>
              <p className="text-sm text-stone-600">
                {className} · {targets ? `${targets} em` : 'Cả lớp'} · {allQuestions(item.sections).length} câu
                {item.dueAt ? ` · Hạn ${formatDue(item.dueAt)}` : ''}
                {item.testMode ? ' · Kiểm tra' : ''}
              </p>
            </div>
            <div className="mt-2 shrink-0 sm:mt-0">
              <CopyButton text={zaloMessage(id, item, className)} label="Sao chép tin nhắn" />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
