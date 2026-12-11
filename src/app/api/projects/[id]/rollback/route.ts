import { prisma } from '@/lib/db'
import type { ProjectDTO, RollbackRequest } from '@/types/contracts'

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

export async function POST(request: Request, ctx: ParamsContext) {
  const { id } = await ctx.params
  let body: Partial<RollbackRequest>

  try {
    body = (await request.json()) as Partial<RollbackRequest>
  } catch {
    return Response.json({ message: '请求体必须是 JSON' }, { status: 400 })
  }

  const snapshotId = body.snapshotId?.trim()
  if (!snapshotId) {
    return Response.json({ message: 'snapshotId 必填' }, { status: 400 })
  }

  const snapshot = await prisma.snapshot.findFirst({
    where: { id: snapshotId, projectId: id },
    select: { id: true },
  })

  if (!snapshot) {
    return Response.json({ message: '快照不存在或不属于该项目' }, { status: 400 })
  }

  const project = await prisma.project.update({
    where: { id },
    data: { currentSnapshotId: snapshot.id, updatedAt: new Date() },
  })

  return Response.json(toProjectDTO(project))
}
