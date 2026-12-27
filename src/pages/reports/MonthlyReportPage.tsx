import { useEffect, useState } from 'react'
import { errorBox, inputClass, noteBox, primaryButton, secondaryButton } from '../../components/ui'
import { useAssignments } from '../../lib/assignments'
import { canvasBytes, downloadBlob, makePdf, makeZip } from '../../lib/files'
import type { FirebaseServices } from '../../lib/firebase'
import { plainText } from '../../lib/names'
import {
  computeFacts,
  currentMonth,
  formatScore,
  isMonth,
  MAX_COMMENT,
  reportSkills,
  saveComment,
  useMonthData,
  writeComment,
} from '../../lib/report'
import { CARD_HEIGHT, CARD_WIDTH, cardFileName, drawCard, type CardData } from '../../lib/reportCard'
import { useRoster } from '../../lib/roster'
import type { ReportFacts, Student } from '../../lib/types'
import { sortedClasses, studentsOfClass } from '../classes/rosterView'

interface Card {
  uid: string
  student: Student
  facts: ReportFacts
  comment: string
}

const cardData = (card: Card, className: string, comment = card.comment): CardData => ({
  studentName: card.student.name,
  englishName: card.student.englishName,
  className,
  facts: card.facts,
  comment,
})

function render(data: CardData): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  drawCard(canvas, data)
  return canvas
}

export function MonthlyReportPage({ services }: { services: FirebaseServices }) {
  const { auth, db } = services
  const { roster, failed: rosterFailed } = useRoster(db)
  const { assignments, failed: assignmentsFailed } = useAssignments(db)
  const [picked, setPicked] = useState('')
  const [month, setMonth] = useState(currentMonth)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const classes = roster ? sortedClasses(roster) : []
  const classId = classes.some(([id]) => id === picked) ? picked : (classes[0]?.[0] ?? '')
  const className = roster?.classes[classId]?.name ?? ''
  const students = roster && classId ? studentsOfClass(roster, classId) : []
  const { data, failed } = useMonthData(db, classId, month, assignments, students)

  const cards: Card[] =
    data && assignments
      ? students.map(([uid, student]) => ({
          uid,
          student,
          facts: computeFacts(month, data.submissions[uid] ?? [], assignments, data.missed[uid] ?? 0),
          comment: data.comments[uid]?.comment ?? '',
        }))
      : []
  const missing = cards.filter((card) => !card.comment)
  const baseName = `bao-cao-${plainText(className).replace(/\s+/g, '-') || 'lop'}-${month}`

  async function writeMissing() {
    setError('')
    for (const [index, card] of missing.entries()) {
      setBusy(`AI đang viết nhận xét ${index + 1}/${missing.length}…`)
      const result = await writeComment(auth, card.facts)
      if (!result.ok) {
        setError(result.daily ? `${result.error}. Các phiếu đã viết vẫn được giữ.` : result.error)
        break
      }
      const saveError = await saveComment(db, classId, month, card.uid, result.comment)
      if (saveError) {
        setError(saveError)
        break
      }
    }
    setBusy('')
  }

  async function exportAll(kind: 'zip' | 'pdf') {
    setError('')
    setBusy(kind === 'zip' ? 'Đang tạo ảnh cả lớp…' : 'Đang tạo PDF…')
    try {
      await document.fonts.ready
      if (kind === 'zip') {
        const files = []
        for (const [index, card] of cards.entries()) {
          const data = await canvasBytes(render(cardData(card, className)), 'image/png')
          files.push({ name: `${cardFileName(index, card.student.name, plainText)}.png`, data })
        }
        downloadBlob(makeZip(files), `${baseName}.zip`)
      } else {
        const pages = []
        for (const card of cards) {
          const jpeg = await canvasBytes(render(cardData(card, className)), 'image/jpeg', 0.92)
          pages.push({ jpeg, width: CARD_WIDTH, height: CARD_HEIGHT })
        }
        downloadBlob(makePdf(pages), `${baseName}.pdf`)
      }
    } catch {
      setError('Không tạo được file. Thử lại, hoặc dùng trình duyệt Chrome.')
    }
    setBusy('')
  }

  return (
    <>
      <h1 className="text-2xl font-bold">Báo cáo tháng</h1>
      <p className="mt-1 text-stone-600">
        Mỗi học sinh một phiếu. Điểm Nghe, Đọc, Viết tính từ các bài em đã nộp trong tháng (chưa có Nói vì app chưa chấm nói).
      </p>

      {rosterFailed || assignmentsFailed || failed ? (
        <p className={`mt-4 ${errorBox}`}>Không đọc được dữ liệu. Kiểm tra đã Publish luật Database mới chưa.</p>
      ) : !roster || !assignments ? (
        <p className="mt-4 text-stone-600">Đang tải…</p>
      ) : classes.length === 0 ? (
        <p className="mt-4 text-stone-600">Chưa có lớp nào.</p>
      ) : (
        <>
          <div className="mt-4 grid max-w-xl gap-3 sm:grid-cols-2">
            <label className="block font-medium">
              Lớp
              <select value={classId} onChange={(event) => setPicked(event.target.value)} className={inputClass}>
                {classes.map(([id, item]) => (
                  <option key={id} value={id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block font-medium">
              Tháng
              <input
                type="month"
                value={month}
                max={currentMonth()}
                onChange={(event) => isMonth(event.target.value) && setMonth(event.target.value)}
                className={inputClass}
              />
            </label>
          </div>

          {!data ? (
            <p className="mt-4 text-stone-600">Đang tải…</p>
          ) : cards.length === 0 ? (
            <p className="mt-4 text-stone-600">Lớp này chưa có học sinh.</p>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" disabled={!!busy || !missing.length} onClick={() => void writeMissing()} className={primaryButton}>
                  {missing.length ? `AI viết nhận xét cho ${missing.length} em chưa có` : 'Đã có đủ nhận xét'}
                </button>
                <button type="button" disabled={!!busy} onClick={() => void exportAll('zip')} className={secondaryButton}>
                  Tải ảnh cả lớp (.zip)
                </button>
                <button type="button" disabled={!!busy} onClick={() => void exportAll('pdf')} className={secondaryButton}>
                  Tải PDF cả lớp
                </button>
              </div>
              {busy && (
                <p role="status" className="mt-3 font-medium">
                  {busy}
                </p>
              )}
              {error && (
                <p role="alert" className={`mt-3 ${errorBox}`}>
                  {error}
                </p>
              )}
              <p className={`mt-3 max-w-3xl ${noteBox}`}>
                Gửi cho AI chỉ có điểm và số bài, không có tên học sinh. Sửa nhận xét xong thì bấm ra ngoài ô để lưu.
              </p>

              <ul className="mt-4 grid gap-6 lg:grid-cols-2">
                {cards.map((card, index) => (
                  <ReportCardItem
                    key={`${classId}/${month}/${card.uid}`}
                    services={services}
                    classId={classId}
                    className={className}
                    month={month}
                    index={index}
                    card={card}
                    locked={!!busy}
                  />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </>
  )
}

interface ItemProps {
  services: FirebaseServices
  classId: string
  className: string
  month: string
  index: number
  card: Card
  locked: boolean
}

function ReportCardItem({ services: { auth, db }, classId, className, month, index, card, locked }: ItemProps) {
  const [draft, setDraft] = useState(card.comment)
  const [base, setBase] = useState(card.comment)
  const [preview, setPreview] = useState('')
  const [working, setWorking] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  // AI vừa viết hoặc máy khác vừa sửa: cập nhật ô nhận xét.
  if (base !== card.comment) {
    setBase(card.comment)
    setDraft(card.comment)
  }

  const data = cardData(card, className, draft)
  const dataKey = JSON.stringify(data)
  useEffect(() => {
    let url = ''
    let live = true
    const timer = setTimeout(() => {
      render(JSON.parse(dataKey) as CardData).toBlob((blob) => {
        if (!blob || !live) return
        url = URL.createObjectURL(blob)
        setPreview(url)
      })
    }, 250)
    return () => {
      live = false
      clearTimeout(timer)
      if (url) setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  }, [dataKey])

  async function save() {
    if (draft.trim() === card.comment) return
    setStatus('Đang lưu…')
    const saveError = await saveComment(db, classId, month, card.uid, draft)
    setStatus(saveError ? '' : 'Đã lưu')
    setError(saveError ?? '')
  }

  async function askAi() {
    setWorking(true)
    setError('')
    setStatus('')
    const result = await writeComment(auth, card.facts)
    if (result.ok) {
      setDraft(result.comment)
      const saveError = await saveComment(db, classId, month, card.uid, result.comment)
      setStatus(saveError ? '' : 'Đã lưu')
      setError(saveError ?? '')
    } else setError(result.error)
    setWorking(false)
  }

  async function downloadPng() {
    await document.fonts.ready
    const bytes = await canvasBytes(render(data), 'image/png')
    downloadBlob(new Blob([bytes as BlobPart], { type: 'image/png' }), `${cardFileName(index, card.student.name, plainText)}-${month}.png`)
  }

  const { facts } = card
  const summary = [
    ...reportSkills.map(({ skill, label }) => {
      const score = facts.skills[skill]
      return `${label} ${score === null ? 'chưa có bài' : formatScore(score)}`
    }),
    `đã nộp ${facts.submitted} bài`,
    ...(facts.missed ? [`quá hạn chưa nộp ${facts.missed}`] : []),
  ].join(' · ')

  return (
    <li data-report={card.student.name} className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
      <p className="font-bold">
        {index + 1}. {card.student.name}
      </p>
      <p data-facts className="text-sm text-stone-600">
        {summary}
      </p>
      <label className="mt-3 block font-medium">
        Nhận xét
        <textarea
          value={draft}
          maxLength={MAX_COMMENT}
          rows={4}
          disabled={working}
          onChange={(event) => {
            setDraft(event.target.value)
            setStatus('')
          }}
          onBlur={() => void save()}
          className={`${inputClass} py-2`}
        />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={working || locked} onClick={() => void askAi()} className={secondaryButton}>
          {working ? 'AI đang viết…' : card.comment ? 'Viết lại bằng AI' : 'AI viết nhận xét'}
        </button>
        <button type="button" disabled={locked} onClick={() => void downloadPng()} className={secondaryButton}>
          Tải ảnh PNG
        </button>
        {status && (
          <span role="status" className="text-sm text-stone-600">
            {status}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className={`mt-2 ${errorBox}`}>
          {error}
        </p>
      )}
      <div className="mt-3 aspect-[1240/1754] w-full max-w-sm overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
        {preview && <img src={preview} alt={`Phiếu của ${card.student.name}`} className="block size-full" />}
      </div>
    </li>
  )
}
