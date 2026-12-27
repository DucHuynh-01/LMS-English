import { useEffect, useState, type ChangeEvent } from 'react'
import { AssignDialog } from '../../components/AssignDialog'
import { PlanEditor } from '../../components/PlanEditor'
import { card, errorBox, inputClass, noteBox, primaryButton } from '../../components/ui'
import { readDocx } from '../../lib/docx'
import type { FirebaseServices } from '../../lib/firebase'
import { allQuestions, normalizeLessonPlan } from '../../lib/lesson'
import type { WordImport } from '../../lib/types'
import { importProblem, parseWord } from '../../lib/wordImport'

const DRAFT_KEY = 'word-draft'

const SAMPLE = `Read the passage and choose the correct answer.
(Đoạn văn bài đọc, nếu có)

Câu 1: Where does Mai live?
A. Hanoi
B. Hue
C. Da Nang
D. Can Tho
Đáp án: B`

/** Giữ bài vừa nhập khi lỡ tải lại trang */
function loadDraft(): WordImport | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as WordImport | null
    return draft && { ...draft, plan: normalizeLessonPlan(draft.plan) }
  } catch {
    return null
  }
}

export function WordImporter({ services }: { services: FirebaseServices }) {
  const [draft, setDraft] = useState(loadDraft)
  const [error, setError] = useState('')
  const [assigning, setAssigning] = useState(false)

  useEffect(() => {
    if (draft) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  }, [draft])

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    setError('')
    const result = await readDocx(file)
    // Để chọn lại đúng file đó sau khi sửa trong Word.
    input.value = ''
    if (!result.ok) return setError(result.error)
    const imported = parseWord(result.lines, file.name.replace(/\.docx$/i, '').slice(0, 150))
    if (!allQuestions(imported.plan.sections).length) {
      return setError('Không thấy câu hỏi nào. Mỗi câu cần bắt đầu bằng "Câu 1:", "Câu 2:"… như mẫu.')
    }
    setDraft(imported)
  }

  const questions = draft ? allQuestions(draft.plan.sections) : []
  const broken = questions.filter((question) => importProblem(question))
  // Câu đã sửa xong thì chỉ còn giữ lời nhắc về hình.
  const notes = Object.fromEntries(
    questions.flatMap(({ id, ...question }) => {
      const note = draft?.notes[id]
      const problem = importProblem({ id, ...question })
      if (problem) return [[id, note || `Cần sửa: ${problem}.`]]
      return note?.includes('có hình') ? [[id, 'Câu này có hình hoặc công thức trong file, app chưa hiện được.']] : []
    }),
  )

  return (
    <>
      <div className={`mt-4 max-w-2xl ${card}`}>
        <label className="block font-medium">
          Chọn file Word (.docx)
          <input type="file" accept=".docx" onChange={(event) => void pick(event)} className={`${inputClass} py-2`} />
        </label>
        <p className="mt-2 text-sm text-stone-600">
          File được đọc ngay trên máy này, không dùng lượt AI.{draft && ' Chọn file khác sẽ thay bài đang xem.'}
        </p>
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-brand-dark">Xem mẫu file</summary>
          <pre className="rounded-lg bg-stone-50 p-3 font-sans whitespace-pre-wrap">{SAMPLE}</pre>
        </details>
      </div>

      {error && (
        <p role="alert" className={`mt-4 max-w-2xl ${errorBox}`}>
          {error}
        </p>
      )}

      {draft && (
        <div className="mt-8 max-w-3xl">
          <h2 className="text-xl font-bold break-words">{draft.plan.title}</h2>
          <p className="mt-1">
            <b>{questions.length} câu</b>
            {broken.length ? ` · ${broken.length} câu cần sửa` : ' · Đủ đáp án ✓'}
          </p>
          {draft.warnings.length > 0 && (
            <ul className={`mt-2 ${noteBox}`}>
              {draft.warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          )}
          {draft.ignored.length > 0 && (
            <details className={`mt-2 ${noteBox}`}>
              <summary className="flex min-h-11 cursor-pointer items-center font-medium">
                {draft.ignored.length} dòng trong file không đưa vào bài
              </summary>
              <ul className="list-disc space-y-1 pl-5 break-words">
                {draft.ignored.map((line, index) => (
                  <li key={index}>{line}</li>
                ))}
              </ul>
            </details>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={broken.length > 0 || !questions.length}
              onClick={() => setAssigning(true)}
              className={primaryButton}
            >
              Giao bài
            </button>
            {broken.length > 0 && <p className="text-stone-600">Sửa hoặc xoá các câu được đánh dấu rồi mới giao được.</p>}
          </div>
          <div className="mt-6">
            <PlanEditor
              services={services}
              plan={draft.plan}
              level="medium"
              context={draft.plan.title}
              notes={notes}
              imported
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
          onClose={() => setAssigning(false)}
        />
      )}
    </>
  )
}
