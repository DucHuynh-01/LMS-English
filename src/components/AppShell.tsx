import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router'
import { Icon, type IconName } from './icons'

interface AppShellProps {
  name: string
  onLogout: () => void
  children: ReactNode
}

const pages: { path: string; label: string; icon: IconName }[] = [
  { path: '/hs', label: 'Bài tập', icon: 'exams' },
  { path: '/hs/lich-hoc', label: 'Lịch học', icon: 'calendar' },
  { path: '/hs/ket-qua', label: 'Kết quả', icon: 'results' },
]

/** Khung trang học sinh: menu trái trên máy tính, hàng nút dưới tiêu đề trên điện thoại. */
export function AppShell({ name, onLogout, children }: AppShellProps) {
  // Đang mở một bài thì ẩn menu, để em không bấm nhầm ra khỏi bài kiểm tra.
  const inLesson = useLocation().pathname.startsWith('/hs/bai/')

  return (
    <div className={`student-ui safe-page bg-canvas ${inLesson ? '' : 'lg:flex'}`}>
      {!inLesson && (
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-y-auto border-r border-stone-200 bg-white p-4 lg:flex">
          <div className="flex items-center gap-3 px-1">
            <img src="/favicon.svg" alt="" className="size-10" />
            <div>
              <p className="text-lg leading-tight font-bold">Ms Jenny English</p>
              <p className="text-sm text-stone-600">Góc học sinh</p>
            </div>
          </div>
          <nav aria-label="Menu học sinh" className="mt-8 space-y-1">
            {pages.map(({ path, label, icon }) => (
              <NavLink
                key={path}
                to={path}
                end
                className={({ isActive }) =>
                  `flex min-h-11 items-center gap-3 rounded-lg px-3 ${
                    isActive ? 'bg-brand-soft font-semibold text-brand-dark' : 'text-stone-700 hover:bg-stone-100'
                  }`
                }
              >
                <Icon name={icon} />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-auto pt-5">
            <div className="flex items-center gap-3 border-t border-stone-200 px-1 py-4">
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-brand font-bold text-white uppercase"
              >
                {name.trim().charAt(0)}
              </span>
              <p className="min-w-0 truncate font-semibold">{name}</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="flex w-full items-center gap-3 rounded-lg px-3 text-left font-medium text-stone-700 hover:bg-stone-100"
            >
              <Icon name="logout" />
              Đăng xuất
            </button>
          </div>
        </aside>
      )}

      <div className="min-w-0 flex-1">
        <header className={`border-b border-stone-200 bg-white ${inLesson ? '' : 'lg:hidden'}`}>
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2">
            <img src="/favicon.svg" alt="" className="size-9" />
            <div className="min-w-0 flex-1">
              <p className="leading-tight font-bold">Ms Jenny English</p>
              <p className="truncate text-sm text-stone-600">{name}</p>
            </div>
            <button type="button" onClick={onLogout} className="shrink-0 px-2 text-sm font-medium">
              Đăng xuất
            </button>
          </div>
          {!inLesson && (
            <nav aria-label="Menu học sinh" className="grid grid-cols-3 gap-1 px-2 pb-2">
              {pages.map(({ path, label, icon }) => (
                <NavLink
                  key={path}
                  to={path}
                  end
                  className={({ isActive }) =>
                    `flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-sm ${
                      isActive ? 'bg-brand-soft font-semibold text-brand-dark' : 'text-stone-700'
                    }`
                  }
                >
                  <Icon name={icon} />
                  {label}
                </NavLink>
              ))}
            </nav>
          )}
        </header>
        <main className={`mx-auto px-4 py-6 ${inLesson ? 'max-w-3xl' : 'max-w-6xl lg:px-8'}`}>{children}</main>
      </div>
    </div>
  )
}
