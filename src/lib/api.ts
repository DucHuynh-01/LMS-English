import type { Auth } from 'firebase/auth'

/** Gọi Pages Functions kèm token của người đang đăng nhập. */
export async function callApi<Body extends { ok: boolean }>(
  auth: Auth,
  path: string,
  body: unknown,
  onResponse?: (response: Response) => void,
): Promise<Body | { ok: false; error: string }> {
  const token = await auth.currentUser?.getIdToken().catch(() => undefined)
  if (!token) return { ok: false, error: 'Bạn cần đăng nhập lại.' }

  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })
    onResponse?.(response)
    return (await response.json()) as Body
  } catch {
    return { ok: false, error: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.' }
  }
}
