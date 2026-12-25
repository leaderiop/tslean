---
id: T-P6-163
title: "An array of nils or a function returning only a nil leaves a local's Lean type open"
phase: P6
lane: translate
status: done
owner: wf155-impl-T-P6-163
claimed_at: 2026-12-25T00:56Z
size: S
priority: normal
depends_on: [T-P6-156]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/nil-container-local.test.ts"
  - "packages/translate/test/fixtures/nil-container-local/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-163 — a local whose initialiser holds only nils inside an array or a function result

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf152-impl-T-P6-156`.

## Goal
A local initialised with an array whose elements, or a function whose result, is only the nil, or with a conditional between two nils, is emitted at its declared type.

## Why
Extracted and emitted with no refusal, rejected by Lean ("failed to infer `let` declaration type"). Loud, never a wrong value. T-P6-156 ascribes a local whose emitted value is itself a bare nil; here the nil is inside the value:

```ts
export function arr(v: number): number { const xs: (number | undefined)[] = [undefined]; return xs.length + v }
export function lam(): boolean { const f: () => number | undefined = () => undefined; return f() === undefined }
export function lam2(): boolean { const f = (): number | undefined => undefined; return f() === undefined }
// found by the review of T-P6-156: `let x := (if … then TsLean.Nilable.undef else TsLean.Nilable.null)`
export function mixed(v: number): boolean { const x: number | null | undefined = v > 1 ? undefined : null; return x === undefined }
```

The emissions are `let xs := (_root_.List.map (fun x => none) …)` and `let f := (fun () => do … none)`: no read of the local names the payload type.

## Read first
- The `let` case of `emitStmt` in `packages/translate/src/stmt.ts` (T-P6-156), `plan` in `packages/translate/src/convert.ts`

## Instructions
1. Record the failures red through the real compiler, for `undefined` and for `null`.
2. Ascribe the declared type where the initialiser holds only nils in an array, a function result or the branches of a conditional. A local whose type is fixed keeps its text.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/nil-container-local.test.ts` → exit 0: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A value that is itself a nil (T-P6-156).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T01:17Z · wf155-impl-T-P6-163 · in-progress → review
- Did: the `let` case of `emitStmt` (`packages/translate/src/stmt.ts`) ascribes the declared type when the initialiser holds only nils. `holdsOnlyNils` decides it on the TSIR and replaces the text test `BARE_NILS` of T-P6-156: the conversion turns a nil into an option (`opensPayload`, also inside an option, an array or a function result), or every item of an array, both branches of a conditional, one member of a tuple, the operand of a cast or every `return` of a function is such a value. One value of a known type fixes the local, which keeps its text. New test and fixture (43 functions), provenance row, `SPAWNING_TESTS` entry.
- Red first (first version of the fixture, `stmt.ts` reverted): 3 of 3 tests fail, Lean stops at 100 errors ("don't know how to synthesize implicit argument `α`", "failed to infer `let` declaration type"), for `undefined` and for `null`.
- Acceptance:
  - `npx vitest run packages/translate/test/nil-container-local.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: below
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/check-plan.mjs --touches-diff T-P6-163`, `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 11-dod-table 12-fixture-types 13-idiom-freeze 60-typecheck-packages 70-front-hygiene 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers 74-corpus-lean` → exit 0, all steps passed.
- Affected tests: `npx vitest run --maxWorkers=4` over the `stmt`, `expr`, `emit`, `model-run`, local, nil, lambda, loop, `try`, backward, callback, option and effect tests of `packages/translate/test`, `tests/vitest-projects.test.ts` and `tests/check-plan.test.ts` → exit 0, 82 files, 1943 passed.
- Found by that run and corrected: a first version also ascribed a function that only throws, which changed the pinned text of `lambdaThrow` (`mutation-stmt-backward-emit.test.ts`), a local whose call fixes its type. Such a function holds no nil; it keeps its text (row `fixedOnlyThrows`).
- Tree: b8425994f4c732b3750d094e7c19b427e19f293f (commit 4c5d29c26, base 460a6c997, before this entry).
- Baseline-only: yes for the runs above (no failure at all); no full check was run.
- Probes: 24 mutants, 24 killed by `nil-container-local.test.ts`, on the final code with a green unmutated run first:
  - `opensPayload`: nil not open; no recursion into an option; the option source not entered; array rule removed; function rule removed
  - `holdsOnlyNils`: type rule removed; tuple `some` → `every`; tuple case removed; empty array open; array `every` → `some`; array case removed; a spread judged at the element type; conditional `&&` → `||`; only its first branch; conditional case removed; cast removed; expression body removed; a body with no `return` open; returns `every` → `some`; bare `return` never open; bare `return` always open
  - `returnsOf`: nested blocks not entered
  - the `let` case: never ascribed; always ascribed
- Two of the first set survived (the end of a `void` body, a bare `return` of a `void` function); rows `fixedVoidEnd` and `fixedVoidReturn` were added for them.
- Not covered by a row: the ascription of a kept index read (`keepsOption`) uses the option type the local has. The front-end refuses such a program (`TSL-E246`, `noUncheckedIndexedAccess` off), so no fixture reaches it.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: 1. The tuple and the cast are not named in the Goal; they are the same failure and the same rule. 2. No package suite (§9.2, the reviewer's).
- Open:
  - **T-P6-168 (critical-path), a wrong value that exists on `main`:** the elements of a `Set<undefined>` are read as strings, so `[...s]` is empty in Lean. `const xs: (number | undefined)[] = [...s]` was rejected by Lean before this task and is accepted now, with that wrong meaning; the untyped local, the direct `return [...s]` and `for (const x of s)` were accepted already. The fix is a refusal in the front-end, outside these touches.
  - T-P6-169: a local function that is never called, or that only throws, still leaves a type open (loud).
  - Still located refusals (`TSL-E512`), unchanged: `const x: [number | undefined, number] = [undefined, v]` and `const x: (number | undefined)[][] = [[], [undefined]]`.
- Next: the reviewer runs `packages/translate` once (§9.2 rule 3) and may want T-P6-168 taken soon.

### 2026-12-25T01:44Z · wf155-rev-T-P6-163 · review → done
- Verdict: approved, merged under §9.2 (no full check).
- Did: diff read against the Goal, Out of scope and `touches`; no tracker edit on the branch. Rebased onto main three times (T-P6-162; T-P6-134 and T-P6-167; T-P6-152); one conflict, two rows appended to `fixtures/README.md`, both kept.
- Rows added by the reviewer, each shown to kill its mutant: `fixedFunctionLater` (only the first `return` read), `tupleSecondMember` (only the first member read), and a test written in TSIR, "an alias stands for its target" (each of the three `unaliased` calls removed).
- Acceptance and pre-merge gate, on the rebased tree:
  - `npx vitest run packages/translate/test/nil-container-local.test.ts` → exit 0, 4 passed
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 254 files, 3815 passed (record 213138b326d49fe3)
  - `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `gen-tsir-goldens.mjs --check`, `drt-mutation.mjs --check-fresh`, `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-163` → exit 0 each
  - the static steps of §9.2 rule 3 → exit 3, their pass; steps 53, 74, 75, 77, 78, 79 → exit 0 each
  - the 8 cross-package files the wave names → exit 0, 312 passed
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Tree: 257425b8a0cbba62c390f732dc6af1346b98ae68 (before this entry); base 9983c69cc, later commits of main are plan commits only.
- Baseline-only: yes for the runs above (no failure at all); no full check was run.
- Probes:
  - 16 mutants of the reviewer, 12 killed. Four survive and are equivalent on every reachable input: a tuple item judged at the first member's type (an item whose type is not its member's is refused, `TSL-E512`); the branches of a conditional, or the operand of a cast, judged at the local's type (they differ only at `unknown`, which Lean accepts with and without the ascription); the ascription taken from `stmt.type` (the kept index read the implementer names).
  - 69 throwaway functions through the real compiler: `try`/`catch`/`finally`, loops, nested functions, async, callbacks, reassigned locals, `slice`/`concat`, `unknown`. The first 52 also ran with the `stmt.ts` of main: none that Lean accepted there is rejected now.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: 1 (tuple and cast) accepted, the same failure and the same rule. 2 (a function that only throws, T-P6-169) accepted, loud. 3 (no row for the kept index read) accepted. 4 (located refusals, `TSL-E512`) accepted, unchanged. 5 (`SPAWNING_TESTS`) needs no amendment (§8).
- Open:
  - T-P6-168 (critical-path) reproduced: `[...s]` over a `Set<undefined>` is emitted as a filter that keeps string keys only. Its cause is on main and outside these touches, but this merge makes the annotated local, rejected by Lean before, a silent wrong value. It should be taken next.
  - Cosmetic: `const x = undefined as number | undefined` now has its type twice, on the local and on the cast.
- Next: T-P6-168.

### 2026-12-25T01:45Z · wf155-rev-T-P6-163 · correction to the entry above
- Probes: of the 69 throwaway functions, 16 were refused by the front-end and never reached Lean, and some others were refused by the translator (`TSL-E512`), so fewer than 53 emissions were compiled. The comparison with the `stmt.ts` of main covered the first 51 functions, not 52. The conclusion is unchanged. The probes checked that Lean accepts the text, not its values; the values are checked by the fixture's rows.
