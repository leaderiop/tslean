---
date: 2026-12-30
task: T-P6-739
---

CCR-EL-739 — T-P6-739 (TSL-S1; EL-COMP-008): an `import` or an `export … from` with an attribute that Node does not take for the file refuses the project with the new code `TSL-E014`. `import { v } from "./b.ts" with { type: "json" }` was accepted, and the report said nothing of it; Node loads nothing of the file.

## spec/components/008-tsl-diagnostics.md

CCR-EL-739 — T-P6-739: the row of `TSL-E014`.
