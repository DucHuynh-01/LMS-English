import { FirebaseError } from 'firebase/app'
import { signInWithEmailAndPassword, type Auth } from 'firebase/auth'
import { STUDENT_EMAIL_DOMAIN } from './constants'
import { withRetry } from './retry'
import type { Role } from './types'

/** Khớp với luật của `students/{id}/username` trong database.rules.json */
const USERNAME_PATTERN = /^[a-z0-9._-]{3,30}$/

/** Đổi tên đăng nhập thành email ảo; `null` nếu tên không hợp lệ. */
export function usernameToEmail(input: string): string | null {
  const username = input.trim().toLowerCase()
  return USERNAME_PATTERN.test(username) ? `${username}@${STUDENT_EMAIL_DOMAIN}` : null
}

function errorCode(error: unknown): string {
  return error instanceof FirebaseError ? error.code : ''
}

function errorMessage(error: unknown, role: Role): string {
  switch (errorCode(error)) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-email':
      return role === 'student'
        ? 'Tên đăng nhập hoặc mật khẩu chưa đúng.'
        : 'Email hoặc mật khẩu chưa đúng.'
    case 'auth/too-many-requests':
      return 'Nhập sai quá nhiều lần. Chờ vài phút rồi thử lại.'
    case 'auth/network-request-failed':
      return 'Mất mạng, đã thử lại 3 lần chưa được. Kiểm tra kết nối rồi thử lại.'
    case 'auth/user-disabled':
      return role === 'student'
        ? 'Tài khoản này đã bị khoá. Hãy báo giáo viên.'
        : 'Tài khoản này đã bị khoá. Mở lại trong Firebase Authentication.'
    default:
      return 'Chưa đăng nhập được. Hãy thử lại sau ít phút.'
  }
}

/** Trả về câu báo lỗi, hoặc `null` nếu đăng nhập thành công. */
export async function login(
  auth: Auth,
  role: Role,
  account: string,
  password: string,
  onRetry: (retry: number) => void,
): Promise<string | null> {
  const email = role === 'student' ? usernameToEmail(account) : account.trim()
  if (!email) {
    return 'Tên đăng nhập có từ 3 đến 30 ký tự, chỉ gồm chữ không dấu, số, dấu chấm hoặc gạch.'
  }

  try {
    await withRetry(
      () => signInWithEmailAndPassword(auth, email, password),
      (error) => errorCode(error) === 'auth/network-request-failed',
      onRetry,
    )
    return null
  } catch (error) {
    return errorMessage(error, role)
  }
}
