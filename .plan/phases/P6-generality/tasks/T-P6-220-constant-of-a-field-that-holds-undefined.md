---
id: T-P6-220
title: "A constant whose initialiser reads an `unknown` field that holds `undefined` is refused TSL-E502 as an absent field"
phase: P6
lane: translate
status: done
owner: wf177-impl-T-P6-220
claimed_at: 2026-12-25T14:41Z
size: M
priority: normal
depends_on: [T-P6-204]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/constant-undefined-field.test.ts"
  - "packages/translate/test/unknown-inside-literals.test.ts"
  - "packages/translate/test/fixtures/constant-undefined-field/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-220 — constant of a field that holds undefined

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf173-impl-T-P6-204, from its probes. Loud, never a wrong value.

## Goal
The run of a constant's initialiser reads a field that is present with the value `undefined` as `undefined`.

## Why
```ts
function show(v: unknown): string { return v === undefined ? "undefined" : typeof v }
function box(b: { readonly v: unknown }): string { return show(b.v) }
export const A = box({ v: undefined })   // TSL-E502: reading the absent field `.v` leaves the verified model
```

The emitted `box` gives Node's value when it is called. The run looks the field up and takes the value `undefined` for a missing key, unless the type of the read is an option or a nil; `unknown` holds `undefined` too.

## Read first
- `packages/translate/src/model-run.ts`: the `field` case (`reading the absent field`)

## Instructions
1. Red first: the constant above, a field of a nested record, and a field typed `T | undefined`.
2. Ask whether the record has the key, not whether its value is `undefined`. A key that is not there stays a failure.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/constant-undefined-field.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A key that the object does not have.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T14:44Z · wf177-impl-T-P6-220 · in-progress → review
- Did: `packages/translate/src/model-run.ts`. The reference run took a nil at a type that is no option for "not there". `unknown` holds both nils, so the question is now whether the place is there, and its type judges what it holds. One cause, three places:
  - `field`: a failure when the record has no such key. A key that is there goes to `narrowed`, which judges it by the field's declared type: `undefined` at `unknown` is the value, at a kind or at the `T` of a `T | undefined` it is a failure, as before, with the reason that is true.
  - `assumeCast`: `x as unknown` of a nil is no violated cast (`TSL-E502` before, found by a probe).
  - `ownRead` (a string-keyed plain object): an own nil at `unknown` is the value; a key not owned still fails, as `getDM` does in Lean. No source reaches it today: the front end refuses the read (T-P6-213, whose file now says so). Tested on a hand-built TSIR.
- A key that is not there stays a failure at `unknown` too: an optional `v?: unknown` is `Option Unknown` in Lean and its `none` is unwrapped with `getDM`. The front end refuses its read (`TSL-E101`), so the row is hand-built.
- Red first: the test with `model-run.ts` of `main` → exit 1, 6 failed (6). A field typed `T | undefined` was already accepted; it has rows.
- Acceptance:
  - `npx vitest run packages/translate/test/constant-undefined-field.test.ts` → exit 0, 6 passed: every constant of `input.ts` is `#guard`ed in real Lean against Node; the 6 of `refused.ts` are refused with their reason, and Lean rejects each of them when it is emitted unchecked
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check` → exit 0, 53 and 158 files byte-identical; `gen-loop-examples --check` → exit 0
  - mutants → 14 of 14 killed, below
  - `pnpm check` → deferred to the sentinel (§9.2)
- Affected tests: 59 files, `--maxWorkers=4` (`*model-run*`, `mutation-expr-s*`, `*constant*`, `claimed*`, `*unknown*`, `*plain-object*`, `*assum*`, `*cast*` of translate, `tests/vitest-projects`, the source guards of §9.2 rule 3) → exit 0, 1472 passed. No existing row was changed.
- Gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-220`, `tsl-census --corpus generality --check` → 0 each; `TSL_PARTIAL_OK=1 run-check --step` 10, 11, 12, 13, 60, 70, 74, 82, 83, 84, 85 → 0.
- Tree: `9138e453a670278a78029c1a217e2cd6e05c2f66` before this entry; base `603d0a60c`.
- Mutations (hand-applied, killed by `constant-undefined-field` or `mutation-model-run-exprs`):
  - field: asks the value → every constant; never fails → `optionalAbsent`; passes at `unknown` → the hand-built absent field; fails at an option → `optUAbsent`; fails at a nil → "an absent field is `undefined` at an optional type"
  - the types a nil is a value of: no option, no nil → "an assumed cast passes a value through"; no `unknown` → the cast constants; every type → `assertedUndefined`; aliases not followed → the alias row of the own key
  - cast never violated → `assertedUndefined`; own key: absent passes, nil never fails, every nil fails → the own-key rows
- Regenerated artifacts: unchanged. Baseline-only: not measured (no full check, §9.2). Flakes: none.
- Evidence: the commits of this branch
- Deviations: 1. `vitest.config.ts`: one `SPAWNING_TESTS` entry (§8). 2. The package suite was not run (§9.2, the reviewer's).
- Open: filed T-P6-223 (a field a predicate adds to a record is emitted as a projection Lean rejects; found by a probe, another cause). The comment in `unknown-inside-literals.test.ts` that a field holding `undefined` is no constant yet is out of date; its rows are still right.
- Next: the reviewer runs the `packages/translate` suite and the static steps.

### 2026-12-25T14:54Z · wf177-rev-T-P6-220 · review → done (approved)
- Diff: inside `touches`; both trackers untouched. The rule is general (is the place there; its type judges what it holds), not a patch of the example. The deviations hold: the `SPAWNING_TESTS` entry is §8's, T-P6-209 was done at the claim.
- Red: the task's test with `model-run.ts` of `main` → exit 1, 6 failed (6).
- Acceptance, rebased on `d4d208550`: `npx vitest run packages/translate/test/constant-undefined-field.test.ts packages/translate/test/unknown-inside-literals.test.ts` → 0; `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → 0 each; `pnpm check` → deferred to the sentinel (§9.2).
- Probes (throwaway, Node against the real Lean compiler, each refusal also emitted unchecked): the 41 constants the front end admits of 78, reading elements, tuple members, aliases of `unknown`, casts, loops, spreads, destructurings, widened records and reads narrowed by a predicate. Every constant the run accepts is Node's value in Lean; every one it refuses is rejected by Lean too. An element or a tuple member that holds `undefined` was right already.
- Mutations (own, 15; the task's test and `mutation-model-run-*`): 15 killed, 0 survivors. Field: asks the value, never absent, no option exempt, no nil exempt, `unknown` exempt, not narrowed. `takesNil`: without `unknown`, option, nil, alias resolution; always true. Cast: never violated. Own key: absent passes, nil passes, every nil fails.
- Added by the reviewer: the out-of-date comment of `unknown-inside-literals.test.ts` (touches amended on `main`, `d4d208550`). No test row.
- Pre-merge gate (§9.2), rebased:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → 0, 4121 passed (293 files), record 257dcb3ba9fbcbb4
  - `TSL_PARTIAL_OK=1 run-check --step 71-census-freshness 74-corpus-lean 75-lake-corpus 88-census-generality-fresh` → 0; the ten static steps → 3 (their pass)
  - source guards → 0, 259 passed; the listed cross-package files → 0, 312 passed
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-220` → 0 each
- R4: no regenerated artifact listed or changed. Baseline-only: not measured (no full check, §9.2). Flakes: none.
- `main` moved after the gate only by plan commits, which cannot affect it.
