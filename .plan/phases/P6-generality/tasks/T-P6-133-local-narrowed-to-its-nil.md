---
id: T-P6-133
title: "A local narrowed to its nil (`if (y !== null) …; return y`) is read at its declared type and emits ill-typed Lean"
phase: P6
lane: translate
status: review
owner: wf147-impl-T-P6-133
claimed_at: 2026-12-24T22:14Z
size: S
priority: normal
depends_on: [T-P6-132]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/narrowed-to-nil.test.ts"
  - "packages/translate/test/fixtures/narrowed-to-nil/**"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-133 — a value narrowed to `null` or `undefined`

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf142-rev-T-P6-131`, which met it in a review probe. No external is needed to reproduce it, and it fails for a value with one nil as well as with both.

## Goal
A read of a `T | null`, `T | undefined` or `T | null | undefined` local at a place where the checker narrows it to `null` or `undefined` emits Lean that compiles, or is refused.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("`y` has type `Option JsNum` but is expected to have type `Unit`", or `Nilable JsNum`):

```ts
export function oneNull(y: number | null): null { if (y !== null) throw new Error("x"); return y }
export function retUndef(y: number | null | undefined): undefined { if (y !== undefined) throw new Error("x"); return y }
export function argNull(x: (number | null)[], y: number | null): boolean { if (y !== null) return false; return x.includes(y) }
```

The TSIR reads the variable with `type: null` (or `undef`), and the emitter writes the variable itself, whose Lean type is the declared option. The failure is loud, never a wrong value. A read whose expected type is an option compiles (`return y` at `number | null` emits `none`).

## Read first
- `conversion` in `packages/translate/src/convert.ts`, and the emission of a `var` read in `packages/translate/src/expr.ts`; T-P6-56, T-P6-131, T-P6-132

## Instructions
1. Record the failures red through the real compiler: a return, an external argument and a program-call argument, for one nil and for both.
2. Emit `()` for the narrowed read where a `Unit` is expected, with a model failure if the value is not that nil, as the unwraps of a narrowed payload do.
3. An external takes the nil from the narrowed type (`Unit /- null -/` or `Unit`, T-P6-131): keep it.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/narrowed-to-nil.test.ts` → exit 0: Node-vs-Lean rows for the three probes
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- An assertion that removes both nils (T-P6-132).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T22:40Z · wf147-impl-T-P6-133 · in-progress → review
- Did: `packages/translate/src/expr.ts`:
  - `narrowedNil` (called from `narrowedPayload`): the value of a read at type `null` or `undefined` is `()`, after a `match` of the held option that fails in the model on a present value or on the other nil. It covers a local, a constant, a field, a field behind `?.`, a tuple member and an array element, because all of them failed the same way.
  - `heldNilLands` (called from `emitExpr`): when the read lands at the very option its place holds (`return y` at `number | null`), the held value is passed as it is, with no check.
  - `a ?? b` with a nil-typed `a`, an option `b` and an option result takes the existing `optionNullish` form.
  - New `narrowed-to-nil.test.ts` and fixture (50 functions, each but the four helpers with Node-vs-Lean rows); `SPAWNING_TESTS` and `fixtures/README.md` rows.
- Red first: `expr.ts` of `main` on the fixture, real compiler: 29 functions rejected ("`y` has type `Option JsNum` but is expected to have type `Unit`" and its `Nilable` form), the three probes among them, for one nil and for both.
- Acceptance:
  - `npx vitest run packages/translate/test/narrowed-to-nil.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 corpus files byte-identical
  - `npx vitest run packages/translate` → not run: the reviewer's pre-merge gate (§9.2)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-133` (7 paths), `gen-loop-examples.mjs --check`, steps `74-corpus-lean`, `53-loop-examples`, `84-translate-imports` (`run-check.mjs --step`) → each exit 0.
- Affected tests: 80 files of `packages/translate/test` chosen by name (nil, null, undef, narrow, option, convert, lower, emit, union, typeof, model-run, constant, cast, unknown, logic, tuple and similar) plus `translate-form-guard`, `number-guard-erasure`, `vitest-projects` → exit 0, 1807 passed in 83 files, on the final code.
- Tree: code commit `ea05920b1`, tree `ac508cadbdadeb915c923c8cdb7f2a79a4629481`; base `c0db45a0c`
- Hub `packages/translate/src/expr.ts`: clean (`git merge-tree` against `tsl/T-P6-145-tag-of-a-claimed-variant`, exit 0). Not rebased since the claim.
- Baseline-only: no full check ran (§9.2)
- Probes: 19 mutants on the final code, 19 killed, all by `narrowed-to-nil.test.ts` (R the rows test, C the control, T the text test):
  - `narrowedNil` never called → R C T; for `null` only → R T; for `undefined` only → R C T
  - the carrier branch off → R; the nil-place branch off → R T; the nil place keeps its read → R
  - no type ascription → R; a `Nilable` matched as an `Option` → R T; the other nil's constructor → R T; either nil accepted → R T; the failure replaced by a value → R
  - `heldNilLands` always false → R T; for any read type → T; for `null` only → T; for `undefined` only → R T; its option test off → R; any conversion accepted → R
  - the `??` condition without the nil left → R; a read that is only tested matched too → T
  - An earlier version had three equivalent mutants (guards that no input could tell apart); those guards were removed.
  - A throwaway module of 89 functions: 46 rejected by Lean before, 1 after (see Open).
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this file and the test
- Deviations:
  1. **The claim broke the §14 load guard.** The status line at the claim said 0.9 % idle; the claim script printed it and did not test it, so the claim commit `c0db45a0c` was made below the required 25 %. The claim was kept; work started only after the guard read 44.3 %.
  2. `touches`: the claim lists `packages/translate/src/expr.ts` in place of `convert.ts` (instruction 4): the read is emitted there, and `convert.ts` is unchanged. Hub shared 2/2 with T-P6-145.
  3. Instruction 2 asks for the check where a `Unit` is expected. It is also made where the nil lands at a different option (`T | null | undefined` returned at `T | undefined`): with a false type predicate that read returned `none` for a present value.
- Open:
  - `ys.filter((y) => y === null)` still gives a `List (Option _)` where a `null[]` is expected. Loud, and it is the goal of T-P6-134 (a `filter` that narrows its elements); nothing filed.
  - Refused before and after: `y ?? 5` and `y || d` with `y` narrowed to its nil, and a narrowed `o["a"]` of a plain object.
  - The reference run of module constants (`model-run.ts`) does not model the new failure; there a false narrowing still fails loudly in Lean's `rfl`.
- Next: run the `packages/translate` suite once, then merge (§9.2).
