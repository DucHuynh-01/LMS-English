import type { Database } from 'firebase/database'
import { useState, type FormEvent } from 'react'
import { Modal } from '../../components/Modal'
import { errorBox, inputClass, primaryButton, quietButton, secondaryButton } from '../../components/ui'
import { cambridge, globalSuccess } from '../../lib/curriculum'
import { nameKey } from '../../lib/names'
import { newClassId, saveClass } from '../../lib/roster'
import { sortSlots, weekdays } from '../../lib/schedule'
import type { Roster, ScheduleSlot, Weekday } from '../../lib/types'

interface ClassFormProps {
  db: Database
  roster: Roster
  /** Có thì sửa lớp này, không có thì tạo lớp mới */
  classId?: string
  onClose: () => void
}

interface SlotDraft extends ScheduleSlot {
  key: number
}

let nextKey = 0
const newSlot = (): SlotDraft => ({ key: nextKey++, day: 1, start: '18:00', end: '19:30', room: '' })

export function ClassForm({ db, roster, classId, onClose }: ClassFormProps) {
  const current = classId ? roster.classes[classId] : undefined
  const [name, setName] = useState(current?.name ?? '')
  const [curriculumId, setCurriculumId] = useState(current?.curriculumId ?? '')
  const [slots, setSlots] = useState<SlotDraft[]>(() =>
    classId ? (roster.schedules[classId] ?? []).map((slot) => ({ ...slot, key: nextKey++ })) : [newSlot()],
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function changeSlot(key: number, change: Partial<ScheduleSlot>) {
    setSlots((old) => old.map((slot) => (slot.key === key ? { ...slot, ...change } : slot)))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const cleanName = name.replace(/\s+/g, ' ').trim()
    const sameName = Object.entries(roster.classes).some(
      ([id, item]) => id !== classId && nameKey(item.name) === nameKey(cleanName),
    )
    if (!cleanName) return setError('Hãy nhập tên lớp.')
    if (sameName) return setError(`Đã có lớp tên "${cleanName}". Hãy đặt tên khác.`)
    if (slots.some((slot) => slot.end <= slot.start)) return setError('Giờ kết thúc phải sau giờ bắt đầu.')

    setBusy(true)
    setError('')
    const message = await saveClass(
      db,
      classId ?? newClassId(db),
      { name: cleanName, curriculumId, createdAt: current?.createdAt ?? Date.now() },
      sortSlots(slots.map(({ day, start, end, room }) => ({ day, start, end, room: room?.trim() }))),
    )
    setBusy(false)
    if (message) setError(message)
    else onClose()
  }

  return (
    <Modal title={classId ? 'Sửa lớp' : 'Thêm lớp'} onClose={onClose} locked={busy}>
      <form onSubmit={(event) => void handleSubmit(event)} className="mt-4 space-y-4">
        <label className="block font-medium">
          Tên lớp
          <input
            required
            maxLength={50}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </label>

        <label className="block font-medium">
          Chương trình sách
          <select
            value={curriculumId}
            onChange={(event) => setCurriculumId(event.target.value)}
            className={inputClass}
          >
            <option value="">Chưa chọn</option>
            <optgroup label="Global Success">
              {globalSuccess.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Cambridge">
              {cambridge.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>

        <fieldset>
          <legend className="font-medium">Lịch học hằng tuần</legend>
          <div className="mt-2 space-y-3">
            {slots.map((slot, index) => (
              <div key={slot.key} className="grid grid-cols-2 gap-2 rounded-lg bg-stone-50 p-3">
                <select
                  aria-label={`Thứ, buổi ${index + 1}`}
                  value={slot.day}
                  onChange={(event) => changeSlot(slot.key, { day: Number(event.target.value) as Weekday })}
                  className={inputClass}
                >
                  {weekdays.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <input
                  aria-label={`Phòng, buổi ${index + 1}`}
                  placeholder="Phòng"
                  maxLength={50}
                  value={slot.room ?? ''}
                  onChange={(event) => changeSlot(slot.key, { room: event.target.value })}
                  className={inputClass}
                />
                <label className="min-w-0 text-sm text-stone-600">
                  Bắt đầu
                  <input
                    type="time"
                    required
                    value={slot.start}
                    onChange={(event) => changeSlot(slot.key, { start: event.target.value })}
                    className={inputClass}
                  />
                </label>
                <label className="min-w-0 text-sm text-stone-600">
                  Kết thúc
                  <input
                    type="time"
                    required
                    value={slot.end}
                    onChange={(event) => changeSlot(slot.key, { end: event.target.value })}
                    className={inputClass}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setSlots((old) => old.filter(({ key }) => key !== slot.key))}
                  className={`${quietButton} col-span-2 justify-self-start`}
                >
                  Bỏ buổi này
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setSlots((old) => [...old, newSlot()])}
            className={`${secondaryButton} mt-3`}
          >
            Thêm buổi học
          </button>
        </fieldset>

        {error && (
          <p role="alert" className={errorBox}>
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? 'Đang lưu…' : 'Lưu lớp'}
        </button>
      </form>
    </Modal>
  )
}
