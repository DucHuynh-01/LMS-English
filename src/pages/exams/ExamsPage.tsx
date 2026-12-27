import { useState } from 'react'
import { Link, Route, Routes } from 'react-router'
import { Tabs } from '../../components/Tabs'
import { card, errorBox } from '../../components/ui'
import { periods, specialExams, useExams } from '../../lib/exams'
import type { FirebaseServices } from '../../lib/firebase'
import { levelLabels } from '../../lib/lesson'
import { EXAMS_PATH } from '../../lib/teacherPages'
import type { Exam, Level } from '../../lib/types'
import { ExamDetail } from './ExamDetail'

const levels = Object.entries(levelLabels).map(([value, label]) => ({ value: value as Level, label }))
const LEVEL_KEY = 'exam-level'

export function ExamsPage({ services }: { services: FirebaseServices }) {
  const { exams, failed } = useExams(services.db)

  if (failed) return <p className={errorBox}>Không đọc được bộ đề. Kiểm tra đã Publish luật Database mới chưa.</p>
  if (!exams) return <p className="text-stone-600">Đang tải…</p>

  return (
    <Routes>
      <Route index element={<Grid exams={exams} />} />
      <Route path=":examId" element={<ExamDetail services={services} exams={exams} />} />
    </Routes>
  )
}

function Grid({ exams }: { exams: Record<string, Exam> }) {
  const [level, setLevel] = useState<Level>(() => (sessionStorage.getItem(LEVEL_KEY) as Level | null) ?? 'basic')

  const cell = (id: string, text: string, label: string) => (
    <Link
      to={`${EXAMS_PATH}/${id}-${level}`}
      aria-label={`${label}${exams[`${id}-${level}`] ? ', đã soạn' : ''}`}
      className={`flex min-h-11 items-center justify-center rounded-lg border px-2 text-center font-medium ${
        exams[`${id}-${level}`] ? 'border-brand bg-brand-soft text-brand-dark' : 'border-stone-300 hover:bg-stone-50'
      }`}
    >
      {text}
      {exams[`${id}-${level}`] && ' ✓'}
    </Link>
  )

  return (
    <>
      <h1 className="text-2xl font-bold">Bộ đề thi</h1>
      <Tabs
        tabs={levels}
        value={level}
        onChange={(value) => {
          sessionStorage.setItem(LEVEL_KEY, value)
          setLevel(value)
        }}
      />
      <div className={`mt-4 max-w-3xl space-y-2 ${card} max-sm:p-3`}>
        {Array.from({ length: 12 }, (_, index) => index + 1).map((grade) => (
          <div key={grade} className="grid grid-cols-[3.5rem_repeat(4,1fr)] items-center gap-2">
            <span className="font-semibold">Lớp {grade}</span>
            {periods.map((period) => (
              <span key={period.value}>
                {cell(`g${grade}-${period.value}`, period.short, `Lớp ${grade}, ${period.label}`)}
              </span>
            ))}
          </div>
        ))}
        <div className="grid gap-2 pt-3 sm:grid-cols-2">
          {specialExams.map((item) => (
            <span key={item.value}>{cell(item.value, item.label, item.label)}</span>
          ))}
        </div>
      </div>
      <p className="mt-3 text-sm text-stone-600">GK = giữa học kì, CK = cuối học kì. Ô có dấu ✓ là đã soạn.</p>
    </>
  )
}
