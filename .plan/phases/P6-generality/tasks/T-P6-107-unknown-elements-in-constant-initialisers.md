---
id: T-P6-107
title: "A constant whose initialiser binds an element of `unknown[]` that is `null` or absent is refused TSL-E502, though Lean completes it"
phase: P6
lane: translate
status: done
owner: wf137-impl-T-P6-107
claimed_at: 2026-12-23T17:27Z
size: S
priority: normal
depends_on: [T-P6-100, T-TRK-47]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/unknown-elements-in-constants.test.ts"
  - "packages/translate/test/fixtures/unknown-elements-in-constants/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-107 — elements of `unknown[]` in the reference run of a constant

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf136-impl-T-P6-100.

## Goal
The reference run of a module constant (`model-run.ts`) reads an element of `unknown` values as the emission does since T-P6-100: `null` and an absent element are values of the carrier.

## Why
Measured on the branch of T-P6-100, with `noUncheckedIndexedAccess` on:

```ts
function kind(xs: unknown[], i: number): string { const x = xs[i]; if (typeof x === "string") return x; if (x === undefined) return "undefined"; return "other" }
export const MISS = kind(["a"], 5)
export const NUL = kind([null], 0)
```

Both constants are refused TSL-E502 ("an absent value narrowed to its value type"). The `let` of `stmt` still gives the name an option type, and `indexRead` fails on an absent element. The refusal is loud and needless, never a wrong value. T-P6-100 did not fix it because T-TRK-47 held the file.

## Read first
- `stmt` (case `let`), `indexRead` and `narrowed` in `packages/translate/src/model-run.ts`; `readsCarrierElement` in `packages/translate/src/types.ts`; T-P6-100, T-OUT-17

## Instructions
1. Record the refusals red, then use `readsCarrierElement` for the `let` and the read.
2. A read at a kind the element does not hold stays a failure of the run.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/unknown-elements-in-constants.test.ts` → exit 0: constants over a string, `null`, `undefined` and an out-of-range element, Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Any other row of the reference run.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T14:28Z · wf142-impl-T-P6-107 · in-progress → review
Continues the paused work of wf137-impl-T-P6-107 (same claim, branch and worktree; the `owner` field is unchanged). Rebased onto `main`.
- Did: in the reference run (`model-run.ts`), the `let` and the index read of an element of `unknown[]` use `readsCarrierElement`: `null`, `undefined` and an absent element are values of the carrier. A value declared `unknown`, or such an element, read at a kind is checked against that kind's extractor (`unknownExtractor`, table `EXTRACTS`); a kind it does not hold is a failure of the run. A property read of an `unknown` value is undecided (refused), because the run cannot build the carrier's object.
- Did in this session: the run judges the carrier by the types the emission reads (`isUnknownType(declared)`, no alias resolution: mutants of the extra resolution survived, and the emission has none); new fixture `objects.ts` and its test kill the `asObj` survivor.
- Red first: with `main`'s `model-run.ts`, 3 of the tests of the file fail; NUL, UND, MISS, NEGATIVE, FRACTION, EMPTY, LET_NUL, LET_MISS, PATTERN, ALIASED, DIRECT_MISS, ARGUMENT_MISS and DIRECT_STRING_MISS are refused TSL-E502.
- Acceptance:
  - `npx vitest run packages/translate/test/unknown-elements-in-constants.test.ts` → exit 0, 5 passed (Node against the real Lean compiler, and Lean rejects the unchecked emission of exactly the refused constants)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 corpus files byte-identical
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3512 passed, 229 files; record 829c6ae304e0f722
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception applies: `vitest.config.ts` changes only `SPAWNING_TESTS`)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `gen-loop-examples.mjs --check` → exit 0; `npx vitest run tests/vitest-projects.test.ts` → exit 0; check-steps `74-corpus-lean` and `75-lake-corpus` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-107` → exit 0.
- Mutations: 23 of 23 killed, by the task's test file. "refused only" = `is refused only where the value does not hold the kind it is read at`:
  - `let` keeps the option of a carrier element → refused only
  - `narrowed`: carrier rule removed; option arm inverted → refused only
  - `extracted`: never fails; always fails at a kind → refused only
  - `indexRead`: carrier rule removed; element not extracted; property of an `unknown` judged; absent element of another type not refused → refused only
  - `EXTRACTS`, each of the 7 rows accepts everything, and each accepts nothing → refused only, except `asObj` accepts nothing → `the run reads a plain object at a record type, …`
- Hubs: none held. baseline-only: not applicable (no full check run).
- Deviations: `pnpm check` not run (above). No change to `touches`.
- Open: none. / Next: T-P6-111, T-P6-112 and T-TRK-53 wait on this task.

### 2026-12-24T14:53Z · wf142-rev-T-P6-107 · review → review (approved (train))
- Did: PROTOCOL §9 steps 1 to 4 and the pre-merge gate of step 5. Rebased onto `main` e174f98bc: no conflict, the four new commits are plan-only (T-P6-108, T-P6-131, T-P6-133). Code tree unchanged from the one the gate ran on.
- Diff: the deliverable only; `node scripts/check-plan.mjs --touches-diff T-P6-107` → exit 0; no tracker edit; `vitest.config.ts` adds one `SPAWNING_TESTS` row (inside, §8), so no §7 exception applies.
- Acceptance, re-run:
  - `TSL_LEAN_PROBE_CACHE=off npx vitest run packages/translate/test/unknown-elements-in-constants.test.ts` → exit 0, 5 passed, with Lean really run
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, `REUSED` in this run, 3512 passed, 229 files, record 829c6ae304e0f722
  - `pnpm check` exits 0: left to the merge train (§9.1), unticked
- Gate: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `gen-loop-examples.mjs --check`, `run-check.mjs --step 74-corpus-lean` and `--step 75-lake-corpus` → each exit 0; the 8 train-bounce guard files → exit 0, 312 passed; `heavy.mjs --kind suite -- npx vitest run packages/tsir` → exit 0, 2134 passed, record 530bf853c2d153b1.
- Baseline-only: not applicable (no full check run by this review).
- Probes: 26 hand-applied mutants (23 of `model-run.ts`, 3 of the test), 23 killed. Survivors: the two bounds of the array index (`<=` for `<`, no `>= 0`) are lines of `main` and equivalent, a JavaScript array read out of range is `undefined`; `extracted` answering `undecided` for `fails` gives the same refusal TSL-E502 with another lead-in, not a defect. Throwaway fixture against Node and real Lean, also on `main`'s `model-run.ts`: rows of `unknown[][]`, a `readonly unknown[]`, a record field of `unknown[]` and a reassigned `let` are refused on `main` and now hold Node's value; no constant `main` emits is refused.
- Regenerated artifacts (R4): none listed; corpus unchanged.
- Flakes: none.
- Deviations: `pnpm check` not run by the implementer: accepted (§7, §9.1).
- Open: a property read of an `unknown` value that is an array, reached by a predicate that admits arrays (`typeof v === "object" && v !== null`, then `v["0"]`), is refused TSL-E502 where Lean completes with Node's value. `main` refuses it too; the refusal is loud and outside this task (another row of the run). Not filed; reported to the orchestrator.

train: ready

### 2026-12-24T15:24Z · wf142-train-1 · review → done (merge train)
- full gate: train wf142-train-1, `TSL_CHECK_PROFILE=ci pnpm check` (through `heavy.mjs --kind full --train`) → exit 0, "run-check: all steps passed"; vitest 676 of 677 files, 18643 passed, 3 failed: the 3 known `evaluate-decision.differential` tests (KNOWN-FAILURE; baseline-only: yes). No load flake. It skips check-step 68 and 7 test files (§14, D-21).
- Stack: T-P6-107, T-P6-131; the gated top was 64dbb4371 on main e174f98bc. The branch applied without a conflict.
- R4: no carried task lists a regenerated artifact; nothing regenerated.
- main moved during the gate: dacccd2db (plan files only: T-P6-134 and T-P6-135 filed). Rebased onto it; the rebased tree differs from the gated one only under `.plan/`. Re-run on the rebased top before the merge, each → exit 0: `node scripts/check-plan.mjs`, `npx vitest run tests/check-plan.test.ts`, `pnpm typecheck:packages`, `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`.
