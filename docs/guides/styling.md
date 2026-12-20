# Styling

## 1. What it does
Clean, themeable UI with CSS Modules and design tokens (PLAN §2). See [ARCHITECTURE §3 Styling](../ARCHITECTURE.md#styling).

## 2. How it works
- **Tokens** in [`src/ui/styles/tokens.css`](../../src/ui/styles/tokens.css): colours, spacing, type, radii,
  shadows and z-index as CSS custom properties. Light is the default; `:root[data-theme='dark']` overrides them.
- **Theme**: [`useTheme`](../../src/ui/useTheme.ts) resolves the setting (system/light/dark, following the OS live
  for "system") and sets `<html data-theme>`. The header logo swaps between `logo-light.svg` and `logo-dark.svg`;
  the favicon adapts by itself via `prefers-color-scheme` inside the SVG.
- **Components** each have a `Name.module.css` next to them and use only tokens (`var(--space-3)`).
- **Global CSS** is only [`global.css`](../../src/ui/styles/global.css): a small reset, base typography, focus ring.

## 3. Why it's built this way
CSS Modules give local class names with no runtime cost and no new dependency; tokens make the planned visual
polish (roadmap) a token change. Tailwind and CSS-in-JS were rejected ([DECISIONS](../DECISIONS.md)).

## 4. Tools
- **CSS Modules** (built into Vite): `import styles from './X.module.css'`; `styles.foo` is a hashed class name.
  With `noUncheckedIndexedAccess`, `styles.foo` is typed `string | undefined`.

## 5. Changing it safely
- Never hard-code a colour in a module; add a token for both themes.
- Nothing may make the page scroll sideways at 390 px. Something wide (a staff, a table) scrolls in its own box; Markdown
  tables get one from [`ProseTable`](../../src/ui/components/Lesson/ProseTable.tsx). In a flex column that doesn't stretch
  its items, the box also needs `max-width: 100%`. [`layout.spec.ts`](../../tests/e2e/layout.spec.ts) checks every lesson
  and drill.
- Right/wrong must never rely on colour alone (PLAN §10): pair it with text or an icon (e.g. "✓"/"✕", the dot on
  held keys).

## 6. Try it yourself
- Add a "high contrast" theme: a `[data-theme='contrast']` block in tokens.css and a third option in Settings.
