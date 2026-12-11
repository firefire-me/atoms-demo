"use client";

import { Download } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SnapshotDTO } from "@/types/contracts";
import {
  composePreviewSrcDoc,
  isStorageEntries,
  PREVIEW_STORAGE_PREFIX,
  type StorageEntries,
} from "@/lib/sandbox/storage";
import { Button } from "@/components/ui/Button";

type PreviewFrameProps = {
  snapshot: SnapshotDTO | null;
  projectId: string | null;
};

export function PreviewFrame({ snapshot, projectId }: PreviewFrameProps) {
  const [srcDoc, setSrcDoc] = useState("");
  const [composeError, setComposeError] = useState<string | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!snapshot || !projectId) {
      return;
    }

    const channel = crypto.randomUUID();
    const storageKey = `${PREVIEW_STORAGE_PREFIX}${projectId}`;
    function onPreviewMessage(event: MessageEvent) {
      if (event.source !== frameRef.current?.contentWindow || event.origin !== "null") {
        return;
      }
      const data = event.data;
      if (!data || data.channel !== channel) {
        return;
      }
      if (data.type === "atoms-preview-storage" && isStorageEntries(data.entries)) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(data.entries));
        } catch {
          setComposeError("浏览器无法保存应用数据，请检查存储权限或可用空间。");
        }
      } else if (data.type === "atoms-preview-error" && typeof data.message === "string") {
        setComposeError(`应用运行出错：${data.message}`);
      }
    }
    window.addEventListener("message", onPreviewMessage);
    const timer = window.setTimeout(() => {
      try {
        let entries: StorageEntries = [];
        try {
          const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
          if (isStorageEntries(saved)) entries = saved;
        } catch {
          // Storage may be unavailable; the preview still works in memory.
        }
        setSrcDoc(composePreviewSrcDoc(snapshot.files, entries, channel));
        setComposeError(null);
      } catch (error) {
        setSrcDoc("");
        setComposeError(error instanceof Error ? error.message : "预览文件无法渲染");
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onPreviewMessage);
    };
  }, [snapshot, projectId]);

  const canExport = Boolean(projectId && snapshot);

  const title = useMemo(() => {
    if (!snapshot) {
      return "沙箱预览";
    }

    return `沙箱预览 · v${snapshot.version}`;
  }, [snapshot]);

  function exportFile(format: "html" | "zip") {
    if (!projectId) {
      return;
    }

    window.open(
      `/api/projects/${encodeURIComponent(projectId)}/export?format=${format}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800 p-3">
        <div>
          <p className="text-sm font-semibold text-zinc-100">{title}</p>
          <p className="text-xs text-zinc-500">预览运行在受限 iframe 中，不共享同源权限。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" disabled={!canExport} onClick={() => exportFile("html")}>
            <Download className="size-4" aria-hidden="true" />
            导出 HTML
          </Button>
          <Button size="sm" variant="secondary" disabled={!canExport} onClick={() => exportFile("zip")}>
            <Download className="size-4" aria-hidden="true" />
            导出 ZIP
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 bg-zinc-950 p-3">
        {!snapshot ? (
          <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center text-sm leading-6 text-zinc-400">
            当前项目还没有快照。发送需求后，这里会展示生成结果。
          </div>
        ) : composeError ? (
          <div className="flex h-full items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/10 p-8 text-center text-sm leading-6 text-red-100">
            {composeError}
          </div>
        ) : (
          <iframe
            ref={frameRef}
            title="原型沙箱预览"
            className="h-full w-full rounded-2xl border border-zinc-800 bg-white"
            sandbox="allow-scripts allow-forms allow-modals"
            srcDoc={srcDoc}
          />
        )}
      </div>
    </div>
  );
}
