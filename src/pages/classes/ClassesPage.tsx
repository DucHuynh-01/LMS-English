import { useState } from 'react'
import { Link, Route, Routes } from 'react-router'
import { Tabs } from '../../components/Tabs'
import { errorBox, primaryButton, secondaryButton } from '../../components/ui'
import { findCurriculum } from '../../lib/curriculum'
import type { FirebaseServices } from '../../lib/firebase'
import { useRoster } from '../../lib/roster'
import { formatSlot } from '../../lib/schedule'
import type { Roster } from '../../lib/types'
import { ClassDetail } from './ClassDetail'
import { ClassForm } from './ClassForm'
import { ImportDialog } from './ImportDialog'
import { MonthlyChanges } from './MonthlyChanges'
import { sortedClasses } from './rosterView'

const tabs = [
  { value: 'classes', label: 'Danh sách lớp' },
  { value: 'changes', label: 'Học sinh mới / nghỉ học' },
] as const

type Tab = (typeof tabs)[number]['value']

export function ClassesPage({ services }: { services: FirebaseServices }) {
  const { roster, failed } = useRoster(services.db)

  if (failed) {
    return (
      <>
        <h1 className="text-2xl font-bold">Lớp & học sinh</h1>
        <p role="alert" className={`mt-4 ${errorBox}`}>
          Không đọc được danh sách lớp. Kiểm tra đã Publish luật Database mới trên Firebase chưa, rồi tải lại trang.
        </p>
      </>
    )
  }
  if (!roster) return <p className="text-stone-600">Đang tải…</p>

  return (
    <Routes>
      <Route index element={<Overview services={services} roster={roster} />} />
      <Route path=":classId" element={<ClassDetail services={services} roster={roster} />} />
    </Routes>
  )
}

function Overview({ services, roster }: { services: FirebaseServices; roster: Roster }) {
  const [tab, setTab] = useState<Tab>('classes')
  const [dialog, setDialog] = useState<'class' | 'excel' | null>(null)

  const classes = sortedClasses(roster)
  const counts = new Map<string, number>()
  for (const { classId } of Object.values(roster.students)) counts.set(classId, (counts.get(classId) ?? 0) + 1)

  return (
    <>
      <h1 className="text-2xl font-bold">Lớp & học sinh</h1>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'changes' ? (
        <MonthlyChanges roster={roster} />
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => setDialog('class')} className={primaryButton}>
              Thêm lớp
            </button>
            <button type="button" onClick={() => setDialog('excel')} className={secondaryButton}>
              Nhập Excel
            </button>
          </div>
          {classes.length === 0 ? (
            <p className="mt-6 text-stone-600">Chưa có lớp nào. Thêm lớp, hoặc nhập Excel để tạo lớp theo file.</p>
          ) : (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {classes.map(([id, item]) => (
                <li key={id}>
                  <Link to={id} className="flex h-full items-start justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-xs hover:border-brand">
                    <span className="min-w-0">
                      <span className="text-lg font-bold">{item.name}</span>
                      <span className="block text-sm text-stone-600">
                        {findCurriculum(item.curriculumId)?.label ?? 'Chưa chọn chương trình sách'}
                      </span>
                      {(roster.schedules[id] ?? []).map((slot) => (
                        <span
                          key={`${slot.day}-${slot.start}-${slot.room ?? ''}`}
                          className="block text-sm text-stone-600"
                        >
                          {formatSlot(slot)}
                        </span>
                      ))}
                    </span>
                    <span className="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand-dark">{counts.get(id) ?? 0} em</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {dialog === 'class' && <ClassForm db={services.db} roster={roster} onClose={() => setDialog(null)} />}
      {dialog === 'excel' && (
        <ImportDialog db={services.db} roster={roster} source="excel" onClose={() => setDialog(null)} />
      )}
    </>
  )
}
