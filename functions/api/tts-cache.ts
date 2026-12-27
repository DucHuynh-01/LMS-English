/** Kho file âm thanh trên Cloudflare KV. Realtime Database không giữ âm thanh. */
import { getCaller, type Env } from '../_lib/auth'

const MAX_BYTES = 4 * 1024 * 1024
const HASH = /^[a-f0-9]{64}$/

function json(body: object, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function usage(kv: KVNamespace): Promise<Response> {
  let bytes = 0
  const hashes: string[] = []
  let cursor: string | undefined
  do {
    const page = await kv.list<{ size: number }>({ cursor })
    for (const key of page.keys) {
      hashes.push(key.name)
      bytes += key.metadata?.size ?? 0
    }
    cursor = page.list_complete ? undefined : page.cursor
  } while (cursor)
  return json({ ok: true, bytes, files: hashes.length, hashes })
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const caller = await getCaller(request, env)
  if (!caller) return json({ ok: false, error: 'Bạn cần đăng nhập lại.' }, 401)
  if (!env.TTS_AUDIO) return json({ ok: false, error: 'Máy chủ chưa gắn KV.' }, 500)

  const params = new URL(request.url).searchParams
  if (params.has('usage')) {
    return caller.role === 'teacher' ? usage(env.TTS_AUDIO) : json({ ok: false, error: 'Chỉ giáo viên được dùng.' }, 403)
  }

  const hash = params.get('hash') ?? ''
  if (!HASH.test(hash)) return json({ ok: false, error: 'Mã không hợp lệ.' }, 400)
  const audio = await env.TTS_AUDIO.get(hash, 'arrayBuffer')
  if (!audio) return json({ ok: false, error: 'Chưa có file.' }, 404)
  return new Response(audio, {
    headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'private, max-age=31536000, immutable' },
  })
}

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  const caller = await getCaller(request, env)
  if (!caller) return json({ ok: false, error: 'Bạn cần đăng nhập lại.' }, 401)
  if (caller.role !== 'teacher') return json({ ok: false, error: 'Chỉ giáo viên được dùng.' }, 403)
  if (!env.TTS_AUDIO) return json({ ok: false, error: 'Máy chủ chưa gắn KV.' }, 500)

  const hash = new URL(request.url).searchParams.get('hash') ?? ''
  if (!HASH.test(hash)) return json({ ok: false, error: 'Mã không hợp lệ.' }, 400)

  const audio = await request.arrayBuffer()
  const header = new TextDecoder().decode(audio.slice(0, 4))
  if (header !== 'RIFF' || audio.byteLength > MAX_BYTES) {
    return json({ ok: false, error: 'File âm thanh không hợp lệ.' }, 400)
  }
  await env.TTS_AUDIO.put(hash, audio, { metadata: { size: audio.byteLength } })
  return json({ ok: true })
}
