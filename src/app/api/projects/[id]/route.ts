import { prisma } from '@/lib/db'
import { parseFileAssetsJson } from '@/lib/agent/parser'
import type {
  MessageDTO,
  ProjectDTO,
  ProjectDetailDTO,
  SnapshotDTO,
} from '@/types/contracts'

type ParamsContext = { params: Promise<{ id: string }> }

function toProjectDTO(project: {
  id: string
  name: string
  description: string | null
  currentSnapshotId: string | null
  createdAt: Date
  updatedAt: Date
}): ProjectDTO {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    currentSnapshotId: project.currentSnapshotId,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  }
}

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

function toSnapshotDTO(snapshot: {
  id: string
  projectId: string
  version: number
  files: string
  summary: string
  createdAt: Date
}): SnapshotDTO {
  return {
    id: snapshot.id,
    projectId: snapshot.projectId,
    version: snapshot.version,
    files: parseFileAssetsJson(snapshot.files),
    summary: snapshot.summary,
    createdAt: snapshot.createdAt.toISOString(),
  }
}

export async function GET(_request: Request, ctx: ParamsContext) {
  const { id } = await ctx.params
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      messages: { orderBy: { createdAt: 'asc' } },
      snapshots: { orderBy: { version: 'asc' } },
    },
  })

  if (!project) {
    return Response.json({ message: '项目不存在' }, { status: 404 })
  }

  const dto: ProjectDetailDTO = {
    ...toProjectDTO(project),
    messages: project.messages.map(toMessageDTO),
    snapshots: project.snapshots.map(toSnapshotDTO),
  }

  return Response.json(dto)
}

export async function DELETE(_request: Request, ctx: ParamsContext) {
  const { id } = await ctx.params
  const project = await prisma.project.findUnique({ where: { id } })

  if (!project) {
    return Response.json({ message: '项目不存在' }, { status: 404 })
  }

  await prisma.project.delete({ where: { id } })
  return Response.json({ ok: true })
}
