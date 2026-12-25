---
id: T-P6-172
title: "A constant whose initialiser narrows a union by a false predicate is emitted, and Lean rejects the module"
phase: P6
lane: translate
status: done
owner: wf158-impl-T-P6-172
claimed_at: 2026-12-25T02:27Z
size: S
priority: normal
depends_on: [T-P6-161, T-P6-164]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/narrowed-constant.test.ts"
  - "packages/translate/test/fixtures/narrowed-constant/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-172 — the reference run of a constant checks a narrowed read

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf156-rev-T-P6-164`.

## Goal
A constant whose initialiser reads a value a type predicate narrowed falsely is a located refusal (`TSL-E502`), as every other initialiser that leaves the model.

## Why
`Run.narrowed` (`packages/translate/src/model-run.ts`) checks only the nils and the `unknown` carrier. Each of these constants is emitted, and Lean rejects its `rfl`, so the whole module fails to elaborate (measured on T-P6-164's branch over 733466dd0). Loud, never a wrong value:

```ts
export type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string } | { readonly k: "c"; readonly n: number }
type A = Extract<Shape, { k: "a" }>
type NotB = Extract<Shape, { k: "a" | "c" }>
const isA = (u: Shape): u is A => u.k !== "a"
const isRest = (u: Shape): u is NotB => u.k !== "a"
export function one(u: Shape): A | null { return isA(u) ? u : null }
export function some(u: Shape): NotB | null { return isRest(u) ? u : null }
export const KO: A | null = one({ k: "b", s: "x" })
export const KS: NotB | null = some({ k: "b", s: "x" })
```

T-P6-161 added `Run.holds` for the elements of a `filter` and a `find`; a local, a field and an index read do not use it.

## Read first
- `Run.narrowed`, `Run.holds` and `ReferenceCall.claimed` in `packages/translate/src/model-run.ts`; `narrow`, `presentNarrowing` and `storedUnionTag` in `packages/translate/src/expr.ts`; T-P6-161, T-P6-164

## Instructions
1. Record the failures red through the real compiler: a local, a field, a tuple member and an array element, each narrowed to one variant, to some variants and to a kind of a union of primitive members.
2. Check the value read against the type the read is narrowed to, where the emission narrows it. A tag read of a narrowed value reads the stored tag and does not fail.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/narrowed-constant.test.ts` → exit 0, against the real Lean compiler, with constants whose predicate is true
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The narrowings the emission refuses.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T03:10Z · wf158-impl-T-P6-172 · in-progress → review
- Did: `Run.claims` (`packages/translate/src/model-run.ts`) checks the value of a local, a `for…of` element, a constant, a field, a tuple member and an array element against the type the read is narrowed to: a kind or kinds, one variant, some variants, an intersection with a variant, and one nil of a `T | null | undefined`. It follows the emission where nothing is narrowed: a tag read or `_tag` test takes the stored tag (`tagged`), and truthiness, nil and `typeof` tests of an option read it where it is held (`held`, `compared`, `testsHeld`). New `narrowed-constant.test.ts` and its fixture (47 constants refused, 94 emitted), provenance row, `SPAWNING_TESTS` entry.
- Red first: on the unchanged source the first version of the fixture had 17 constants emitted that Lean rejected (locals, fields, array elements, options; one variant, some variants, kinds). Tuple members were not measured red then: their literals were refused (T-P6-166's subject), so the fixture builds the pair in a function. The control test now holds the red for all four places: with the reference run off, Lean rejects exactly the 47 refused constants.
- Acceptance:
  - `npx vitest run packages/translate/test/narrowed-constant.test.ts` → exit 0, 2 passed, real Lean compiler; the emitted constants are `#guard`ed with Node's values
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - hand-applied mutants → all killed, see Probes
  - `pnpm check` → deferred to the sentinel (§9.2)
- Gates (final tree): the task test, 20 more translate files (model-run, model-run-forms, constant-*, mutation-model-run-*, mutation-stmt-constants, typeof-value-in-constants, unknown-elements-in-constants, narrowing-find, narrowing-filters, narrowed-to-some-variants, narrowed-to-nil) and `tests/vitest-projects.test.ts` → exit 0, 22 files, 849 passed; `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; `--touches-diff T-P6-172` 0; `gen-loop-examples --check` 0; the ten static steps of §9.2 rule 3 → exit 3 (their pass).
- Tree: 08933deec7e1 (before this entry); base cfc0301f9
- Baseline-only: yes for what was run (no failure); no package suite was run, it is the reviewer's
- Probes: one mutant per new guard and argument, each inverted or removed. Final list: 56 killed, 0 survive (55 in the full run from a green baseline; `index undefined` survived it and is killed by the added `trueElementLetOption`; the `set` arm of `for…of` survived too and was removed, the front refuses a set whose elements could be narrowed, `TSL-E205`/`TSL-E304`). An earlier batch of 18 is not counted: its baseline was red.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the control test
- Deviations: 1. a false claim to a nil is not judged (`claims`): the emission fails it only where it does not land at the declared option, which needs the flow site → T-P6-180. 2. A false cast of a union (`u as A`, `x as string`) has the same symptom and is not a predicate read → T-P6-180.
- Open: T-P6-179 (critical-path, not caused here): `typeof x === "string"` of an option a false predicate claimed to one kind is `true` in Lean where Node says `false`, a silent wrong value of `expr.ts`, in functions as in constants. The run answers as Node, so such a constant is still emitted with the wrong value; the fixture holds no row for it.
- Next: `testsHeld` mirrors when a `&&` / `||` value has an emission (`expr.ts#valueLogic`). A change there shows in the control test.

### 2026-12-25T03:26Z · wf158-rev-T-P6-172 · review → in-progress (changes requested)
- Verdict: changes requested. One defect in `Run.testsHeld`; the rest of the change held under every probe.
- [x] **F1, constants `main` emits correctly are now refused.** `testsHeld` takes every left operand that is not a `ref` for one whose `&&` / `||` value has an emission (`from.k !== "ref"`). It has none (`expr.ts`, form `logic`, and `valueLogic`) when a string, number, bigint or array is the left of an `&&` with another result, when both the left and the result are options of different types, or when a union of primitive members is the left and lands in a wider one. The emission then tests each operand where it is held and narrows nothing, but the run refuses the constant (`TSL-E502`). With `u: Shape | undefined` claimed `A | undefined` and holding `b`, in `if (maybeA(u)) { if (…) return 1 }`: `m && u`, `!(m && u)` (`m: number`), `t && u` (`t: string`), `d && u` (`d: readonly number[]`), `p && u`, `p || u`, `u || p` (`p: number | undefined`; also `string | null`, `boolean | undefined`), `i || u` (`i: string | number | boolean`). Measured: `main` emits each and Lean accepts it; on this branch each is refused.
  A rule that agreed with Lean on every pair and triple of 23 operand types swept (`and`: the left is a non-option boolean, or has the kind or declaration and the optionness of the result; `or`: the same kind or declaration, or the result is a union of primitive members, the left is none, and the two are not both options) is in this worktree's `.tmp/rev-probe/candidate.diff`, with the generators `gen.py`, `gen2.py` and the probe test. Judge it yourself against `valueLogic`.
- [x] **F2, rows.** Add to the fixture a `true…` row for each shape of F1, and a `lied…` row beside each that narrows (`flag && u`, `m || u` exist or are near).
- [x] **F3, a surviving mutant.** `testsHeld` without `this.types.resolve(e.type).k === "option"` survives. Killed by: `function f(z: Text, u: Shape | undefined): number { if (isStr(z) && maybeA(u)) { if (z || u) return 1 } return 0 }` with `lied… = f("", b)` (measured: under the mutant it is emitted and Lean rejects it).
- Acceptance: `npx vitest run packages/translate/test/narrowed-constant.test.ts` → 2 passed; `gen-corpus-lean.mjs --check` → exit 0
- Gates: `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; `--touches-diff T-P6-172` 0; no tracker edit
- Mutations: 11 of my own, 10 killed, 1 survivor (F3)
- Probes: 62 constants over other forms (`let`, destructuring, `?.`, a computed index, closures, `reduce`, `filter`, `some`, templates, `===`, both nils, `??`, arguments, record and array literals): the run and Lean agree on each. The `&&` / `||` sweep found F1, and an emission failure that is not this task's (`(s || i) || !b`), filed as T-P6-182.
- Deviations: 1 and 2 (T-P6-180) and T-P6-179 accepted; 3 accepted, the control test holds the tuple members.
- Not run: the package suite and the pre-merge gate (§9 step 5 is for an approval).

### 2026-12-25T04:50Z · wf158-impl-T-P6-172 · in-progress → review
- Did (F1): `Run.testsHeld` (`packages/translate/src/model-run.ts`) is split into `readsHeldUnion` (as `expr.ts#testsHeldUnion`), `hasValue`, `logicLands` and `mergedMember`. `logicLands` transcribes the rules of `valueLogic`, `landedTest`, `logicLeftFlows` and `nilableLogic` on Lean types (`leanType`), in place of a rule on type kinds.
- The reviewer's candidate was not taken. Judged against `valueLogic`, it does not separate `T | undefined` from `T | null | undefined` (one kind, both options, two Lean types). It also does not cover two shapes that a wider sweep measured as mismatches of my own first versions, both now fixed: an operand narrowed to an intersection has no emission as a value, so the emission falls back to the held tests (`u || v`, `v` claimed `(A & { mark }) | undefined`); and a `??` operand has a value whether or not its left lands.
- Did (F2): 39 rows added, now 57 constants refused and 123 emitted. Each shape of F1 has its `true…` row, with a `lied…` row beside the ones that narrow (`m || u`, `t || u`, `v || u`, `u && v`, `w || u` with `w` both nils, …). The bigint shape has no row: the front refuses `i && u` with `i: bigint` (`TSL-E103`), so it never reaches the run.
- Did (F3): `claimedOrTested` is the row the finding names; the mutant is killed.
- Rebased onto `main` 8eb48b49e; one conflict, `fixtures/README.md` (append-only, both kept).
- Acceptance:
  - `npx vitest run packages/translate/test/narrowed-constant.test.ts` → exit 0, 2 passed, real Lean compiler
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - hand-applied mutants → all killed, see Mutations
  - `pnpm check` → deferred to the sentinel (§9.2)
- Gates (rebased tree): `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; `--touches-diff T-P6-172` 0; `gen-loop-examples --check` 0; the ten static steps of §9.2 rule 3 → exit 3 (their pass); 40 test files (the task's, `model-run*`, `mutation-model-run-*`, `constant-*`, `narrow*`, the other narrowing and constant files, `vitest-projects`, every `*guard*`) → exit 0, 1129 passed.
- Tree: 0043981cdedc (before this entry); base 8eb48b49e
- Baseline-only: yes for what was run (no failure). Before the rebase `tests/declaration-lens-guard.test.ts` failed on `convert.ts:443`, a line of the old base that `main` had already fixed (c3dc10e8f); it passes now. No package suite was run, it is the reviewer's.
- Mutations: 32 over the four functions, each guard removed or inverted; 31 killed by the fixture, 1 survivor (`readsHeldUnion` without its left operand) killed by the added `trueOrHeldTextTested`. Two earlier survivors were redundant guards and were removed from the code.
- Probes: the reviewer's sweep, widened to 35 operand types (both nils, `| null`, an alias, string literals, arrays, an intersection claim), every pair with a narrowed operand and random triples with `!` and `??`, in chunks small enough for Lean's limit of 100 errors a file: 10118 constants, no disagreement between the run and Lean. 354 of them are not judged: their function itself is rejected by Lean, whatever the constant. The scripts are in this worktree's `.tmp/rev-probe/` (`gen3.py`, `run.sh`, `all.sh`, `mis.py`) and `.tmp/sweep/`.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none beyond the accepted ones
- Open: T-P6-184 (filed, not caused here): `s || q` with `q: T | null | undefined` is emitted and Lean rejects the function.
- Next: a change of the rules in `valueLogic` / `landedTest` / `nilableLogic` must be made in `Run.logicLands` too; the control test shows a difference.

### 2026-12-25T05:12Z · wf158-rev-T-P6-172 · review → done
- Verdict: approved (§9.2). F1, F2 and F3 are closed. `logicLands`, `hasValue`, `mergedMember` and `readsHeldUnion` were read line by line against `valueLogic`, `landedTest`, `nilableLogic`, `conditionOf`, `memberNarrowing` and `classNarrowing`: the same rules. Rejecting my candidate was right (it did not tell `T | undefined` from `T | null | undefined`).
- Reviewer rows added (test gap, no code change): `trueMarkedOk` and `liedMarkedOk`, a union told apart by a boolean claimed at an intersection; now 58 constants refused, 124 emitted. They kill `tagHeld` reading string tags only, which survived before.
- Acceptance: `npx vitest run packages/translate/test/narrowed-constant.test.ts` → exit 0, 2 passed, real Lean compiler; `gen-corpus-lean.mjs --check` → exit 0
- Mutations: 23 of my own over the new functions and the `held` arguments; 21 killed by the implementer's rows, the boolean-tag one by the added row, 1 equivalent (an `&&` whose result is a union of primitive members accepted as a landing: no operand under such a result is an option of a tagged union, so nothing is narrowed differently).
- Probes: 48 functions, 107 constants outside the implementer's sweep (an alias of the option, two different claims on two operands, `?.` and index operands, chains of 8 and more, boolean tags, a member shared by unions of different discriminants, a conditional operand, loops, callbacks), 93 of them judged (the rest have no emission with the run off either, or were refused by the front): the run and Lean agree on each, before and after the rebase onto T-P6-182. The implementer's sweep was not run again; its logs show 10118 constants and no mismatch.
- Pre-merge gate, tree rebased onto f9e379d55:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4005 tests in 267 files (record 9fe89c346dfcddd0)
  - source guards and the wave's 8 named files → exit 0, 571 tests in 21 files; static steps of §9.2 rule 3 → exit 3 (their pass)
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-172`, `gen-corpus-lean --check`, `gen-loop-examples --check`, check-steps 74 and 75 → exit 0 each
- Main moved during the gate (T-P6-174: `front/src/lower/module-init.ts`): rebased, both README rows kept; `typecheck:packages`, `check-plan`, `--touches-diff`, `gen-corpus-lean --check` and the static steps again, and 26 test files (this task's, T-P6-174's, constants, model run, guards) → green, 525 tests.
- R4: no regenerated artifact listed, none changed. Baseline-only: yes (no failure). Flakes: none.
- Deviations: none new. Open: T-P6-179, T-P6-180, T-P6-184, all filed.
