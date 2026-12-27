import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { Role } from '../../src/lib/types'

export interface Env {
  FIREBASE_PROJECT_ID: string
  FIREBASE_DATABASE_URL: string
  GEMINI_MODEL: string
  /** KV chứa file âm thanh, khai trong wrangler.toml */
  TTS_AUDIO?: KVNamespace
  /** Khoá bí mật: toàn bộ nội dung file JSON service-account của Firebase */
  FIREBASE_SERVICE_ACCOUNT?: string
}

export interface Caller {
  uid: string
  role: Role
  token: string
}

const firebaseKeys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
)

/** Đọc vai trò bằng chính token của người gọi nên luật Database vẫn áp dụng. */
export async function readRole(env: Env, uid: string, token: string): Promise<Role | null> {
  const base = env.FIREBASE_DATABASE_URL.replace(/\/$/, '')
  const response = await fetch(
    `${base}/users/${encodeURIComponent(uid)}/role.json?auth=${encodeURIComponent(token)}`,
  )
  if (!response.ok) return null
  const role: unknown = await response.json()
  return role === 'teacher' || role === 'student' ? role : null
}

/** Trả về người gọi nếu token hợp lệ và còn hồ sơ trong `users`, ngược lại `null`. */
export async function getCaller(request: Request, env: Env): Promise<Caller | null> {
  const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1]
  if (!token) return null

  let uid: string | undefined
  try {
    const { payload } = await jwtVerify(token, firebaseKeys, {
      algorithms: ['RS256'],
      audience: env.FIREBASE_PROJECT_ID,
      issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
    })
    uid = payload.sub
  } catch {
    return null
  }
  if (!uid) return null

  const role = await readRole(env, uid, token)
  return role ? { uid, role, token } : null
}
