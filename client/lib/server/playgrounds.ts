import "server-only";

import type {
  LanguageOption,
  Playground,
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

export async function getLanguages() {
  return readPlaygroundResponse<LanguageOption[]>(
    await forwardToDjango("/api/languages", "GET"),
  );
}
