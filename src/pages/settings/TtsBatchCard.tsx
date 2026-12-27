import { get, ref } from 'firebase/database'
import { useCallback, useEffect, useRef, useState } from 'react'
import { errorBox, noteBox, primaryButton, secondaryButton } from '../../components/ui'
import { useAssignments } from '../../lib/assignments'
import { useExams } from '../../lib/exams'
import type { FirebaseServices } from '../../lib/firebase'
import { allQuestions } from '../../lib/lesson'
import { createAudio, ttsHash, ttsUsage, type TtsUsage } from '../../lib/tts'
import type { Section, VoiceName } from '../../lib/types'

interface Item {
  text: string
  voice: VoiceName
}

const BUSY_WAIT_MS = 20_000
const KV_LIMIT_MB = 1024

export function TtsBatchCard({ services: { auth, db } }: { services: FirebaseServices }) {
  const { assignments } = useAssignments(db)
  const { exams } = useExams(db)
  const [usage, setUsage] = useState<TtsUsage | null>()
  const [pending, setPending] = useState<Item[]>()
  const [done, setDone] = useState(0)
  const [total, setTotal] = useState(0)
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState('')
  const stop = useRef(false)

  /** Câu nghe của bài còn hạn và của đề thi, trừ câu đã có file */
  const scan = useCallback(async () => {
    if (!assignments || !exams) return
    const open = Object.values(assignments).filter((item) => !item.dueAt || item.dueAt >= Date.now())
    const sections: Section[] = [...open, ...Object.values(exams)].flatMap((item) => item.sections)
    const unique = new Map<string, Item>()
    for (const question of allQuestions(sections)) {
      if (!question.audioText || question.voice === 'device') continue
      const voice = question.voice ?? 'Kore'
      unique.set(await ttsHash(question.audioText, voice), { text: question.audioText, voice })
    }
    const [marks, current] = await Promise.all([get(ref(db, 'config/tts')), ttsUsage(auth)])
    setUsage(current)
    // Có dấu trong Database mà KV không có file (ví dụ tạo lúc chạy thử trên máy) thì vẫn phải tạo.
    const stored = current && new Set(current.hashes)
    const existing = new Set(Object.keys((marks.val() ?? {}) as object).filter((hash) => !stored || stored.has(hash)))
    setPending([...unique].filter(([hash]) => !existing.has(hash)).map(([, item]) => item))
  }, [assignments, exams, auth, db])

  useEffect(() => {
    if (!running) void scan().catch(() => setMessage('Không đọc được danh sách. Kiểm tra mạng và luật Database.'))
  }, [scan, running])
  useEffect(() => () => void (stop.current = true), [])

  async function run(items: Item[]) {
    stop.current = false
    setRunning(true)
    setMessage('')
    setTotal(items.length)
    setDone(0)
    for (const [index, item] of items.entries()) {
      let result = await createAudio(auth, db, item.text, item.voice)
      // "Đang bận" thường là giới hạn theo phút: chờ rồi thử lại.
      for (let retry = 0; !result.ok && !result.daily && retry < 3 && !stop.current; retry++) {
        setMessage(`Đang chờ rồi thử lại (${retry + 1}/3)…`)
        await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS))
        result = await createAudio(auth, db, item.text, item.voice)
      }
      if (!result.ok) {
        setMessage(`${result.error} Đã xong ${index}/${items.length}, lần sau bấm lại để làm tiếp.`)
        break
      }
      setMessage('')
      setDone(index + 1)
      if (stop.current) break
    }
    setRunning(false)
  }

  const megabytes = usage ? usage.bytes / 1024 / 1024 : 0

  return (
    <section className="mt-4 max-w-xl rounded-xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
      <h2 className="text-lg font-bold">Giọng AI cho câu nghe</h2>
      {usage === undefined ? (
        <p className="mt-2 text-stone-600">Đang đọc dung lượng…</p>
      ) : usage === null ? (
        <p className={`mt-2 ${noteBox}`}>Chưa đọc được dung lượng KV. Phần server chưa chạy hoặc chưa gắn KV.</p>
      ) : (
        <p className="mt-2">
          Dung lượng KV đã dùng:{' '}
          <b>
            {megabytes.toFixed(2)} MB / {KV_LIMIT_MB} MB
          </b>{' '}
          ({usage.files} file)
        </p>
      )}

      <p className="mt-2 text-stone-600">
        {pending === undefined
          ? 'Đang tìm câu nghe…'
          : `${pending.length} câu nghe của bài còn hạn và đề thi chưa có giọng AI.`}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={running || !pending?.length}
          onClick={() => void run(pending ?? [])}
          className={primaryButton}
        >
          {running ? 'Đang tạo…' : 'Tạo giọng AI hàng loạt'}
        </button>
        {running && (
          <button type="button" onClick={() => (stop.current = true)} className={secondaryButton}>
            Dừng
          </button>
        )}
      </div>
      {total > 0 && (
        <div className="mt-3">
          <progress max={total} value={done} aria-label="Tiến độ tạo giọng" className="h-2 w-full accent-brand" />
          <p role="status">
            {done}/{total} câu
          </p>
        </div>
      )}
      {message && (
        <p role="alert" className={`mt-2 ${errorBox}`}>
          {message}
        </p>
      )}
    </section>
  )
}
