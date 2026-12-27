import { useState, type FormEvent } from 'react'
import { errorBox, inputClass, primaryButton } from '../../components/ui'
import { callAi } from '../../lib/ai'
import type { FirebaseServices } from '../../lib/firebase'

export function ComposeTest({ services: { auth } }: { services: FirebaseServices }) {
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<{ text: string; model?: string } | null>(null)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setAnswer(null)
    const result = await callAi(auth, { task: 'compose', prompt })
    setBusy(false)
    if (result.ok) setAnswer({ text: result.text, model: result.model })
    else setError(result.error)
  }

  return (
    <section className="mt-4 max-w-xl rounded-xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
      <h2 className="text-lg font-bold">Soạn thử</h2>
      <form onSubmit={(event) => void handleSubmit(event)} className="mt-2 space-y-3">
        <label className="block font-medium">
          Yêu cầu
          <textarea
            required
            rows={3}
            maxLength={4000}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Soạn 5 câu trắc nghiệm về thì hiện tại đơn cho lớp 6"
            className={`${inputClass} py-2`}
          />
        </label>
        <button type="submit" disabled={busy || !prompt.trim()} className={primaryButton}>
          {busy ? 'Đang soạn…' : 'Soạn thử'}
        </button>
      </form>
      {error && (
        <p role="alert" className={`mt-3 ${errorBox}`}>
          {error}
        </p>
      )}
      {answer && (
        <div role="status" className="mt-3">
          {answer.model && <p className="text-sm text-stone-600">Model trả lời: {answer.model}</p>}
          <p className="mt-2 break-words whitespace-pre-wrap">{answer.text}</p>
        </div>
      )}
    </section>
  )
}
