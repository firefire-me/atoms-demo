"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ChatRequest,
  SseArtifactEvent,
  SseDoneEvent,
  SseErrorEvent,
  SseEventType,
  SseStatusEvent,
  SseCodeEvent,
  LiveGenerationDTO,
} from "@/types/contracts";

type StreamPhase = SseStatusEvent["phase"] | null;

type UseSseChatCallbacks = {
  onStatus?: (event: SseStatusEvent) => void;
  onDelta?: (text: string) => void;
  onArtifact?: (event: SseArtifactEvent) => void;
  onDone?: (event: SseDoneEvent) => void;
  onError?: (message: string) => void;
};

type ParsedFrame = {
  event: SseEventType;
  data: unknown;
};

const knownEvents = new Set<SseEventType>([
  "status",
  "delta",
  "code",
  "artifact",
  "done",
  "error",
]);

function stripOneLeadingSpace(text: string) {
  return text.startsWith(" ") ? text.slice(1) : text;
}

function parseFrame(rawFrame: string): ParsedFrame | null {
  let event: SseEventType | null = null;
  const dataLines: string[] = [];

  for (const line of rawFrame.replace(/\r\n/g, "\n").split("\n")) {
    if (!line || line.startsWith(":")) {
      continue;
    }

    if (line.startsWith("event:")) {
      const value = stripOneLeadingSpace(line.slice("event:".length));
      if (knownEvents.has(value as SseEventType)) {
        event = value as SseEventType;
      }
      continue;
    }

    if (line.startsWith("data:")) {
      dataLines.push(stripOneLeadingSpace(line.slice("data:".length)));
    }
  }

  if (!event || dataLines.length === 0) {
    return null;
  }

  try {
    return {
      event,
      data: JSON.parse(dataLines.join("\n")) as unknown,
    };
  } catch {
    return {
      event: "error",
      data: { message: "服务端返回了无法解析的流数据" } satisfies SseErrorEvent,
    };
  }
}

function getErrorMessage(data: unknown) {
  if (typeof data === "object" && data !== null && "message" in data) {
    const message = (data as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }

  return "生成失败，请稍后重试";
}

async function readHttpError(response: Response) {
  try {
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const payload = (await response.json()) as { message?: string; error?: string };
      return payload.message ?? payload.error ?? `请求失败：${response.status}`;
    }

    const text = await response.text();
    return text ? `请求失败：${text}` : `请求失败：${response.status}`;
  } catch {
    return `请求失败：${response.status}`;
  }
}

export function useSseChat(callbacks: UseSseChatCallbacks = {}) {
  const callbacksRef = useRef(callbacks);
  const abortRef = useRef<AbortController | null>(null);
  const startedAtRef = useRef(0);
  const [isStreaming, setIsStreaming] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [phase, setPhase] = useState<StreamPhase>(null);
  const [error, setError] = useState<string | null>(null);
  const [generation, setGeneration] = useState<LiveGenerationDTO | null>(null);

  useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  useEffect(() => {
    return () => {
      const controller = abortRef.current;
      abortRef.current = null;
      controller?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isStreaming) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isStreaming]);

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort(new DOMException("已停止生成，可以修改需求后重新发送。", "AbortError"));
  }, []);

  const emitError = useCallback((message: string) => {
    setError(message);
    setGeneration(previous => previous ? { ...previous, state: "interrupted" } : null);
    callbacksRef.current.onError?.(message);
  }, []);

  const sendMessage = useCallback(
    async (request: ChatRequest) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      startedAtRef.current = Date.now();
      setElapsedSeconds(0);
      setIsStreaming(true);
      setPhase(null);
      setError(null);
      setGeneration({
        requestId: crypto.randomUUID(), projectId: request.projectId,
        files: [], state: "generating",
      });

      const pendingCode = new Map<string, string>();
      let codeTimer: ReturnType<typeof setTimeout> | undefined;
      const flushCode = () => {
        clearTimeout(codeTimer);
        codeTimer = undefined;
        if (!pendingCode.size || abortRef.current !== controller) return;
        const updates = new Map(pendingCode);
        pendingCode.clear();
        setGeneration(previous => {
          if (!previous || previous.projectId !== request.projectId) return previous;
          const files = previous.files.map(file => ({ ...file }));
          for (const [path, text] of updates) {
            const file = files.find(item => item.path === path);
            if (file) file.content += text;
            else files.push({ path, content: text });
          }
          return { ...previous, files };
        });
      };
      const collectCode = (data: unknown) => {
        const code = data as Partial<SseCodeEvent> | null;
        if (!code || typeof code.path !== "string" || typeof code.text !== "string") return;
        pendingCode.set(code.path, (pendingCode.get(code.path) ?? "") + code.text);
        if (!codeTimer) codeTimer = setTimeout(flushCode, 50);
      };
      const completeGeneration = () => {
        flushCode();
        setGeneration(previous => previous ? { ...previous, state: "complete" } : null);
      };
      const acceptArtifact = (artifact: SseArtifactEvent) => {
        flushCode();
        setGeneration(previous => previous ? { ...previous, files: artifact.files } : null);
        callbacksRef.current.onArtifact?.(artifact);
      };

      let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: {
            accept: "text/event-stream",
            "content-type": "application/json",
          },
          body: JSON.stringify(request),
          signal: controller.signal,
        });

        if (!response.ok) {
          emitError(await readHttpError(response));
          return;
        }

        if (!response.body) {
          emitError("浏览器无法读取生成流，请刷新后重试");
          return;
        }

        reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let streamDone = false;
        let receivedTerminalEvent = false;

        while (!streamDone) {
          const { value, done } = await reader.read();
          streamDone = done;
          buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
          buffer = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

          let boundary = buffer.indexOf("\n\n");
          while (boundary !== -1) {
            const rawFrame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            const frame = parseFrame(rawFrame);

            if (frame) {
              if (frame.event === "status") {
                const status = frame.data as SseStatusEvent;
                setPhase(status.phase);
                callbacksRef.current.onStatus?.(status);
              }

              if (frame.event === "delta") {
                const delta = frame.data as { text?: unknown };
                if (typeof delta.text === "string") {
                  callbacksRef.current.onDelta?.(delta.text);
                }
              }

              if (frame.event === "code") collectCode(frame.data);

              if (frame.event === "artifact") {
                acceptArtifact(frame.data as SseArtifactEvent);
              }

              if (frame.event === "done") {
                receivedTerminalEvent = true;
                completeGeneration();
                callbacksRef.current.onDone?.(frame.data as SseDoneEvent);
                streamDone = true;
                break;
              }

              if (frame.event === "error") {
                receivedTerminalEvent = true;
                flushCode();
                emitError(getErrorMessage(frame.data));
                streamDone = true;
                break;
              }
            }

            boundary = buffer.indexOf("\n\n");
          }
        }

        if (!receivedTerminalEvent && buffer.trim()) {
          const frame = parseFrame(buffer);
          if (frame?.event === "status") {
            const status = frame.data as SseStatusEvent;
            setPhase(status.phase);
            callbacksRef.current.onStatus?.(status);
          }

          if (frame?.event === "delta") {
            const delta = frame.data as { text?: unknown };
            if (typeof delta.text === "string") {
              callbacksRef.current.onDelta?.(delta.text);
            }
          }

          if (frame?.event === "code") collectCode(frame.data);

          if (frame?.event === "artifact") {
            acceptArtifact(frame.data as SseArtifactEvent);
          }

          if (frame?.event === "done") {
            receivedTerminalEvent = true;
            completeGeneration();
            callbacksRef.current.onDone?.(frame.data as SseDoneEvent);
          }

          if (frame?.event === "error") {
            receivedTerminalEvent = true;
            emitError(getErrorMessage(frame.data));
          }
        }

        if (!receivedTerminalEvent) {
          emitError("生成连接意外中断，请重试");
        }
      } catch {
        if (controller.signal.aborted) {
          if (abortRef.current === controller) {
            const reason = controller.signal.reason;
            emitError(reason instanceof Error ? reason.message : "生成已停止，请重新发送。");
          }
          return;
        }

        emitError("生成连接中断，请稍后重试");
      } finally {
        flushCode();
        clearTimeout(codeTimer);
        await reader?.cancel().catch(() => {});
        if (abortRef.current === controller) {
          abortRef.current = null;
          setIsStreaming(false);
          setPhase(null);
        }
      }
    },
    [emitError],
  );

  return {
    sendMessage,
    stopGeneration,
    isStreaming,
    elapsedSeconds,
    phase,
    error,
    generation,
  };
}
