/** Forwards authenticated requests to Django, enforcing mutation origin and account checks. */
import "server-only";

import { auth } from "@clerk/nextjs/server";

export async function forwardToDjango(
  path:
    | "/api/me"
    | "/api/auth/onboarding"
    | "/api/playgrounds"
    | "/api/languages"
    | "/api/executions"
    | `/api/executions/${string}`
    | `/api/playgrounds/${string}`
    | "/api/me/playgrounds"
    | `/api/me/playgrounds?${string}`
    | `/api/me/playgrounds/${string}`,
  method: "GET" | "PATCH" | "POST" | "PUT" | "DELETE",
  request?: Request,
) {
  const headers = { "Cache-Control": "no-store" };

  function failure(
    status: 401 | 403 | 415 | 502,
    detail: string,
    code: string,
  ) {
    const legacy = path === "/api/me" || path === "/api/auth/onboarding";

    return Response.json(
      legacy
        ? { detail }
        : {
            type: "about:blank",
            title: {
              401: "Unauthorized",
              403: "Forbidden",
              415: "Unsupported Media Type",
              502: "Bad Gateway",
            }[status],
            status,
            detail,
            code,
          },
      {
        status,
        headers: {
          ...headers,
          "Content-Type": legacy
            ? "application/json"
            : "application/problem+json",
          ...(status === 401 ? { "WWW-Authenticate": "Bearer" } : {}),
        },
      },
    );
  }

  if (request && method !== "GET") {
    const origin = request.headers.get("Origin");
    const publicUrl = new URL(request.url);
    // Next's request URL can use its bind address inside Docker.
    publicUrl.host = request.headers.get("Host") ?? publicUrl.host;

    if (origin && origin !== publicUrl.origin) {
      return failure(
        403,
        "Cross-origin mutations are not allowed.",
        "origin_not_allowed",
      );
    }
  }

  // Cookie-authenticated mutations must not accept simple form posts.
  if (
    request &&
    method !== "GET" &&
    method !== "DELETE" &&
    request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !==
      "application/json"
  ) {
    return failure(
      415,
      "Content-Type must be application/json.",
      "unsupported_media_type",
    );
  }

  try {
    let token: string | null = null;

    if (path !== "/api/languages") {
      const { getToken, userId } = await auth();
      const expectedAccount = request?.headers.get("X-Playground-Account");
      token = await getToken();

      if (!token) return failure(401, "Sign in required.", "not_authenticated");

      if (expectedAccount && userId !== expectedAccount) {
        return failure(
          403,
          "Return to the original account before saving.",
          "account_changed",
        );
      }
    }

    const response = await fetch(`${process.env.API_URL}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": "application/json",
        ...(request?.headers.get("X-Execution-Session")
          ? {
              "X-Execution-Session": request.headers.get(
                "X-Execution-Session",
              )!,
            }
          : {}),
      },
      body:
        request && method !== "GET" && method !== "DELETE"
          ? await request.text()
          : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    const challenge = response.headers.get("WWW-Authenticate");

    return new Response(response.body, {
      status: response.status,
      headers: {
        ...headers,
        "Content-Type":
          response.headers.get("Content-Type") ?? "application/json",
        ...(challenge ? { "WWW-Authenticate": challenge } : {}),
      },
    });
  } catch {
    return failure(502, "API unavailable.", "api_unavailable");
  }
}
