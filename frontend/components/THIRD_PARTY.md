# Third-party UI sources

CareerLens is MIT-licensed. This file tracks any third-party component source
copied into `frontend/components/` (as opposed to npm dependencies, which stay
in `package.json` / `pnpm-lock.yaml` under their own licenses).

## Policy

- Copy only MIT-licensed component source (e.g. Motion Primitives, Cult UI,
  Magic UI, shadcn/ui) and keep the upstream copyright header in each file.
- Do **not** copy source from Aceternity UI (custom license), React Bits or
  Animate UI (MIT + Commons Clause). Use them as design/interaction reference
  and implement equivalent effects with MIT components or original code.
- Libraries.dev is a directory of effect packages; evaluate any individual
  package's license before adding it, never as a whole.
- No runtime CDN or remote registry: components are vendored locally so web
  and desktop builds stay offline-safe.

## Vendored components

| Component | Upstream | License | Notes |
| --- | --- | --- | --- |
| _(none yet)_ | — | — | This version ships original primitives plus MIT npm dependencies only. |

## npm dependencies used by the UI foundation

| Package | License | Role |
| --- | --- | --- |
| `motion` | MIT | Animation engine |
| `radix-ui` | MIT | Accessible primitives (dialog, tabs, tooltip, switch, …) |
| `tailwindcss`, `@tailwindcss/postcss` | MIT | Styling engine |
| `lucide-react` | ISC | Icons |
| `sonner` | MIT | Toasts |
| `cmdk` | MIT | Command palette |
| `geist` | OFL-1.1 (fonts) / MIT (package) | Bundled Geist Sans / Mono font files |
| `clsx`, `tailwind-merge`, `class-variance-authority` | MIT | Class utilities |
