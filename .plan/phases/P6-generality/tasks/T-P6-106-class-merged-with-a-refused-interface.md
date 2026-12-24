---
id: T-P6-106
title: "A class merged with an interface the type mapper refuses throws the whole extraction"
phase: P6
lane: front
status: done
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
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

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

### 2026-12-24T12:44Z · wf141-rev-T-P6-106 · review → in-progress (changes requested)
- Verdict: **changes requested**, for two missing test rows. No wrong behaviour was found in the code.
- Findings (both in `refusedMergedRecord`, the row to add goes in the `it.each` table of `packages/front/test/merged-class-records.test.ts`):
  - [ ] **F1 (test gap): only an exported interface counts.** Mutation: `other.kind === SyntaxKind.InterfaceDeclaration && isExported(other) && …` → 16 passed. Not equivalent: for a class and an interface that are both not exported, `C.s` and its caller become `extracted` again. Row: `["a static method, neither declaration exported", ["class C { static s(x: number): number { return x } }", "interface C { readonly z: symbol }"], "TSL-E102", ["C.constructor", "C.s"], ["src/a.ts:1 C.s", "src/a.ts:1 C.constructor"]]`.
  - [ ] **F2 (test gap): only an interface after the class counts.** Mutation: `other.pos > statement.pos && …` → 16 passed. The row "the interface first" has no static method, so it is green without the new rule. Row: `["a static method, the interface first", [REFUSED_INTERFACE, "export class C { static s(x: number): number { return x } }"], "TSL-E102", ["C.constructor", "C.s"], ["src/a.ts:2 C.s", "src/a.ts:2 C.constructor"]]`.
  - With both rows in my scratch copy: 18 passed on the branch, and each mutant fails 1 test.
  - Not blocking: the comment "declaration merging joins one module scope" leaves out `declare module "./a.ts" { interface C … }` and two script files. There the outcomes equal `main`'s (the class is mapped from its own fields, a caller of its method is refused `TSL-E213`, nothing throws).
- Step 1: 3 paths, inside `touches`; no tracker edit; out of scope respected. Deviations: (1) and (3) accepted; (2) accepted on the T-CHK-39 rule, not reproduced by me; T-P6-130 is on `main`.
- Step 2, at 168e8c7b5: `npx vitest run packages/front/test/merged-class-records.test.ts` → exit 0, 16 passed; `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical. `npx vitest run packages/front` was not re-run (no approval). The mutants box is unticked for F1 and F2.
- Step 3, probes: 12 scratch projects extracted with the branch and with `main` `d7a050432`; none throws on either, and the only differences are the intended ones (statics and their users now refused, `TSL-E217` at each member). Seen, same on `main`: a merged class whose own field is refused gives no rows for its members (callers are still refused), and a class derived from a refused merged class stays `extracted`.
- Step 3, mutations: 13 of my own, 10 killed, 3 survivors: F1, F2, and the class row returned as `extracted`, judged equivalent (`oneRowPerDeclaration` joins it with the refused row of the interface).
- Step 4: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-106`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0 each.
- Full check: not run (no approval), not rebased. Baseline-only: not measured.
- Next: add the two rows, show each mutant killed, tick the mutants box, then back to review.

### 2026-12-24T12:55Z · wf141-impl-T-P6-106 · in-progress → review
- Did: `packages/front/test/merged-class-records.test.ts`: the two rows of F1 ("a static method, neither declaration exported") and F2 ("a static method, the interface first"), as the review gave them; 18 tests. `packages/front/src/lower/module.ts`: the comment of `refusedMergedRecord` now says which interfaces are looked for (top level of the same file, not a module augmentation or another script file). No code change.
- Acceptance:
  - `npx vitest run packages/front/test/merged-class-records.test.ts` → exit 0, 18 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical
  - mutants: below
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 9822 passed, 213 files, record 5fbb9f4541cbc58c
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception applies)
- Cheap gates, each exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-106` (3 paths inside); `gen-corpus-lean.mjs --check` (158 byte-identical); `gen-loop-examples.mjs --check`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 88-census-generality-fresh
- Tree: 04cc58af66ce0fc0c5380cce20ffd6167bf28998 (commit 1ecfb3af6, before this entry); base 93c18deab, not rebased
- Baseline-only: no full check run
- Probes: the 2 surviving mutants re-applied, 2 killed: `isExported(other) &&` → "a static method, neither declaration exported"; `other.pos > statement.pos &&` → "a static method, the interface first" (each 1 failed, 17 passed). The 18 mutants of the first entry were not re-run: the code is unchanged.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none new
- Open: none new
- Next: reviewer: F1 and F2 are the only findings to re-check.

### 2026-12-24T13:06Z · wf141-rev-T-P6-106 · review → review (approved, waits for the train)
- Verdict: **approved (train)**. F1 and F2 are closed; the comment note is handled.
  - [x] F1: `isExported(other) &&` → 1 failed ("a static method, neither declaration exported"), 17 passed
  - [x] F2: `other.pos > statement.pos &&` → 1 failed ("a static method, the interface first"), 17 passed
- Step 1: the change since the last review is two test rows and a comment. No tracker edit; `node scripts/check-plan.mjs --touches-diff T-P6-106` → exit 0, 3 paths inside.
- Acceptance, on the branch rebased onto `main` f7d8b01fe (no conflict):
  - `npx vitest run packages/front/test/merged-class-records.test.ts` → exit 0 (18 passed before the rebase)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 9822 passed, 213 files, run by the reviewer, record d6931348da1aa68d
  - `pnpm check` exits 0: the train's (§9.1 step 4), not run here
- Pre-merge gate, same tree, exit 0 each: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/tsir` (2134 passed, record ae3fc351d2cea90a); `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `gen-corpus-lean.mjs --check` (158 byte-identical); `gen-loop-examples.mjs --check`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 88-census-generality-fresh; the train-bounce guards (8 files, 312 passed).
- Tree: a4bf89079f5a8edfb437e191ce94237487212982 (before this entry); base f7d8b01fe
- Baseline-only: not measured, no full check run
- Probes: 10 mutants, before the rebase, 10 killed: F1, F2, an earlier interface only, an exported class only, the first statement only, no refusal, statics dropped, the class's file for an inherited member, no dedupe of an overload, a constructor row always. No survivor.
- Regenerated artifacts: none listed; R4 has nothing to regenerate
- Flakes: none
- Deviations: (2) of the first handoff is now reproduced and accepted: for `class C { static s(): number { return 1e999 } }` with the refused interface, `main` reports `TSL-E218` and `TSL-E102` and gives no member rows; the branch reports `TSL-E102` with `C.s` and `C.constructor` `TSL-E217`. The program is refused on both; `TSL-E218` shows once the interface is fixed.
- Open: none new (T-P6-130 is filed)

train: ready

### 2026-12-24T16:13Z · orchestrator · review → done
- Did: merged on the pre-merge gate of PROTOCOL §9.2 (D-29) instead of the train wf141 it waited for since 13:06Z. The review of wf141-rev-T-P6-106 stands (10 mutants, 10 killed); the rebase had no conflict and changed no code of the task.
- Pre-merge gate on the rebased tree 54bde520b, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs` and `--touches-diff T-P6-106`; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`; `merged-class-records.test.ts` with `tests/vitest-projects.test.ts`; the `packages/front` suite through the heavy-run queue; check-steps 71-census-freshness and 88-census-generality-fresh.
- Main moved afterwards by T-P6-121 (`scripts/check-plan.mjs` and its test) and plan commits only: `check-plan.mjs` run again.
- `pnpm check`: deferred to the sentinel (§9.2). Baseline-only: not measured.
