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
} from '@/types/contracts'

const encoder = new TextEncoder()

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

  const projectId = body.projectId?.trim()
  const message = body.message?.trim()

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

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(
          sseFrame<SseStatusEvent>('status', { phase: 'thinking' }),
        )

        for await (const event of runProjectGeneration({ projectId, message })) {
          if (event.type === 'delta') {
            controller.enqueue(
              sseFrame<SseDeltaEvent>('delta', { text: event.text }),
            )
          } else if (event.type === 'artifact') {
            controller.enqueue(
              sseFrame<SseArtifactEvent>('artifact', event.data),
            )
          } else {
            controller.enqueue(sseFrame<SseDoneEvent>('done', event.data))
          }
        }
      } catch (error) {
        const detail =
          error instanceof Error ? error.message : '生成链路发生未知错误'
        controller.enqueue(sseFrame<SseErrorEvent>('error', { message: detail }))
      } finally {
        controller.close()
      }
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
