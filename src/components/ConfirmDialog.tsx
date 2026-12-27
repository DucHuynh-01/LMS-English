import { useState, type ReactNode } from 'react'
import { Modal } from './Modal'
import { errorBox, primaryButton, secondaryButton } from './ui'

interface ConfirmDialogProps {
  title: string
  confirmLabel: string
  children: ReactNode
  /** Trả về câu báo lỗi, hoặc `null` nếu xong */
  onConfirm: () => Promise<string | null>
  onClose: () => void
  /** Có thì hiện câu này sau khi xong, không có thì đóng luôn */
  doneMessage?: string
}

export function ConfirmDialog({
  title,
  confirmLabel,
  children,
  onConfirm,
  onClose,
  doneMessage,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function confirm() {
    setBusy(true)
    setError('')
    const message = await onConfirm()
    setBusy(false)
    if (message) setError(message)
    else if (doneMessage) setDone(true)
    else onClose()
  }

  return (
    <Modal title={title} onClose={onClose} locked={busy}>
      {done ? (
        <p role="status" className="mt-3">
          {doneMessage}
        </p>
      ) : (
        <>
          <div className="mt-3 space-y-2">{children}</div>
          {error && (
            <p role="alert" className={`mt-4 ${errorBox}`}>
              {error}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={() => void confirm()} disabled={busy} className={primaryButton}>
              {busy ? 'Đang xử lý…' : confirmLabel}
            </button>
            <button type="button" onClick={onClose} disabled={busy} className={secondaryButton}>
              Huỷ
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
