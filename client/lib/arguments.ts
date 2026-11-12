/** Converts literal argument items to/from the saved format without shell expansion. */
export function formatArguments(args: string[]): string {
  // Quote every item so spaces, empty values, quotes, and backslashes round-trip.
  return args.map((value) => `"${value.replace(/[\\"]/g, "\\$&")}"`).join(" ");
}

export function parseArguments(text: string): string[] {
  if (new TextEncoder().encode(text).length > 4096)
    throw new Error("Use at most 4,096 UTF-8 bytes.");

  if (text.includes("\0"))
    throw new Error("Arguments cannot contain null characters.");

  const args: string[] = [];
  let current = "";
  let quote: string | null = null;
  let escaped = false;
  let started = false;

  for (const char of text) {
    if (escaped) {
      current += char;
      escaped = false;
    } else if (char === "\\" && quote !== "'") {
      escaped = true;
      started = true;
    } else if (quote) {
      if (char === quote) quote = null;
      else current += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      started = true;
    } else if (" \t\r\n".includes(char)) {
      if (started) {
        args.push(current);
        current = "";
        started = false;
      }
    } else {
      current += char;
      started = true;
    }
  }

  if (quote) throw new Error("Close the unfinished quote.");

  if (escaped) throw new Error("Add a character after the trailing backslash.");

  if (started) args.push(current);

  if (args.length > 64) throw new Error("Use at most 64 arguments.");

  return args;
}
