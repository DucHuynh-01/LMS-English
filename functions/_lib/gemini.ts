/**
 * Cổng gọi Gemini. Google tính hạn mức theo project chứ không theo khoá,
 * nên ưu tiên đổi MODEL; khoá khác chỉ có thêm lượt khi thuộc project khác.
 */

import type { AiConfig } from '../../src/lib/types'

/** Model dự phòng, thử lần lượt sau model chính (GEMINI_MODEL). Tên không còn tồn tại thì tự bỏ qua. */
export const FALLBACK_MODELS = [
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemma-4-31b-it',
  'gemma-4-26b-a4b-it',
]

const API = 'https://generativelanguage.googleapis.com/v1beta'
const MAX_CALLS = 40
const CALL_TIMEOUT_MS = 45_000
/** Quá thời gian này thì thôi thử thêm, để giáo viên không phải chờ mãi */
const DEADLINE_MS = 90_000
const MAX_WAIT_MS = 5_000

export interface GeminiKey {
  key: string
  /** Các khoá cùng `project` dùng chung hạn mức */
  project: string
}

/** Khoá chính đứng đầu, rồi đến các khoá dự phòng theo thứ tự thêm. */
export function orderedKeys(config: AiConfig): GeminiKey[] {
  const backups = Object.entries(config.keys ?? {}).sort(([, a], [, b]) => a.addedAt - b.addedAt)
  return [
    ...(config.key ? [{ key: config.key, project: 'main' }] : []),
    ...backups.map(([id, item]) => ({ key: item.key, project: item.otherProject ? id : 'main' })),
  ]
}

/** Model đọc giọng, thử lần lượt. */
export const TTS_MODELS = [
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-flash-preview-tts',
]

export interface Prompt {
  system?: string
  text: string
  json?: boolean
  /** responseSchema của Gemini */
  schema?: object
}

interface GeminiResponse {
  candidates?: {
    content?: {
      parts?: { text?: string; thought?: boolean; inlineData?: { mimeType?: string; data?: string } }[]
    }
  }[]
}

/** Một việc gửi lên Gemini: cách viết yêu cầu cho từng model và cách đọc kết quả. */
export interface Job<T> {
  body: (model: string) => string
  read: (data: GeminiResponse) => T | null
}

export type GenerateResult<T> =
  | { ok: true; value: T; model: string }
  /** `detail` = lời báo lỗi cuối cùng của Google */
  | { ok: false; reason: 'daily' | 'bad-keys' | 'busy'; detail?: string }

type Failure = 'daily' | 'minute' | 'bad-key' | 'no-model' | 'other'

export function keyTail(key: string): string {
  return key.slice(-4)
}

/** Ngày theo giờ Thái Bình Dương, là giờ Google tính lại hạn mức ngày. */
export function quotaDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(now)
}

/** Khoá của Realtime Database không được chứa . # $ / [ ] */
function markName(project: string, model: string): string {
  return `${project}|${model}`.replace(/[.#$/[\]]/g, '_')
}

function buildBody(model: string, { system, text, json, schema }: Prompt): string {
  // Gemma: gộp chỉ dẫn và yêu cầu JSON vào đầu nội dung.
  if (model.startsWith('gemma')) {
    const rules = [
      system,
      json ? 'Reply with valid JSON only, without code fences.' : '',
      schema ? `The JSON must follow this schema: ${JSON.stringify(schema)}` : '',
    ]
    const merged = [...rules, text].filter(Boolean).join('\n\n')
    return JSON.stringify({ contents: [{ role: 'user', parts: [{ text: merged }] }] })
  }
  return JSON.stringify({
    systemInstruction: system ? { parts: [{ text: system }] } : undefined,
    contents: [{ role: 'user', parts: [{ text }] }],
    generationConfig: json ? { responseMimeType: 'application/json', responseSchema: schema } : undefined,
  })
}

export function textJob(prompt: Prompt): Job<string> {
  return {
    body: (model) => buildBody(model, prompt),
    read: (data) => {
      const parts = data.candidates?.[0]?.content?.parts ?? []
      return parts.filter((part) => !part.thought).map((part) => part.text ?? '').join('') || null
    },
  }
}

/** Chỉ gửi đúng lời cần đọc: thêm câu dặn là model đọc luôn câu dặn. Giọng Anh – Anh đặt bằng cấu hình. */
export function speechJob(text: string, voice: string): Job<{ data: string; mime: string }> {
  return {
    body: (model) =>
      JSON.stringify({
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            languageCode: 'en-GB',
            voiceConfig: /^gemini-(2\.|3\.1)/.test(model)
              ? { prebuiltVoiceConfig: { voiceName: voice } }
              : { voice },
          },
        },
      }),
    read: (data) => {
      const audio = data.candidates?.[0]?.content?.parts?.find((part) => part.inlineData)?.inlineData
      return audio?.data ? { data: audio.data, mime: audio.mimeType ?? '' } : null
    },
  }
}

function classify(status: number, body: string): Failure {
  if (status === 429) return /per.?day|daily|quota_exceeded/i.test(body) ? 'daily' : 'minute'
  if (status === 401 || status === 403) return 'bad-key'
  if (status === 400 && /api.?key/i.test(body)) return 'bad-key'
  if (status === 404) return 'no-model'
  return 'other'
}

function retryDelay(body: string): number {
  const seconds = Number(body.match(/"retryDelay"\s*:\s*"([\d.]+)s"/)?.[1] ?? 2)
  return Math.min(seconds * 1000, MAX_WAIT_MS)
}

function errorDetail(status: number, body: string): string {
  const message = body.match(/"message"\s*:\s*"((?:[^"\\]|\\.)*)"/)?.[1] ?? ''
  return `${status} ${message}`.slice(0, 200).trim()
}

async function callModel<T>(
  key: string,
  model: string,
  job: Job<T>,
): Promise<{ value: T } | { failure: Failure; wait: number; detail: string }> {
  try {
    const response = await fetch(`${API}/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: job.body(model),
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    })
    if (!response.ok) {
      const body = await response.text()
      return {
        failure: classify(response.status, body),
        wait: retryDelay(body),
        detail: errorDetail(response.status, body),
      }
    }
    const value = job.read(await response.json<GeminiResponse>())
    return value === null ? { failure: 'other', wait: 0, detail: 'AI trả về rỗng' } : { value }
  } catch {
    return { failure: 'other', wait: 0, detail: 'Không kết nối được Google' }
  }
}

/** `exhausted` là các cặp (project|model) đã hết lượt hôm nay, được bổ sung trong lúc chạy. */
export async function generate<T>(
  keys: GeminiKey[],
  models: string[],
  job: Job<T>,
  exhausted: Set<string>,
  sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<GenerateResult<T>> {
  let detail: string | undefined
  const badKeys = new Set<string>()
  const started = Date.now()
  let calls = 0
  let sawDaily = false
  let sawBusy = false
  const spent = () => calls >= MAX_CALLS || Date.now() - started > DEADLINE_MS

  for (const model of new Set(models)) {
    nextKey: for (const { key, project } of keys) {
      if (badKeys.has(key)) continue
      const mark = markName(project, model)
      if (exhausted.has(mark)) {
        sawDaily = true
        continue
      }
      // Lần đầu, và thêm một lần nữa nếu chỉ vướng hạn mức theo phút.
      for (let attempt = 0; attempt < 2; attempt++) {
        if (spent()) return { ok: false, reason: 'busy', detail }
        calls++
        const result = await callModel(key, model, job)
        if ('value' in result) return { ok: true, value: result.value, model }
        if (result.failure !== 'no-model') detail = result.detail

        if (result.failure === 'minute' && attempt === 0) {
          await sleep(result.wait)
          continue
        }
        if (result.failure === 'no-model') break nextKey
        if (result.failure === 'bad-key') badKeys.add(key)
        else if (result.failure === 'daily') {
          exhausted.add(mark)
          sawDaily = true
        } else sawBusy = true
        continue nextKey
      }
    }
  }

  if (keys.every(({ key }) => badKeys.has(key))) return { ok: false, reason: 'bad-keys' }
  return { ok: false, reason: sawDaily && !sawBusy ? 'daily' : 'busy', detail }
}

/** Model tạo được nội dung mà khoá này nhìn thấy. Không tốn lượt gọi AI. */
export async function listModels(key: string): Promise<{ models: string[] } | { error: string }> {
  try {
    const response = await fetch(`${API}/models?pageSize=1000`, {
      headers: { 'x-goog-api-key': key },
      signal: AbortSignal.timeout(20_000),
    })
    if (!response.ok) {
      const failure = classify(response.status, await response.text())
      return {
        error: failure === 'bad-key' ? 'Khoá sai hoặc đã bị khoá.' : `Google báo lỗi (mã ${response.status}).`,
      }
    }
    const data = await response.json<{
      models?: { name: string; supportedGenerationMethods?: string[] }[]
    }>()
    return {
      models: (data.models ?? [])
        .filter((model) => model.supportedGenerationMethods?.includes('generateContent'))
        .map((model) => model.name.replace(/^models\//, ''))
        .sort(),
    }
  } catch {
    return { error: 'Không kết nối được Google.' }
  }
}
