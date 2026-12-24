---
id: T-P6-104
title: "A present element or tuple member narrowed to one kind of a union: `if (t[1] instanceof Date) …; return t[1]` emits ill-typed Lean"
phase: P6
lane: translate
status: done
owner: wf137-impl-T-P6-104
claimed_at: 2026-12-23T17:29Z
size: S
priority: normal
depends_on: [T-P6-97]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/present-index-narrowing.test.ts"
  - "packages/translate/test/fixtures/present-index-narrowing/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-104 — a present index read narrowed to one kind

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-97`. T-P6-97 narrows the value of a read that may still be absent; these reads are present, so they are outside its Goal.

## Goal
A read of a tuple member or an array element whose type is a union of primitive members (or with a `Date`), after the checker has narrowed it to fewer members and excluded every nil, emits Lean that compiles and agrees with Node, as the same read of a local or a record field does.

## Why
Measured on T-P6-97's branch, extracted with no diagnostic, emitted with no refusal and rejected by Lean ("Type mismatch: `t.snd` has type `Sum_StringOrDate`"):

```ts
export function elem(xs: readonly (string | Date)[]): string { if (xs[0] === undefined || xs[0] instanceof Date) return "d"; return xs[0] }
export function member(t: readonly [number, string | Date]): string { if (t[1] instanceof Date) return "d"; return t[1] }
export function optMember(t: readonly [number, string | Date | null]): string { if (t[1] === null || t[1] instanceof Date) return "d"; return t[1] }
export function truthy(t: readonly [number, string | number]): number { if (typeof t[1] === "string") return 1; return t[1] ? 1 : 0 }
```

`emitIndex` and `emitTupleRead` unwrap an option but do not apply the union's `tsAs_<tag>`, which `narrow` (locals) and the `field` case do. The failure is loud (the module does not build), never a wrong value.

## Read first
- `narrow`, `narrowedPayload`, `heldType`, `storedType`, `emitIndex`, `emitTupleRead` of `packages/translate/src/expr.ts` (hub), T-P6-97, T-P6-08

## Instructions
1. Record the four failures red through the real compiler.
2. Narrow the present payload through `typeofNarrowing`, a wrong narrowing a model failure, never a wrong value.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/present-index-narrowing.test.ts` → exit 0: Node-vs-Lean rows for an element, a plain and an optional tuple member, a value, a truthiness and a type test of each
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Reads that may still be absent (T-P6-97).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T18:29Z · wf137-impl-T-P6-104 · in-progress → review
- Did: `emitIndex` and `emitTupleRead` take a present element or tuple member through the declared union's narrowing (`presentKind`, `indexNarrowing` in `packages/translate/src/expr.ts`, over `typeofNarrowing` and T-P6-97's `storedType`): a plain member directly, an optional one and an element after their option is unwrapped, a wrong narrowing the failing `getDM`. It narrows to one kind or to a smaller union.
- Did: a binding `const y = xs[0]` keeps the element's option (`emitIndex` with `unwrap` false), so the option's payload is narrowed there. It shares T-P6-97's `match`, moved unchanged out of `narrowedPayload` into `optionOfKind`.
- Red first: with `expr.ts` of `main` the Node-vs-Lean test fails in the real compiler ("Type mismatch", "Application type mismatch"). `boundWhole` and `boundText` were added after the change (mutant M8); they need no narrowing.
- Acceptance:
  - `npx vitest run packages/translate/test/present-index-narrowing.test.ts` → exit 0, 2 passed. Rows for an element, a plain and an optional (`null`, `undefined`, both) tuple member: a value, a truthiness and a type test of each; and lying predicates, each a model failure
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: 13 of 13 killed (below)
  - `npx vitest run packages/translate` → exit 0, 225 files, 3408 passed. Run before the last rebase, which brought plan commits only
  - `pnpm check` exits 0 → deferred to §9 step 5 (`TSL_CHECK_PROFILE=ci pnpm check`)
- Tree before this entry: fc00f4c9cd8de4c8d07b8175de6b9427e5e634fd; base 9bbab70b6. Baseline-only: not measured, no full check was run.
- Gates, on the rebased tree, each → exit 0: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-104` (6 paths, all inside), `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh`, `npx vitest run tests/vitest-projects.test.ts` (the new test is in `SPAWNING_TESTS`); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53-loop-examples, 74-corpus-lean, 75-lake-corpus, 79-source-maps, 84-translate-imports, 88-census-generality-fresh.
- Implementer mutations → killing test. "rows" is the Node-vs-Lean test of `present-index-narrowing.test.ts`; "T-P6-97" is `value-of-narrowed-unions.test.ts`:
  - M1 a present read never narrowed; M2 a kept option not narrowed; M3 an optional place not looked through → rows
  - M4 a plain tuple member, M5 an optional tuple member, M6 an element, each read as before → rows
  - M7 a wrong narrowing to text the empty string instead of a failure → rows (the lying predicates)
  - M8 a kept option, M9 a present read, each treated as narrowed when it is not → rows. M8 survived at first; `boundWhole` and `boundText` were added for it
  - M10 an option-typed read not returned as it is → rows, `index-semantics.test.ts`, T-P6-97; M11 the kept option emitted as a `Nilable` → rows; M12 the read's own bindings dropped → rows; M13 the nil carrier inverted in `narrowedPayload` → T-P6-97
  - Not mutated: `member === undefined ? read` in `narrowedPayload`. `heldType` returns a wider type only when that narrowing exists, so the branch is never taken; it narrows the type for the compiler.
- Regenerated artifacts: unchanged.
- Flakes: no test failed. The first run of the translate suite was killed (exit 137) while the kernel ran out of memory, 1-minute load 167 just after; it reported no result. The complete rerun, started at load 23, is the one cited.
- hub packages/translate/src/expr.ts: clean (T-P6-105, the other planned holder, has no branch yet).
- Deviations:
  1. A setup command of mine ran in the primary checkout by mistake: the claim script had refused on load, so the `cd` into the worktree failed and the next command copied `.lake` into the primary's own `.lake/.lake`, then removed that nested directory. `.lake/build` and `.lake/config` kept their old dates and the tracked tree did not change. I did not look for an earlier `.lake/.lake` before removing it; one would have been a stray copy.
  2. M7, M8 and M13 were rerun: two mutant runs had overlapped. The results above are from the clean run.
- Open: T-P6-113 filed (T-P6-EXIT waits on it): an element or tuple member narrowed to a variant of a TAGGED union (`t[1]._tag === "A" ? t[1].a : …`) is ill-typed Lean too, loud, outside this Goal.
- Next: without `noUncheckedIndexedAccess` the front refuses these reads (TSL-E246), so there is no row for that setting.

### 2026-12-24T09:51Z · wf139-impl-T-P6-104 · in-progress → review (resumed after the pause of wave wf137)
- Did: rebased onto main 931b4da4d, no conflict; `git range-diff` shows the three commits unchanged. No code change since the entry above, whose mutants (13 of 13 killed) stand and were not repeated. The `owner` value stays, as the resume instruction says; no second claim.
- Acceptance, on the rebased tree 00846af36:
  - `npx vitest run packages/translate/test/present-index-narrowing.test.ts packages/translate/test/value-of-narrowed-unions.test.ts` → exit 0, 6 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 227 files, 3502 passed; record b6ef10a9522f9173, tree 40e65380548cdeaa. Three "context canceled" lines were printed during the run; no test failed and I did not trace their source
  - `pnpm check` exits 0 → deferred to §9 step 5 (`TSL_CHECK_PROFILE=ci pnpm check`)
- Gates, each → exit 0: `npx vitest run tests/vitest-projects.test.ts` (7 passed), `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-104`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53-loop-examples, 74-corpus-lean, 75-lake-corpus, 79-source-maps, 84-translate-imports, 88-census-generality-fresh.
- Baseline-only: not measured, no full check was run. Flakes: none.
- hub packages/translate/src/expr.ts: clean; no other active task on main lists it. `git merge-tree` with the branches of T-P6-103 and T-P6-107 reports no conflict.
- Deviations: none new. Open: T-P6-113, as above.

### 2026-12-24T10:09Z · wf139-rev-T-P6-104 · review → review, verdict: approved (train)
- Diff read against Goal, Deliverables, Out of scope and §7: 6 paths, all inside `touches` on main; no tracker edit; the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry (no solo exception).
- Rebased onto main 273081e4f (plan commits only), no conflict; reviewed head 4f2f61419. R4: goldens and corpus unchanged, no regeneration commit.
- Acceptance and gates, run by me on the rebased tree, each → exit 0:
  - `npx vitest run packages/translate/test/present-index-narrowing.test.ts` (2 passed)
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → `REUSED`, 3502 passed, record b6ef10a9522f9173, tree 40e65380548cdeaa, printed in my own run
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/tsir` → `RECORDED`, 2134 passed, record 4563326107d43702
  - train-bounce guards (the 8 files of the wave prompt): 312 passed
  - `gen-corpus-lean --check`, `gen-loop-examples --check`, `gen-tsir-goldens --check`, `drt-mutation --check-fresh`, `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-104`
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53-loop-examples, 74-corpus-lean, 75-lake-corpus, 79-source-maps, 84-translate-imports, 88-census-generality-fresh
- Reviewer mutations, against `present-index-narrowing` (P), `value-of-narrowed-unions` (V), `truthiness-of-narrowed-unions` (T); 8 of 9 killed:
  - R0 `expr.ts` of main → P; R1 a target that is a smaller union not narrowed → P; R2 a single-kind target not narrowed → P; R3 a tuple member always read as member 0 → P, T; R5 a present kept option made absent → P, V; R6 the two nils of a `Nilable` merged → V; R7 the read's operand bindings dropped → P; R8 an optional-chain receiver not looked through → V, T
  - R4 `indexNarrowing` not resolving the stored type → survives. Judged equivalent for extracted programs: throwaway rows over an alias of `string | Date | null`, an alias of that alias, and an element alias with `undefined` pass with and without it, because the front expands such an alias to its option. The call matches `heldType`.
- Throwaway probes (removed), Node against real Lean, agree: conditional and template, a member narrowed to `null`, a nested tuple, an array in a tuple and a tuple in an array, a binding annotated wider, one narrowed to a smaller union, one of an optional and of a chained element, a loop test, record, array and tuple literals, numeric and string comparison, `switch` on the value, `??`, a `T | null | undefined` member with one nil left, a closure, a `for … of`.
- Not covered by a probe result: a method call on a narrowed element (my harness did not import the generated externals), and a literal-union member (its Lean compiled; no value row).
- Deviations judged: the primary `.lake/.lake` copy is accepted as reported (it cannot be re-verified); the overlapped mutants were rerun and my own set is independent; the "context canceled" lines of the implementer's suite run stay untraced, no test failed.
- Found, outside this task, not filed: `const y: string | undefined = xs[0]; return y` after `xs[0] === undefined` is excluded is ill-typed Lean (`some y_some` of an `Option`). It fails the same way over a plain `readonly string[]`, so the union narrowing is not its cause. It is loud, never a wrong value. For the orchestrator to file.
- hub packages/translate/src/expr.ts: clean; no other unmerged `tsl/T-P6*` branch changes it.
- Baseline-only: not measured, no full check was run; the "`pnpm check` exits 0" line stays unticked for the train (§9.1). Flakes: none.

train: ready

### 2026-12-24T11:29Z · wf139-train-1 · review → done
- full gate: train wf139-train-1, `TSL_CHECK_PROFILE=ci pnpm check` (heavy-run queue, `--train`) on the stack top 35f62b412 (main 55937fde0 + T-P6-104 + T-P6-103) → exit 1; the vitest step is the only one not green: 671/673 files, 18568/18572 tests. 3 failures are the baseline KNOWN-FAILURE evaluate-decision.differential tests; 1 is the load flake below. Every other check-step ok. Baseline-only: no (baseline plus one flake). It counts as green under §7 and §11 rule 10, which is what ticks the "`pnpm check` exits 0" line.
- Load flake: `packages/front/test/scale-sweep.test.ts` > "20,000 interfaces in one module are extracted within 20 s", its host quotient 4.13 against a bound of 4. 1-minute load 10.73 sampled during the vitest step (not at the test itself). Rerun alone, the whole file: exit 0, 32 passed, load 2.64 before and 3.56 after.
  - Because T-P6-103 changes `types/context.ts` and `types/map-type.ts`, the case was also measured 5 times each, alternating, at load 13 to 17 (`TSL_SCALE_LOG`): host quotient 1.70 to 3.50 with the stack's front sources, 3.32 to 3.68 with main's; all 10 runs exit 0. No slowdown from this train.
- Main moved during the gate by 86995756e only (a plan commit, no code): rebased onto it without a conflict; the tree outside `.plan/` is the gated one; `check-plan.mjs` and `tests/check-plan.test.ts` rerun on the final stack.
- R4: no carried task lists a regenerated artifact; check-steps 72, 74 and 88 are ok in the gate. Nothing regenerated.
