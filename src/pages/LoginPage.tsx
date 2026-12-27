import type { Auth } from 'firebase/auth'
import { useState, type FormEvent } from 'react'
import { Icon } from '../components/icons'
import { LoginArt } from '../components/LoginArt'
import { login } from '../lib/login'
import { MAX_RETRIES } from '../lib/retry'
import type { Role } from '../lib/types'

const roles: { value: Role; label: string }[] = [
  { value: 'student', label: 'Học sinh' },
  { value: 'teacher', label: 'Giáo viên' },
]

const inputClass =
  'block h-12 w-full rounded-xl border border-transparent bg-brand-soft pr-3 pl-11 font-normal outline-none focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/25'

const iconClass = 'pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-brand-dark'

interface LoginPageProps {
  auth: Auth
  /** Bị đưa về đây vì mạng yếu, phiên đăng nhập vẫn còn */
  lostNetwork: boolean
  /** Tải lại hồ sơ của phiên đang có */
  onReload: () => void
}

export function LoginPage({ auth, lostNetwork, onReload }: LoginPageProps) {
  const [role, setRole] = useState<Role>('student')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)

  const isStudent = role === 'student'

  function chooseRole(next: Role) {
    if (next === role) return
    setRole(next)
    setAccount('')
    setPassword('')
    setError('')
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const message = await login(auth, role, account, password, setRetry)
    setBusy(false)
    setRetry(0)
    if (message) setError(message)
    // Đăng nhập lại đúng tài khoản cũ thì Firebase không tự báo, nên phải gọi tải lại.
    else if (lostNetwork) onReload()
  }

  return (
    <main className="safe-page grid place-items-center bg-red-100">
      <div className="relative my-6 w-[calc(100%-2rem)] max-w-md lg:max-w-5xl">
        <span aria-hidden="true" className="absolute -top-5 -left-5 hidden size-16 rounded-full bg-brand lg:block" />
        <span aria-hidden="true" className="absolute -right-6 -bottom-6 hidden size-20 rounded-full bg-white lg:block" />
        <div className="relative grid overflow-hidden rounded-3xl bg-white shadow-xl shadow-red-900/15 lg:min-h-[36rem] lg:grid-cols-2">
          <div className="mx-auto flex w-full max-w-md flex-col justify-center px-5 py-8 sm:px-10">
            <div className="text-center">
              <p className="font-bold text-brand">Ms Jenny English</p>
              <h1 className="mt-2 text-3xl font-bold">Đăng nhập</h1>
              <p className="mt-1 text-stone-600">Học vui, nhớ lâu</p>
            </div>

            {lostNetwork && (
              <div role="alert" className="mt-6 rounded-lg bg-brand-soft px-3 py-2 text-brand-dark">
                <p>Mạng không ổn định nên chưa vào được.</p>
                <button type="button" onClick={onReload} className="font-semibold underline">
                  Thử lại
                </button>
              </div>
            )}

            <div
              role="group"
              aria-label="Bạn là"
              className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1"
            >
              {roles.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={role === value}
                  disabled={busy}
                  onClick={() => chooseRole(value)}
                  className="rounded-lg font-medium text-stone-600 aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-brand-dark aria-pressed:shadow-sm"
                >
                  {label}
                </button>
              ))}
            </div>

            <form onSubmit={(event) => void handleSubmit(event)} className="mt-5 space-y-4">
              <label className="block font-medium">
                {isStudent ? 'Tên đăng nhập' : 'Email'}
                <span className="relative mt-1 block">
                  <Icon name={isStudent ? 'user' : 'mail'} className={iconClass} />
                  <input
                    key={role}
                    type={isStudent ? 'text' : 'email'}
                    name="username"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={account}
                    onChange={(event) => setAccount(event.target.value)}
                    className={inputClass}
                  />
                </span>
              </label>
              <label className="block font-medium">
                Mật khẩu
                <span className="relative mt-1 block">
                  <Icon name="lock" className={iconClass} />
                  <input
                    type="password"
                    name="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={inputClass}
                  />
                </span>
              </label>

              {error && (
                <p role="alert" className="rounded-lg bg-brand-soft px-3 py-2 text-brand-dark">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="h-12 w-full rounded-xl bg-linear-to-r from-brand to-brand-dark font-semibold text-white shadow-lg shadow-brand/25 hover:from-brand-dark disabled:opacity-60"
              >
                {!busy
                  ? 'Đăng nhập'
                  : retry
                    ? `Mạng yếu, đang thử lại ${retry}/${MAX_RETRIES}…`
                    : 'Đang đăng nhập…'}
              </button>
            </form>
          </div>
          <div className="hidden lg:block">
            <LoginArt />
          </div>
        </div>
      </div>
    </main>
  )
}
