import { useEffect, useId, useRef, type ReactNode } from 'react'
import { quietButton } from './ui'

interface ModalProps {
  title: string
  onClose: () => void
  /** Đang làm việc dở, chưa cho đóng */
  locked?: boolean
  children: ReactNode
}

/** Hộp thoại. Bấm ra ngoài không đóng, để không mất dữ liệu đang nhập. */
export function Modal({ title, onClose, locked = false, children }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  function requestClose() {
    if (!locked) onClose()
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        requestClose()
      }}
      onCancel={(event) => {
        // Sự kiện cancel của ô chọn file cũng nổi lên tới đây, bỏ qua.
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        requestClose()
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-xl overflow-y-auto overscroll-contain rounded-xl bg-white p-4 backdrop:bg-black/40 sm:p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={titleId} className="min-w-0 text-xl font-bold">
          {title}
        </h2>
        <button
          type="button"
          onClick={requestClose}
          disabled={locked}
          className={`${quietButton} -mr-2 shrink-0`}
        >
          Đóng
        </button>
      </div>
      {children}
    </dialog>
  )
}
