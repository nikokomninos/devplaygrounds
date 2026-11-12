/** Parses inline code in metadata and escapes literal text for generated documentation. */
export function metadataParts(text: string) {
  const parts: { text: string; code: boolean }[] = [];
  const runs = [...text.matchAll(/`+/g)];
  let offset = 0;

  for (let i = 0; i < runs.length; i++) {
    const opening = runs[i];
    const end = runs.findIndex(
      (run, j) => j > i && run[0].length === opening[0].length,
    );

    if (end < 0) continue;

    if (opening.index > offset)
      parts.push({ text: text.slice(offset, opening.index), code: false });

    let value = text
      .slice(opening.index + opening[0].length, runs[end].index)
      .replace(/[\r\n]/g, " ");

    if (value.startsWith(" ") && value.endsWith(" ") && value.trim())
      value = value.slice(1, -1);

    parts.push({ text: value, code: true });
    offset = runs[end].index + runs[end][0].length;
    i = end;
  }

  if (offset < text.length)
    parts.push({ text: text.slice(offset), code: false });

  return parts;
}

/** Escapes prose while retaining inline code, including embedded backtick runs. */
export function metadataMarkdown(text: string) {
  return metadataParts(text)
    .map((part) => {
      if (!part.code) return part.text.replace(/[!-/:-@[-`{-~]/g, "\\$&");

      const size =
        Math.max(
          0,
          ...[...part.text.matchAll(/`+/g)].map((run) => run[0].length),
        ) + 1;

      const delimiter = "`".repeat(size);
      const padding =
        /^`|`$/.test(part.text) ||
        (part.text.startsWith(" ") &&
          part.text.endsWith(" ") &&
          Boolean(part.text.trim()))
          ? " "
          : "";

      return delimiter + padding + part.text + padding + delimiter;
    })
    .join("");
}
