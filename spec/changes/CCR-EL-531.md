---
date: 2026-12-28
task: T-P6-542
---

CCR-EL-531 — T-P6-542 (TSL-S2): every compiler option of the pinned TypeScript has a class, and `noLib`, `libReplacement`, `noResolve`, `preserveSymlinks`, `noUncheckedSideEffectImports` that is off, and an option without a class refuse the project with `TSL-E002`. With a standard library of its own, a project had `s[0]` of a text extracted as a number. Test: `packages/front/test/compiler-options.test.ts`

## spec/components/008-tsl-diagnostics.md

CCR-EL-531 — T-P6-542: more conditions of `TSL-E002`, and the classes of the options.

## spec/subset/002-supported-subset-v1.md

CCR-EL-531 — T-P6-542: rule TYPE-IN-1 names these options.
