import { onValue, orderByChild, query, ref, startAt } from 'firebase/database'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Icon, type IconName } from '../../components/icons'
import { card, errorBox } from '../../components/ui'
import { formatDue, useAssignments } from '../../lib/assignments'
import type { FirebaseServices } from '../../lib/firebase'
import { useRoster } from '../../lib/roster'
import { weekdayOf } from '../../lib/schedule'
import { CLASSES_PATH, COMPOSE_PATH, RESULTS_PATH } from '../../lib/teacherPages'
import type { ScheduleSlot } from '../../lib/types'

/** Số bài đang mở hiện ở trang Tổng quan */
const OPEN_SHOWN = 6

function startOfToday(): number {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
}

function greeting(hour: number): string {
  if (hour < 11) return 'Chào buổi sáng'
  if (hour < 14) return 'Chào buổi trưa'
  if (hour < 18) return 'Chào buổi chiều'
  return 'Chào buổi tối'
}

/** Số bài nộp từ 0 giờ hôm nay. Chỉ tải bài nộp của hôm nay. */
function useSubmittedToday(services: FirebaseServices): number | null | 'failed' {
  const [count, setCount] = useState<number | null | 'failed'>(null)
  const today = startOfToday()
  useEffect(
    () =>
      onValue(
        query(ref(services.db, 'submissions'), orderByChild('submittedAt'), startAt(today)),
        (snapshot) => setCount(snapshot.size),
        () => setCount('failed'),
      ),
    [services.db, today],
  )
  return count
}

/** Buổi học đã xong, đang diễn ra hay chưa tới, so theo giờ "HH:mm" */
function lessonState(slot: ScheduleSlot, clock: string): { label: string; className: string } {
  if (slot.end <= clock) return { label: 'Đã xong', className: 'bg-stone-100 text-stone-600' }
  if (slot.start <= clock) return { label: 'Đang dạy', className: 'bg-brand text-white' }
  return { label: 'Sắp tới', className: 'bg-amber-100 text-amber-900' }
}

export function OverviewPage({ services, name }: { services: FirebaseServices; name: string }) {
  const { roster, failed: rosterFailed } = useRoster(services.db)
  const { assignments, failed: assignmentsFailed } = useAssignments(services.db)
  const submittedToday = useSubmittedToday(services)

  const now = new Date()
  const today = now.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

  if (rosterFailed || assignmentsFailed || submittedToday === 'failed') {
    return (
      <>
        <h1 className="text-2xl font-bold">Tổng quan</h1>
        <p className={`mt-4 ${errorBox}`}>Không đọc được dữ liệu. Kiểm tra đã Publish luật Database mới chưa.</p>
      </>
    )
  }

  // Bài gần hết hạn đứng trước, bài không có hạn đứng cuối.
  const open = assignments
    ? Object.entries(assignments)
        .filter(([, item]) => item.dueAt === undefined || item.dueAt > now.getTime())
        .sort(([, a], [, b]) => (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity) || b.createdAt - a.createdAt)
    : null
  const weekday = weekdayOf(now)
  const lessons = roster
    ? Object.entries(roster.schedules)
        .flatMap(([classId, slots]) =>
          // Firebase có thể trả danh sách dạng đối tượng.
          Object.values<ScheduleSlot>(slots ?? [])
            .filter((slot) => slot.day === weekday && roster.classes[classId])
            .map((slot) => ({ ...slot, className: roster.classes[classId]?.name ?? '' })),
        )
        .sort((a, b) => a.start.localeCompare(b.start) || a.className.localeCompare(b.className, 'vi', { numeric: true }))
    : null

  const stats: { label: string; value: number | null; to: string; icon: IconName; color: string }[] = [
    {
      label: 'Học sinh',
      value: roster ? Object.keys(roster.students).length : null,
      to: CLASSES_PATH,
      icon: 'classes',
      color: 'bg-brand-dark text-white',
    },
    {
      label: 'Lớp',
      value: roster ? Object.keys(roster.classes).length : null,
      to: CLASSES_PATH,
      icon: 'school',
      color: 'bg-sun text-brand-deep',
    },
    {
      label: 'Bài đang mở',
      value: open ? open.length : null,
      to: RESULTS_PATH,
      icon: 'exams',
      color: 'bg-sky-700 text-white',
    },
    {
      label: 'Bài nộp hôm nay',
      value: submittedToday,
      to: RESULTS_PATH,
      icon: 'inbox',
      color: 'bg-green-700 text-white',
    },
  ]

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-semibold text-brand-dark">Tổng quan</h1>
          <p className="mt-1 text-2xl font-bold text-balance sm:text-3xl">
            {greeting(now.getHours())}, {name}
          </p>
          <p className="mt-1 text-stone-600 first-letter:uppercase">{today}</p>
        </div>
        <Link
          to={COMPOSE_PATH}
          className="flex min-h-11 items-center gap-2 rounded-lg bg-brand px-4 font-semibold text-white hover:bg-brand-dark"
        >
          <Icon name="compose" />
          Soạn bài mới
        </Link>
      </div>

      <ul className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {stats.map(({ label, value, to, icon, color }) => (
          <li key={label}>
            <Link
              to={to}
              data-stat={label}
              className={`relative block h-full rounded-xl p-4 shadow-sm hover:brightness-95 sm:p-5 ${color}`}
            >
              <span className="block text-3xl font-bold tabular-nums sm:text-4xl">{value ?? '…'}</span>
              <span className="mt-1 block font-medium">{label}</span>
              <Icon name={icon} className="absolute top-4 right-4 size-7 opacity-80" />
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <section className={`min-w-0 ${card}`}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Bài đang mở</h2>
            <Link to={RESULTS_PATH} className="flex min-h-11 items-center font-medium text-brand-dark hover:underline">
              Xem kết quả
            </Link>
          </div>
          {!open || !roster ? (
            <p className="mt-1 text-stone-600">Đang tải…</p>
          ) : open.length === 0 ? (
            <p className="mt-1 text-stone-600">Không có bài nào đang mở.</p>
          ) : (
            <>
              <ul className="mt-1 divide-y divide-stone-200">
                {open.slice(0, OPEN_SHOWN).map(([id, item]) => (
                  <li key={id} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{item.title}</span>
                      <span className="block truncate text-sm text-stone-600">
                        {roster.classes[item.classId]?.name ?? 'Lớp đã xoá'}
                        {item.testMode ? ' · Kiểm tra' : ''}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-stone-100 px-3 py-1 text-sm text-stone-700">
                      {item.dueAt ? `Hạn ${formatDue(item.dueAt)}` : 'Không hạn'}
                    </span>
                  </li>
                ))}
              </ul>
              {open.length > OPEN_SHOWN && (
                <p className="mt-2 text-sm text-stone-600">Còn {open.length - OPEN_SHOWN} bài khác đang mở.</p>
              )}
            </>
          )}
        </section>

        <section className={`min-w-0 ${card}`}>
          <h2 className="flex min-h-11 items-center text-lg font-bold">Lịch dạy hôm nay</h2>
          {!lessons ? (
            <p className="mt-1 text-stone-600">Đang tải…</p>
          ) : lessons.length === 0 ? (
            <p className="mt-1 text-stone-600">Hôm nay không có lịch dạy.</p>
          ) : (
            <ul className="mt-1 space-y-2">
              {lessons.map((lesson, index) => {
                const state = lessonState(lesson, clock)
                return (
                  <li
                    key={index}
                    data-lesson
                    className="flex items-center justify-between gap-3 rounded-lg bg-brand-soft px-3 py-3"
                  >
                    <span className="min-w-0">
                      <span className="block font-bold tabular-nums">
                        {lesson.start}–{lesson.end}
                      </span>
                      <span className="block font-medium break-words">Lớp {lesson.className}</span>
                      {lesson.room && <span className="block text-sm text-stone-600">Phòng {lesson.room}</span>}
                    </span>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium ${state.className}`}>
                      {state.label}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
