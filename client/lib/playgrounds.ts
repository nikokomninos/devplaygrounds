/** Defines playground content, saved records, and shared authoring rules. */
import { parseArguments } from "./arguments";
export interface PlaygroundContent {
  title: string;
  description: string;
  language: string;
  markdown: string;
  source: string;
  arguments: string;
  tags: string[];
}

export type PlaygroundMetadata = Pick<
  PlaygroundContent,
  "title" | "description" | "tags"
> & { language?: string };

/** Normalizes tags before checking their spelling and count. */
export function normalizeTags(tags: string[]) {
  return [
    ...new Set(
      tags.map((tag) => tag.trim().toLowerCase().replace(/\s+/g, "_")),
    ),
  ].sort();
}

/** Checks metadata for both local Apply and Save; the server validates it again. */
export function metadataErrors(metadata: PlaygroundMetadata) {
  const errors: Record<string, string> = {};

  if (Array.from(metadata.title.trim()).length > 120)
    errors.title = "Use at most 120 characters.";

  if (Array.from(metadata.description.trim()).length > 500)
    errors.description = "Use at most 500 characters.";

  const tags = normalizeTags(metadata.tags);

  if (tags.some((tag) => !/^[a-z0-9_-]{2,30}$/.test(tag)))
    errors.tags =
      "Tags must use 2–30 letters, digits, underscores, or hyphens. Spaces become underscores.";
  else if (tags.length > 5) errors.tags = "Use at most five tags.";

  return errors;
}

/** Checks saved or edited content without changing it; publication requires complete examples. */
export function contentErrors(content: PlaygroundContent, published = false) {
  const errors = metadataErrors(content);

  if (errors.tags)
    errors.tags =
      "Use up to five distinct tags of 2–30 letters, digits, underscores, or hyphens.";

  if (Array.from(content.markdown).length > 50_000)
    errors.markdown = "Use at most 50,000 characters.";

  if (new TextEncoder().encode(content.source).length > 65_536)
    errors.source = "Use at most 65,536 UTF-8 bytes.";

  try {
    parseArguments(content.arguments);
  } catch (error) {
    errors.arguments =
      error instanceof Error ? error.message : "Invalid arguments.";
  }

  if (published) {
    for (const [field, message] of [
      ["title", "Enter a title before publishing."],
      ["description", "Enter a description before publishing."],
      ["markdown", "Add documentation before publishing."],
      ["source", "Add source code before publishing."],
    ] as const) {
      if (!content[field].trim()) errors[field] = message;
    }
  }

  return errors;
}

export interface Playground extends PlaygroundContent {
  id: string;
  status: "DRAFT" | "PUBLISHED";
  version: number;
  public_version: number | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface PublicPlayground extends Playground {
  language_label?: string;
  author: { username: string; display_name: string };
}

export interface PlaygroundSummary extends Pick<
  Playground,
  | "id"
  | "title"
  | "description"
  | "language"
  | "tags"
  | "status"
  | "updated_at"
  | "version"
> {
  source_preview: string;
}

export interface PlaygroundQuery {
  page?: number;
  size?: 10 | 25 | 50;
  status?: Playground["status"];
  language?: string;
  sort?: string;
  order?: string;
}

export interface PlaygroundPage {
  items: PlaygroundSummary[];
  page: number;
  size: 10 | 25 | 50;
  totalElements: number;
}

export interface FieldErrors {
  [field: string]: string | string[] | FieldErrors;
}

export interface ApiProblem {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
  errors?: FieldErrors;
}

export type ApiResult<T> =
  { ok: true; status: number; data: T } | { ok: false; problem: ApiProblem };

export function playgroundQuery(query: PlaygroundQuery = {}) {
  const params = new URLSearchParams();

  if (query.status) params.set("status", query.status);

  if (query.language) params.set("language", query.language);

  if (query.sort) params.set("sort", query.sort);

  if (query.order) params.set("order", query.order);

  if (query.page !== undefined) params.set("page", String(query.page));

  if (query.size !== undefined) params.set("size", String(query.size));

  return params.toString();
}

export function fieldError(
  errors: FieldErrors | undefined,
  field: string,
): string | undefined {
  const value = errors?.[field];

  if (typeof value === "string") return value;

  if (Array.isArray(value)) return value.join(" ");

  if (value)
    return Object.keys(value)
      .map((key) => fieldError(value, key))
      .filter(Boolean)
      .join(" ");
}
