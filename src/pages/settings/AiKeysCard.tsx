import { useState, type FormEvent } from 'react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { errorBox, inputClass, primaryButton, quietButton, secondaryButton } from '../../components/ui'
import { callAi } from '../../lib/ai'
import { addKey, removeKey, useAiConfig } from '../../lib/aiKeys'
import type { FirebaseServices } from '../../lib/firebase'
import type { AiConfig, KeyModels } from '../../lib/types'

interface Row {
  /** Trống là khoá chính */
  id?: string
  tail: string
  label: string
}

function keyRows(config: AiConfig): Row[] {
  const backups = Object.entries(config.keys ?? {}).sort(([, a], [, b]) => a.addedAt - b.addedAt)
  return [
    ...(config.key ? [{ tail: config.key.slice(-4), label: 'Khoá chính' }] : []),
    ...backups.map(([id, item]) => ({
      id,
      tail: item.key.slice(-4),
      label: item.otherProject ? 'Dự phòng, project khác' : 'Dự phòng, cùng project',
    })),
  ]
}

export function AiKeysCard({ services: { auth, db } }: { services: FirebaseServices }) {
  const { config, failed } = useAiConfig(db)
  const [newKey, setNewKey] = useState('')
  const [otherProject, setOtherProject] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [checks, setChecks] = useState<Record<string, string>>({})
  const [deleting, setDeleting] = useState<Row | null>(null)
  const [report, setReport] = useState<KeyModels[] | null>(null)
  const [loadingModels, setLoadingModels] = useState(false)

  if (failed) {
    return (
      <p role="alert" className={`mt-4 ${errorBox}`}>
        Không đọc được khoá AI. Kiểm tra đã Publish luật Database mới chưa, rồi tải lại trang.
      </p>
    )
  }
  if (!config) return <p className="mt-4 text-stone-600">Đang tải…</p>

  const rows = keyRows(config)

  async function handleAdd(event: FormEvent) {
    event.preventDefault()
    if (!config) return
    const key = newKey.trim()
    if (key.length < 20 || /\s/.test(key)) return setError('Khoá chưa đúng. Hãy chép lại toàn bộ khoá.')
    if (key === config.key || Object.values(config.keys ?? {}).some((item) => item.key === key)) {
      return setError('Khoá này đã có rồi.')
    }
    setSaving(true)
    setError('')
    const message = await addKey(db, config, key, otherProject)
    setSaving(false)
    if (message) return setError(message)
    setNewKey('')
    setOtherProject(false)
  }

  async function check(tail: string) {
    setChecks((old) => ({ ...old, [tail]: 'Đang kiểm tra…' }))
    const result = await callAi(auth, { task: 'check-key', keyTail: tail })
    setChecks((old) => ({ ...old, [tail]: result.ok ? result.text : result.error }))
  }

  async function showModels() {
    setLoadingModels(true)
    setError('')
    const result = await callAi(auth, { task: 'models' })
    setLoadingModels(false)
    if (result.ok) setReport(result.report ?? [])
    else setError(result.error)
  }

  return (
    <section className="mt-6 max-w-xl rounded-xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
      <h2 className="text-lg font-bold">Khoá AI</h2>

      {rows.length === 0 ? (
        <p className="mt-2 text-stone-600">Chưa có khoá nào. Dán khoá Gemini vào ô bên dưới.</p>
      ) : (
        <ul className="mt-2 divide-y divide-stone-200 border-y border-stone-200">
          {rows.map((row) => (
            <li key={row.id ?? 'main'} className="py-2">
              <div className="flex flex-wrap items-center justify-between gap-x-4">
                <p>
                  <span className="font-medium">… {row.tail}</span>
                  <span className="block text-sm text-stone-600">{row.label}</span>
                </p>
                <div className="flex">
                  <button type="button" onClick={() => void check(row.tail)} className={quietButton}>
                    Kiểm tra
                  </button>
                  <button type="button" onClick={() => setDeleting(row)} className={`${quietButton} text-brand-dark!`}>
                    Xoá
                  </button>
                </div>
              </div>
              {checks[row.tail] && (
                <p role="status" className="text-sm">
                  {checks[row.tail]}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={(event) => void handleAdd(event)} className="mt-4 space-y-3">
        <label className="block font-medium">
          {config.key ? 'Thêm khoá dự phòng' : 'Khoá chính'}
          <input
            type="password"
            autoComplete="off"
            disabled={saving}
            value={newKey}
            onChange={(event) => setNewKey(event.target.value)}
            className={inputClass}
          />
        </label>
        {config.key && (
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              checked={otherProject}
              onChange={(event) => setOtherProject(event.target.checked)}
              className="size-5 min-h-0 shrink-0 accent-brand"
            />
            <span>Khoá này thuộc Google Cloud project khác (có hạn mức riêng)</span>
          </label>
        )}
        <button type="submit" disabled={saving || !newKey.trim()} className={primaryButton}>
          {saving ? 'Đang lưu…' : config.key ? 'Thêm khoá' : 'Lưu khoá'}
        </button>
      </form>

      {error && (
        <p role="alert" className={`mt-3 ${errorBox}`}>
          {error}
        </p>
      )}

      {rows.length > 0 && (
        <button
          type="button"
          onClick={() => void showModels()}
          disabled={loadingModels}
          className={`${secondaryButton} mt-4`}
        >
          {loadingModels ? 'Đang lấy danh sách…' : 'Xem model của từng khoá'}
        </button>
      )}
      {report?.map((item, index) => (
        <details key={`${item.keyTail}-${index}`} className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium">
            … {item.keyTail}: {'models' in item ? `${item.models.length} model` : item.error}
          </summary>
          {'models' in item && <p className="text-sm break-words">{item.models.join(', ')}</p>}
        </details>
      ))}

      {deleting && (
        <ConfirmDialog
          title="Xoá khoá?"
          confirmLabel="Xoá khoá"
          onClose={() => setDeleting(null)}
          onConfirm={() => removeKey(db, deleting.id)}
        >
          <p>
            Khoá … {deleting.tail} sẽ bị xoá khỏi app. Khoá vẫn còn trong Google AI Studio.
          </p>
        </ConfirmDialog>
      )}
    </section>
  )
}
