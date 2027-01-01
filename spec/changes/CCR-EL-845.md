---
date: 2027-01-01
task: T-P6-826
---

CCR-EL-845 — T-P6-826, a name that no file gives (TSL-S1; EL-COMP-008): `TSL-E016` refuses an ES module that asks another file for a name that the JavaScript of that file does not give, or exports a name that it does not have. `import { w } from "./i.ts"` of an `export declare const w: number` was accepted, and a function beside it too; Node loads nothing of that file. The same where an ES module asks a CommonJS file of the project, whose names Node looks for in its text. What a declaration file promises is still believed.

## spec/components/008-tsl-diagnostics.md

CCR-EL-845 — T-P6-826: the row of `TSL-E016`.
