---
id: T-P6-82
title: "The three flow relations decide every nesting depth: no widened record or non-record value is extracted past a walk limit"
phase: P6
lane: front
status: done
owner: wf131-impl-T-P6-82
claimed_at: 2026-12-22T22:40Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/deep-flow-relations.test.ts"
  - "packages/front/test/fixtures/deep-flow-relations/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P6-82 — the flow relations past their depth limit

> **Filed 2026-12-22 under PROTOCOL §6 step 5** by the orchestrator, from T-TRK-EXIT's re-walk on `main` `d0e3fd07f` (draft `.tasks/reports/FINAL.md` §6(b), candidate 1, on `tsl/T-TRK-EXIT-*`). It is a soundness gap, so it is not left for the next architecture review.

## Goal
`widerRecordFlow`, `missingOnWidening` and `nonRecordFlow` give the same verdict for a flow at any nesting depth. None answers "no problem" because its walk stopped.

## Why
Each returns `undefined` ("nothing found") past a limit, and the caller then extracts the value:
- `packages/front/src/lower/expr.ts` `widerRecordFlow`: `if (depth > 8) return undefined`. Measured by T-TRK-EXIT with a scratch project: a wider record value inside 8 nested arrays is refused, inside 9 it is extracted.
- `packages/front/src/ownership/exact.ts` `missingOnWidening` and `nonRecordFlow`: `if (depth > 16 || …) return undefined`. Measured: refused at 16 levels, extracted at 17.

The refusals protect against a model that differs from JavaScript (a dropped key, an absent field that is present, a non-record at a record type), so a miss is a soundness gap. The comment of `widerRecordFlow` ("a depth the TSIR types of a program do not reach") is false.

## Read first
- The three functions, their callers and comments; T-P6-67, T-P3-15 and T-FLOW-04 handoffs
- `packages/front/src/types/schema.ts` (the mapper's own depth bound, `TSL-E118`)

## Instructions
1. Reproduce the three misses first, each with its exact depth, and record them red.
2. Do not simply refuse at the limit: a recursive type reaches any limit, so that would refuse valid programs. The declarations of a program are finite, so the pairs `(from, to)` a walk can meet are finite too: replace the counter by a set of visited pairs (keyed by both type keys, in order: a function parameter swaps them). A pair met again adds nothing, because its first visit already explores it. If the claim finds a case where the pairs are not finite, keep a bound there and refuse past it with a located diagnostic.
3. Keep the reported `path` and message of every flow that is refused today.
4. Audit every other depth-limited walk of `packages/front/src` (`rg -n 'depth >|depth >=' packages/front/src`): for each, state in the handoff what it answers past its limit and why that answer is the safe one. A walk that gives an unsafe answer is fixed here when it lies in the two touched files; otherwise file a task.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/deep-flow-relations.test.ts` → exit 0: for each relation, the flow is refused at limit − 1, limit, limit + 1 and at a depth near the mapper's bound; a recursive record pair that is safe is still extracted, one that is unsafe is refused; both terminate
- [x] No flow relation of the two files returns "nothing found" on a depth test; the audit table of instruction 4 is in the handoff
- [x] Hand-applied mutants: the old limit restored in each relation, and the pair key made unordered, are each killed
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, or each changed row is explained
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- Termination and cost: these run at every flow site. Compare the time of `npx vitest run packages/front` before and after.
- A cache shared between calls must not hide a flow reported at another site: the visited set lives for one call.

## Out of scope
- T-TRK-48's lookup copies in the same files (it depends on this task).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T23:19Z · wf131-impl-T-P6-82 · in-progress → review
- Did: `ownership/exact.ts` has `RelatedPairs`, the ordered pairs one walk has related; `widerRecordFlow` (`lower/expr.ts`), `missingOnWidening` and `nonRecordFlow` stop at a pair met before and have no depth. The exported signatures lose only their unused `depth` parameter. Hub `lower/expr.ts` shared 2/2, edit inside `widerRecordFlow` plus its one call and the import. New `packages/front/test/deep-flow-relations.test.ts` (20 tests; no file under `test/fixtures/deep-flow-relations/`: the source is generated per depth).
- Reproduced red before the fix, nested arrays: `widerRecordFlow` refused at 7 and 8, extracted at 9, 10, 15 to 18 and 30; `missingOnWidening` and `nonRecordFlow` refused up to 16, extracted at 17, 18 and 30. `Array.from` over a `Map` whose values nest 9 arrays was extracted too. All are refused now.
- **Termination.** Each side of a pair is a part of a root type or of a declaration, or a type built once from such a part: the option of an optional field, the reference to a variant's record, the `[key, value]` tuple of a `Map` at an iterable. Taking a built type apart gives back a declared part, so nothing grows. No case needed a bound.
- **Completeness: instruction 2 as written was not enough.** "A pair met again adds nothing" is false for `missingOnWidening`, whose answer also says whether the gap is below the value (`nested`: deep exactness needed) or at it (shallow is enough). With the pair alone as key, `Bare { next }` into `Extra { next; extra? }` changes from refused to extracted for `{ next: inner }` with `inner` a parameter. Its key therefore holds the position (at the value, or below it); test `shallowExact`.
- Acceptance:
  - `npx vitest run packages/front/test/deep-flow-relations.test.ts` → exit 0, 20 passed (depths 7, 8, 9, 10, 15, 16, 17, 18, 30; the mapper's bound is 32)
  - `rg -n 'depth' packages/front/src/ownership/exact.ts` → left: `keysWithin`, `describeType`, `holdsRecord` (audited below)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0; `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0. No row changed
  - `npx vitest run packages/front` → exit 0, 191 files, 9109 passed (before: 190 files, 9089 passed)
  - `pnpm check`: deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-82`, `node scripts/drt-mutation.mjs --check-fresh`, `npx vitest run packages/translate/test/convert.test.ts` (parity of `missingOnWidening` with the translator), `npx vitest run tests/vitest-projects.test.ts` → exit 0 each. Check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 85-extract-callers, 88-census-generality-fresh with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0 each. These gates and the front suite ran before the rebase onto `8d4b7588a`, which brought only plan files and trackers; `deep-flow-relations.test.ts` was run again after it.
- Cost: the front suite took 442 s before and 602 s after, but at a 1-minute load of 12.6 and 32.3, so the two are not comparable. Three alternating runs of both versions: `record-class-wider-value`, `ownership-exact` and `call-flows` tests, user CPU 110.6 / 113.4 / 115.3 s before, 109.8 / 116.5 / 116.0 s after; `extract` of zod 1.55 / 1.52 / 1.49 s before, 1.34 / 1.59 / 1.54 s after. No measurable cost.
- Stack: the walks recurse, and `missingOnWidening` overflows between 899 and 3599 chained pairs (synthetic cycles of 31×29 pass, 61×59 raise `RangeError`). TypeScript stops first: it refuses the 31×29 program with `TS2321`, so `TSL-E001`. An overflow would be an error, not an accepted flow.
- Baseline-only: yes for the front suite (no failure); full check not run.
- Probes: 18 mutants, 18 killed by `deep-flow-relations.test.ts` (3 survived a first run and got the `it.each` on recursion through an array and one-sided options).
  - old limit restored: `widerRecordFlow` (8) → depths 9 and up; `missingOnWidening` (16) → 17 and up; `nonRecordFlow` (16) → 17 and up
  - key unordered → "a pair is ordered", "nonRecordFlow relates a parameter's pair…"; key without the position → "a recursive record missing a field misses it below the value too"; key without `from`, key without `to` → "two cycles of different lengths end…"
  - pair not recorded, and the visit test removed in each of the three relations → the recursive tests; one set shared by all walks → depths 7 and up
  - `missingField` started inside, `inside` dropped in `widenRecord` or on option/option → "a recursive record missing a field…"; dropped in `below`, into an option, out of an option → "missingOnWidening finds the field below the value when a record recurs through …"
- **Audit of the other bounded walks of `packages/front/src` (instruction 4):**

  | Walk | Past its limit | Safe? |
  |---|---|---|
  | `ownership/exact.ts` `keysWithin` (16) | `false`: not exact | yes, refuses |
  | `ownership/exact.ts` `holdsRecord` (16) | `true`: may hold a record | yes, refuses |
  | `ownership/exact.ts` `describeType` (4) | `…` | yes, message text only |
  | `lower/expr.ts` `constantKeyValue`, `constantObjectLiteral` (64) | "not constant", with a reason | yes, refuses |
  | `lower/call-flows.ts` inert-type test (8) | `false`: not shown to hold no record | yes |
  | `lower/call-flows.ts` `relate`, `relateUnmapped` (8) | a residual (spec 007 R9b) | yes |
  | `types/map-type.ts` (32), `types/schema.ts` `mapSchemaTypeText` (16) | `TSL-E118` | yes, refuses |
  | `types/schema.ts` sibling constants (16) | `undefined`, which the caller refuses `TSL-E103` | yes, refuses |
  | `types/structural.ts` `properlyContains` (16) | `false`: growth not seen | yes, the mapper's bound then refuses `TSL-E118` |
  | `mono.ts` `unifyAgainst` (16) | `false`: type argument not resolved | yes, refuses |
  | `tsapi.ts` `typeArgumentsOf` (8) | argument left out | yes, the parameter stays unsubstituted, so it is a residual |
  | `tsapi.ts` `mentionsTypeParameter` (8) | `true` | yes, the type is not read as resolved |
  | `specs.ts` `renderNested` (64) | the wrapper's parameter is `unknown` | yes, a spec can do less with it |
  | `literal-range.ts` `carrierOf` (8) | no carrier named | yes, message text of a refusal already made |
  | `nesting.ts` (256) | `TSL-E006` | yes, refuses |
  | `throws.ts` `analyzeThrownTypes` (100 rounds) | stops, thrown types lost | **no**: filed T-P6-84 |

  Outside the front: `translate/src/convert.ts` `plan` (16) finds no conversion, which is `TSL-E512`: refuses.
- Hub `packages/front/src/lower/expr.ts`: clean (`git merge-tree --write-tree --name-only tsl/T-P6-60-clock-reads HEAD` → exit 0, after the rebase).
- Regenerated artifacts: unchanged. Spec: unchanged, no CCR (007 §6 states no depth limit for these checks).
- Flakes: none.
- Deviations: (1) the path in the message changes for one kind of flow refused before: a recursive type whose gap comes after the recursive field. The old path repeated the field until the limit (`next.next.next.next.next.next.next.s.note`), the new one names an early occurrence (`next.s.note`). Paths of non-recursive flows are unchanged. (2) A second walk key, the position (above). (3) `touches` lists `test/fixtures/deep-flow-relations/**`, not used.
- Open: filed on `main` in `3671983c9`, both soundness: **T-P6-83** (`widerRecordFlow` does not look at the fields of a record class; a first gap excused by shallow exactness hides a gap below it), which T-TRK-48 now waits for; **T-P6-84** (`throws.ts`, above), which T-TRK-47 now waits for. T-P6-EXIT depends on both.
- Next: T-P6-83 starts from the `position` key.

### 2026-12-23T00:00Z · wf131-rev-T-P6-82 · review, approved (train)
- Verdict: **approved (train)**. The full gate is the train's (§9.1); the "`pnpm check` exits 0" line stays unticked.
- Diff: the two source files, the new test and this file; no tracker. `node scripts/check-plan.mjs --touches-diff T-P6-82` → exit 0. Hub edit local to `widerRecordFlow`.
- Rebased onto `main` twice: over T-P6-60 (code; `git range-diff`: all three commits identical), after which the gate below ran in full; then over four plan-only commits (`738545365..95af1c77f`), after which `deep-flow-relations.test.ts`, `check-plan` and check-step 87 ran.
- Acceptance, re-run:
  - `npx vitest run packages/front/test/deep-flow-relations.test.ts` → exit 0, 20 passed
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `tsl-census.mjs --corpus generality --check` → exit 0 each, before and after the first rebase
  - `npx vitest run packages/front` → exit 0, 192 files, 9112 passed
- Pre-merge gate: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `drt-mutation.mjs --check-fresh`; check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 85-extract-callers, 87-mutation-demo-copy, 88-census-generality-fresh; `npx vitest run packages/tsir` (39 files, 2126 passed); the train-bounce guards plus `packages/translate/test/convert.test.ts` (9 files, 418 passed) → exit 0 each, 1-minute load 27 to 33.
- Differential probe of the two `exact.ts` relations, `main` against this branch on random declaration tables: 92 890 comparisons on recursive tables, 120 000 on acyclic ones. No verdict differs, nor `nested`, nor `kind`. The path differs on recursive tables only, and is never longer. This confirms deviation (1), and the position key of deviation (2).
- Extraction probe, `main` against branch: `W` 30 arrays deep into `Pt`, and `W` below 8 arrays with options between, go from extracted to refused `TSL-E214`; a recursion through an array is refused when unsafe (path `.p`, before `.kids[].kids[].kids[].p`) and extracted when safe.
- Mutations: 19 on the new test file, 15 killed.
  - Killed: a walk limit restored in each relation, unordered key, key without position, key of kinds only, a cap of 24 pairs, a set shared by all walks, a new set per record field or per step below, the walk started inside, a `Map`'s entry tuple dropped, a function's result swapped.
  - Survivor on the new walk: a new set at the array arm of `widerRecordFlow`; `record-class-wider-value`, `ownership-exact`, `call-flows` and `record-wider-value-plain` do not kill it either. It overflows on a recursion through an array and is reported `TSL-E241`, so it refuses and never extracts. Not blocking: the code is right (probe above). T-P6-83 edits this function and should add that row (`Tree { kids: Tree[]; p }`, safe and unsafe).
  - Survivors on arms that this task only re-plumbs: the option arm of `widerRecordFlow` (killed by `record-class-wider-value.test.ts`); in `nonRecordFlow`, the arm of a union's variants and the arm of a narrowed option (not killed by the same four files; the rest of the front suite was not tried). For T-P6-83 too.
- Audit (instruction 4): I searched the bounds again and read the code of `properlyContains`, `holdsNoRecord`, `unifyAgainst`, `typeArgumentsOf`, `mentionsTypeParameter`, `holdsRecord` and `keysWithin`; the table is right for those. The other rows I did not re-derive. `throws.ts` is the one unsafe walk found; T-P6-84 has it.
- Deviations: (1) to (3) accepted. (1) departs from instruction 3, but only in the text of a refusal of a recursive type, where the old path was a product of the limit.
- Hub `packages/front/src/lower/expr.ts`: clean (`git merge-tree --write-tree --name-only tsl/T-P6-88-unchecked-index-uses HEAD` → exit 0; T-P6-60 is merged).
- R4: no regenerated artifact listed, none changed. Baseline-only: yes for the suites run; full check not run. Flakes: none.

train: ready

### 2026-12-23T02:54Z · wf131-train-1 · review → done (merge train §9.1)
- full gate: train wf131-train-1, `TSL_CHECK_PROFILE=ci pnpm check` exit 0 on the stack top ecc6155cf ("run-check: all steps passed"; Test Files 1 failed | 631 passed, Tests 3 failed | 17641 passed: the 3 failures are the KNOWN-FAILURE baseline `tests/differential/evaluate-decision.differential.test.ts`; baseline-only: yes). 1-minute load at start 3.72.
- Stack: T-P6-82 alone, rebased onto 055dd421a (T-TRK-49, T-P6-86 and T-P6-87 merged since the review) without conflict; `git range-diff`: all four commits identical. R4: no regenerated artifact listed; the gate's staleness steps are green on the stack.
- `main` did not move during the gate.
