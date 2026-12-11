import { prisma } from '@/lib/db'
import { runProjectGeneration } from '@/lib/agent/orchestrator'
import type {
  ChatRequest,
  SseArtifactEvent,
  SseDoneEvent,
  SseDeltaEvent,
  SseErrorEvent,
  SseEventType,
  SseStatusEvent,
  SseCodeEvent,
} from '@/types/contracts'

const encoder = new TextEncoder()

// Vercel Serverless 函数执行时长上限：Hobby 计划最大 60 秒。
// 复杂需求若超时，前端会保留上一可用快照并提示重试；Mock 模式生成更快，适合演示。
export const maxDuration = 60

function sseFrame<T>(event: SseEventType, data: T): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

export async function POST(request: Request) {
  let body: Partial<ChatRequest>

  try {
    body = (await request.json()) as Partial<ChatRequest>
  } catch {
    return Response.json({ message: '请求体必须是 JSON' }, { status: 400 })
  }

  const projectId = typeof body?.projectId === 'string' ? body.projectId.trim() : ''
  const message = typeof body?.message === 'string' ? body.message.trim() : ''

  if (!projectId || !message) {
    return Response.json(
      { message: 'projectId 和 message 必填' },
      { status: 400 },
    )
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true },
  })

  if (!project) {
    return Response.json({ message: '项目不存在' }, { status: 400 })
  }

  const abort = new AbortController()
  let closed = false
  const onAbort = () => abort.abort(request.signal.reason)
  if (request.signal.aborted) onAbort()
  else request.signal.addEventListener('abort', onAbort, { once: true })

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = <T>(event: SseEventType, data: T) => {
        if (!closed && !abort.signal.aborted) controller.enqueue(sseFrame(event, data))
      }
      const heartbeat = setInterval(() => {
        if (!closed && !abort.signal.aborted) {
          controller.enqueue(encoder.encode(': heartbeat\n\n'))
        }
      }, 10_000)
      try {
        send<SseStatusEvent>('status', { phase: 'thinking' })

        for await (const event of runProjectGeneration({ projectId, message, signal: abort.signal })) {
          if (event.type === 'status') {
            send<SseStatusEvent>('status', event.data)
          } else if (event.type === 'delta') {
            send<SseDeltaEvent>('delta', { text: event.text })
          } else if (event.type === 'code') {
            send<SseCodeEvent>('code', event.data)
          } else if (event.type === 'artifact') {
            send<SseArtifactEvent>('artifact', event.data)
          } else {
            send<SseDoneEvent>('done', event.data)
          }
        }
      } catch (error) {
        const detail =
          error instanceof Error ? error.message : '生成链路发生未知错误'
        send<SseErrorEvent>('error', { message: detail })
      } finally {
        clearInterval(heartbeat)
        request.signal.removeEventListener('abort', onAbort)
        if (!closed) {
          closed = true
          controller.close()
        }
      }
    },
    cancel() {
      closed = true
      abort.abort(new DOMException('生成连接已关闭', 'AbortError'))
    },
  })

  return new Response(stream, {
    headers: {
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Content-Type': 'text/event-stream; charset=utf-8',
      'X-Accel-Buffering': 'no',
    },
  })
}
