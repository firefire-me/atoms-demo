interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface StreamSiliconFlowInput {
  messages: ChatMessage[]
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

  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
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

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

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
        choices?: Array<{ delta?: { content?: string } }>
      }
      const content = parsed.choices?.[0]?.delta?.content
      if (content) {
        yield content
      }
    }
  }
}
