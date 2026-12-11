import { prisma } from '@/lib/db'
import { buildSystemPrompt, buildUserPrompt } from '@/lib/agent/prompt'
import { parseAgentGeneration, parseFileAssetsJson } from '@/lib/agent/parser'
import { ReplyStreamExtractor } from '@/lib/agent/reply-stream'
import { FileStreamExtractor } from '@/lib/agent/file-stream'
import { streamSiliconFlowJson } from '@/lib/llm/siliconflow'
import { streamMockGeneration } from '@/lib/llm/mock-generator'
import type {
  FileAsset,
  MessageDTO,
  SseArtifactEvent,
  SseDoneEvent,
  SseStatusEvent,
  SseCodeEvent,
} from '@/types/contracts'

type OrchestratorEvent =
  | { type: 'status'; data: SseStatusEvent }
  | { type: 'delta'; text: string }
  | { type: 'code'; data: SseCodeEvent }
  | { type: 'artifact'; data: SseArtifactEvent }
  | { type: 'done'; data: SseDoneEvent }

function toMessageDTO(message: {
  id: string
  projectId: string
  role: string
  content: string
  createdAt: Date
}): MessageDTO {
  return {
    id: message.id,
    projectId: message.projectId,
    role: message.role === 'assistant' ? 'assistant' : 'user',
    content: message.content,
    createdAt: message.createdAt.toISOString(),
  }
}

async function getCurrentFiles(
  projectId: string,
  currentSnapshotId: string | null,
): Promise<FileAsset[]> {
  if (!currentSnapshotId) {
    return []
  }

  const snapshot = await prisma.snapshot.findFirst({
    where: { id: currentSnapshotId, projectId },
    select: { files: true },
  })

  return snapshot ? parseFileAssetsJson(snapshot.files) : []
}

export async function* runProjectGeneration(input: {
  projectId: string
  message: string
  signal?: AbortSignal
}): AsyncGenerator<OrchestratorEvent> {
  input.signal?.throwIfAborted()
  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    select: { id: true, currentSnapshotId: true },
  })

  if (!project) {
    throw new Error('项目不存在')
  }

  const [recentMessagesDesc, currentFiles] = await Promise.all([
    prisma.message.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    getCurrentFiles(project.id, project.currentSnapshotId),
  ])
  const recentMessages = recentMessagesDesc.reverse().map(toMessageDTO)
  const mode = currentFiles.length > 0 ? 'patch' : 'full'
  const prompt = buildUserPrompt({
    history: recentMessages,
    currentFiles,
    instruction: input.message,
    mode,
  })

  const textStream = process.env.SILICONFLOW_API_KEY?.trim()
    ? streamSiliconFlowJson({
        signal: input.signal,
        messages: [
          { role: 'system', content: buildSystemPrompt() },
          { role: 'user', content: prompt },
        ],
      })
    : streamMockGeneration({ prompt: input.message, mode })

  let raw = ''
  let sentDelta = false
  let startedGenerating = false
  const replyStream = new ReplyStreamExtractor()
  const fileStream = new FileStreamExtractor()
  for await (const chunk of textStream) {
    input.signal?.throwIfAborted()
    if (!startedGenerating) {
      startedGenerating = true
      yield { type: 'status', data: { phase: 'generating' } }
    }
    raw += chunk
    const delta = replyStream.push(chunk)
    if (delta) {
      sentDelta = true
      yield { type: 'delta', text: delta }
    }
    for (const code of fileStream.push(chunk)) {
      yield { type: 'code', data: code }
    }
  }

  const generation = parseAgentGeneration(raw)
  input.signal?.throwIfAborted()
  if (!sentDelta) {
    yield { type: 'delta', text: generation.reply }
  }

  yield { type: 'status', data: { phase: 'persisting' } }
  input.signal?.throwIfAborted()
  const persisted = await prisma.$transaction(async (tx) => {
    const maxVersion = await tx.snapshot.aggregate({
      where: { projectId: project.id },
      _max: { version: true },
    })
    const version = (maxVersion._max.version ?? 0) + 1

    const userMessage = await tx.message.create({
      data: {
        projectId: project.id,
        role: 'user',
        content: input.message,
      },
    })
    const assistantMessage = await tx.message.create({
      data: {
        projectId: project.id,
        role: 'assistant',
        content: generation.reply,
      },
    })
    const snapshot = await tx.snapshot.create({
      data: {
        projectId: project.id,
        version,
        files: JSON.stringify(generation.files),
        summary: generation.reply,
      },
    })
    input.signal?.throwIfAborted()
    await tx.project.update({
      where: { id: project.id },
      data: { currentSnapshotId: snapshot.id, updatedAt: new Date() },
    })

    return { snapshot, userMessage, assistantMessage }
  })

  yield {
    type: 'artifact',
    data: {
      files: generation.files,
      version: persisted.snapshot.version,
      snapshotId: persisted.snapshot.id,
      summary: generation.reply,
    },
  }
  yield {
    type: 'done',
    data: {
      snapshotId: persisted.snapshot.id,
      version: persisted.snapshot.version,
      messageId: persisted.assistantMessage.id,
    },
  }
}
