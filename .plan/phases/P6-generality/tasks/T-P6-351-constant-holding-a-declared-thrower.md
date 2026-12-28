---
id: T-P6-351
title: "A constant that holds a function which throws a declared type (`const held = strict`) is emitted at another error type, and Lean rejects the module"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: 2026-12-27T20:55Z
size: S
priority: normal
depends_on: [T-P6-259, T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/expr/var.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/test/constant-holding-a-declared-thrower.test.ts"
  - "packages/translate/test/fixtures/constant-holding-a-declared-thrower/**"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "spec/changes/CCR-EL-465.md"
  - "packages/front/test/long-programs.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-465
---

# T-P6-351 — a constant that holds a declared thrower

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-259, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
A constant that holds a function with a declared thrown type is emitted at that type, or refused where it stands.

## Why
```ts
interface Bad { readonly code: number }
const strict = (n: number): number => {
  const bad: Bad = { code: n }
  if (n < 0) throw bad
  return n
}
const heldStrict: (n: number) => number = strict
```

`strict` is emitted `JsNum → JsResult Record_Bad JsNum`, and `heldStrict` at `JsNum → JsResult TslValue JsNum`: "Type mismatch". `scope.ts#declarationScope` gives a constant whose error type is fixed the opaque one, whatever the function it holds throws. `expr.ts#optionRef` and `effect.ts#effectCallLift` (T-P6-259) read the error type of a constant by the same rule and must follow.

## Read first
- `packages/translate/src/scope.ts`: `errorTypeOf`, `declarationScope`
- `packages/translate/src/program.ts`: `fixedError`

## Instructions
1. Red first: the constant above, one of an optional type, a list of two functions that throw different types, a call of the constant in a function, in a `try`, in a function that writes its parameter back and in an Effect computation.
2. One answer for the error type of a constant, read by the definition, by a reference that carries its type and by the lift of a call.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/constant-holding-a-declared-thrower.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/var.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-28T01:16Z · obj-O6 · claimed → review
- Did: one answer for the error type of a constant, `scope.ts#errorTypeOfDeclaration`: the one of the functions it holds, itself or through other constants. The definition (`declarationScope`), a reference that carries its type (`expr/narrowing.ts#optionRef`) and the lift of a call (`effect.ts#effectCallLift`) read it. A constant that holds functions that throw at two types is refused, `TSL-E500`, naming one function of each. EL-COMP-008 says so (CCR-EL-465).
- Acceptance:
  - `packages/translate/test/constant-holding-a-declared-thrower.test.ts` → passed, on the rebased head, with Node against `#guard`s; it was red before the change
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files; `gen-tsir-goldens.mjs --check` → exit 0, 53
  - 23 affected test files on the head of T-P6-353 below → 431 passed, 3 failed. The three are of the old train below, not of these commits: two recordings made stale by its rebase (`name-capture`), and `hidden-arguments.test.ts` missing from a list. Its owner says that the first is repaired on `tsl/train-second` and repairs the second.
- Tree: 2a22b60f5f4fb896f62c007fc59efb0536066cdf, commit 10a4538a1 of `tsl/O6-optional-constant`, on T-P6-350 (cffbc6d3a, 914723cdc), on 6d2763eaf, an old head of the second train. It is not on main, and is rebased once, when that train has its final head.
- Outputs: `compare-outputs --base` that head, for T-P6-350, 351 and 353 together: see the handoff of T-P6-353.
- Baseline-only: no full run (§9.2).
- Probes: 11 hand mutants, 11 killed, before the rebase.
- Regenerated artifacts: one recording.
- Flakes: none.
- Evidence: this entry.
- Deviations: none.
- Open: `record-tsir --check` has not finished on this base; it is to run after the rebase, as are the affected files.
- Next: a review of the commit; its code does not depend on the rebase but in `scope.ts`, where the train renamed `leanType` to `typeText`.

### 2026-12-28T01:51Z · obj-O6 · review → review
- Did, for finding F1 of the review (a16a6959638695214): a function written in the constant counts too. `throwers` holds functions only, so `const d: F | undefined = (n) => { …; throw "neg" }` and `[(n) => { …; throw bad }]` were stated at a free error type, and Lean rejected the module. With T-P6-353 the first form was a program lost. `program.ts#thrownInside` gives what such a function throws; the closure of `fixedError` starts from it too, and `scope.ts#heldErrorTypes` reads it, so the check for two types sees it.
- Acceptance: `constant-holding-a-declared-thrower.test.ts` → 4 passed, 3 of them red on the source before. New rows: the optional constant that throws `Bad`, a text and an `Error`, called directly and after a test; the lists; one that catches its own throw; and an untyped thrower beside `strict`, refused `TSL-E500`. 11 affected files → 164 passed. Static steps 12, 60, 70, 84 → ok.
- Tree: f7a9ce437086748af0b3dce2a9b248ee69e7cd92, head 3a83c8f1e of `tsl/O6-optional-constant`.
- Probes: 5 hand mutants. 4 are killed; the fifth set `thrownType` of a constant, which nothing reads, so that line is not in the change.
- A library call that can throw needs nothing: its declaration in Lean is generic in the error type.
- Open: `compare-outputs` and `record-tsir --check` run after the rebase, on the final head of the second train.
- Next: the reviewer runs his programs again.

### 2026-12-28T14:04Z · obj-O1-rev-262 · review → done
- Did: independent review. The finding of the review, a function written in the constant that throws, is repaired (now 7b87954d2) and approved.
- Tree: c447e8c3c7174e62b7130224e4d07aa0d4cd555d, head 4f284e490 of `tsl/O6-optional-constant`, which holds T-P6-350, 351 and 353, on main 0339e2b58. By `git range-diff` the approved commits differ after both rebases only in context, import lines and the place of the spec entries.
- Acceptance, by the reviewer on 5686249a1 (the source of 4f284e490): 60 small programs, Node against Lean, no value differs; step 89 → SemverProofs 27 and TempoProofs 82 theorems PROVEN. By the author there: `record-tsir --check`, 459 current; 70 test files, 1199 passed and 1 failed (`value-printer-guard`), repaired in fccda5437, which I read, with the four files green after it. `pnpm check`: deferred to the sentinel (§9.2).
- Baseline-only: no
- Probes: among the 60 programs, throwers read by another constant, in a list and in a record field, and two error types in one constant, which is refused (`TSL-E500`).
- Deviations: none.
- Regenerated artifacts: none by the reviewer. Flakes: none.
- Open: no whole package suite has run on this head; the gate runs them.
- Next: a gate with the three tasks together, before T-P6-371, which moves the code of the front end.
