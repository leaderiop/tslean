---
id: T-P6-413
title: "A recursive type of another module is refused TSL-E118: a use of it is unrolled to the depth bound instead of being a reference to its declaration"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-27T18:50Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/other-modules.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/recursive-type-of-another-module.test.ts"
  - "packages/front/test/recursive-types.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/refused-enum-member-names.test.ts"
  - "packages/front/test/fixtures/other-modules/**"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/test/recursive-type-of-another-module.test.ts"
  - "packages/translate/test/fixtures/recursive-type-of-another-module/**"
  - "packages/translate/test/recorded/requests/translate/recursive-type-of-another-module.json"
  - "fixtures/README.md"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "vitest.config.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/translate/test/mutation-emit-program.test.ts"
  - "packages/translate/test/types-of-a-module-cycle.test.ts"
  - "packages/translate/test/fixtures/types-of-a-module-cycle/**"
  - "packages/translate/test/recorded/requests/translate/types-of-a-module-cycle.json"
  - "spec/components/004-source-maps.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - ".reports/tsl/census/**"
  - "packages/cli/test/drt-types-of-a-module-cycle.test.ts"
  - "packages/translate/test/recorded/requests/cli/drt-types-of-a-module-cycle.json"
  - "packages/front/test/generic-recursive-interfaces.test.ts"
  - "packages/front/test/fixtures/generic-recursive-interfaces/other.ts"
  - "packages/front/test/fixtures/other-modules-routes/**"
  - "packages/translate/test/recorded/**"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-456
---

# T-P6-413 — A recursive type of another module is a reference to that module's declaration

> **Filed 2026-12-27T18:50Z under PROTOCOL §16** by obj-O5, on the coordinator's order. Taken out of T-P11-30, which keeps recursion through a `Map`, a function and modules that import each other.

## Goal
A type that reaches itself is the one declaration of the module that declares it, in every module that uses it.

## Why
Gate T-P6-332 asks for one Lean type per type, and a use of an imported recursive type is unrolled to a depth limit instead. Of the qadi declarations 102 are refused TSL-E118 at b14071749: 80 at the depth bound, mostly `Matcher`, 20 at `Trace`, one at the generic `Role`.

## Read first
- `mapType`, `declaredUnionOf` and `declaredVariantOf` in `packages/front/src/types/map-type.ts`
- `importedClassType` in `packages/front/src/types/classes.ts`: a class of another module is already a reference
- EL-COMP-018, which states the refusal, and `packages/translate/src/shapes.ts`

## Instructions
1. A declaration that has no canonical shape (it reaches itself, or reaches one that does) stays in its module, and a use of its type in another module is a reference to it. One rule for interfaces and unions, their variants, and what a test leaves of a union.
2. Generic recursive types: in, if the rule is the same; otherwise the handoff says why not.
3. A type whose module refuses it is refused at the use, and the refusal names the module.
4. Amend EL-COMP-018 (CCR-EL-456).

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/recursive-type-of-another-module.test.ts packages/translate/test/recursive-type-of-another-module.test.ts` → exit 0, red before the change
- [ ] The type by import, renamed import, `import type`, namespace import, re-export and through a third module is one declaration; two types of one name from two modules are two
- [ ] A type of a module that refuses it is refused at the use, with the module's name
- [ ] Values built, narrowed and passed back in both modules equal Node in real Lean, and a theorem about one is proved
- [ ] The census of qadi before and after: what is accepted now, and the next refusal of the rest
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Recursion through a `Map` or a function, and modules that import each other: T-P11-30.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T19:36Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the panic sweep, which gets a target for the reads of `other-modules.ts`, and the program of that target and of the front test.

### 2026-12-27T22:20Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the link of the program, the layout, the source map and the location of a failure. A module that another imports back for a type alone lost functions; its types go to `Shapes.lean`. `program.ts` and `translation.ts` are held by other claimed tasks (T-P6-350, 351, 358, 382, 407, 410) at other functions; who lands second rebases.

### 2026-12-27T22:57Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the DRT of the types that `Shapes.lean` holds.

### 2026-12-28T00:13Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the test of generic recursive interfaces, which asked for the refusal that this task removes.

### 2026-12-28T00:33Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the second fixture folder of the front test, the recordings themselves, and the mutation scope, where the new source file goes.

### 2026-12-28T00:34Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the test that pins the mutation scope.

### 2026-12-28T03:50Z · obj-O6-rev-382 · plan amendment (PROTOCOL §6.3)
- `touches`: the test that injects a checker panic while enums are collected. A module now reads the types of the modules it imports, so a panic there refuses the uses in the importing module too.
