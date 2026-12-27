import { useState } from 'react'
import { listCard, secondaryButton } from '../../components/ui'
import type { Roster, Student } from '../../lib/types'

interface Entry {
  id: string
  student: Student
  at: number
}

/** Học sinh mới và nghỉ học trong một tháng. Cố ý không có nút khôi phục. */
export function MonthlyChanges({ roster }: { roster: Roster }) {
  const [month, setMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  const start = month.getTime()
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 1).getTime()
  const inMonth = ({ at }: Entry) => at >= start && at < end
  const byDate = (a: Entry, b: Entry) => b.at - a.at

  const deleted = Object.entries(roster.deleted)
  // Em vào rồi nghỉ ngay trong tháng vẫn tính là học sinh mới của tháng đó.
  const joined = [...Object.entries(roster.students), ...deleted]
    .map(([id, student]) => ({ id, student, at: student.createdAt }))
    .filter(inMonth)
    .sort(byDate)
  const left = deleted
    .map(([id, student]) => ({ id, student, at: student.deletedAt }))
    .filter(inMonth)
    .sort(byDate)

  const move = (step: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + step, 1))

  const renderList = (title: string, entries: Entry[], emptyText: string) => (
    <section>
      <h2 className="text-lg font-bold">
        {title} ({entries.length})
      </h2>
      {entries.length === 0 ? (
        <p className="mt-2 text-stone-600">{emptyText}</p>
      ) : (
        <ul className={`mt-2 ${listCard}`}>
          {entries.map(({ id, student, at }) => (
            <li key={id} className="flex justify-between gap-4 py-2">
              <span className="min-w-0">
                {student.name}
                <span className="block text-sm text-stone-600">
                  {roster.classes[student.classId]?.name ?? 'Lớp đã xoá'} · {student.username}
                </span>
              </span>
              <time dateTime={new Date(at).toISOString()} className="shrink-0 text-stone-600">
                {new Date(at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  return (
    <>
      <div className="mt-4 flex items-center gap-2">
        <button type="button" aria-label="Tháng trước" onClick={() => move(-1)} className={secondaryButton}>
          ←
        </button>
        <p aria-live="polite" className="min-w-32 text-center font-semibold">
          Tháng {month.getMonth() + 1}/{month.getFullYear()}
        </p>
        <button type="button" aria-label="Tháng sau" onClick={() => move(1)} className={secondaryButton}>
          →
        </button>
      </div>
      <div className="mt-6 grid gap-8 md:grid-cols-2">
        {renderList('Học sinh mới', joined, 'Không có học sinh mới trong tháng này.')}
        {renderList('Nghỉ học', left, 'Không có em nào nghỉ trong tháng này.')}
      </div>
    </>
  )
}
