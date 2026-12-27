import { useState, type FormEvent } from 'react'
import { assignmentLink, createAssignment, zaloMessage } from '../lib/assignments'
import type { FirebaseServices } from '../lib/firebase'
import { useRoster } from '../lib/roster'
import type { Section } from '../lib/types'
import { sortedClasses, studentsOfClass } from '../pages/classes/rosterView'
import { CopyButton } from './CopyButton'
import { Modal } from './Modal'
import { errorBox, inputClass, primaryButton } from './ui'

interface AssignDialogProps {
  services: FirebaseServices
  title: string
  sections: Section[]
  classId?: string
  onClose: () => void
}

/** Giá trị cho ô datetime-local theo giờ máy */
function localInput(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function defaultDue(): string {
  const date = new Date()
  date.setDate(date.getDate() + 3)
  date.setHours(21, 0, 0, 0)
  return localInput(date)
}

export function AssignDialog({ services, title, sections, classId: startClassId = '', onClose }: AssignDialogProps) {
  const { roster, failed } = useRoster(services.db)
  const [name, setName] = useState(title)
  const [classId, setClassId] = useState(startClassId)
  const [everyone, setEveryone] = useState(true)
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [due, setDue] = useState(defaultDue)
  const [testMode, setTestMode] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ id: string; message: string } | null>(null)

  const students = roster && classId ? studentsOfClass(roster, classId) : []

  async function submit(event: FormEvent) {
    event.preventDefault()
    const targetIds = everyone ? [] : students.map(([id]) => id).filter((id) => picked[id])
    if (!roster?.classes[classId]) return setError('Hãy chọn lớp.')
    if (!everyone && !targetIds.length) return setError('Hãy chọn ít nhất một học sinh.')
    const dueAt = due ? new Date(due).getTime() : undefined
    if (dueAt && dueAt <= Date.now()) return setError('Hạn nộp phải sau bây giờ.')

    setBusy(true)
    setError('')
    const result = await createAssignment(services.db, {
      title: name.trim() || title,
      classId,
      targetIds,
      dueAt,
      testMode,
      sections,
    })
    setBusy(false)
    if ('error' in result) return setError(result.error)
    const message = zaloMessage(
      result.id,
      { title: name.trim() || title, dueAt, audience: everyone ? classId : undefined },
      roster.classes[classId].name,
    )
    setDone({ id: result.id, message })
  }

  if (done) {
    return (
      <Modal title="Đã giao bài" onClose={onClose}>
        <p className="mt-3 break-all">
          Link: <span className="font-medium">{assignmentLink(done.id)}</span>
        </p>
        <pre className="mt-3 rounded-lg bg-stone-50 p-3 font-sans break-words whitespace-pre-wrap">{done.message}</pre>
        <div className="mt-3">
          <CopyButton text={done.message} label="Sao chép tin nhắn gửi nhóm Zalo" />
        </div>
      </Modal>
    )
  }

  return (
    <Modal title="Giao bài" onClose={onClose} locked={busy}>
      {failed && <p className={`mt-3 ${errorBox}`}>Không đọc được danh sách lớp.</p>}
      <form onSubmit={(event) => void submit(event)} className="mt-4 space-y-4">
        <label className="block font-medium">
          Tiêu đề
          <input required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </label>
        <label className="block font-medium">
          Lớp
          <select
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value)
              setPicked({})
            }}
            className={inputClass}
          >
            <option value="">Chọn lớp</option>
            {roster &&
              sortedClasses(roster).map(([id, item]) => (
                <option key={id} value={id}>
                  {item.name}
                </option>
              ))}
          </select>
        </label>
        <fieldset>
          <legend className="font-medium">Giao cho</legend>
          {[
            { value: true, label: 'Cả lớp' },
            { value: false, label: 'Chọn từng học sinh' },
          ].map((option) => (
            <label key={option.label} className="mr-5 inline-flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="audience"
                checked={everyone === option.value}
                onChange={() => setEveryone(option.value)}
                className="size-5 min-h-0 accent-brand"
              />
              {option.label}
            </label>
          ))}
          {!everyone && (
            <ul className="max-h-52 overflow-y-auto rounded-lg border border-stone-300 px-3">
              {students.length === 0 && <li className="py-2 text-stone-600">Lớp chưa có học sinh.</li>}
              {students.map(([id, student]) => (
                <li key={id}>
                  <label className="flex min-h-11 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={picked[id] ?? false}
                      onChange={(e) => setPicked((old) => ({ ...old, [id]: e.target.checked }))}
                      className="size-5 min-h-0 shrink-0 accent-brand"
                    />
                    {student.name}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <label className="block font-medium">
          Hạn nộp
          <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className={inputClass} />
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            checked={testMode}
            onChange={(e) => setTestMode(e.target.checked)}
            className="size-5 min-h-0 shrink-0 accent-brand"
          />
          <span>Chế độ kiểm tra (bật chống gian lận)</span>
        </label>
        {testMode && (
          <p className="text-sm text-stone-600">
            Rời trang từ 3 giây: lần đầu cảnh báo, lần hai tự nộp. Tải lại trang được tối đa 5 lần.
          </p>
        )}
        {error && (
          <p role="alert" className={errorBox}>
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? 'Đang giao…' : 'Giao bài'}
        </button>
      </form>
    </Modal>
  )
}
