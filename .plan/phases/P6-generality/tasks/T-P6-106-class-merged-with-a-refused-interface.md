---
id: T-P6-106
title: "A class merged with an interface the type mapper refuses throws the whole extraction"
phase: P6
lane: front
status: review
owner: wf141-impl-T-P6-106
claimed_at: 2026-12-24T12:04Z
size: S
priority: normal
depends_on: [T-P6-96, T-P6-102]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/test/merged-class-records.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-106 — a class whose merged interface is refused

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-96`, which met it while probing methods merged from an interface.

## Goal
A class merged with an interface of its name that the type mapper refuses is refused with its members, located. The extraction does not throw, and the other declarations of the project keep their outcomes.

## Why
Measured on `main` `aec56fee4`; TypeScript accepts the program:

```ts
export class C { readonly n: number
  constructor(n: number) { this.n = n } }
export interface C { readonly z: symbol }
export function ok(x: number): number { return x }
```

`extractTypeValid` throws `ts-lean internal error: record slot n not found in {"k":"ref","decl":"t:src/a.ts#C"}` (`packages/tsir/src/flows.ts`), so `ok` is lost too. The class's record is the interface's, which is refused (`TSL-E102` here, `TSL-E230` for `interface C { m(x: number): 1 | 2 }` beside a method `m`), and `lowerClass` still lowers the constructor and the methods over a type that has no declaration. A method that reads `this.n` throws the same way. A class with no field does not throw, but its constructor and its methods stay `extracted` beside the refused `t:src/a.ts#C`.

No wrong program is accepted.

T-P6-102 is the same symptom with another cause (a checker panic while the class is collected) and may change the same lines.

## Read first
- `lowerClass` in `packages/front/src/lower/module.ts`, the merged-class branch of `packages/front/src/types/collect.ts`, T-P6-102

## Instructions
1. When the record of a class was refused, refuse the class and each of its members, so that callers are refused `TSL-E217`.
2. A class merged with an interface that maps behaves as before.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/merged-class-records.test.ts` → exit 0: the program above, the overloaded method, a method that reads a field, the class with no field; `ok` stays extracted in each
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Lowering a class merged with an interface.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T12:36Z · wf141-impl-T-P6-106 · in-progress → review
- Did: `packages/front/src/lower/module.ts`: `lowerClass` asks `refusedMergedRecord` (a class with an interface of its name in the file, whose type the mapper refuses) and then refuses the class with the record's code and each member (methods, get accessors, statics, constructor function) `TSL-E217`, located at the member, without lowering a body (`refuseClassWithItsRecord`). `hasConstructorFunction` holds the condition `lowerClassConstructor` had inline. New test `packages/front/test/merged-class-records.test.ts` (16).
- **The task's Why no longer reproduces on `main` `93c18deab`:** `extractTypeValid` does not throw on its programs. The closure T-P6-102 added (`closeOverRefusedDependencies` over undeclared types) already refused the constructor and the methods that hold the record. What was left, and is fixed: a static method stayed `extracted` beside the refused class, with its callers; and members were refused by accident of their bodies (`TSL-E213`, `TSL-E205`, `TSL-E310`, `TSL-E230`) instead of by the class.
- Acceptance:
  - `npx vitest run packages/front/test/merged-class-records.test.ts` → exit 0, 16 passed. With `main`'s `module.ts`, 6 of the first version's 15 failed; the other 9, the task's first program among them, were already green there.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical
  - mutants: below
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 9820 passed, 213 files, record 16039066fc430cb2
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception applies)
- Cheap gates, each exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-106` (3 paths inside); `gen-corpus-lean.mjs --check` (158 byte-identical); `gen-loop-examples.mjs --check`; `npx vitest run tests/vitest-projects.test.ts`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 88-census-generality-fresh
- Tree: 5f13b7d010ca05a6d16c805bdb839a7152987800 (code commit, before this entry); base 93c18deab
- Baseline-only: no full check run
- Probes: 18 hand-applied mutants, 17 killed by the new test file: no refusal; always merged; never merged; any interface; any statement of the name; no dedupe of an overload; `derived` dropped; unbuilt fields ignored; only an explicit constructor; the class's file for an inherited member; no methods; no getters; no statics; constructor at the class; another class code; no constructor row; a record that maps refused too. Survivor: `nameNode !== undefined` dropped, equivalent (an interface always has a name, so no interface matches a class without one; the guard narrows the type).
- Regenerated artifacts: unchanged
- Flakes: none. The first run of the suite failed 4 tests, a real defect of the first version: it applied the rule to every class, and `Slot.constructor` lost its own `TSL-E101` and a class that spells `1e999` its `TSL-E218`. The rule now covers merged classes only; "not merged, its record refused for a field's type" pins it.
- Deviations: (1) `packages/front/src/types/collect.ts` is in `touches` and was not needed. (2) A merged class of a refused interface that also spells `1e999` is now reported with the interface's code and its members, not also `TSL-E218`: an older cause decides (T-CHK-39). Probed, not pinned by a test. (3) An overloaded method of such a class is `TSL-E217`, no longer `TSL-E230`.
- Open: T-P6-130 filed: the row of a class that is not merged stays `extracted` when its record was refused.
- Next: T-P6-120 can compare the constructor with the declared record; a merged class whose record was refused never reaches `lowerClassConstructor`.
