# Playground arguments

The editor presents arguments in a dialog as an ordered, numbered pills with × remove controls. Enter one literal argument per item and add it with Enter or Add; spaces and quotes are part of that item's value. Duplicates and order are preserved. Explicitly adding an empty input creates an empty argument. Save includes nonempty text still in the add field, and navigation warnings include that pending text.

The API still saves quoted argument text and parses it into an array for eventual execution. The list quotes/escapes items automatically when changed; opening a saved list alone does not rewrite its text. Limits: 4,096 UTF-8 bytes of serialized argument text and 64 arguments, excluding the executable name. Null characters are invalid. Existing stdin development data is discarded by the migration; it is not converted into arguments.

- Space, tab, CR, and LF separate arguments outside quotes. Other Unicode whitespace is ordinary argument data.
- Single and double quotes group text and are removed. Adjacent quoted/unquoted fragments form one argument; `""` and `''` each create an empty argument.
- A backslash escapes the next character outside quotes or inside double quotes. Inside single quotes it is literal. Escaped newlines are literal newlines, not line continuations.
- Unclosed quotes and a final unpaired backslash are errors.
- No shell runs: variables, wildcards, substitutions, and operators are literal data. This is a deliberately small quoting grammar, not a complete POSIX shell parser.

For example, `--name "Ada Lovelace" ''` produces three arguments: `--name`, `Ada Lovelace`, and an empty string. `$HOME *.cpp ;` produces three literal arguments.

The API preserves submitted argument text exactly. Shared examples, including expected argument arrays for eventual worker handoff, live in `tests/fixtures/arguments.json`; parser-contract tests check both parsing and list serialization. API/editor tests cover validation and saving through their public interfaces. The server parser returns the validated array for future submission; authoring responses retain the original text.

## Arguments dialog

- Replace inline argument editing in both drafts and public playgrounds with a dialog to free toolbar space and support long values.
- Keep the trigger in the terminal toolbar, labeled `Arguments (count)`. Include nonempty pending input in the count because Run and Save already include it.
- Show arguments in an wrapping list of numbered pills matching tag pills, with each number on the left, literal value in the middle, and an × remove control on the right. Keep a full-width add field and Done button visible while the list scrolls.
- Apply edits immediately. Done, Escape, and outside dismissal close the dialog without discarding edits or pending input. Draft Save persists changes; public reader edits remain temporary.
- Preserve literal values, duplicates, order, explicit empty arguments, validation limits, and inclusion of nonempty pending input in Run and Save. Closing does not add an empty argument.
- Show an error indicator beside the trigger when closed and detailed validation inside the dialog. Argument validation failures during Run or Save open the dialog.
- Use a medium-width desktop dialog and a nearly full-width phone dialog. Follow shared dialog focus trapping, dismissal, and focus restoration behavior.
