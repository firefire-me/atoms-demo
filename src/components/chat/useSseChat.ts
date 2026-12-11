"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ChatRequest,
  SseArtifactEvent,
  SseDoneEvent,
  SseErrorEvent,
  SseEventType,
  SseStatusEvent,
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
  const [isStreaming, setIsStreaming] = useState(false);
  const [phase, setPhase] = useState<StreamPhase>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const emitError = useCallback((message: string) => {
    setError(message);
    callbacksRef.current.onError?.(message);
  }, []);

  const sendMessage = useCallback(
    async (request: ChatRequest) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);
      setPhase(null);
      setError(null);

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

        const reader = response.body.getReader();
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

              if (frame.event === "artifact") {
                callbacksRef.current.onArtifact?.(frame.data as SseArtifactEvent);
              }

              if (frame.event === "done") {
                receivedTerminalEvent = true;
                callbacksRef.current.onDone?.(frame.data as SseDoneEvent);
                streamDone = true;
                break;
              }

              if (frame.event === "error") {
                receivedTerminalEvent = true;
                emitError(getErrorMessage(frame.data));
                streamDone = true;
                break;
              }
            }

            boundary = buffer.indexOf("\n\n");
          }
        }

        if (buffer.trim()) {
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

          if (frame?.event === "artifact") {
            callbacksRef.current.onArtifact?.(frame.data as SseArtifactEvent);
          }

          if (frame?.event === "done") {
            receivedTerminalEvent = true;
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
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }

        emitError("生成连接中断，请稍后重试");
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
        setPhase(null);
      }
    },
    [emitError],
  );

  return {
    sendMessage,
    isStreaming,
    phase,
    error,
  };
}
