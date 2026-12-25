---
id: T-P6-179
title: "typeof of an option a false predicate narrowed answers by the claimed type, not by the value"
phase: P6
lane: translate
status: done
owner: wf164-impl-T-P6-179
claimed_at: 2026-12-25T05:12Z
size: S
priority: critical-path
depends_on: [T-P6-172]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/typeof-of-narrowed-option.test.ts"
  - "packages/translate/test/narrowed-to-nil.test.ts"
  - "packages/translate/test/fixtures/typeof-of-narrowed-option/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-179 — `typeof` of a narrowed option reads the value

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf158-impl-T-P6-172`.

## Goal
A type test of an option of a union of primitive members a type predicate narrowed gives Node's answer, or fails the model. It never gives the answer of the claimed type.

## Why
A silent wrong value, measured on T-P6-172's branch in the real compiler:

```ts
type Text = string | number | boolean
const maybeStr = (x: Text | null): x is string | null => x !== true
export function f(x: Text | null): boolean { return maybeStr(x) ? typeof x === "string" : false }
export const v = f(1) // Node: false. Lean: true
```

The `typeTest` form of `expr.ts` emits the operand where it is held (`{ held: true }`, the option of the declared union), but decides the test from the claimed type (`typeofDecision(expr.arg.type, …)`): `string | null` is a string when present, so the test is `!isNone`. Where the claim keeps two kinds or more (`x is string | number | null`) the constructor is read and the answer is right. The reference run of a constant answers as Node does, so the constant is emitted with the wrong value.

## Read first
- the `typeTest` form, `heldType` and `typeofDecision` in `packages/translate/src/expr.ts`; T-P6-97, T-P6-145, T-P6-172

## Instructions
1. Record the failure red: `typeof`, `Array.isArray` and `instanceof Date` of a local, a field, a tuple member and an array element that may be absent, each claimed one kind.
2. Decide the test from the type the operand is held at, when it is wider than the claimed one.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/typeof-of-narrowed-option.test.ts` → exit 0, every row run in Node and in the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- Values that are not an option: they are narrowed before the test, and a false claim fails.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->


### 2026-12-25T05:23Z · wf164-impl-T-P6-179 · in-progress → review
- Did (`packages/translate/src/expr.ts`, form `typeTest`, two lines):
  - `typeof x === "…"` reads the constructor when the type the operand is **held** at is a union (`typeofUnionOperand(held)`), not only when the claimed type is one. A claim to one kind therefore gets Node's answer.
  - An operand narrowed to a nil is no longer read where it is held: it goes through `narrowedNil` (T-P6-133), so a present value claimed to be the nil is a model failure. It was a second form of the same silent wrong value (`nil(x) ? typeof x === "object"` with `x = "ab"`: Node `false`, Lean `true`), measured here.
  - New `typeof-of-narrowed-option.test.ts` and fixture, provenance row, `SPAWNING_TESTS` entry.
- Red first: with `main`'s `expr.ts` the new test has 98 Lean errors. `Array.isArray` and `instanceof Date` claimed to one kind were already right (they read the held union); wrong were `typeof` claimed to one kind and the tests of a claimed nil. A value claimed to be present was already a model failure.
- Acceptance:
  - `npx vitest run packages/translate/test/typeof-of-narrowed-option.test.ts` → exit 0, 2 passed, every row run in Node and in the real Lean compiler
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - hand-applied mutants → all killed, see Probes
  - `pnpm check` → deferred to the sentinel (§9.2)
- Gates (rebased tree): `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; `--touches-diff T-P6-179` 0; `gen-loop-examples --check` 0; the ten static steps of §9.2 rule 3 → exit 3 (their pass); the task test, `narrowed-to-nil` and `tests/vitest-projects.test.ts` → exit 0, 12 passed.
- Affected files, before the rebase and with the same `expr.ts`: 100 test files (`mutation-expr*`, `mutation-model-run-*`, `model-run*`, `constant-*`, the narrowing, union, unknown, nil, option and literal files, every `*guard*`) → 1662 passed, 1 failed: the text test of `narrowed-to-nil`, see Deviation 1; it passes in the run above.
- Tree: 1151b8e1a9f6 (before this entry); base 2e7a008fc
- Baseline-only: yes for what was run after the fix of Deviation 1; no package suite was run, it is the reviewer's
- Probes (each → `typeof-of-narrowed-option.test.ts` exit 1): 3 mutants, 3 killed: `typeofUnionOperand(held)` → `(expr.arg.type)`, 43 Lean errors; `held: !isNilType(…)` → `held: true`, 55; → `held: false`, 101
- hub packages/translate/src/expr.ts: clean (co-holder T-P6-187, `git merge-tree`; the conflict it reports is `fixtures/README.md`, append-only)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the task test
- Deviations: 1. `narrowed-to-nil.test.ts` (added to `touches` on `main`, af1b118a0) pinned that `y === null && !y && typeof y === "object"` of a value narrowed to `null` is not checked at all. Its `typeof` now is: the assertion is exactly one check in that function, in place of none. The behaviour rows of that file are unchanged and pass. 2. For a claimed nil the answer is a model failure, not Node's value (the Goal allows either): Node's value would need `typeof` over `TsLean.Nilable`, which is refused today.
- Open: T-P6-189 (filed, critical-path): `x === null` and `!x` of a value falsely claimed to be a nil still answer by the claim.
- Next: T-P6-180: a constant with a false nil claim under a `typeof` was emitted with a wrong value; Lean now rejects it like the other false nil claims, so the reference run should refuse it. The fixture holds no such constant.

### 2026-12-25T05:38Z · wf164-rev-T-P6-179 · review → done
- Verdict: approved, merged under §9.2. No change to the code or the tests.
- Diff: two lines of `typeTest`, inside `touches`; no tracker edit. Deviations accepted: 1 (the old text assertion pinned the unsound `typeof`; its behaviour rows are unchanged), 2 (the Goal allows a model failure).
- Acceptance: the task test and `narrowed-to-nil.test.ts` → exit 0, 5 passed; `gen-corpus-lean --check` → exit 0; `pnpm check` → deferred to the sentinel (§9.2).
- Mutations (independent, on the task test): 10 run, 10 killed: the nil checked for `undefined` only, for `null` only, for `typeof` only, for the other tests only, for a non-local only, for an index read only; the held union read for a local only, for a non-index only, inverted; the tag term of the claimed type.
- Probes (thrown away; each function run in Node and in the real Lean compiler over null, "ab", "", 3, true, false): 23 more functions (aliased nil and option, `switch (typeof x)`, a copy into a `const`, a cast, `??`, a conditional, two predicates, `||`, loops, a filter callback, a `let`, `typeof x === typeof z`, a record claimed null, a call that returns a nil, `undefined[]`): Node's value or a model failure, never a wrong value. A cast of a parameter to the nil and a predicate to `null | undefined` are refused.
- Pre-merge gate, rebased tree: `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 270 files, 4013 passed (record 6b7cd7f2069316a3); guards and the listed test files → exit 0, 571 passed; steps 74, 75 → exit 0; the ten static steps → exit 3 (their pass); typecheck, front hygiene, check-plan, `--touches-diff`, `gen-loop-examples --check` → exit 0.
- Main moved (T-P6-173, front end): rebased again; goldens, corpus, loop examples `--check`, `--touches-diff` → exit 0, static steps → exit 3, 70 test files (unknown, array, narrowing, typeof, nil, union, option guards and the new front test) → exit 0, 506 passed.
- Rebase conflict: `fixtures/README.md` only (append-only, both rows kept). hub packages/translate/src/expr.ts: clean (T-P6-187, `git merge-tree`).
- Regenerated artifacts: unchanged. Baseline-only: yes (no failure). Flakes: none.
- Open: T-P6-189 and T-P6-191 (filed by T-P6-180's implementer) describe the same defect, `=== null` and truthiness of a value claimed a nil; one of them should be dropped or narrowed. The `typeof` cases T-P6-191 lists are closed here.
