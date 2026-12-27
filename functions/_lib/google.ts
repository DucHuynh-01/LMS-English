/**
 * Lấy access token của Google bằng service-account, chỉ dùng WebCrypto.
 * Firebase Admin SDK cần Node.js nên không chạy được trên Cloudflare.
 */

export interface ServiceAccount {
  project_id: string
  client_email: string
  private_key: string
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
export const AUTH_SCOPE = 'https://www.googleapis.com/auth/identitytoolkit'
export const DATABASE_SCOPE =
  'https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/firebase.database'

/** Token còn hạn, nhớ riêng theo từng quyền */
const cache = new Map<string, { email: string; token: string; expiresAt: number }>()

export function parseServiceAccount(json: string): ServiceAccount | null {
  try {
    const data = JSON.parse(json) as Partial<ServiceAccount>
    const { project_id, client_email, private_key } = data
    return project_id && client_email && private_key ? { project_id, client_email, private_key } : null
  } catch {
    return null
  }
}

function base64Url(data: string | ArrayBuffer): string {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data)
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

function importPrivateKey(pem: string): Promise<CryptoKey> {
  const base64 = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s/g, '')
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  return crypto.subtle.importKey(
    'pkcs8',
    bytes,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
}

async function signJwt(account: ServiceAccount, scope: string, now: number): Promise<string> {
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = base64Url(
    JSON.stringify({
      iss: account.client_email,
      scope,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  )
  const key = await importPrivateKey(account.private_key)
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(`${header}.${claims}`),
  )
  return `${header}.${claims}.${base64Url(signature)}`
}

/** Trả về access token, hoặc `null` nếu Google không nhận khoá. */
export async function getAccessToken(account: ServiceAccount, scope = AUTH_SCOPE): Promise<string | null> {
  const now = Math.floor(Date.now() / 1000)
  const cached = cache.get(scope)
  if (cached && cached.email === account.client_email && cached.expiresAt > now + 60) {
    return cached.token
  }

  let assertion: string
  try {
    assertion = await signJwt(account, scope, now)
  } catch {
    console.error('Khoá service-account sai định dạng')
    return null
  }

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  })
  if (!response.ok) {
    console.error('Google từ chối service-account', response.status)
    return null
  }

  const data = await response.json<{ access_token: string; expires_in: number }>()
  cache.set(scope, { email: account.client_email, token: data.access_token, expiresAt: now + data.expires_in })
  return data.access_token
}
