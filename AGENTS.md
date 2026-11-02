# devplaygrounds AGENTS.md file

## General repository guidelines
- Never write to any README.md files unless explicitly told to do so.
- Keep everything short and concise always. If/when possible, use a skill to do so.
- Ask me questions about a given task if there are parts of it that I may have missed in my prompt
- Every time major changes are made, summarize the changes you made including the files you did them in
- When a user asks for implementation steps, expand on each step as much as possible, breaking each step
down into sub-steps and providing code snippets.

## Frontend code style

- Define every component's props in a corresponding named interface (`ComponentNameProps`), rather than an inline object type or type alias. However, if there is only one prop being passed, you may ignore creating an interface.

## Frontend styling guidelines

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
