---
date: 2026-12-28
task: T-P6-553
---

CCR-EL-553 — T-P6-553: a project whose `files` list names a file without an ending that is there, with no `b.ts`, `b.tsx` or `b.d.ts` beside it (nor `b.js`, `b.jsx` under `allowJs`), is refused `TSL-E003` by the name of the file, also where the list comes by `extends`. TypeScript 7.0.2 ended with a stack at such a project (microsoft/typescript-go#4609), and the user saw it. Tests: `packages/front/test/project.test.ts`

## spec/components/008-tsl-diagnostics.md

CCR-EL-553 — T-P6-553: the row of `TSL-E003` has the listed file without an ending, and what to do.
