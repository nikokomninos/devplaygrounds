import type * as Monaco from "monaco-editor";
import { editorThemes } from "./editor-themes";

export async function loadEditorTheme(name: string, monaco: typeof Monaco) {
  if (!(name in editorThemes)) throw Error("Unknown editor theme");

  const { normalizeTheme, bundledThemes } = await import("shiki");
  const theme = (await bundledThemes[name as keyof typeof bundledThemes]())
    .default;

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
