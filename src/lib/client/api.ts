import type {
  CreateProjectRequest,
  ProjectDTO,
  ProjectDetailDTO,
  RollbackRequest,
} from "@/types/contracts";

async function readErrorMessage(response: Response): Promise<string> {
  const fallback = `请求失败：${response.status}`;

  try {
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const payload = (await response.json()) as {
        message?: string;
        error?: string;
      };
      return payload.message ?? payload.error ?? fallback;
    }

    const text = await response.text();
    return text ? `请求失败：${text}` : fallback;
  } catch {
    return fallback;
  }
}

async function request<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);

  if (init?.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  if (!headers.has("accept")) {
    headers.set("accept", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(input, {
      ...init,
      headers,
    });
  } catch {
    throw new Error("网络连接失败，请稍后重试");
  }

  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  try {
    return (await response.json()) as T;
  } catch {
    return undefined as T;
  }
}

export function listProjects() {
  return request<ProjectDTO[]>("/api/projects");
}

export function createProject(payload: CreateProjectRequest) {
  return request<ProjectDTO>("/api/projects", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getProject(projectId: string) {
  return request<ProjectDetailDTO>(`/api/projects/${encodeURIComponent(projectId)}`);
}

export function deleteProject(projectId: string) {
  return request<{ ok: true }>(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: "DELETE",
  });
}

export function rollbackProject(projectId: string, payload: RollbackRequest) {
  return request<ProjectDTO>(`/api/projects/${encodeURIComponent(projectId)}/rollback`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
