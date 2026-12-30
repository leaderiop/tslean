---
date: 2026-12-30
task: T-P6-685
---

CCR-EL-685 — T-P6-685 (TSL-S1; EL-COMP-008): an error of TypeScript that a comment silences and the program runs into refuses the project with the new code `TSL-E013`. These are the use of a value that is there as a type only (TS1361, TS1362), the errors of the grammar for which Node does not load a file, and the import or export of a name that is not there. Under `// @ts-ignore`, `typeof v === "undefined" ? 7 : 8` with `import type { v } from "./b.ts"` was proven to be 8, where Node gives 7.

## spec/components/008-tsl-diagnostics.md

CCR-EL-685 — T-P6-685: the row of `TSL-E013`.
