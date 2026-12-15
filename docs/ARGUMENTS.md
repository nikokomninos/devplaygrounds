# Playground arguments

The editor presents arguments in a dialog as ordered, numbered pills with ×
remove controls. Enter one literal argument per item and add it with Enter or
Add. Spaces and quotes are part of that item's value. Duplicates and order are
preserved. Explicitly adding an empty input creates an empty argument. Save
includes nonempty text still in the add field, and navigation warnings include
that pending text.

The API saves quoted argument text and parses it into an array for execution.
The list quotes/escapes items automatically when changed while opening a saved
list alone does not rewrite its text. Limits: 4,096 UTF-8 bytes of serialized
argument text and 64 arguments, excluding the executable name. Null characters
are invalid.

- Space, tab, CR, and LF separate arguments outside quotes. Other Unicode
  whitespace is ordinary argument data.
- Single and double quotes group text and are removed. Adjacent quoted/unquoted
  fragments form one argument, while `""` and `''` each create an empty
  argument.
- A backslash escapes the next character outside quotes or inside double quotes.
  Inside single quotes it is literal. Escaped newlines are literal newlines, not
  line continuations.
- Unclosed quotes and a final unpaired backslash are errors.
- No shell runs: variables, wildcards, substitutions, and operators are literal
  data. This is a deliberately small quoting grammar, not a complete POSIX shell
  parser.

For example, `--name "Ada Lovelace" ''` produces three arguments: `--name` ,
`Ada Lovelace` , and an empty string. `$HOME *.cpp ;` produces three literal
arguments.

The API preserves submitted argument text exactly. Shared examples, including
expected argument arrays for worker handoff, live in
`tests/fixtures/arguments.json` , and parser-contract tests check both parsing
and list serialization. API/editor tests cover validation and saving through
their public interfaces. The server parser returns the validated array when
submitting a job, while authoring responses retain the original text.

## Arguments dialog

- Both drafts and public playgrounds use a dialog for argument editing.
- The trigger is in the terminal toolbar, labeled `Arguments (count)` . The
  count includes nonempty pending input because Run and Save include it.
- Arguments appear in a wrapping list of numbered pills matching tag pills, with
  each number on the left, literal value in the middle, and an × remove control
  on the right. The full-width add field and Done button stay visible while the
  list scrolls.
- Edits apply immediately. Done, Escape, and outside dismissal close the dialog
  without discarding edits or pending input. Draft Save persists changes, public
  reader edits remain temporary.
- Run and Save include literal values, duplicates, order, explicit empty
  arguments, and nonempty pending input, subject to the same validation limits.
  Closing does not add an empty argument.
- When the dialog is closed, an error indicator appears beside the trigger.
  Detailed validation appears inside the dialog. Argument validation failures
  during Run or Save open the dialog.
- The dialog uses the shared focus trapping, dismissal, and focus restoration
  behavior, with a medium width on desktop and nearly full width on phones.
