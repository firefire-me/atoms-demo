"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { useSseChat } from "@/components/chat/useSseChat";
import { PreviewPanel } from "@/components/preview/PreviewPanel";
import { ProjectSidebar } from "@/components/projects/ProjectSidebar";
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  rollbackProject,
} from "@/lib/client/api";
import type {
  MessageDTO,
  ProjectDTO,
  ProjectDetailDTO,
  SnapshotDTO,
  SseArtifactEvent,
} from "@/types/contracts";

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "操作失败，请稍后重试";
}

function toProject(detail: ProjectDetailDTO): ProjectDTO {
  return {
    id: detail.id,
    name: detail.name,
    description: detail.description,
    currentSnapshotId: detail.currentSnapshotId,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
  };
}

function createTempMessage(projectId: string, role: MessageDTO["role"], content: string): MessageDTO {
  return {
    id: `temp-${role}-${crypto.randomUUID()}`,
    projectId,
    role,
    content,
    createdAt: new Date().toISOString(),
  };
}

export default function Home() {
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [currentProject, setCurrentProject] = useState<ProjectDTO | null>(null);
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [snapshots, setSnapshots] = useState<SnapshotDTO[]>([]);
  const [currentSnapshotId, setCurrentSnapshotId] = useState<string | null>(null);
  const [activeSnapshotId, setActiveSnapshotId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [isProjectsLoading, setIsProjectsLoading] = useState(true);
  const [projectError, setProjectError] = useState<string | null>(null);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [rollingSnapshotId, setRollingSnapshotId] = useState<string | null>(null);

  const streamAssistantIdRef = useRef<string | null>(null);
  const streamingProjectIdRef = useRef<string | null>(null);
  const currentProjectIdRef = useRef<string | null>(null);
  const previewBeforeStreamRef = useRef<{
    snapshots: SnapshotDTO[];
    currentSnapshotId: string | null;
    activeSnapshotId: string | null;
  } | null>(null);

  useEffect(() => {
    currentProjectIdRef.current = selectedProjectId;
  }, [selectedProjectId]);

  const applyProjectDetail = useCallback((detail: ProjectDetailDTO, preferredSnapshotId?: string | null) => {
    const project = toProject(detail);
    const orderedSnapshots = [...detail.snapshots].sort((a, b) => a.version - b.version);
    const fallbackSnapshotId = detail.currentSnapshotId ?? orderedSnapshots.at(-1)?.id ?? null;

    setCurrentProject(project);
    setMessages(detail.messages);
    setSnapshots(orderedSnapshots);
    setCurrentSnapshotId(detail.currentSnapshotId);
    setActiveSnapshotId(preferredSnapshotId ?? fallbackSnapshotId);
    setProjects((previous) => {
      if (previous.some((item) => item.id === project.id)) {
        return previous.map((item) => (item.id === project.id ? project : item));
      }

      return [project, ...previous];
    });
  }, []);

  const loadProjectDetail = useCallback(
    async (
      projectId: string,
      preferredSnapshotId?: string | null,
      options: { applyToView?: boolean } = {},
    ) => {
      const applyToView = options.applyToView ?? true;

      try {
        const detail = await getProject(projectId);
        if (applyToView && currentProjectIdRef.current === projectId) {
          applyProjectDetail(detail, preferredSnapshotId);
          setWorkspaceError(null);
        } else {
          const project = toProject(detail);
          setProjects((previous) =>
            previous.some((item) => item.id === project.id)
              ? previous.map((item) => (item.id === project.id ? project : item))
              : [project, ...previous],
          );
        }
      } catch (error) {
        if (applyToView && currentProjectIdRef.current === projectId) {
          setWorkspaceError(errorMessage(error));
          setCurrentProject(null);
          setMessages([]);
          setSnapshots([]);
          setCurrentSnapshotId(null);
          setActiveSnapshotId(null);
        } else {
          setProjectError(errorMessage(error));
        }
      }
    },
    [applyProjectDetail],
  );

  // 首次挂载拉取项目列表：async 内的 setState 均在 await 之后，属合法的外部数据同步
  useEffect(() => {
    let cancelled = false;

    async function loadProjects() {
      try {
        const data = await listProjects();
        if (cancelled) {
          return;
        }
        setProjects(data);
        setProjectError(null);
        setSelectedProjectId((previous) => {
          if (previous && data.some((project) => project.id === previous)) {
            return previous;
          }

          return data[0]?.id ?? null;
        });
      } catch (error) {
        if (cancelled) {
          return;
        }
        setProjectError(errorMessage(error));
        setProjects([]);
        setSelectedProjectId(null);
      } finally {
        if (!cancelled) {
          setIsProjectsLoading(false);
        }
      }
    }

    void loadProjects();
    return () => {
      cancelled = true;
    };
  }, []);

  // 选中项目变化时拉取详情；setState 均在 await 之后
  useEffect(() => {
    if (!selectedProjectId) {
      return;
    }

    // guard 后显式收窄为 string，保证嵌套 async 函数内类型稳定
    const projectId: string = selectedProjectId;
    let cancelled = false;

    async function loadDetail() {
      try {
        const detail = await getProject(projectId);
        if (cancelled) {
          return;
        }
        if (currentProjectIdRef.current === projectId) {
          applyProjectDetail(detail);
          setWorkspaceError(null);
        }
      } catch (error) {
        if (cancelled) {
          return;
        }
        if (currentProjectIdRef.current === projectId) {
          setWorkspaceError(errorMessage(error));
          setCurrentProject(null);
          setMessages([]);
          setSnapshots([]);
          setCurrentSnapshotId(null);
          setActiveSnapshotId(null);
        } else {
          setProjectError(errorMessage(error));
        }
      }
    }

    void loadDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedProjectId, applyProjectDetail]);

  // 渲染期派生视图：仅当选中项目的详情已加载到 currentProject 时才展示，
  // 避免用 effect 同步清空状态（react-hooks/set-state-in-effect）
  const view = useMemo(() => {
    const isViewingLoadedProject = Boolean(
      selectedProjectId && currentProject?.id === selectedProjectId,
    );
    return {
      isViewingLoadedProject,
      currentProject: isViewingLoadedProject ? currentProject : null,
      messages: isViewingLoadedProject ? messages : [],
      snapshots: isViewingLoadedProject ? snapshots : [],
      currentSnapshotId: isViewingLoadedProject ? currentSnapshotId : null,
      activeSnapshotId: isViewingLoadedProject ? activeSnapshotId : null,
    };
  }, [selectedProjectId, currentProject, messages, snapshots, currentSnapshotId, activeSnapshotId]);

  // 详情加载态同样派生：已选中但详情尚未到位且无错误时为加载中
  const isDetailLoading = Boolean(
    selectedProjectId && currentProject?.id !== selectedProjectId && !workspaceError,
  );

  const { sendMessage, stopGeneration, isStreaming, elapsedSeconds, phase, generation, error: chatError } = useSseChat({
    onDelta: (text) => {
      const assistantId = streamAssistantIdRef.current;
      const streamingProjectId = streamingProjectIdRef.current;
      if (!assistantId || currentProjectIdRef.current !== streamingProjectId) {
        return;
      }

      setMessages((previous) =>
        previous.map((message) =>
          message.id === assistantId ? { ...message, content: `${message.content}${text}` } : message,
        ),
      );
    },
    onArtifact: (artifact: SseArtifactEvent) => {
      const streamingProjectId = streamingProjectIdRef.current;
      if (!streamingProjectId || currentProjectIdRef.current !== streamingProjectId) {
        return;
      }

      const snapshot: SnapshotDTO = {
        id: artifact.snapshotId,
        projectId: streamingProjectId,
        version: artifact.version,
        files: artifact.files,
        summary: artifact.summary,
        createdAt: new Date().toISOString(),
      };

      setSnapshots((previous) => {
        const merged = [...previous.filter((item) => item.id !== snapshot.id), snapshot];
        return merged.sort((a, b) => a.version - b.version);
      });
      setCurrentSnapshotId(snapshot.id);
      setActiveSnapshotId(snapshot.id);
    },
    onDone: (event) => {
      const assistantId = streamAssistantIdRef.current;
      const streamingProjectId = streamingProjectIdRef.current;
      const stillViewingStreamingProject = currentProjectIdRef.current === streamingProjectId;

      if (assistantId && stillViewingStreamingProject) {
        setMessages((previous) =>
          previous.map((message) =>
            message.id === assistantId ? { ...message, id: event.messageId } : message,
          ),
        );
      }

      streamAssistantIdRef.current = null;
      previewBeforeStreamRef.current = null;
      streamingProjectIdRef.current = null;

      if (streamingProjectId) {
        void loadProjectDetail(streamingProjectId, event.snapshotId, {
          applyToView: stillViewingStreamingProject,
        });
      }
    },
    onError: (message) => {
      const assistantId = streamAssistantIdRef.current;
      const streamingProjectId = streamingProjectIdRef.current;
      const stillViewingStreamingProject = currentProjectIdRef.current === streamingProjectId;

      if (stillViewingStreamingProject) {
        const previousPreview = previewBeforeStreamRef.current;
        if (previousPreview) {
          setSnapshots(previousPreview.snapshots);
          setCurrentSnapshotId(previousPreview.currentSnapshotId);
          setActiveSnapshotId(previousPreview.activeSnapshotId);
        }

        if (assistantId) {
          setMessages((previous) =>
            previous.map((item) => {
              if (item.id !== assistantId) {
                return item;
              }

              return {
                ...item,
                content: item.content ? `${item.content}\n\n（生成失败：${message}）` : `生成失败：${message}`,
              };
            }),
          );
        }
      }

      streamAssistantIdRef.current = null;
      previewBeforeStreamRef.current = null;
      streamingProjectIdRef.current = null;
    },
  });

  const activeSnapshot = useMemo(() => {
    return (
      view.snapshots.find((snapshot) => snapshot.id === view.activeSnapshotId) ??
      view.snapshots.find((snapshot) => snapshot.id === view.currentSnapshotId) ??
      view.snapshots.at(-1) ??
      null
    );
  }, [view.snapshots, view.activeSnapshotId, view.currentSnapshotId]);

  function handleSelectProject(projectId: string) {
    if (projectId === selectedProjectId) {
      return;
    }

    setSelectedProjectId(projectId);
  }

  async function handleCreateProject(name: string) {
    try {
      const project = await createProject({ name });
      setProjects((previous) => [project, ...previous.filter((item) => item.id !== project.id)]);
      setSelectedProjectId(project.id);
      setProjectError(null);
    } catch (error) {
      setProjectError(errorMessage(error));
    }
  }

  async function handleDeleteProject(projectId: string) {
    try {
      await deleteProject(projectId);
      const remaining = projects.filter((project) => project.id !== projectId);
      setProjects(remaining);
      setProjectError(null);

      if (selectedProjectId === projectId) {
        const nextProjectId = remaining[0]?.id ?? null;
        setSelectedProjectId(nextProjectId);
      }
    } catch (error) {
      setProjectError(errorMessage(error));
    }
  }

  async function handleRollback(snapshotId: string) {
    if (!view.currentProject) {
      setWorkspaceError("请先选择项目，再执行回滚。");
      return;
    }

    setRollingSnapshotId(snapshotId);
    try {
      await rollbackProject(view.currentProject.id, { snapshotId });
      const detail = await getProject(view.currentProject.id);
      applyProjectDetail(detail, detail.currentSnapshotId ?? snapshotId);
      setWorkspaceError(null);
    } catch (error) {
      setWorkspaceError(errorMessage(error));
    } finally {
      setRollingSnapshotId(null);
    }
  }

  function handleSend(message = draft) {
    const trimmed = message.trim();
    if (!trimmed || isStreaming) {
      return;
    }

    if (!view.currentProject) {
      setWorkspaceError("请先创建或选择项目，再发送生成请求。");
      return;
    }

    const userMessage = createTempMessage(view.currentProject.id, "user", trimmed);
    const assistantMessage = createTempMessage(view.currentProject.id, "assistant", "");

    streamAssistantIdRef.current = assistantMessage.id;
    streamingProjectIdRef.current = view.currentProject.id;
    previewBeforeStreamRef.current = {
      snapshots,
      currentSnapshotId,
      activeSnapshotId,
    };

    setMessages((previous) => [...previous, userMessage, assistantMessage]);
    setDraft("");
    setWorkspaceError(null);
    void sendMessage({ projectId: view.currentProject.id, message: trimmed });
  }

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-800 bg-[#0a0a0a] px-5">
        <div className="flex items-center gap-3">
          <div className="grid size-8 place-items-center rounded-xl border border-zinc-700 bg-zinc-900 text-sm font-bold">
            原
          </div>
          <div>
            <p className="text-sm font-semibold text-zinc-50">原子工坊</p>
            <p className="text-xs text-zinc-500">项目列表｜对话流｜沙箱预览</p>
          </div>
        </div>
        <div className="text-right text-xs text-zinc-500">
          {view.currentProject ? `当前项目：${view.currentProject.name}` : "等待选择项目"}
          {isDetailLoading ? <span className="ml-2 text-zinc-300">正在同步详情……</span> : null}
        </div>
      </header>

      <main className="flex min-h-0 flex-1 overflow-hidden">
        <ProjectSidebar
          projects={projects}
          currentProjectId={selectedProjectId}
          isLoading={isProjectsLoading}
          isStreaming={isStreaming}
          error={projectError}
          onSelect={handleSelectProject}
          onCreate={handleCreateProject}
          onDelete={handleDeleteProject}
        />

        <div className="flex min-w-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            {workspaceError ? (
              <div className="border-b border-red-500/30 bg-red-500/10 px-5 py-2 text-sm text-red-100">
                {workspaceError}
              </div>
            ) : null}
            <ChatPanel
              messages={view.messages}
              draft={draft}
              isStreaming={isStreaming}
              elapsedSeconds={elapsedSeconds}
              generation={generation?.projectId === selectedProjectId ? generation : null}
              phase={phase}
              error={chatError}
              disabled={!view.currentProject}
              onDraftChange={setDraft}
              onSend={handleSend}
              onStop={stopGeneration}
            />
          </div>

          <PreviewPanel
            projectId={view.currentProject?.id ?? null}
            snapshot={activeSnapshot}
            snapshots={view.snapshots}
            activeSnapshotId={activeSnapshot?.id ?? view.activeSnapshotId}
            currentSnapshotId={view.currentSnapshotId}
            rollingSnapshotId={rollingSnapshotId}
            onSelectSnapshot={setActiveSnapshotId}
            onRollback={handleRollback}
          />
        </div>
      </main>
    </div>
  );
}
