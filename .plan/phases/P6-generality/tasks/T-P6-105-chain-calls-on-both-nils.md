---
id: T-P6-105
title: "A library call through an optional chain on `T | null | undefined` (`x?.getTime()`, `x?.includes(s)`) emits ill-typed Lean"
phase: P6
lane: translate
status: done
owner: wf141-impl-T-P6-105
claimed_at: 2026-12-24T12:03Z
size: S
priority: normal
depends_on: [T-P6-97]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/fixtures/nilable-chain-calls/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-105 — a chain call on a value with both nils

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-97`, which met it in a probe. No narrowing is needed to reproduce it.

## Goal
`x?.f(…)`, for a library row `f` and an `x: T | null | undefined`, emits Lean that compiles and agrees with Node (either nil short-circuits to `undefined`), or is refused.

## Why
Measured on T-P6-97's branch, extracted with no diagnostic, emitted with no refusal and rejected by Lean ("`x` has type `Nilable JsDate.Cell` but is expected to have type `Option JsDate.Cell`"):

```ts
export function time(x: Date | null | undefined): number { return x?.getTime() ?? 0 }
export function has(x: string | null | undefined): boolean { return x?.includes("a") ?? false }
```

`emitOptionalChainCall` maps or matches the receiver as an `Option`, and the carrier is `TsLean.Nilable`. The field walk (`x?.length`) already reads it through `TsLean.Nilable.val?` (T-P6-56). The failure is loud, never a wrong value.

## Read first
- `emitOptionalChainCall` and its callers (the `libCall` and `extCall` cases) of `packages/translate/src/expr.ts` (hub), T-P6-56, T-BLT-12

## Instructions
1. Record the failures red through the real compiler, for a pure row, a fallible row and an external call.
2. Read the receiver through `TsLean.Nilable.val?`, as the field walk does, or refuse with a located code.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/nilable-chain-calls.test.ts` → exit 0: Node-vs-Lean rows with `null`, `undefined` and a present value, over a local, a field and a tuple member
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A chain whose own value would be `T | null | undefined` (refused since T-P6-56).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T12:23Z · wf141-impl-T-P6-105 · in-progress → review
- Did: `packages/translate/src/expr.ts`. `chainOption` reads a `T | null | undefined` receiver (`TsLean.Nilable`) through `val?` before `emitOptionalChainCall` places the call, for a `libCall` and an `extCall`; a receiver with one nil is unchanged. `refuseChainOfBothNils` refuses (TSL-E500) a chain whose own value keeps both nils (`xs?.reduce<number | null>(…)`). New test, its fixture, a provenance row and a `SPAWNING_TESTS` row.
- Red first, through the real compiler, before the fix: a pure row (`Option.map … x`, "has type `Nilable JsDate.Cell` but is expected to have type `Option JsDate.Cell`"), a fallible row and an external call (the `none` arm: "has type `Option ?m` but is expected to have type `Nilable …`").
- Acceptance:
  - `npx vitest run packages/translate/test/nilable-chain-calls.test.ts` → exit 0, 5 passed. Rows over a parameter, a local, an alias, a field, a tuple member and a call's result, with `null`, `undefined` and present values; arguments that throw run only when the receiver is present
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: 9 of 9 killed (below)
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 228 files, 3507 passed, record 5117147ec78791d6. It ran before the rebase. Outside `.plan`, the rebase brought only T-P6-124 (`scripts/run-check.mjs`, `scripts/lib/load-flakes.mjs`, `scripts/check-steps/README.md`, `tests/load-flakes.test.ts` and its `vitest.config.ts` row), nothing under `packages/`
  - `pnpm check` exits 0 → deferred to §9 step 5 (`TSL_CHECK_PROFILE=ci pnpm check`)
- Gates, before the same rebase, each → exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`; `node scripts/drt-mutation.mjs --check-fresh`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53-loop-examples, 74-corpus-lean, 75-lake-corpus, 79-source-maps, 84-translate-imports, 88-census-generality-fresh; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/nilable-chain-calls.test.ts`. After it, each → exit 0: `npx vitest run tests/vitest-projects.test.ts tests/load-flakes.test.ts packages/translate/test/nilable-chain-calls.test.ts` (50 passed), `pnpm typecheck:packages`, the `--check` of `gen-corpus-lean` and `gen-loop-examples`, step 74-corpus-lean, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-105`.
- Tree: 7a07f6b72e957cf789d854b093cdba12b0ec8c09 (before this entry); base 988b68cb7
- Baseline-only: not measured, no full check was run.
- Implementer mutations → killing test. "rows" is the Node-vs-Lean test, "text" the emitted-form test, "alias" and "refused" the last two:
  - M1 `chainOption` returns the receiver as it is → rows, text, alias; M2 `val?` on an `Option` too → rows, text; M3 an alias not followed → alias
  - M4 the `libCall` receiver raw → rows, text, alias; M5 the `extCall` receiver raw → rows, text; M6 the receiver's own bindings dropped → rows
  - M7 the `libCall` refusal removed, M8 the `extCall` refusal removed → refused; M9 every option result refused → rows, text, alias
- Regenerated artifacts: unchanged. Flakes: none.
- hub packages/translate/src/expr.ts: clean (no co-holder on `main`).
- Deviations:
  1. `fixtures/README.md` added to `touches` in the claim commit (append-only provenance row).
  2. *Out of scope* says a chain whose own value is `T | null | undefined` is refused since T-P6-56. That held for a field, not for a library call: `x?.reduce<number | null>(…)` was ill-typed, for a one-nil receiver too. The goal's "or is refused" covers it, so it is refused here.
- Open, both loud (Lean rejects the module), found in probes and filed: T-P6-127, a mutating call through `?.` on a local that may be nil (`d?.setTime(4)`), one nil or both; T-P6-128, `u?._tag` on `U | null | undefined`.

### 2026-12-24T12:38Z · wf141-rev-T-P6-105 · review: approved (train)
- Did: PROTOCOL §9 steps 1 to 5 on the branch rebased onto `main` f7d8b01fe. No code change by the reviewer. The rebases brought only the plan commits of T-P6-130 and T-P6-131.
- Scope: `git diff --name-only main...HEAD` of the two trackers is empty; `node scripts/check-plan.mjs --touches-diff T-P6-105` → exit 0, 8 paths (the `vitest.config.ts` hunk is one `SPAWNING_TESTS` row).
- Acceptance, re-run:
  - `npx vitest run packages/translate/test/nilable-chain-calls.test.ts` → exit 0, 5 passed; also with `TSL_LEAN_PROBE_CACHE=off` → exit 0, 5 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3507 passed, record a4fcf03e6ba4cdf2 (my run, on the rebased tree); after the last rebase the same command printed `REUSED`, exit 0
  - `pnpm check` exits 0 → left to the merge train (§9.1), unticked
- Gates, each → exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `--check` of `gen-loop-examples` and `gen-tsir-goldens`; `node scripts/drt-mutation.mjs --check-fresh`; steps 53, 71-census-freshness, 74, 75, 79, 84, 88; the 8 train-bounce guard files (312 passed); the whole `packages/tsir` suite (2134 passed, record 639ccd38ec153f60).
- Tree: a158e186ae73cd4122c2bc2d72a8259b39b8950a (before this entry); base f7d8b01fe.
- Baseline-only: not measured, no full check was run (train).
- Reviewer mutants, 8 of 8 killed by `nilable-chain-calls.test.ts`: `chainOption` given the payload type at the library call, and at the external call; `val?` read as `notNull?`; its nil test inverted; the refusal keyed on `null`, on `undef`, and on the receiver's type; the arguments' bindings hoisted before the `match`.
- Probes: 27 more functions through the real front end and Lean, on `main`'s `expr.ts` and on the branch's. A ternary receiver, a callback parameter, a call argument that is itself a chain, a second `?.`, `===` of two chains, `!` and `if` tests: rejected by Lean on `main`, accepted here, or accepted on both. The new refusal takes nothing that worked: what it refuses among the probes (`x?.at(0)` on `(number | null)[]`, `x?.get(k)` on `Map<string, number | null>`) was ill-typed on `main`.
- Regenerated artifacts (R4): none listed; TSIR goldens and Lean corpus byte-identical.
- Flakes: none.
- hub packages/translate/src/expr.ts: clean (no co-holder on `main`).
- Deviations: 1 accepted (append-only row). 2 accepted: `refused.ts` is ill-typed without the refusal, and the goal allows "or is refused".
- Note, not blocking: the comment in the last test, "no front end records one today" (an external chain whose value holds both nils), is wrong: `x?.at(0)` on `(number | null)[]` is recorded as one, and is refused as intended. T-P6-131 covers these externals and can correct the comment.
- Open: filed T-P6-131 (f7d8b01fe): `generalisedType` of `externals.ts` declares a `T | null | undefined` as `Option`, so a plain `xs.at(0)` or `m.get(k)` over nullable elements is ill-typed. It fails on `main` without a chain, loudly.

train: ready

### 2026-12-24T13:06Z · wf141-train-1 · review → done
- Did: carried by the merge train (PROTOCOL §9.1), position 2 of 2 (T-P6-126, T-P6-105) on `main` f7d8b01fe. No conflict, no code change by the train.
- full gate: train wf141-train-1, `node scripts/heavy.mjs --kind full --train -- env TSL_CHECK_PROFILE=ci pnpm check` → exit 0, `run-check: all steps passed`; vitest 18612 passed, 3 failed (18615), the 3 being KNOWN-FAILURE. Run once on the top of the stack (ce81f67e0), which ticks the `pnpm check` line.
- Baseline-only: yes (the 3 known `evaluate-decision.differential` tests)
- Regenerated artifacts (R4): none listed by a carried task, none changed.
- Flakes: none (no `LOAD-FLAKES` block).
