import type { ReactNode } from 'react'

interface NoticeProps {
  title: string
  children?: ReactNode
  onLogout?: () => void
}

/** Trang thông báo chiếm cả màn hình */
export function Notice({ title, children, onLogout }: NoticeProps) {
  return (
    <main className="safe-page grid place-items-center">
      <div className="w-full max-w-sm px-5 py-10">
        <h1 className="text-xl font-bold">{title}</h1>
        {children && <p className="mt-2 text-stone-600">{children}</p>}
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="mt-6 rounded-lg border border-stone-300 px-4 font-medium"
          >
            Đăng xuất
          </button>
        )}
      </div>
    </main>
  )
}
