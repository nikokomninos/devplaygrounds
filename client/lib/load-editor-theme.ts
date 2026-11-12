import type * as Monaco from "monaco-editor";
import { editorThemes } from "./editor-themes";
// Palette adapted from vague-theme/vague.nvim (MIT); attribution in local theme notice.
const vague = {
  name: "vague",
  type: "dark" as const,
  colors: {
    "editor.background": "#141415",
    "editor.foreground": "#cdcdcd",
    "editor.selectionBackground": "#333738",
    "editor.lineHighlightBackground": "#252530",
  },
  tokenColors: [
    { scope: ["keyword", "storage"], settings: { foreground: "#6e94b2" } },
    { scope: "comment", settings: { foreground: "#606079" } },
    { scope: "string", settings: { foreground: "#e8b589" } },
    { scope: "constant.numeric", settings: { foreground: "#e0a363" } },
    { scope: "entity.name.function", settings: { foreground: "#c48282" } },
    { scope: "entity.name.type", settings: { foreground: "#9bb4bc" } },
  ],
};

export async function loadEditorTheme(name: string, monaco: typeof Monaco) {
  if (!(name in editorThemes)) throw Error("Unknown editor theme");

  const { normalizeTheme, bundledThemes } = await import("shiki");
  const theme =
    name === "vague"
      ? vague
      : (await bundledThemes[name as keyof typeof bundledThemes]()).default;

  const resolved = normalizeTheme(theme);
  const expand = (value: string) =>
    value.replace(
      /^#([0-9a-f]{3,4})$/i,
      (_, digits: string) => "#" + [...digits].map((c) => c + c).join(""),
    );

  const converted: Monaco.editor.IStandaloneThemeData = {
    base: resolved.type === "light" ? "vs" : "vs-dark",
    inherit: true,
    colors: Object.fromEntries(
      Object.entries(resolved.colors ?? {}).map(([key, value]) => [
        key,
        expand(value),
      ]),
    ),
    rules: resolved.settings.flatMap((setting) => {
      const scopes = Array.isArray(setting.scope)
        ? setting.scope
        : setting.scope
          ? [setting.scope]
          : [];

      return scopes.map((token) => ({
        token,
        foreground: setting.settings.foreground
          ? expand(setting.settings.foreground).replace(/^#/, "")
          : undefined,
        fontStyle: setting.settings.fontStyle,
      }));
    }),
  };

  // Monaco uses Monarch scopes; map the theme's main TextMate groups to those tokens.
  const groups = {
    keyword: "keyword",
    type: "entity.name.type",
    comment: "comment",
    string: "string",
    number: "constant.numeric",
  };

  for (const [token, scope] of Object.entries(groups)) {
    const rule =
      converted.rules.find((rule) => rule.token === scope) ??
      converted.rules.find((rule) => rule.token.startsWith(scope + "."));

    if (rule?.foreground)
      converted.rules.push({
        token,
        foreground: rule.foreground,
        fontStyle: rule.fontStyle,
      });
  }

  monaco.editor.defineTheme(name, { ...converted, inherit: true });

  return name;
}
