---
date: 2026-12-28
task: T-P6-543
---

CCR-EL-543 — T-P6-543 (TSL-S2): a constant that reads a value of another module on an import cycle was proven with that value, and Node has none yet: `NaN` under CommonJS, and no program as ES modules. It is refused, `TSL-E249`, with everything that names it. So is a value whose import stands below the code under CommonJS, and one that `export *`, `export =`, `export default x` or `import x = A.x` copied on a cycle, or that a file on the way has not handed on yet. Tests: `packages/front/test/import-cycles.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-543 — T-P6-543: §2.1 says which code runs while the modules load, and which reads come too early.

## spec/components/008-tsl-diagnostics.md

CCR-EL-543 — T-P6-543: `TSL-E249`.
