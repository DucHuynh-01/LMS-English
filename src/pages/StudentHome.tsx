import { Link } from 'react-router'
import { Icon } from '../components/icons'
import { card, errorBox, listCard } from '../components/ui'
import { formatDue, normalizeAssignment } from '../lib/assignments'
import type { FirebaseServices } from '../lib/firebase'
import { allQuestions } from '../lib/lesson'
import { useOwnClass, useStudentWork } from '../lib/studentWork'
import type { StudentWorkItem } from '../lib/types'
import { MonthCalendar, WeekSchedule } from './student/StudentCalendar'

interface StudentPageProps {
  services: FirebaseServices
  uid: string
  classId: string
}

/** Số bài đã xong hiện ở trang đầu */
const DONE_SHOWN = 3

const loadError = <p className={`mt-4 ${errorBox}`}>Chưa tải được bài. Hãy báo giáo viên.</p>
const loading = <p className="mt-4 text-stone-600">Đang tải…</p>

const isOpen = ({ state }: StudentWorkItem) => state !== 'done' && state !== 'overdue'

/** Bài được làm lại thì không còn tính hạn cũ. */
const dueOf = ({ state, assignment }: StudentWorkItem) => (state === 'redo' ? undefined : assignment.dueAt)

const openDues = (items: StudentWorkItem[] | null) =>
  (items ?? []).filter(isOpen).flatMap((item) => dueOf(item) ?? [])

export function StudentHome({ services: { db }, uid, classId, name }: StudentPageProps & { name: string }) {
  const { items, failed } = useStudentWork(db, uid, classId)
  const own = useOwnClass(db, classId)

  // Bài gần hết hạn đứng trước, bài không có hạn đứng cuối.
  const todo = items?.filter(isOpen).sort((a, b) => (dueOf(a) ?? Number.MAX_VALUE) - (dueOf(b) ?? Number.MAX_VALUE))
  const finished = items?.filter((item) => !isOpen(item)) ?? []

  return (
    <>
      <p className="font-semibold text-brand-dark">Chào {name}!</p>
      <h1 className="text-2xl font-bold sm:text-3xl">Bài tập của em</h1>
      {failed ? (
        loadError
      ) : !todo ? (
        loading
      ) : (
        <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-4">
            <section className={card}>
              <h2 className="text-lg font-bold">Cần làm{todo.length > 0 && ` (${todo.length})`}</h2>
              {todo.length === 0 ? (
                <p className="mt-2 text-stone-600">
                  {finished.length ? 'Em không còn bài nào cần làm.' : 'Hiện chưa có bài tập nào.'}
                </p>
              ) : (
                <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                  {todo.map((item) => (
                    <WorkCard key={item.id} item={item} />
                  ))}
                </ul>
              )}
            </section>
            {finished.length > 0 && (
              <section>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-bold">Kết quả gần đây</h2>
                  <Link to="/hs/ket-qua" className="flex min-h-11 items-center font-medium text-brand-dark hover:underline">
                    Xem tất cả
                  </Link>
                </div>
                <FinishedList items={finished.slice(0, DONE_SHOWN)} />
              </section>
            )}
          </div>
          {/* Trên điện thoại, phần này nằm ở mục Lịch học. */}
          <div className="hidden space-y-4 lg:block">
            <MonthCalendar slots={own.slots ?? []} dues={openDues(items)} />
            <WeekSchedule className={own.name} slots={own.slots} failed={own.failed} />
          </div>
        </div>
      )}
    </>
  )
}

export function StudentSchedule({ services: { db }, uid, classId }: StudentPageProps) {
  const { items } = useStudentWork(db, uid, classId)
  const own = useOwnClass(db, classId)
  return (
    <>
      <h1 className="text-2xl font-bold sm:text-3xl">Lịch học</h1>
      <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
        <WeekSchedule className={own.name} slots={own.slots} failed={own.failed} />
        <MonthCalendar slots={own.slots ?? []} dues={openDues(items)} />
      </div>
    </>
  )
}

export function StudentResults({ services: { db }, uid, classId }: StudentPageProps) {
  const { items, failed } = useStudentWork(db, uid, classId)
  const finished = items?.filter((item) => !isOpen(item))
  return (
    <>
      <h1 className="text-2xl font-bold sm:text-3xl">Kết quả</h1>
      {failed ? (
        loadError
      ) : !finished ? (
        loading
      ) : finished.length === 0 ? (
        <p className={`mt-5 text-stone-600 ${card}`}>Em chưa có kết quả nào.</p>
      ) : (
        <div className="mt-5">
          <FinishedList items={finished} />
        </div>
      )}
    </>
  )
}

function lookOf({ state, assignment }: StudentWorkItem) {
  if (state === 'doing') return { label: 'Đang làm dở', action: 'Làm tiếp', color: 'bg-orange-100', accent: 'text-orange-900' }
  if (state === 'redo') return { label: 'Được làm lại', action: 'Làm lại', color: 'bg-violet-100', accent: 'text-violet-900' }
  if (assignment.testMode) return { label: 'Chưa làm', action: 'Vào kiểm tra', color: 'bg-rose-100', accent: 'text-rose-900' }
  return { label: 'Chưa làm', action: 'Làm bài', color: 'bg-sky-100', accent: 'text-sky-900' }
}

function WorkCard({ item }: { item: StudentWorkItem }) {
  const { id, assignment } = item
  const { label, action, color, accent } = lookOf(item)
  const dueAt = dueOf(item)
  return (
    <li>
      <Link to={`/hs/bai/${id}`} className={`flex h-full flex-col rounded-xl p-4 hover:brightness-95 ${color}`}>
        <span className={`flex items-center justify-between gap-2 text-sm font-semibold ${accent}`}>
          {assignment.testMode ? 'Kiểm tra' : 'Bài tập'}
          <span className="rounded-full bg-white px-3 py-1">{label}</span>
        </span>
        <span className="mt-3 text-lg leading-snug font-bold break-words">{assignment.title}</span>
        <span className="mt-1 text-sm text-stone-700">
          {allQuestions(normalizeAssignment(assignment).sections).length} câu
        </span>
        <span className="mt-1 mb-4 flex items-center gap-1.5 text-sm text-stone-700">
          <Icon name="clock" className="size-4" />
          {dueAt ? `Hạn nộp ${formatDue(dueAt)}` : 'Không có hạn nộp'}
        </span>
        <span className="mt-auto flex min-h-11 items-center justify-center rounded-lg bg-brand px-4 font-semibold text-white">
          {action}
        </span>
      </Link>
    </li>
  )
}

function FinishedList({ items }: { items: StudentWorkItem[] }) {
  return (
    <ul className={listCard}>
      {items.map(({ id, assignment, submission }) => (
        <li key={id}>
          <Link to={`/hs/bai/${id}`} className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0">
              <span className="block font-semibold break-words">{assignment.title}</span>
              <span className="block text-sm text-stone-600">
                {submission
                  ? `Đúng ${submission.correct}/${submission.total} câu${submission.pending ? ' · còn câu chờ chấm' : ''}`
                  : assignment.dueAt && `Hạn nộp ${formatDue(assignment.dueAt)}`}
              </span>
            </span>
            <span
              className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${
                submission ? 'bg-emerald-100 text-emerald-900' : 'bg-brand-soft text-brand-dark'
              }`}
            >
              {submission ? `${submission.score} điểm` : '0 điểm (quá hạn)'}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
