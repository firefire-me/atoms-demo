"use client";

import { Send, Sparkles } from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useRef } from "react";
import type { LiveGenerationDTO, MessageDTO, SseStatusEvent } from "@/types/contracts";
import { SAMPLE_PROMPTS } from "@/types/contracts";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { GenerationProgress } from "./GenerationProgress";

type ChatPanelProps = {
  messages: MessageDTO[];
  draft: string;
  isStreaming: boolean;
  elapsedSeconds: number;
  generation: LiveGenerationDTO | null;
  phase: SseStatusEvent["phase"] | null;
  error: string | null;
  disabled: boolean;
  onDraftChange: (value: string) => void;
  onSend: (message?: string) => void;
  onStop: () => void;
};

const phaseText: Record<SseStatusEvent["phase"], string> = {
  thinking: "正在理解需求",
  generating: "正在生成界面",
  persisting: "正在保存版本",
};

function formatTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function ChatPanel({
  messages,
  draft,
  isStreaming,
  elapsedSeconds,
  generation,
  phase,
  error,
  disabled,
  onDraftChange,
  onSend,
  onStop,
}: ChatPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);
  const generatedCharacters = generation?.files.reduce((total, file) => total + file.content.length, 0) ?? 0;

  useEffect(() => {
    if (followRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, generatedCharacters, generation?.state]);

  function send(message?: string) {
    followRef.current = true;
    onSend(message);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(draft);
  }

  const canSend = Boolean(draft.trim()) && !isStreaming && !disabled;

  return (
    <section className="flex h-full min-h-0 flex-1 flex-col border-r border-zinc-800 bg-zinc-950/45">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-zinc-800 px-5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-zinc-100">对话流</p>
          <p className="truncate text-xs text-zinc-500">描述想法，助手会生成可预览的文件。</p>
        </div>
        {isStreaming ? (
          <div className="flex shrink-0 items-center gap-2" role="status" aria-live="polite">
            <span className="whitespace-nowrap rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs text-zinc-300">
              {phase ? phaseText[phase] : "正在连接生成流"} · {elapsedSeconds} 秒
            </span>
            <Button size="sm" variant="ghost" onClick={onStop}>停止生成</Button>
          </div>
        ) : null}
      </header>

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto p-5"
        onScroll={event => {
          const element = event.currentTarget;
          followRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 64;
        }}
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col justify-center gap-5">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-400">
                <Sparkles className="size-3.5" aria-hidden="true" />
                示例提示词
              </div>
              <h2 className="text-2xl font-semibold text-zinc-50">从一个想法开始</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-400">
                选择下方卡片填充输入框，也可以直接发送。生成完成后，右侧会自动展示可交互的应用。
              </p>
            </div>

            <div className="grid gap-3">
              {SAMPLE_PROMPTS.map((sample) => (
                <article
                  key={sample.key}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 transition-colors hover:border-zinc-500 hover:bg-zinc-900"
                >
                  <button type="button" className="block w-full text-left" onClick={() => onDraftChange(sample.prompt)}>
                    <span className="block text-sm font-semibold text-zinc-100">{sample.title}</span>
                    <span className="mt-2 block text-sm leading-6 text-zinc-400">{sample.prompt}</span>
                    <span className="mt-3 inline-flex text-xs text-zinc-300">点击卡片填充输入框</span>
                  </button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="mt-3"
                    disabled={isStreaming || disabled}
                    onClick={() => send(sample.prompt)}
                  >
                    直接发送
                  </Button>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((message) => {
              const isUser = message.role === "user";
              return (
                <article
                  key={message.id}
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl border px-4 py-3 ${
                      isUser
                        ? "border-zinc-200 bg-zinc-100 text-zinc-950"
                        : "border-zinc-800 bg-zinc-900 text-zinc-100"
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-4 text-xs">
                      <span className={isUser ? "text-zinc-600" : "text-zinc-500"}>
                        {isUser ? "你" : "工坊助手"}
                      </span>
                      <time className={isUser ? "text-zinc-500" : "text-zinc-600"}>
                        {formatTime(message.createdAt)}
                      </time>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-6">
                      {message.content || (isStreaming && !isUser ? "正在组织回复……" : "")}
                    </p>
                  </div>
                </article>
              );
            })}
            {generation ? <GenerationProgress key={generation.requestId} generation={generation} /> : null}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-zinc-800 bg-zinc-950/80 p-4">
        {error ? (
          <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-100">
            {error}
          </div>
        ) : null}
        {disabled ? (
          <div className="mb-3 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-400">
            请先创建或选择一个项目，再发送生成请求。
          </div>
        ) : null}
        <form onSubmit={handleSubmit} className="flex gap-3">
          <Textarea
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            placeholder="用中文描述你想要的应用，例如：做一个支持拖拽的任务看板……"
            disabled={isStreaming || disabled}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                send(draft);
              }
            }}
          />
          <Button type="submit" variant="primary" className="h-auto self-stretch" disabled={!canSend}>
            <Send className="size-4" aria-hidden="true" />
            发送
          </Button>
        </form>
        <p className="mt-2 text-xs text-zinc-600">提示：按 Command / Ctrl + Enter 可快速发送。</p>
      </div>
    </section>
  );
}
