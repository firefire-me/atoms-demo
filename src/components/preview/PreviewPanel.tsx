"use client";

import { useState } from "react";
import type { SnapshotDTO } from "@/types/contracts";
import { TabButton } from "@/components/ui/TabButton";
import { CodeView } from "./CodeView";
import { PreviewFrame } from "./PreviewFrame";
import { VersionTimeline } from "./VersionTimeline";

type PreviewTab = "preview" | "code" | "versions";

type PreviewPanelProps = {
  projectId: string | null;
  snapshot: SnapshotDTO | null;
  snapshots: SnapshotDTO[];
  activeSnapshotId: string | null;
  currentSnapshotId: string | null;
  rollingSnapshotId: string | null;
  onSelectSnapshot: (snapshotId: string) => void;
  onRollback: (snapshotId: string) => Promise<void>;
};

const tabs: Array<{ key: PreviewTab; label: string }> = [
  { key: "preview", label: "预览" },
  { key: "code", label: "代码" },
  { key: "versions", label: "版本" },
];

export function PreviewPanel({
  projectId,
  snapshot,
  snapshots,
  activeSnapshotId,
  currentSnapshotId,
  rollingSnapshotId,
  onSelectSnapshot,
  onRollback,
}: PreviewPanelProps) {
  const [activeTab, setActiveTab] = useState<PreviewTab>("preview");

  return (
    <section className="flex h-full min-h-0 flex-[1.25] flex-col bg-zinc-950/35">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-zinc-800 px-5">
        <div>
          <p className="text-sm font-semibold text-zinc-100">沙箱预览</p>
          <p className="text-xs text-zinc-500">查看生成结果、源代码与版本时间线。</p>
        </div>
        <nav className="flex rounded-2xl border border-zinc-800 bg-zinc-900/70 p-1" aria-label="预览面板切换">
          {tabs.map((tab) => (
            <TabButton key={tab.key} active={tab.key === activeTab} onClick={() => setActiveTab(tab.key)}>
              {tab.label}
            </TabButton>
          ))}
        </nav>
      </header>

      <div className="min-h-0 flex-1">
        {activeTab === "preview" ? <PreviewFrame snapshot={snapshot} projectId={projectId} /> : null}
        {activeTab === "code" ? <CodeView snapshot={snapshot} /> : null}
        {activeTab === "versions" ? (
          <VersionTimeline
            snapshots={snapshots}
            activeSnapshotId={activeSnapshotId}
            currentSnapshotId={currentSnapshotId}
            rollingSnapshotId={rollingSnapshotId}
            onSelect={onSelectSnapshot}
            onRollback={onRollback}
          />
        ) : null}
      </div>
    </section>
  );
}
