---
date: 2026-12-30
task: T-P6-679
---

CCR-EL-679 — T-P6-679 (TSL-S1; EL-COMP-008, SPEC-EL-002 TYPE-IN-1e): a name that one scope declares twice refuses the project with the new code `TSL-E012` and both places. Under `// @ts-ignore`, `import { a } from "./b.ts"` (1) beside `const a = 2` gave a function that was proven to answer 1, where Node answers 2. Two constants, functions, classes, methods or default exports under such a comment ended in an internal error, and a parameter or a local declared twice was accepted, though Node cannot load the file. The rule reads the declarations and not the diagnostic, so it does not matter what silences it. It allows the pairs of which TypeScript makes one thing, and it is compared with TypeScript on every pair of declarations in every scope. Tests: `packages/front/test/declared-twice.test.ts`.

## spec/components/008-tsl-diagnostics.md

CCR-EL-679 — T-P6-679: the row of `TSL-E012`.

## spec/subset/002-supported-subset-v1.md

CCR-EL-679 — T-P6-679: the row TYPE-IN-1e.
