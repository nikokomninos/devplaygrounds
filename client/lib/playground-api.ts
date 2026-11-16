/** Sends browser playground requests and preserves structured errors for recovery. */
import type {
  ApiProblem,
  ApiResult,
  Playground,
  PlaygroundContent,
} from "./playgrounds";

export async function readPlaygroundResponse<T>(
  response: Response,
): Promise<ApiResult<T>> {
  if (response.status === 204)
    return { ok: true, status: 204, data: undefined as T };

  const data: unknown = await response.json().catch(() => null);

  if (response.ok && data !== null)
    return { ok: true, status: response.status, data: data as T };

  const problem: ApiProblem = {
    type: "about:blank",
    title: "Request failed",
    status: response.status,
    code: "api_unavailable",
    detail: "Unable to complete the request. Try again.",
  };

  if (data && typeof data === "object") {
    const fields = data as Record<string, unknown>;

    for (const key of ["type", "title", "code", "detail"] as const) {
      if (typeof fields[key] === "string") problem[key] = fields[key];
    }

    if ("errors" in data && data.errors && typeof data.errors === "object") {
      problem.errors = data.errors as ApiProblem["errors"];
    }
  }

  return { ok: false, problem };
}

async function request<T>(
  path: string,
  method = "GET",
  values?: object,
  accountId?: string,
): Promise<ApiResult<T>> {
  try {
    return await readPlaygroundResponse<T>(
      await fetch(path, {
        method,
        cache: "no-store",
        headers: {
          ...(values ? { "Content-Type": "application/json" } : {}),
          ...(accountId ? { "X-Playground-Account": accountId } : {}),
        },
        ...(values ? { body: JSON.stringify(values) } : {}),
        signal: AbortSignal.timeout(10_000),
      }),
    );
  } catch {
    return {
      ok: false,
      problem: {
        type: "about:blank",
        title: "Connection problem",
        status: 0,
        code: "network_error",
        detail:
          "Check your connection and try again. Your edits are still here.",
      },
    };
  }
}

export function createPlayground(
  values: Partial<PlaygroundContent> & { request_id: string },
  accountId?: string,
) {
  return request<Playground>("/api/playgrounds", "POST", values, accountId);
}

export function updatePlayground(
  id: string,
  values: PlaygroundContent & { version: number },
  accountId?: string,
) {
  return request<Playground>(
    `/api/playgrounds/${encodeURIComponent(id)}`,
    "PUT",
    values,
    accountId,
  );
}

export function deletePlayground(id: string, version: number) {
  return request<void>(
    `/api/playgrounds/${encodeURIComponent(id)}?version=${encodeURIComponent(version)}`,
    "DELETE",
  );
}

export function getPlayground(id: string) {
  return request<Playground>(`/api/me/playgrounds/${encodeURIComponent(id)}`);
}

export function setPublication(
  id: string,
  version: number,
  publish: boolean,
  accountId: string,
) {
  return request<Playground>(
    `/api/playgrounds/${encodeURIComponent(id)}/${publish ? "publish" : "unpublish"}`,
    "POST",
    { version },
    accountId,
  );
}

export function getPublicPlayground(id: string) {
  return request<Playground>(`/api/playgrounds/${encodeURIComponent(id)}`);
}
