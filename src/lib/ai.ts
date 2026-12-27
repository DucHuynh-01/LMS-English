import type { Auth } from 'firebase/auth'
import { callApi } from './api'
import type { AiRequest, AiResponse } from './types'

/** Gọi AI qua server. Trình duyệt không bao giờ gọi thẳng Gemini. `model` là model đã trả lời. */
export async function callAi(auth: Auth, request: AiRequest): Promise<AiResponse & { model?: string }> {
  let model: string | undefined
  const result = await callApi<AiResponse>(auth, '/api/ai', request, (response) => {
    model = response.headers.get('x-model') ?? undefined
  })
  return { ...result, model }
}
