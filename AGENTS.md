# devplaygrounds AGENTS.md file

## General repository guidelines
- Commit to Git only after explicit confirmation from the user. Leave changes uncommitted otherwise, including when a skill instructs you to commit.
- Never write to any README.md files unless explicitly told to do so.
- Keep everything short and concise always. If/when possible, use a skill to do so.
- Ask me questions about a given task if there are parts of it that I may have missed in my prompt
- Every time major changes are made, summarize the changes you made including the files you did them in
- When a user asks for implementation steps, expand on each step as much as possible, breaking each step
down into sub-steps and providing code snippets.
- Always use the ponytail skill when writing code if available
- Consult the docs/ directory for general repository information
- General skills are installed personally or provided by plugins.
- Keep project-specific instructions in this file.
- For local tasks, read `localdocs/TODO.md` and tickets in `localdocs/planning/`.
  Completed tickets are in `localdocs/history/completed-tickets/`.
  These paths belong to a separate local repository and may be absent from a
  fresh checkout. Do not recreate `.scratch/` for project tickets.
- Never use em dashes or semicolons in plain English prose. In code, follow the repository's language conventions and formatter, including semicolons.

## Simplicity

- Preserve existing behavior when simplifying code.
- Prefer deleting code over adding abstractions.
- Use existing shared UI directly; avoid modules that only rename props, re-export another module, or forward calls without meaningful behavior.
- Keep helpers that hide meaningful rules or prevent duplication. Inline trivial helpers used in only one place.
- Keep related validation and state transitions together.
- Remove unused code, exports, options, and types only after checking callers, tests, configuration, and dynamic references.
- Condense code only when it remains easy to read. Avoid clever one-liners.
- Prefer current framework and library conventions supported by the installed version. Read the relevant documentation before replacing custom behavior.
- Keep meaningful data types and named props interfaces. Avoid redundant declarations, unnecessary assertions, and types that merely rename others.
- Keep changes focused. Do not introduce generic utilities or configuration for hypothetical future needs.

## Code spacing

- Use a single blank line between logical steps across client, server, and worker code, including tests. Separate guard clauses, control-flow blocks, returns, and multiline operations from surrounding statements; add a blank line between an operation and its error check. Keep closely related declarations and assignments together, and leave blank lines empty.

## Frontend code style

- Define every component's props in a corresponding named interface (`ComponentNameProps`), rather than an inline object type or type alias. However, if there is only one prop being passed, you may ignore creating an interface.

## Frontend styling guidelines

- Consult me before reconciling visual inconsistencies.
- Preserve loading animations, timing, layout, and appearance during refactors.
- Use outlines for navigation-link keyboard focus and rings for form controls.
- Keep contextual transition durations: navigation generally uses 75ms; shared controls generally use 150ms.
- Keep loading completion separate from route transitions so content appearing does not replay a page fade.
- Initialize editor themes before the editor first paints.
- Use Tailwind CSS utilities wherever possible. Reserve custom CSS for styles Tailwind cannot express cleanly, such as required browser pseudo-element selectors and keyframes.

- Apply transitions per component or shared UI component, rather than global link/button selectors.
- Use subtle opacity fades for hover/focus changes on links and buttons and for content entering/leaving. Match existing short durations and honor `prefers-reduced-motion`; use Motion for mounted/unmounted content.

Use the semantic theme colors in `client/app/globals.css` through Tailwind utilities (e.g. `bg-popover`, `text-popover-foreground`). These adapt to light/dark mode; use them instead of hardcoded colors.

| Color | Use |
| --- | --- |
| `background` / `foreground` | Page background and default text/icons. |
| `card` / `card-foreground` | Contained surfaces such as cards and panels, and their text/icons. |
| `popover` / `popover-foreground` | Floating surfaces such as dropdowns, popovers, and tooltips, and their text/icons. |
| `primary` / `primary-foreground` | Main calls to action and their text/icons. |
| `secondary` / `secondary-foreground` | Lower-emphasis buttons and their text/icons. |
| `muted` | Subdued backgrounds such as placeholder blocks and quiet sections. |
| `muted-foreground` | Supporting text/icons such as descriptions and metadata; not essential instructions or a disabled-state substitute. |
| `accent` / `accent-foreground` | Highlighted interactive states such as active navigation or an open menu trigger, and their text/icons. |
| `destructive` / `destructive-foreground` | Destructive actions and error surfaces, and their text/icons. |
| `constructive` / `constructive-foreground` | Success or positive-status surfaces, and their text/icons; ordinary primary actions still use `primary`. |
| `border` | Component outlines and dividers (`border-border`). |
| `input` | Form-control borders (`border-input`), not input text. |
| `ring` | Visible keyboard-focus indicators (`ring-ring` or `outline-ring`). |

Pair filled surfaces with their matching foreground token. Check contrast in both themes, especially for muted text, colored text on neutral backgrounds, and opacity changes. Communicate error/success states with text or icons as well as color.

## Comments

- Simplify the code first, then document the surviving structure.
- Write comments in plain, direct language using the codebase's domain terms.
- Add short purpose comments to substantial modules.
- Describe what a module or function does and explain any non-obvious rules.
- For complex functions, document relevant parameters, return values, preconditions, side effects, and failure modes.
- Use short inline comments to explain important steps and invariants, especially retries, conflicts, transaction locks, and stale asynchronous responses.
- Avoid vague wording, conversational filler, and comments that merely repeat the code.

## Verification

- Reproduce reported bugs before changing their implementation.
- Preserve meaningful regression tests during refactors.
- Verify visual and loading changes in the browser; passing component tests alone does not establish that appearance is unchanged.
- Clearly distinguish what was verified from what remains unverified.
- When I am using the shared browser, stop automation until I explicitly hand control back.
