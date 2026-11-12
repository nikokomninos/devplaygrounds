import "server-only";

import type {
  Playground,
  PublicPlayground,
  PlaygroundPage,
  PlaygroundQuery,
} from "@/lib/playgrounds";
import { playgroundQuery } from "@/lib/playgrounds";
import { readPlaygroundResponse } from "@/lib/playground-api";
import { forwardToDjango } from "./django";

export async function listPlaygrounds(query?: PlaygroundQuery) {
  const params = playgroundQuery(query);

  return readPlaygroundResponse<PlaygroundPage>(
    await forwardToDjango(
      params ? `/api/me/playgrounds?${params}` : "/api/me/playgrounds",
      "GET",
    ),
  );
}

export async function getPlayground(id: string) {
  return readPlaygroundResponse<Playground>(
    await forwardToDjango(
      `/api/me/playgrounds/${encodeURIComponent(id)}`,
      "GET",
    ),
  );
}

/** Public reads omit account credentials and recheck visibility on every request. */
export async function getPublicPlayground(id: string) {
  return readPlaygroundResponse<PublicPlayground>(
    await fetch(
      `${process.env.API_URL}/api/playgrounds/${encodeURIComponent(id)}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    ),
  );
}

export async function listPublicPlaygrounds(
  username: string,
  query?: PlaygroundQuery,
) {
  const params = playgroundQuery(query);

  return readPlaygroundResponse<PlaygroundPage>(
    await fetch(
      `${process.env.API_URL}/api/users/${encodeURIComponent(username)}/playgrounds${params ? `?${params}` : ""}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    ),
  );
}
