export interface PlaygroundContent {
  title: string;
  description: string;
  language: "cpp";
  markdown: string;
  source: string;
  stdin: string;
  tags: string[];
}

export interface Playground extends PlaygroundContent {
  id: string;
  status: "DRAFT" | "PUBLISHED";
  version: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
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
}

export interface PlaygroundPage {
  items: PlaygroundSummary[];
  page: number;
  size: 10 | 25 | 50;
  totalElements: number;
}

export interface LanguageOption {
  key: "cpp";
  label: string;
  filename: string;
  execution_available: boolean;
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
