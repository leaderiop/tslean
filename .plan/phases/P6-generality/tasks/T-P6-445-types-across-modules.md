---
id: T-P6-445
title: "Modules whose recursive types name each other are refused TSL-E118: their types are collected together"
phase: P6
lane: front
status: dropped
owner: obj-O5
claimed_at: 2026-12-27T22:29Z
size: L
priority: normal
depends_on: [T-P6-413, T-P6-426, T-P6-438]
human_gate: null
touches:
  - "packages/front/src/types/other-modules.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/codec.ts"
  - "packages/front/test/types-across-modules.test.ts"
  - "packages/translate/test/types-across-modules.test.ts"
  - "packages/translate/test/fixtures/types-across-modules/**"
  - "packages/translate/test/recorded/requests/translate/types-across-modules.json"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/README.md"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-475
---

# T-P6-445 — The types of modules that name each other are one group

> **Filed 2026-12-27T22:29Z under PROTOCOL §16** by obj-O5, on the coordinator's order. It takes instruction 3 of T-P11-30 out of that task.

## Goal
Modules whose types name each other give each other their recursive types, as T-P6-413 does for modules on no such cycle.

## Why
```ts
// a.ts
import type { B } from "./b.ts"
export interface A { readonly n: number; readonly b: readonly B[] }
// b.ts
import type { A } from "./a.ts"
export interface B { readonly n: number; readonly a: readonly A[] }
```
(Corrected 2026-12-28 by a run of this example.) A use of `A` in `b.ts` is accepted: `b.ts` declares its own copy of the type. Two uses are refused:
- a use of `A` or `B` in a third module: `TSL-E118`, "a module on a cycle of modules whose types name each other";
- a call from `a.ts` of a function of `b.ts` that takes an `A`: `TSL-E512` by the translator, "A → RecordBN-ef58cd586df3 has no conversion".

The cycle is one of modules: `Issue` of `errors.ts` may name an enum of `parse.ts`, whose `Ctx` holds an `Issue`, and no declaration is recursive across the two.

**Count, 2026-12-27, tree of T-P6-413:** no declaration of qadi, zod, luxon, tempo, std-semver or compare-versions is refused for this reason. qadi has one `TSL-E118` left, for a generic (`Role`). The count sees the first refusal of a declaration, so a use behind another refusal is not in it.

## Read first
- `packages/front/src/types/other-modules.ts`: `typesOf`, `onCycle`; `ownerCollection` in `classes.ts`
- `Linked.sharedTypes` in `packages/translate/src/program.ts`: such types are in `Shapes.lean` already, one module after the other

## Instructions
1. Collect the types of a strongly connected group of modules together, in an order that no use decides.
2. Two declarations that name each other across modules are one `mutual` block, each under the name of its own module.
3. Count again first, also behind other refusals.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/types-across-modules.test.ts packages/translate/test/types-across-modules.test.ts` → exit 0, red before the change
- [ ] A cycle of modules alone, and declarations recursive across two and three modules, equal Node in real Lean and in DRT: interface, union, class, generic
- [ ] The TSIR is the same for every order of the files
- [ ] compare-outputs: only programs with such a cycle change
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Values that call each other across modules (`TSL-E511`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T06:53Z · obj-O5 · claimed → dropped
- Decision of the coordinator, on the count of instruction 3: the rule would admit no declaration of the programs counted. No rule was written.
- Count, tree d8e65022a: the modules on a cycle of type imports (`onCycle`), their recursive types and those that reach one, and each top-level declaration of another module that names or infers such a type, also behind another refusal. One run, the front end only.

| Program | Modules on a type cycle | Their recursive types, and those reaching one | Declarations elsewhere that use one | Admitted by the rule |
|---|---|---|---|---|
| qadi (`packages/core`, 73 files) | 0 | 0 | 0 | 0 |
| std-semver | 0 | 0 | 0 | 0 |
| compare-versions | 0 | 0 | 0 | 0 |
| tempo | 1 | 0 | 0 | 0 |
| luxon (JavaScript) | 2 | 2 | 9 | 0 |
| zod | 4 | 152 (70 recursive) | 59 | 0 |

- luxon: the two types are the classes `DateTime` and `Interval`, which their own modules refuse (`TSL-E121`).
- zod: the classes are refused `TSL-E121` or `TSL-E122`; the functions need `ZodIssue`, which holds an `any` (`TSL-E100`), or `ParseContext`, a union that is not discriminated (`TSL-E103`), or are generic or mutable state (`TSL-E122`, `TSL-E231`). Five type aliases pass today. No type is recursive across two modules, so instruction 2 has no case.
- "Admitted 0" is read from the first refusals and the types behind them; the rule was not built to try it.
- **The count covers these six programs only.** A seventh real project is a reason to count again.
- Open it again when: a declaration of a real program is refused first for one of the two refusals under "Why".
- Nothing depends on this task. T-P6-413 has the modules that import each other where only one direction goes through types.
- Until then a user puts the types of the cycle in one module: the example, so written, is translated with no refusal (not built in Lean). Neither message says so: a line under O5 in `OBJECTIVES.md`.
- CCR-EL-475 was reserved and is not used.
