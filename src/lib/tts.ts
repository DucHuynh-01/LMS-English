/** Giọng AI cho câu nghe. File nằm ở Cloudflare KV; Database chỉ giữ mã hash để biết đã có file. */
import type { Auth } from 'firebase/auth'
import { get, ref, set, type Database } from 'firebase/database'
import { callAi } from './ai'
import type { VoiceName } from './types'
import { base64ToBytes, toWav16k } from './wav'

export async function ttsHash(text: string, voice: VoiceName): Promise<string> {
  const data = new TextEncoder().encode(`${voice}\n${text.trim()}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function authorized(auth: Auth, path: string, init: RequestInit = {}): Promise<Response | null> {
  try {
    const token = await auth.currentUser?.getIdToken()
    if (!token) return null
    return await fetch(path, { ...init, headers: { Authorization: `Bearer ${token}` } })
  } catch {
    return null
  }
}

const cache = new Map<string, ArrayBuffer>()

/** File AI của lời này, `null` nếu chưa có. */
export async function fetchAudio(auth: Auth, hash: string): Promise<ArrayBuffer | null> {
  const cached = cache.get(hash)
  if (cached) return cached
  const response = await authorized(auth, `/api/tts-cache?hash=${hash}`)
  if (!response?.ok || !response.headers.get('Content-Type')?.startsWith('audio/')) return null
  const audio = await response.arrayBuffer()
  cache.set(hash, audio)
  return audio
}

/* ---------- Phát ---------- */

let context: AudioContext | null = null
let source: AudioBufferSourceNode | null = null

/** Gọi ngay trong lúc bấm nút, trước mọi lệnh chờ, để iPhone cho phép phát tiếng. */
export function unlockAudio(): void {
  context ??= new AudioContext()
  void context.resume()
  if ('speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(''))
}

export function stopAudio(): void {
  source?.stop()
  source = null
  if ('speechSynthesis' in window) speechSynthesis.cancel()
}

export async function playAudio(audio: ArrayBuffer): Promise<void> {
  stopAudio()
  context ??= new AudioContext()
  const buffer = await context.decodeAudioData(audio.slice(0))
  source = context.createBufferSource()
  source.buffer = buffer
  source.connect(context.destination)
  source.start()
}

/** Giọng máy của trình duyệt, ưu tiên giọng Anh – Anh. */
export function speakDevice(text: string): boolean {
  if (!('speechSynthesis' in window)) return false
  stopAudio()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-GB'
  utterance.rate = 0.9
  const voice = speechSynthesis.getVoices().find((item) => item.lang.replace('_', '-') === 'en-GB')
  if (voice) utterance.voice = voice
  speechSynthesis.speak(utterance)
  return true
}

/* ---------- Tạo file ---------- */

export type CreateAudioResult =
  /** `created` = vừa gọi AI, `false` = dùng lại file có sẵn */
  { ok: true; audio: ArrayBuffer; created: boolean } | { ok: false; error: string; daily?: boolean }

export async function createAudio(auth: Auth, db: Database, text: string, voice: VoiceName): Promise<CreateAudioResult> {
  const hash = await ttsHash(text, voice)
  const mark = ref(db, `config/tts/${hash}`)
  try {
    if ((await get(mark)).exists()) {
      const audio = await fetchAudio(auth, hash)
      if (audio) return { ok: true, audio, created: false }
    }
  } catch {
    return { ok: false, error: 'Không đọc được Database. Kiểm tra mạng và luật mới.' }
  }

  const result = await callAi(auth, { task: 'tts', text: text.trim(), voice })
  if (!result.ok) return { ok: false, error: result.error, daily: result.daily }
  if (!result.audio) return { ok: false, error: 'AI không trả về âm thanh.' }

  const wav = toWav16k(base64ToBytes(result.audio.data), result.audio.mime)
  const saved = await authorized(auth, `/api/tts-cache?hash=${hash}`, { method: 'PUT', body: wav })
  if (!saved?.ok) {
    const body = (await saved?.json().catch(() => null)) as { error?: string } | null
    return { ok: false, error: body?.error ?? 'Không lưu được file âm thanh.' }
  }
  cache.set(hash, wav.buffer)
  try {
    await set(mark, hash)
  } catch {
    return { ok: false, error: 'Đã lưu file nhưng chưa đánh dấu được. Kiểm tra đã Publish luật mới chưa.' }
  }
  return { ok: true, audio: wav.buffer, created: true }
}

export interface TtsUsage {
  bytes: number
  files: number
  /** Mã các file đang có thật trong KV */
  hashes: string[]
}

export async function ttsUsage(auth: Auth): Promise<TtsUsage | null> {
  const response = await authorized(auth, '/api/tts-cache?usage=1')
  if (!response?.ok) return null
  return (await response.json().catch(() => null)) as TtsUsage | null
}
