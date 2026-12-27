import { FirebaseError, initializeApp } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  deleteUser,
  inMemoryPersistence,
  initializeAuth,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth'
import { ref, update, type Database } from 'firebase/database'
import { callApi } from './api'
import { DEFAULT_PASSWORD, STUDENT_EMAIL_DOMAIN } from './constants'
import { firebaseConfig } from './firebase'
import { usernameCandidates } from './names'
import { withRetry, withTimeout } from './retry'
import type { AdminRequest, AdminResponse, CreateStudentResult, NewStudent } from './types'

const SAVE_TIMEOUT_MS = 15_000

let secondaryAuth: Auth | null = null

/**
 * Tạo tài khoản sẽ tự đăng nhập vào tài khoản vừa tạo. Dùng app phụ, chỉ nhớ trong bộ nhớ,
 * để phiên của giáo viên ở app chính không bị đụng tới.
 */
function getSecondaryAuth(): Auth {
  secondaryAuth ??= initializeAuth(initializeApp(firebaseConfig, 'secondary'), {
    persistence: inMemoryPersistence,
  })
  return secondaryAuth
}

function errorCode(error: unknown): string {
  return error instanceof FirebaseError ? error.code : ''
}

async function createAccount(auth: Auth, name: string, taken: Set<string>): Promise<[User, string]> {
  for (const username of usernameCandidates(name, taken)) {
    taken.add(username)
    try {
      const { user } = await withRetry(
        () => createUserWithEmailAndPassword(auth, `${username}@${STUDENT_EMAIL_DOMAIN}`, DEFAULT_PASSWORD),
        (error) => errorCode(error) === 'auth/network-request-failed',
        () => {},
      )
      return [user, username]
    } catch (error) {
      // Tên đã có trong Authentication dù không có trong danh sách: thử tên kế tiếp.
      if (errorCode(error) !== 'auth/email-already-in-use') throw error
    }
  }
  throw new Error('Hết tên đăng nhập')
}

function createError(error: unknown): CreateStudentResult {
  switch (errorCode(error)) {
    case 'auth/network-request-failed':
      return { ok: false, stop: true, error: 'Mất mạng. Kiểm tra kết nối rồi tạo tiếp.' }
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return {
        ok: false,
        stop: true,
        error: 'Firebase giới hạn số tài khoản tạo mới mỗi giờ. Chờ khoảng 1 giờ rồi tạo tiếp.',
      }
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return { ok: false, stop: true, error: 'Firebase đang tắt quyền tạo tài khoản mới.' }
    default:
      return { ok: false, stop: false, error: 'Chưa tạo được tài khoản. Hãy thử lại.' }
  }
}

/** Tạo một học sinh. `taken` chứa mọi tên đăng nhập đã dùng và được cập nhật dần. */
export async function createStudent(
  db: Database,
  input: NewStudent,
  taken: Set<string>,
): Promise<CreateStudentResult> {
  const auth = getSecondaryAuth()
  try {
    const [user, username] = await createAccount(auth, input.name, taken)
    try {
      // `db` thuộc app chính nên vẫn ghi bằng quyền giáo viên.
      await withTimeout(
        update(ref(db), {
          [`users/${user.uid}`]: { role: 'student', name: input.name, classId: input.classId },
          [`students/${user.uid}`]: {
            name: input.name,
            englishName: input.englishName || null,
            classId: input.classId,
            username,
            phone: input.phone || null,
            createdAt: Date.now(),
          },
        }),
        SAVE_TIMEOUT_MS,
      )
      return { ok: true, username }
    } catch (error) {
      if (error instanceof Error && error.message === 'timeout') {
        // Lệnh ghi vẫn nằm chờ và sẽ tự gửi khi có mạng, nên không được xoá tài khoản.
        return {
          ok: false,
          stop: true,
          error: 'Mất mạng khi đang lưu em này. Giữ trang mở, có mạng lại thì kiểm tra danh sách lớp.',
        }
      }
      await deleteUser(user).catch(() => {})
      return {
        ok: false,
        stop: true,
        error: 'Firebase không cho lưu. Kiểm tra đã Publish luật Database mới chưa.',
      }
    }
  } catch (error) {
    return createError(error)
  } finally {
    await signOut(auth).catch(() => {})
  }
}

export async function resetPassword(auth: Auth, uid: string): Promise<string | null> {
  const request: AdminRequest = { action: 'reset-password', uid }
  const response = await callApi<AdminResponse>(auth, '/api/admin', request)
  return response.ok ? null : response.error
}
