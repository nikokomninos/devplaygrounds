import "server-only";

import { auth } from "@clerk/nextjs/server";

export async function forwardToDjango(
  path: "/api/me" | "/api/auth/onboarding",
  method: "GET" | "PATCH" | "POST",
  request?: Request,
) {
  const headers = { "Cache-Control": "no-store" };
  // Cookie-authenticated mutations must not accept cross-origin simple form posts.
  if (
    request &&
    request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !==
      "application/json"
  ) {
    return Response.json(
      { detail: "Content-Type must be application/json." },
      { status: 415, headers },
    );
  }
  try {
    const { getToken } = await auth();
    const token = await getToken();
    if (!token) {
      return Response.json(
        { detail: "Sign in required." },
        { status: 401, headers },
      );
    }

    const response = await fetch(`${process.env.API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: request ? await request.text() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const challenge = response.headers.get("WWW-Authenticate");
    return new Response(response.body, {
      status: response.status,
      headers: {
        ...headers,
        "Content-Type": "application/json",
        ...(challenge ? { "WWW-Authenticate": challenge } : {}),
      },
    });
  } catch {
    return Response.json(
      { detail: "API unavailable." },
      { status: 502, headers },
    );
  }
}
