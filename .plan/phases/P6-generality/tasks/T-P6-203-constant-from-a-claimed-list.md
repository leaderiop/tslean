---
id: T-P6-203
title: "A module constant that reads `xs ?? d` where a false predicate claims `xs` is refused TSL-E502, although the emitted function is right"
phase: P6
lane: translate
status: done
owner: wf172-impl-T-P6-203
claimed_at: 2026-12-25T10:12Z
size: S
priority: normal
depends_on: [T-P6-197]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/array-claimed-nils.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/fixtures/array-claimed-nils/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-203 — the reference run is stricter than the function at `xs ?? d`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by the orchestrator, from the review of T-P6-197 (its handoff log records the limit and filed no task). Loud, never a wrong value.

## Goal
The reference run accepts a module constant exactly when the term the translator emits for it has a value in Lean, for every form that takes a value a false predicate claims.

## Why
T-P6-197 made the emitted code and the reference run (`packages/translate/src/model-run.ts`) follow the same choice for a container that a false predicate claims holds only nils. One form is left where they differ: `xs ?? d` passes `xs` on without reading its contents, and the emitted function gives Node's answer, but a constant made from the same call is refused `TSL-E502`. A reference run that disagrees with the emitted term is a second reading of the same rule.

## Read first
- `claimsContents`, `receiver`, `holds` and the rule for `??` in `packages/translate/src/model-run.ts`; the same rule in `packages/translate/src/expr.ts` (T-P6-191, T-P6-197)
- The handoff log of T-P6-197 (the 560 probed constants)

## Instructions
1. Record the refusal red: a constant from `xs ?? d` with a false claim of `xs`, for a claimed `null`, a claimed `undefined`, and both.
2. Make the reference run read the contents where, and only where, the emitted term does. Fix the rule, not the one operator: compare the two for every other form that passes a claimed value on without reading it (`||`, `&&`, `? :`, an argument, a field, a return, an element of a literal), and cover each that differs.
3. Keep refused every constant that Lean fails: a constant accepted wrongly is a soundness bug, a constant refused wrongly is not.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/array-claimed-nils.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for the constants
- [x] A row for each form of instruction 2, or a line in the handoff that says why it does not differ
- [x] The refused rows of T-P6-191 and T-P6-197 are unchanged
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- What the emitted functions do (T-P6-191, T-P6-197).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25 · wf172-impl-T-P6-203 · in-progress → review
- Did: the run asked only for the flow site of a value. The emission has three more ways to take one, and the run now follows each.
  - `expr.ts#consumedAt` (new, exported): the option `a ?? b` and `a || b` take `a` at when they unwrap it. Both places of the emission and `model-run.ts` call it, so the rule has one reading. The emitted text does not change.
  - `model-run.ts`: `ev` takes the emission's own `ConversionOverride` (`held`, `to`, `listed`) in place of the flag `held`.
  - **A constant accepted wrongly before, now refused**: `[...xs, "z"]` with a false claim of `xs`. The emission reads a spread item at the type claimed; the run took the literal's type for its landing and accepted, so Lean's `rfl` failed the module.
  - `(xs || d) ? …`: with an `xs` that is never falsy the checker types `xs || d` as `xs` alone, `d` has no conversion to it, and the emission tests each operand where it is held. `converts` asks `convert.ts#conversion` for that and makes no term. `conversion-point-guard.test.ts` pins this caller, as it does `landingOf` (T-P6-180).
- Red first: the final rows on the unfixed source → exit 1: 20 `true…` constants refused (`??` in every position, `||` at both nils; a claimed `null`, a claimed `undefined`, and one nil claimed of a list that may hold both) and `liedSpreadItem` accepted. A list claimed `(null | undefined)[]` was already accepted (`trueOrElseNils`).
- Forms of instruction 2, rows in `constants.ts`:
  - differed: `??`; `||` at both nils; a tested `||`; a spread. Covered for a list, a record, a tuple, a map, a field, a tuple member, an element, a module constant.
  - did not differ, rows added: `? :`, an argument, a field, an element of a literal, a typed local, an assignment, the right of `??`, a tested `&&`. A return already had its rows (`trueBack`).
  - no row: `xs && d` as a value, and `xs || d` with one nil or none as a value. The function is refused (`TSL-E500`).
- Probe, not committed: 69 generated modules, some 31500 constants (23 container and scalar types, up to 4 sets of nils, about 150 forms), each judged by the run and by Lean without it. They agree on all but 32:
  - 30 that Lean rejects by type, whatever the claim: 16 are T-P6-208; 14 are `x || nd` where the claim adds a field to a record, the limit T-P6-197 records. The run judges values and does not see them.
  - 2 refused as undecided, a `for…of` over a string.
  - The values were compared with Node's too, except those of tagged unions, which have no `==` in Lean.
  - It ran before the rebase, and most of it before `converts` moved from a method to a function; not repeated.
- Acceptance, rebased onto `c346da1cd`:
  - `npx vitest run packages/translate/test/array-claimed-nils.test.ts` → exit 0, 4 passed. No row of T-P6-191 or T-P6-197 changed
  - mutants: below
  - `pnpm check` → deferred to the sentinel (§9.2)
- Mutants: 26, 24 killed; 22 by `array-claimed-nils.test.ts`, 2 (a tested operand not held on the right; every operand held) by `claimed-nil-constant` and the files run with it. They remove or invert: each branch and each part of `consumedAt`; `to`, `listed` and the site, each ignored, and their order; `converts` always, never, the other way, of the left operand; the use dropped at a field, a tuple member, an element, a constant. Survivors, equivalent:
  - the `&&` test of `consumedAt`: at both nils the emission refuses first; at one nil the result of an `&&` is an option, or the operands are held and `to` is not read.
  - the nil of a one-nil option: `T | null` and `T | undefined` are one Lean type.
- Affected tests: 153 files (every translate test that names a constant, `??`, a logic form or the run; the guards of every package) → 3013 passed. The package suite was not run (§9.2 rule 1).
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff T-P6-203`, `gen-corpus-lean.mjs --check` (158 files), `gen-loop-examples.mjs --check`, `gen-tsir-goldens.mjs --check` → exit 0; the ten static steps, and steps 53, 74, 88 → exit 3 (its pass).
- hub `packages/translate/src/expr.ts`: conflict with T-P6-190 (in progress, at `88308cc7c`), one hunk, the left operand in the `logic` form. Whoever lands second keeps both: `l = emitLeft(expr.l, ctx, consumed === undefined ? {} : { to: consumed })`.
- Regenerated artifacts: unchanged. Baseline-only: yes. Flakes: none.
- Deviations: `touches` + `expr.ts` (hub, shared 2/2), so that the rule is not written twice, and + `conversion-point-guard.test.ts`; both amended on `main` before the edit.
- Open: filed T-P6-207 (`x?.[0]` at both nils is ill-typed Lean) and T-P6-208 (a result annotated with a variant alias is another record), both in plain code with no predicate, both loud.

### 2026-12-25 · wf172-rev-T-P6-203 · review → done
- Verdict: approved; merged under §9.2. No finding, no row added.
- Diff: against Deliverables, Out of scope and touches → clean (`--touches-diff` exit 0, no tracker edit). `consumedAt` compared with every way `expr.ts` takes the left of a logic form (one nil, both nils, `optionNullish`, `neverNullish`, `flatChain`): the emission is unchanged and the run follows it. Both added touches are justified.
- Acceptance: `npx vitest run packages/translate/test/array-claimed-nils.test.ts packages/translate/test/conversion-point-guard.test.ts` → exit 0. Red with `main`'s `model-run.ts`: 20 `true…` constants refused, `liedSpreadItem` accepted, as the log says.
- Own probe (not committed; 8 container types, 3 sets of nils, some 45 forms: `??`, `||`, tests, locals, lambdas, `??=`, `try`, `switch`, casts, spreads): 2592 constants judged by the run and by Lean without it, 235 refused by both, no disagreement, and Node's value for each of the others that has a term. With `main`'s `model-run.ts` the first type alone refuses 152 where Lean rejects 56.
- Mutants: 18 of my own (each branch of `consumedAt`; `to`, `listed` ignored, dropped or in the other order; `converts` always, never, reversed; the use dropped at a field, a tuple member, an element; the right operand given `to`) → 18 killed by the two files `array-claimed-nils` and `claimed-nil-constant`.
- Pre-merge gate, rebased onto `478881d03`:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4074 passed, 287 files (record ea944c80ba86cee1)
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check` → exit 0
  - the ten static steps → exit 3 (its pass); steps 53, 74, 88 with `TSL_PARTIAL_OK=1` → exit 0
  - source guards → 259 passed; the eight extra files of the wave prompt → 312 passed
  - full check: deferred to the sentinel (§9.2)
- R4: no regenerated artifact changed. Baseline-only: yes. Flakes: none.
- hub `packages/translate/src/expr.ts`: conflict with T-P6-190, one file. T-P6-190 lands second and applies the resolution written above.
