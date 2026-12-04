/** Reads only anonymous public records when constructing social previews. */
import "server-only";
import { notFound, unstable_rethrow } from "next/navigation";
import { getPublicProfileResponse } from "./profiles";
import { getPublicPlayground } from "./playgrounds";
import { previewText, shareMetadata } from "../share-metadata";
import type { PublicProfile } from "../profiles";

export async function playgroundMetadata(id: string) {
  try {
    const result = await getPublicPlayground(id);

    if (!result.ok) {
      if (result.problem.status === 404) notFound();

      return shareMetadata(
        result.problem.status === 404
          ? "Playground not found"
          : "Playground unavailable",
        "This playground is not available.",
        undefined,
        true,
      );
    }

    const playground = result.data;
    const author =
      previewText(playground.author.display_name, Infinity) ||
      `@${playground.author.username}`;
    const title = previewText(playground.title, Infinity);
    const description = `${previewText(playground.description)} By ${author} · ${playground.language === "cpp" ? "C++23" : playground.language}.`;

    return shareMetadata(
      title,
      description,
      `/playgrounds/${encodeURIComponent(id)}`,
    );
  } catch (error) {
    unstable_rethrow(error);
    return shareMetadata(
      "Playground unavailable",
      "This playground is not available.",
      undefined,
      true,
    );
  }
}

export async function profileMetadata(username: string) {
  try {
    const response = await getPublicProfileResponse(username);

    if (!response.ok) {
      if (response.status === 404) notFound();

      return shareMetadata(
        response.status === 404 ? "Profile not found" : "Profile unavailable",
        "This profile is not available.",
        undefined,
        true,
      );
    }

    const profile: PublicProfile = await response.json();
    const displayName = previewText(profile.display_name, Infinity);
    const name = displayName
      ? `${displayName} (@${profile.username})`
      : `@${profile.username}`;
    const bio =
      previewText(profile.bio) ||
      `Explore playgrounds shared by @${profile.username}.`;

    return shareMetadata(
      name,
      bio,
      `/users/${encodeURIComponent(profile.username)}`,
    );
  } catch (error) {
    unstable_rethrow(error);
    return shareMetadata(
      "Profile unavailable",
      "This profile is not available.",
      undefined,
      true,
    );
  }
}
