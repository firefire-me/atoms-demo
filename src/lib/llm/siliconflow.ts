interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface StreamSiliconFlowInput {
  messages: ChatMessage[]
  signal?: AbortSignal
}

function timeoutSetting(name: string, fallback: number): number {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value > 0 ? value : fallback
}

export async function* streamSiliconFlowJson(
  input: StreamSiliconFlowInput,
): AsyncGenerator<string> {
  const apiKey = process.env.SILICONFLOW_API_KEY?.trim()
  const baseUrl = process.env.SILICONFLOW_BASE_URL?.trim()
  const model = process.env.SILICONFLOW_CHAT_MODEL?.trim()

  if (!apiKey) {
    throw new Error('SILICONFLOW_API_KEY 缺失')
  }
  if (!baseUrl) {
    throw new Error('SILICONFLOW_BASE_URL 缺失')
  }
  if (!model) {
    throw new Error('SILICONFLOW_CHAT_MODEL 缺失')
  }

  const abort = new AbortController()
  const onAbort = () => abort.abort(input.signal?.reason)
  if (input.signal?.aborted) onAbort()
  else input.signal?.addEventListener('abort', onAbort, { once: true })
  const totalTimeout = setTimeout(() => {
    abort.abort(new Error('生成超时，请缩短需求后重试；上一版本已保留。'))
  }, timeoutSetting('GENERATION_TIMEOUT_MS', 180_000))
  let idleTimeout: ReturnType<typeof setTimeout> | undefined
  const resetIdleTimeout = () => {
    clearTimeout(idleTimeout)
    idleTimeout = setTimeout(() => {
      abort.abort(new Error('模型长时间未返回内容，请重试；上一版本已保留。'))
    }, timeoutSetting('GENERATION_IDLE_TIMEOUT_MS', 45_000))
  }
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  resetIdleTimeout()

  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      signal: abort.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: input.messages,
        stream: true,
        response_format: { type: 'json_object' },
        temperature: 0.4,
      }),
    })

    if (!response.ok || !response.body) {
      const detail = await response.text().catch(() => '')
      throw new Error(`SiliconFlow 请求失败: ${response.status} ${detail}`)
    }

    reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (value?.length) resetIdleTimeout()
      buffer += decoder.decode(value, { stream: !done })
      const lines = buffer.split('\n')
      buffer = done ? '' : lines.pop() ?? ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || !trimmed.startsWith('data:')) {
          continue
        }

        const data = trimmed.slice(5).trim()
        if (data === '[DONE]') {
          return
        }

        const parsed = JSON.parse(data) as {
          error?: { message?: string }
          choices?: Array<{ delta?: { content?: string }; finish_reason?: string }>
        }
        if (parsed.error) throw new Error(parsed.error.message || '模型返回错误，请重试')
        if (parsed.choices?.[0]?.finish_reason === 'length') {
          throw new Error('生成内容超出模型输出长度，请缩短需求后重试')
        }
        const content = parsed.choices?.[0]?.delta?.content
        if (content) {
          yield content
        }
      }
      if (done) break
    }
  } catch (error) {
    if (abort.signal.aborted) throw abort.signal.reason
    throw error
  } finally {
    clearTimeout(totalTimeout)
    clearTimeout(idleTimeout)
    input.signal?.removeEventListener('abort', onAbort)
    await reader?.cancel().catch(() => {})
    reader?.releaseLock()
  }
}
