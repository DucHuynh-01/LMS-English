import type { AiConfig, AiRequest, AiResponse } from '../../src/lib/types'
import { getCaller, type Caller, type Env } from '../_lib/auth'
import {
  FALLBACK_MODELS,
  generate,
  keyTail,
  listModels,
  orderedKeys,
  quotaDay,
  speechJob,
  textJob,
  TTS_MODELS,
  type Job,
  type Prompt,
} from '../_lib/gemini'
import { auditPrompt, isReportFacts, isSkill, questionPrompt, reportCommentPrompt } from '../_lib/prompts'

const DAILY_MESSAGE = 'AI hết lượt hôm nay, thử lại sau 15 giờ'
const MAX_PROMPT = 4000
const MAX_SPEC = 40_000
const MAX_SPEECH = 1500

const COMPOSE_SYSTEM =
  'You help an English teacher in Vietnam prepare exercises for school students. ' +
  'Write the exercises in English and any instructions for the teacher in Vietnamese. Use plain text.'

function reply(body: AiResponse, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
}

function fail(error: string, status: number): Response {
  return reply({ ok: false, error }, status)
}

function databaseUrl(env: Env, path: string, token: string): string {
  return `${env.FIREBASE_DATABASE_URL.replace(/\/$/, '')}/${path}.json?auth=${encodeURIComponent(token)}`
}

/** Gọi Gemini xoay model và khoá, trả lời theo đúng một kiểu cho mọi việc. */
async function run<T>(
  env: Env,
  caller: Caller,
  config: AiConfig,
  models: string[],
  job: Job<T>,
  success: (value: T) => AiResponse,
): Promise<Response> {
  const keys = orderedKeys(config)
  if (!keys.length) return fail('Chưa có khoá AI. Vào Cài đặt để thêm khoá.', 400)

  const day = quotaDay()
  const saved = config.exhausted?.day === day ? Object.keys(config.exhausted.marks ?? {}) : []
  const exhausted = new Set(saved)

  const result = await generate(keys, models, job, exhausted)

  // Ghi lại cặp nào đã hết lượt để lần sau khỏi gọi thử.
  if (exhausted.size > saved.length) {
    await fetch(databaseUrl(env, 'config/ai/exhausted', caller.token), {
      method: 'PUT',
      body: JSON.stringify({ day, marks: Object.fromEntries([...exhausted].map((mark) => [mark, true])) }),
    }).catch(() => {})
  }

  if (result.ok) return reply(success(result.value), 200, { 'x-model': result.model })
  if (result.reason === 'daily') return reply({ ok: false, error: DAILY_MESSAGE, daily: true }, 429)
  if (result.reason === 'bad-keys') return fail('Không khoá AI nào dùng được. Vào Cài đặt để kiểm tra khoá.', 502)
  return fail(`AI đang bận. Thử lại sau ít phút.${result.detail ? ` (Google: ${result.detail})` : ''}`, 503)
}

function runText(env: Env, caller: Caller, config: AiConfig, prompt: Prompt): Promise<Response> {
  return run(env, caller, config, [env.GEMINI_MODEL, ...FALLBACK_MODELS], textJob(prompt), (text) => ({
    ok: true,
    text,
  }))
}

async function handle(env: Env, caller: Caller, config: AiConfig, body: Partial<AiRequest>): Promise<Response> {
  switch (body.task) {
    case 'compose': {
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
      if (!prompt || prompt.length > MAX_PROMPT) return fail(`Yêu cầu từ 1 đến ${MAX_PROMPT} ký tự.`, 400)
      return runText(env, caller, config, { system: COMPOSE_SYSTEM, text: prompt })
    }
    case 'questions': {
      const spec = body.spec
      const valid =
        spec &&
        isSkill(spec.skill) &&
        Number.isInteger(spec.count) &&
        spec.count >= 1 &&
        spec.count <= 50 &&
        typeof spec.context === 'string' &&
        JSON.stringify(spec).length <= MAX_SPEC
      return valid ? runText(env, caller, config, questionPrompt(spec)) : fail('Yêu cầu soạn không hợp lệ.', 400)
    }
    case 'audit': {
      const { section, level, context } = body
      const valid =
        section &&
        isSkill(section.skill) &&
        Array.isArray(section.questions) &&
        level &&
        typeof context === 'string' &&
        JSON.stringify(body).length <= MAX_SPEC
      return valid
        ? runText(env, caller, config, auditPrompt(section, level, context))
        : fail('Yêu cầu soát đề không hợp lệ.', 400)
    }
    case 'tts': {
      const text = typeof body.text === 'string' ? body.text.trim() : ''
      if (!text || text.length > MAX_SPEECH || (body.voice !== 'Kore' && body.voice !== 'Puck')) {
        return fail('Lời đọc không hợp lệ.', 400)
      }
      return run(env, caller, config, TTS_MODELS, speechJob(text, body.voice), (audio) => ({
        ok: true,
        text: '',
        audio,
      }))
    }
    case 'report-comment':
      return isReportFacts(body.facts)
        ? runText(env, caller, config, reportCommentPrompt(body.facts))
        : fail('Số liệu phiếu không hợp lệ.', 400)
    case 'check-key': {
      const matches = orderedKeys(config).filter(({ key }) => keyTail(key) === body.keyTail)
      if (!matches.length) return fail('Không thấy khoá này.', 404)
      for (const { key } of matches) {
        const result = await listModels(key)
        if ('error' in result) return fail(result.error, 502)
      }
      return reply({ ok: true, text: 'Khoá dùng được.' })
    }
    case 'models': {
      const report = await Promise.all(
        orderedKeys(config)
          .slice(0, 10)
          .map(async ({ key }) => ({ keyTail: keyTail(key), ...(await listModels(key)) })),
      )
      return reply({ ok: true, text: '', report })
    }
    default:
      return fail('Yêu cầu không hợp lệ.', 400)
  }
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const caller = await getCaller(request, env)
  if (!caller) return fail('Bạn cần đăng nhập lại.', 401)
  // Học sinh chỉ được chấm nói, tính năng đó chưa làm nên hiện chưa mở việc nào cho học sinh.
  if (caller.role !== 'teacher') return fail('Chỉ giáo viên được dùng.', 403)

  const body = await request.json<Partial<AiRequest> | null>().catch(() => null)
  if (!body) return fail('Yêu cầu không hợp lệ.', 400)

  // Đọc khoá bằng token của người gọi nên luật Database vẫn áp dụng.
  const response = await fetch(databaseUrl(env, 'config/ai', caller.token))
  if (!response.ok) return fail('Không đọc được khoá AI.', 502)
  const config = (await response.json<AiConfig | null>()) ?? {}

  return handle(env, caller, config, body)
}
