import { DEFAULT_PASSWORD } from '../../src/lib/constants'
import type { AdminRequest, AdminResponse } from '../../src/lib/types'
import { getCaller, readRole, type Env } from '../_lib/auth'
import { getAccessToken, parseServiceAccount } from '../_lib/google'

function reply(body: AdminResponse, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

function fail(error: string, status: number): Response {
  return reply({ ok: false, error }, status)
}

async function resetPassword(env: Env, uid: string): Promise<Response> {
  if (!env.FIREBASE_SERVICE_ACCOUNT) return fail('Máy chủ chưa có khoá service-account.', 500)

  const account = parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT)
  if (!account) return fail('Khoá service-account dán chưa đủ hoặc sai định dạng.', 500)
  if (account.project_id !== env.FIREBASE_PROJECT_ID) {
    return fail('Khoá service-account thuộc project Firebase khác.', 500)
  }

  const accessToken = await getAccessToken(account)
  if (!accessToken) return fail('Google không nhận khoá service-account. Hãy tạo khoá mới.', 502)

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${account.project_id}/accounts:update`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ localId: uid, password: DEFAULT_PASSWORD }),
    },
  )
  if (!response.ok) {
    console.error('Identity Toolkit lỗi', response.status)
    return fail(`Firebase chưa đổi được mật khẩu (mã ${response.status}).`, 502)
  }
  return reply({ ok: true })
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const caller = await getCaller(request, env)
  if (!caller) return fail('Bạn cần đăng nhập lại.', 401)
  if (caller.role !== 'teacher') return fail('Chỉ giáo viên được dùng.', 403)

  const body = await request.json<Partial<AdminRequest> | null>().catch(() => null)
  const uid = body?.uid

  if (body?.action !== 'reset-password' || typeof uid !== 'string' || !/^[\w-]{1,128}$/.test(uid)) {
    return fail('Yêu cầu không hợp lệ.', 400)
  }
  // Chỉ đổi cho học sinh đang học, không bao giờ đổi tài khoản giáo viên.
  if ((await readRole(env, uid, caller.token)) !== 'student') {
    return fail('Không tìm thấy học sinh này.', 404)
  }
  return resetPassword(env, uid)
}
