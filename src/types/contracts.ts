/**
 * 原子工坊 —— 前后端共享契约（主 Agent 统一维护，子任务只读）
 * 后端 API、SSE 事件、前端数据消费全部以本文件为准。
 */

// ---------- 领域模型 ----------

/** 生成产物中的单个文件 */
export interface FileAsset {
  /** 相对路径，只允许 index.html / style.css / app.js 等 plain 文件名，禁止 .. 和绝对路径 */
  path: string;
  content: string;
}

/** LLM / Mock 生成器的结构化输出契约 */
export interface AgentGeneration {
  /** 给用户看的自然语言回复 */
  reply: string;
  /** full=首版全量生成；patch=迭代修改（工程上仍输出全量文件集合） */
  mode: 'full' | 'patch';
  files: FileAsset[];
}

export type MessageRole = 'user' | 'assistant';

export interface MessageDTO {
  id: string;
  projectId: string;
  role: MessageRole;
  content: string;
  createdAt: string;
}

export interface SnapshotDTO {
  id: string;
  projectId: string;
  version: number;
  files: FileAsset[];
  summary: string;
  createdAt: string;
}

export interface ProjectDTO {
  id: string;
  name: string;
  description: string | null;
  currentSnapshotId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetailDTO extends ProjectDTO {
  messages: MessageDTO[];
  snapshots: SnapshotDTO[];
}

// ---------- REST API 契约 ----------

/** POST /api/projects */
export interface CreateProjectRequest {
  name: string;
  description?: string;
}

/** POST /api/projects/:id/messages */
export interface CreateMessageRequest {
  content: string;
}

// ---------- SSE 对话生成链路 ----------

/** POST /api/chat 请求体 */
export interface ChatRequest {
  projectId: string;
  message: string;
}

export type SseEventType =
  | 'status'
  | 'delta'
  | 'code'
  | 'artifact'
  | 'done'
  | 'error';

export interface SseStatusEvent {
  phase: 'thinking' | 'generating' | 'persisting';
}

export interface SseDeltaEvent {
  /** 自然语言回复增量（打字机效果） */
  text: string;
}

/** Decoded source code increment; incomplete files are for display only. */
export interface SseCodeEvent {
  path: string;
  text: string;
}

export interface LiveGenerationDTO {
  requestId: string;
  projectId: string;
  files: FileAsset[];
  state: 'generating' | 'complete' | 'interrupted';
}

export interface SseArtifactEvent {
  files: FileAsset[];
  version: number;
  snapshotId: string;
  summary: string;
}

export interface SseDoneEvent {
  snapshotId: string;
  version: number;
  messageId: string;
}

export interface SseErrorEvent {
  message: string;
}

// ---------- 版本回滚 ----------

/** POST /api/projects/:id/rollback */
export interface RollbackRequest {
  snapshotId: string;
}

// ---------- 空状态示例 Prompt ----------

export const SAMPLE_PROMPTS = [
  {
    key: 'todo',
    title: '待办清单应用',
    prompt: '做一个待办清单应用，支持新增、勾选完成、删除任务，数据保存在 localStorage，刷新不丢失，界面简洁有科技感。',
  },
  {
    key: 'kanban',
    title: '看板式任务管理',
    prompt: '做一个看板式任务管理应用，有待办、进行中、已完成三列，支持新增卡片和列间拖动，数据保存在 localStorage。',
  },
  {
    key: 'landing',
    title: '产品落地页',
    prompt: '做一个 AI 产品的营销落地页，包含通栏头部、功能特性卡片、数据展示区和行动召唤按钮，深色科技风格。',
  },
] as const;
