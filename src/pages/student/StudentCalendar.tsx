import { useState } from 'react'
import { card, errorBox } from '../../components/ui'
import { weekdayOf, weekdays } from '../../lib/schedule'
import type { ScheduleSlot } from '../../lib/types'

const shortDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const arrowButton = 'w-11 rounded-lg text-xl hover:bg-stone-100'

/** Lịch tháng: hôm nay, ngày có buổi học và ngày hết hạn của bài chưa nộp. */
export function MonthCalendar({ slots, dues }: { slots: ScheduleSlot[]; dues: number[] }) {
  const [offset, setOffset] = useState(0)
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const classDays = new Set<number>(slots.map((slot) => slot.day))
  const dueDays = new Set(dues.map((due) => new Date(due).toDateString()))

  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">
          Tháng {first.getMonth() + 1}/{first.getFullYear()}
        </h2>
        <div className="flex">
          <button type="button" aria-label="Tháng trước" onClick={() => setOffset(offset - 1)} className={arrowButton}>
            ‹
          </button>
          <button type="button" aria-label="Tháng sau" onClick={() => setOffset(offset + 1)} className={arrowButton}>
            ›
          </button>
        </div>
      </div>
      <div aria-hidden="true" className="mt-2 grid grid-cols-7 text-center text-sm text-stone-600">
        {shortDays.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <ol className="mt-1 grid grid-cols-7 gap-y-1 text-center">
        {Array.from({ length: count }, (_, index) => {
          const date = new Date(first.getFullYear(), first.getMonth(), index + 1)
          const today = date.toDateString() === now.toDateString()
          return (
            <li key={index} style={index === 0 ? { gridColumnStart: weekdayOf(date) } : undefined}>
              <span
                aria-current={today ? 'date' : undefined}
                className={`mx-auto grid size-8 place-items-center rounded-full tabular-nums ${
                  today ? 'bg-brand font-bold text-white' : ''
                }`}
              >
                {index + 1}
              </span>
              <span className="flex h-2 items-center justify-center gap-1">
                {classDays.has(weekdayOf(date)) && (
                  <span className="size-1.5 rounded-full bg-sky-600">
                    <span className="sr-only">Có buổi học</span>
                  </span>
                )}
                {dueDays.has(date.toDateString()) && (
                  <span className="size-1.5 rounded-full bg-amber-500">
                    <span className="sr-only">Hạn nộp bài</span>
                  </span>
                )}
              </span>
            </li>
          )
        })}
      </ol>
      <p aria-hidden="true" className="mt-3 flex flex-wrap gap-x-4 text-sm text-stone-600">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-sky-600" /> Buổi học
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-amber-500" /> Hạn nộp bài
        </span>
      </p>
    </section>
  )
}

interface WeekScheduleProps {
  className: string
  slots: ScheduleSlot[] | null
  failed: boolean
}

/** Các buổi học trong tuần của lớp */
export function WeekSchedule({ className, slots, failed }: WeekScheduleProps) {
  const today = weekdayOf(new Date())
  return (
    <section className={card}>
      <h2 className="text-lg font-bold">Buổi học trong tuần</h2>
      {className && <p className="text-sm text-stone-600">Lớp {className}</p>}
      {failed ? (
        <p className={`mt-3 ${errorBox}`}>Chưa tải được lịch học. Hãy báo giáo viên.</p>
      ) : !slots ? (
        <p className="mt-2 text-stone-600">Đang tải…</p>
      ) : slots.length === 0 ? (
        <p className="mt-2 text-stone-600">Lớp chưa có lịch học.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {slots.map((slot, index) => (
            <li
              key={index}
              className={`flex items-center justify-between gap-3 rounded-lg p-3 ${
                slot.day === today ? 'bg-amber-100' : 'bg-sky-50'
              }`}
            >
              <span>
                <span className="block font-semibold">{weekdays.find(({ value }) => value === slot.day)?.label}</span>
                <span className="block text-sm text-stone-700 tabular-nums">
                  {slot.start}–{slot.end}
                  {slot.room && ` · Phòng ${slot.room}`}
                </span>
              </span>
              {slot.day === today && (
                <span className="shrink-0 rounded-full bg-white px-3 py-1 text-sm font-medium text-amber-900">Hôm nay</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
