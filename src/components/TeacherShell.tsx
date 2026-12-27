import { useRef, type MouseEvent, type ReactNode } from 'react'
import { NavLink } from 'react-router'
import { teacherPages } from '../lib/teacherPages'
import { Icon } from './icons'

interface TeacherShellProps {
  name: string
  onLogout: () => void
  children: ReactNode
}

interface MenuProps {
  name: string
  onLogout: () => void
  onNavigate?: () => void
}

function Logo({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-sun" />
      <path d="M19 7v12.5a4.5 4.5 0 0 1-9 0" fill="none" className="stroke-brand-deep" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}

function Menu({ name, onLogout, onNavigate }: MenuProps) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center gap-3 px-1">
        <Logo className="size-10" />
        <div className="min-w-0">
          <p className="text-lg leading-tight font-bold">Ms Jenny English</p>
          <p className="text-sm text-white/80">Tiếng Anh không khó</p>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-3 rounded-xl border border-white/15 bg-white/10 p-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-sun font-bold text-brand-deep uppercase"
        >
          {name.trim().charAt(0)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{name}</p>
          <p className="text-sm text-white/80">Giáo viên</p>
        </div>
      </div>

      <nav aria-label="Menu giáo viên" className="mt-5 space-y-1">
        {teacherPages.map(({ path, label, icon }) => (
          <NavLink
            key={path}
            to={path}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex min-h-11 items-center gap-3 rounded-lg px-3 focus-visible:outline-2 focus-visible:outline-sun ${
                isActive ? 'bg-sun font-semibold text-brand-deep' : 'text-white/90 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <Icon name={icon} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto pt-5">
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center gap-3 rounded-lg border-t border-white/15 px-3 text-left font-medium text-white/90 hover:bg-white/10 hover:text-white"
        >
          <Icon name="logout" />
          Đăng xuất
        </button>
      </div>
    </div>
  )
}

export function TeacherShell({ name, onLogout, children }: TeacherShellProps) {
  const drawer = useRef<HTMLDialogElement>(null)
  const closeDrawer = () => drawer.current?.close()

  function closeOnBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) closeDrawer()
  }

  return (
    <div className="teacher-ui safe-page bg-canvas lg:flex">
      <aside className="teacher-menu sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto p-4 text-white lg:block">
        <Menu name={name} onLogout={onLogout} />
      </aside>

      <header className="flex items-center gap-2 bg-brand-deep px-2 py-1.5 text-white lg:hidden">
        <button
          type="button"
          aria-label="Mở menu"
          onClick={() => drawer.current?.showModal()}
          className="grid w-11 place-items-center rounded-lg hover:bg-white/10"
        >
          <Icon name="menu" className="size-6" />
        </button>
        <Logo className="size-8" />
        <p className="font-bold">Ms Jenny English</p>
      </header>

      <dialog
        ref={drawer}
        aria-label="Menu"
        onClick={closeOnBackdrop}
        className="drawer teacher-menu m-0 h-dvh max-h-none w-72 max-w-[85vw] overflow-y-auto overscroll-contain text-white backdrop:bg-black/50"
      >
        <div className="drawer-body">
          <button
            type="button"
            onClick={closeDrawer}
            className="mb-2 rounded-lg px-3 font-medium text-white/90 hover:bg-white/10"
          >
            Đóng
          </button>
          <Menu name={name} onLogout={onLogout} onNavigate={closeDrawer} />
        </div>
      </dialog>

      <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  )
}
