---
id: T-P6-111
title: "The reference run of a constant answers false for `typeof x` read as a value, and refuses a nil member of a tuple of `unknown`"
phase: P6
lane: translate
status: done
owner: wf146-impl-T-P6-111
claimed_at: 2026-12-24T19:05Z
size: S
priority: normal
depends_on: [T-P6-107, T-TRK-53]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/typeof-value-in-constants.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/fixtures/typeof-value-in-constants/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-111 — The reference run of a constant answers false for `typeof x` read as a value, and refuses a nil member of a tuple of `unknown`

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf137-impl-T-P6-107.

> **Amended 2026-12-24 by the orchestrator:** depends on T-TRK-53, which replaces the `switch (form)` of the reference run (`model-run.ts:1219`) by a total `REFERENCE` table keyed by `FormId`; this task's two rows are added to that table, not to the `switch` (both edit `model-run.ts`; the panel orders the gap task first, `.tasks/reports/AR2-filing-plan.md`).

## Goal
The reference run of a module constant (`model-run.ts`) computes the string of `typeof x` where it is a value, and reads a member of a tuple of `unknown` values as the carrier.

## Why
Measured on the branch of T-P6-107 (its base has the same rows), through the real Lean compiler:

```ts
function ty(x: unknown, n: number): number { const t = typeof x; return t === "string" ? n / 0 : 1 }
export const BROKEN = ty("a", 1)
function ty2(x: unknown, n: number): number { const t = typeof x; return t === "string" ? 1 : n / 0 }
export const NEEDLESS = ty2("a", 1)
function tup(t: [unknown, string]): boolean { const x = t[0]; return x === null }
export const TUPLE = tup([null, "a"])
```

- `BROKEN` is emitted and Lean rejects its `rfl`, so the whole module does not build (the failure T-OUT-17 removed). `NEEDLESS` is refused TSL-E502, though Lean completes it. The front lowers `typeof x` as a value to a `typeTest` of op `typeof` whose `value` is `null`; the run compares the tag with that `null` and answers `false`.
- `TUPLE` is refused TSL-E502 ("an absent value narrowed to its value type"), and so is `t[0] === undefined` over `[undefined, "a"]`. Lean completes both.

All are loud, never a wrong value.

## Read first
- the `typeTest` case of `ev`, `stmt` (case `let`) and `indexRead` in `packages/translate/src/model-run.ts`; `declaredIndexKeepsOption` in `packages/translate/src/convert.ts`; T-OUT-17, T-P6-107

## Instructions
1. Record the three constants red.
2. A tuple member always exists, so its read keeps no option, as `declaredIndexKeepsOption` says; a member that is an option keeps its narrowing.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/typeof-value-in-constants.test.ts` → exit 0: the constants above, Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- Any other row of the reference run.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T19:30Z · wf146-impl-T-P6-111 · in-progress → review
- Did: `model-run.ts`: `typeof x` with no literal to compare is the tag; a `let` asks the emission's own `declaredIndexKeepsOption` whether it keeps an option (so a tuple member keeps none); `indexRead` reads a tuple member as a place declared at the member's type (`narrowed`), so `unknown` is the carrier and an option keeps its narrowing. New test and fixture (constants judged by Node and by real Lean, in both directions); one `SPAWNING_TESTS` entry. The rules sit in `ev`/`stmt`/`indexRead`, not in the `REFERENCE` table: neither construct is a library form.
- Acceptance:
  - `npx vitest run packages/translate/test/typeof-value-in-constants.test.ts` → exit 0, 5 passed. Red on the base `model-run.ts`: 4 of 5 fail (`BROKEN` emitted; `NEEDLESS`, `TUPLE_NUL`, `DIRECT_UND` and others refused TSL-E502)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `npx vitest run packages/translate` → not run (§9.2 item 1: the reviewer's pre-merge gate)
  - `pnpm check` → deferred to the sentinel (§9.2)
  - With the neighbours (unknown-elements-in-constants, constant-initialiser-16/-17, present-index-optional-binding, constant-calls-function, tests/vitest-projects) → exit 0, 121 passed
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-translate-imports.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-111`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0 each
- Tree: a54ed40888b4ea9c76f679aa7879f88f74a8bc4d (before this entry); base 5417368af57a743d84d1bdc65ba8126234f87fba
- Baseline-only: no full run made
- Probes: mutants, each run on the task's test file: tag dropped (`tag === e.value`) → 3 tests fail; always the tag → 4; old `keeps` rule → 3; tuple branch inverted → 4; `member !== undefined` inverted → 4; member returned without `narrowed` → 2. Survivor: `member !== undefined` removed. It is reached only by an index outside the tuple, which `emitTupleRead` refuses (TSL-E500) before the constant is run. An alias `resolve` of the member that no test could kill was removed.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: (1) two of my commands started more than intended, and I stopped both by pid, my own processes only: a vitest option swallowed the file argument, so the whole repository suite ran for about 7 minutes outside the heavy queue and without the ci profile (it may have started `CI_EXCLUDED_TESTS` files; no such process was left); and `scripts/run-check.mjs --help`, which has no help, ran the check for up to 7 minutes. Neither is used as evidence. (2) The tuple acceptance constants are named `TUPLE_NUL` / `DIRECT_UND` in the fixture.
- Open: T-P6-149 filed: `typeof t[0] === "string" ? t[0].length : 0` over `[unknown, string]` emits ill-typed Lean (`expr.ts`, on main before this task). Its run side is covered here by `narrowed.ts`, without Lean.
- Next: reviewer runs the translate suite and merges (§9.2).

### 2026-12-24T19:51Z · wf146-rev-T-P6-111 · review → in-progress (changes requested)
- Verdict: changes requested, one finding. Semantics, tests and mutants are sound; the branch is rebased onto dcec8f8eb.
- Findings:
  - [x] **F1.** `packages/translate/src/model-run.ts:6` imports `declaredIndexKeepsOption` from `convert.ts`. `packages/translate/test/conversion-point-guard.test.ts` (T-FLOW-07, D-02 Decision 8c, import closure) refuses it: "model-run.ts may not import `declaredIndexKeepsOption` from convert.ts". It fails in the suite and alone, so it is no load flake; `main` has no such import. Either fix was tried here and passes the guard and the three neighbouring test files (21 tests); neither is committed:
    - (A, recommended: one rule, one home) add `"model-run.ts": ["declaredIndexKeepsOption"]` to `CONVERT_IMPORTS` with a comment that it is a type query and not the conversion API (precedent: `effect.ts` / `leanKey`, T-P5-03b). The guard file is outside `touches`: amend them on `main` first (§6.3); no active task lists it at this time.
    - (B, inside `touches`) drop the import and write the rule in place, with `tupleOfType(s.init.arr.type, …) === undefined` added to the former condition; correct the comment above it.
- Added by the reviewer: fixture row `LIE_SECOND` (and its `REFUSED` entry). It kills the mutant "the member's declared type is always `elems[0]`", which survived before.
- Commands on the rebased tree:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 1, 1 failed (F1), 3658 passed
  - `npx vitest run packages/translate/test/typeof-value-in-constants.test.ts` → exit 0
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`, `… gen-loop-examples.mjs --check`, `run-check.mjs --step 74-corpus-lean`, `pnpm typecheck:packages`, `check-front-hygiene`, `check-translate-imports`, `check-plan --touches-diff T-P6-111`, the eight wave test files (vitest-projects, spread-calls, mutation-scope, t-p5-08-adapter-boundary, version, form-migration, sourcemap, adapter-effect) → exit 0 each
  - `node scripts/check-plan.mjs` → exit 1, not the task's: T-TRK-52 lacked T-P6-141 in `depends_on` on the base; fixed on `main` by 028ca95aa
- Mutations: 10 applied (wrong member index; always the first member; declared type := read type; member read without narrowing; value form negated; tag of `null`; `let` never keeps; `let` ignores a declared option; `let` keeps for every index; test: `lie…` not rewritten) → all killed, one only by `LIE_SECOND`.
- Probes (throwaway): 31 constants (nilable members, a member read through a record field, nested tuples, optional and out-of-range array reads, function tags, unions with a record after T-P6-108): every completed run gives Node's value, and Lean accepts every one that has an emission.
- Deviations: both accepted; the two runs started by mistake are no evidence. The rules' place outside `REFERENCE` is right (neither construct is a library form).
- baseline-only: no (F1)
- Next: fix F1, run the guard file with the task's test; the re-review repeats the translate suite and merges (§9.2).

### 2026-12-24T19:53Z · wf146-impl-T-P6-111 · in-progress → review
- Did: F1 fixed by option (A). `touches` amended on `main` first (`plan(amend)` 0de036683, §6.3; no active task lists the file); then one row `"model-run.ts": ["declaredIndexKeepsOption"]` in `CONVERT_IMPORTS` of `packages/translate/test/conversion-point-guard.test.ts`, with its reason: a type query on the initialiser, not the conversion API. No source file changed. Branch rebased onto `main` 0de036683, no conflict.
- Acceptance:
  - `npx vitest run packages/translate/test/conversion-point-guard.test.ts` → before the fix, on the rebased branch: 1 failed, 7 passed (F1's message)
  - `npx vitest run` of that file, `typeof-value-in-constants`, `unknown-elements-in-constants` and `present-index-optional-binding` → exit 0, 4 files, 21 passed
  - `npx vitest run` of `tests/vitest-projects.test.ts`, `constant-initialiser-16`, `constant-initialiser-17` and `constant-calls-function` → exit 0, 4 files, 108 passed
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-translate-imports.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-111`, `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0 each
  - `npx vitest run packages/translate` → not run (§9.2 item 1: the reviewer's pre-merge gate)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Tree: 5acc04ae0ef0ec7792636981e3d77379c198257e (before this entry); base 0de036683ec14fee3fe98cadb7e462ed6d807c17
- Baseline-only: no full run made
- Probes: the row removed → the import-closure test fails; `model-run.ts` also importing `conversion` → the same test fails, so the row admits the one name only.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none
- Open: T-P6-149, as before.
- Next: the reviewer runs the translate suite and merges (§9.2).

### 2026-12-24T20:57Z · wf146-rev-T-P6-111 · review → done
- Verdict: approved, merged under §9.2. F1 is closed as recommended (A): one row for the one name, a type query; `touches` were amended on `main` first (0de036683). No code change in this round.
- Commands:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 238 files, 3726 passed (record 7de31d2e16f94596), on the branch rebased onto c58e08d8c
  - `main` then moved by T-P6-137 (front, `lower/stmt.ts`). On the tree rebased onto e6e798cc6, code tree 4c2272b23: the task's test, the import guard, the neighbours (unknown-elements-in-constants, present-index-optional-binding, constant-calls-function, constant-initialiser-16/-17) and the new test files of the merges since the last review base → exit 0, 11 files, 235 passed; the eight wave test files → exit 0, 312 passed. Later commits on `main` before the merge: plan files only
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-translate-imports`, `check-plan`, `check-plan --touches-diff T-P6-111`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `run-check --step 74-corpus-lean` → exit 0 each, on the same tree
  - `pnpm check` → deferred to the sentinel (§9.2)
- Mutations: 8 new ones. Killed 6: the tag of `undefined`; the value form tested against `undefined`; the declared option of a `let` ignored; the member read against its own type; no extraction of an `unknown` member; the guard's row naming another export. Survivors 2, equivalent on every reachable input: `declaredIndexKeepsOption` without the declarations, and `tupleOfType` without them. Both only matter for a tuple type behind a reference; the front inlines a tuple alias (plain, generic, exported, in an interface: measured) and refuses a recursive one (TSL-E118).
- Probes (throwaway): 17 constants more. The 9 that are emitted hold Node's value in the real Lean compiler (`T | null | undefined` members, generic and exported aliases, a tuple in a record, tags compared or in a template); 4 are refused by the translator for reasons outside the run (TSL-E512, TSL-E507) and 4 by the front (TSL-E118).
- baseline-only: yes (no failure in any run; no full check, §9.2)
- Regenerated artifacts: unchanged
