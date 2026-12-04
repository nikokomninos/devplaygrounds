/** Builds public previews without inheriting private URLs or record details. */
import type { Metadata } from "next";
import { metadataParts } from "./metadata-format";

export const siteDescription =
  "Explore code & share what you know. Read, change, and run examples, or create your own with documentation and runnable code side by side.";
export const discoveryDescription =
  "Discover code examples with documentation and runnable code side by side.";
export const accountDescription =
  "Sign in to manage your playgrounds and profile.";

export function publicOrigin(
  value = process.env.PUBLIC_ORIGIN,
  production = process.env.NODE_ENV === "production",
) {
  if (!value && !production) return new URL("http://localhost:3000");

  const url = new URL(value ?? "");

  if (
    !/^https?:$/.test(url.protocol) ||
    (production && url.protocol !== "https:") ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "PUBLIC_ORIGIN must be a valid public origin (HTTPS in production), without credentials, path, query, or fragment.",
    );
  }

  return url;
}

export function previewText(value: string, limit = 160) {
  const text = metadataParts(value)
    .map((part) => part.text)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  const characters = Array.from(text);

  if (characters.length <= limit) return text;

  const prefix = characters.slice(0, limit - 1).join("");
  const boundary = prefix.lastIndexOf(" ");

  return (boundary > 0 ? prefix.slice(0, boundary) : prefix).trimEnd() + "…";
}

export function shareMetadata(
  title: string,
  description: string,
  path?: string,
  noindex = false,
): Metadata {
  const origin = publicOrigin();
  const fullTitle =
    title === "devplaygrounds" ? title : `${title} | devplaygrounds`;
  const url = path ? new URL(path, origin).href : undefined;
  const image = {
    url: new URL("/share.png", origin).href,
    width: 1200,
    height: 630,
    alt: "devplaygrounds — Explore code & share what you know",
  };

  return {
    title: fullTitle,
    description,
    alternates: { canonical: url ?? null },
    robots: { index: !noindex, follow: !noindex },
    openGraph: {
      type: "website",
      siteName: "devplaygrounds",
      title: fullTitle,
      description,
      ...(url ? { url } : {}),
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [image],
    },
  };
}
