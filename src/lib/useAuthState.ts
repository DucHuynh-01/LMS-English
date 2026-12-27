import { onAuthStateChanged, type User } from 'firebase/auth'
import { get, onValue, ref } from 'firebase/database'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { FirebaseServices } from './firebase'
import { withRetry, withTimeout } from './retry'
import type { AuthState, UserProfile } from './types'

const PROFILE_TIMEOUT_MS = 6000

function isPermissionDenied(error: unknown): boolean {
  return error instanceof Error && /permission.denied/i.test(error.message)
}

/**
 * Theo dõi đăng nhập và hồ sơ. Không giới hạn số máy đăng nhập cùng lúc.
 * Hồ sơ bị xoá là máy học sinh mất quyền ngay.
 */
export function useAuthState({ auth, db }: FirebaseServices): {
  state: AuthState
  reload: () => void
} {
  const [state, setState] = useState<AuthState>({ status: 'loading', retry: 0 })
  const loadRef = useRef<(user: User | null) => Promise<void>>(async () => {})

  useEffect(() => {
    // Mỗi lần tải có một số; lần cũ thấy số đã đổi thì tự bỏ kết quả.
    let latest = 0
    let stopProfile = () => {}

    async function load(user: User | null) {
      const current = ++latest
      stopProfile()
      stopProfile = () => {}

      if (!user) {
        setState({ status: 'signed-out' })
        return
      }

      setState({ status: 'loading', retry: 0 })
      const profileRef = ref(db, `users/${user.uid}`)

      try {
        await withRetry(
          () => withTimeout(get(profileRef), PROFILE_TIMEOUT_MS),
          (error) => current === latest && !isPermissionDenied(error),
          (retry) => {
            if (current === latest) setState({ status: 'loading', retry })
          },
        )
      } catch (error) {
        if (current !== latest) return
        // Giữ phiên đăng nhập: có mạng lại là vào được, không phải gõ lại mật khẩu.
        setState(
          isPermissionDenied(error)
            ? { status: 'error' }
            : { status: 'signed-out', reason: 'network' },
        )
        return
      }
      if (current !== latest) return

      stopProfile = onValue(
        profileRef,
        (snapshot) => {
          const profile = snapshot.val() as UserProfile | null
          setState(
            profile?.role === 'teacher' || profile?.role === 'student'
              ? { status: 'signed-in', uid: user.uid, profile }
              : { status: 'no-profile' },
          )
        },
        () => setState({ status: 'error' }),
      )
    }

    loadRef.current = load
    const stopAuth = onAuthStateChanged(auth, (user) => void load(user))

    return () => {
      latest++
      stopProfile()
      stopAuth()
    }
  }, [auth, db])

  const reload = useCallback(() => void loadRef.current(auth.currentUser), [auth])

  const lostNetwork = state.status === 'signed-out' && state.reason === 'network'
  useEffect(() => {
    if (!lostNetwork) return
    window.addEventListener('online', reload)
    return () => window.removeEventListener('online', reload)
  }, [lostNetwork, reload])

  return { state, reload }
}
