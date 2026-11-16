/** Proxies public discovery reads without requiring a signed-in account. */
import "server-only";

export async function publicDiscoveryResponse(path: string) {
  const headers = { "Cache-Control": "no-store" };

  try {
    const response = await fetch(`${process.env.API_URL}${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    return new Response(response.body, {
      status: response.status,
      headers: {
        ...headers,
        "Content-Type":
          response.headers.get("Content-Type") ?? "application/json",
      },
    });
  } catch {
    return Response.json(
      { detail: "Discovery is unavailable. Try again." },
      { status: 502, headers },
    );
  }
}
