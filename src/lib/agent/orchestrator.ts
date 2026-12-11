import { prisma } from '@/lib/db'
import { buildSystemPrompt, buildUserPrompt } from '@/lib/agent/prompt'
import { parseAgentGeneration, parseFileAssetsJson } from '@/lib/agent/parser'
import { ReplyStreamExtractor } from '@/lib/agent/reply-stream'
import { streamSiliconFlowJson } from '@/lib/llm/siliconflow'
import { streamMockGeneration } from '@/lib/llm/mock-generator'
import type {
  FileAsset,
  MessageDTO,
  SseArtifactEvent,
  SseDoneEvent,
} from '@/types/contracts'

type OrchestratorEvent =
  | { type: 'delta'; text: string }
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
}): AsyncGenerator<OrchestratorEvent> {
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
        messages: [
          { role: 'system', content: buildSystemPrompt() },
          { role: 'user', content: prompt },
        ],
      })
    : streamMockGeneration({ prompt: input.message, mode })

  let raw = ''
  let sentDelta = false
  const replyStream = new ReplyStreamExtractor()
  for await (const chunk of textStream) {
    raw += chunk
    const delta = replyStream.push(chunk)
    if (delta) {
      sentDelta = true
      yield { type: 'delta', text: delta }
    }
  }

  const generation = parseAgentGeneration(raw)
  if (!sentDelta) {
    yield { type: 'delta', text: generation.reply }
  }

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
