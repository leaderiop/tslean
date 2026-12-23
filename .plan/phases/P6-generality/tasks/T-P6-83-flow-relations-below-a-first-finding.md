---
id: T-P6-83
title: "The flow relations look below a class pair and below a first finding: no second gap of one flow is extracted"
phase: P6
lane: front
status: done
owner: wf133-impl-T-P6-83
claimed_at: 2026-12-23T02:56Z
size: S
priority: critical-path
depends_on: [T-P6-82]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/flow-relations-below.test.ts"
  - "packages/front/test/fixtures/flow-relations-below/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P6-83 — the flow relations below a class pair and below a first finding

> **Filed 2026-12-22 under PROTOCOL §6 step 5** by `wf131-impl-T-P6-82`, found while T-P6-82 checked what the first visit of a pair decides. Neither miss depends on a nesting depth, so T-P6-82 does not cover them.

## Goal
A flow with two gaps is judged on both. No gap is extracted because another part of the same flow was looked at first.

## Why
Measured with a scratch project on T-P6-82's branch; every function below is `extracted`, and the code is the same on `main`:
1. **`widerRecordFlow` (`lower/expr.ts`) does not look below a record class.** At a class target it compares the key sets and returns.

   ```ts
   export class Pt { readonly x: number = 0; readonly y: number = 0 }
   export class Outer { readonly p: Pt; constructor(p: Pt) { this.p = p } }
   export function classField(o: { readonly p: W }): Outer { return o } // W has x, y, z
   ```

   The same field of an interface `{ readonly p: Pt }` is refused `TSL-E214`.
2. **`missingOnWidening` (`ownership/exact.ts`) returns its first gap only, and a gap at the value itself is excused by shallow exactness.** A gap further below, which needs deep exactness, is then never judged.

   ```ts
   interface S { a: number }  interface D { a: number; n?: string }
   interface HS { inner: S }  interface HD { note?: string; inner: D }
   function sibling(p: S): HD { const s: HS = { inner: p }; return s } // p may hold `n`
   ```

   With `inner` declared before `note` in `HD` the same flow is refused. The recursive form: `Bare { next: Bare | undefined }` into `Extra { extra?: string; next: Extra | undefined }`.

## Read first
- T-P6-82's handoff (the `position` part of the pair key); T-P6-67 and T-P6-70 (a flow with `path === ""` is deferred to the callee's TSIR); `lambdaReturnsExact`, the second reader of `nested`

## Instructions
1. Record each miss red first.
2. At a class target with no key dropped, relate the class's fields as a plain record's are. State what happens when the class pair itself drops a key **and** a field below does: the deferral of T-P6-70 reads `path === ""`.
3. Judge both kinds of gap: a flow is excused only when the gap at the value is excused by shallow exactness and every gap below by deep exactness. Keep the path and message of every flow refused today; a newly refused flow names the gap below. `missingOnWidening`'s first path stays what `packages/translate/test/convert.test.ts` compares.
4. `lambdaReturnsExact` reads the same answer.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/flow-relations-below.test.ts` → exit 0: both misses, the recursive form and the lambda-result form refused; a deeply exact value still extracted
- [x] Hand-applied mutants: each new look below removed, each killed
- [x] The goldens and corpus `--check` commands and `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, or each changed row is explained
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `packages/front/src/lower/expr.ts` is a §8.1 hub: keep the edit inside `widerRecordFlow`.

## Out of scope
- The depth of the walks (T-P6-82).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T03:12Z · wf133-impl-T-P6-83 · in-progress → review
- Did:
  - `lower/expr.ts` `widerRecordFlow`: a record class's fields are related as a plain record's are. A class pair below the value that drops a key is reported at once, as before.
  - `ownership/exact.ts` `missingOnWidening`: the first gap is what it was; when it is at the value, a second walk that passes over the value's own missing fields gives the first gap below it as `below`. `unexcusedGap` judges the first at its own depth and `below` deeply. `lambdaReturnsExact` is now `lambdaResultGap`: the same judgement on the lambda's returns, answering the path to report.
  - New `packages/front/test/flow-relations-below.test.ts` (32 tests; the source is in the test, no fixture file).
- **Class pair that drops a key and has a flow below (instruction 2).** At a return, a binding or an element it is refused with the key of the pair, as today. At an argument of a program call, T-P6-70 excuses only the key dropped at the value: `WiderRecordFlow.below` goes with the deferred narrowing, and a callee that excuses the first is refused `TSL-E214` naming the flow below. A flow below alone was already never deferred, so the two agree. When the callee can let the value out, the message is today's. The walk below such a pair is a new one, because the pair can recur in its own fields (`linkWide`).
- Red first, on `main`'s code: `extracted` for `classField`, `classElements`, `classInClass`, `classBelowRecord`, `argBelow`, `argBoth`, `linkWide`, `sibling`, `recursive`, `intoVariant`, `lambda`, `lambdaRecursive`. All refused now.
- Acceptance:
  - `npx vitest run packages/front/test/flow-relations-below.test.ts` → exit 0, 32 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `… gen-corpus-lean.mjs --check`, `… gen-loop-examples.mjs --check`, `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 each; no row changed
  - `npx vitest run packages/front` → exit 0, 197 files, 9212 passed
  - `pnpm check`: deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-83`, `node scripts/drt-mutation.mjs --check-fresh`, `npx vitest run packages/translate/test/convert.test.ts tests/vitest-projects.test.ts` → exit 0 each. Check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 85-extract-callers, 88-census-generality-fresh with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0 each. The front suite ran before the rebase onto `2e09c1a9a`, which brought only plan files and trackers; the other gates ran after it.
- Probes: 37 mutants, 37 killed: 36 by the new test file, "a class pair's own key lost" by `record-class-argument-unobservable.test.ts` or `record-class-wider-value.test.ts`. Three survived a first run and got `lambdaRecursiveAfter`, `lambdaThrows` and the container test.
  - `widerRecordFlow`: class fields not walked → `classField`; class pair below the value not reported at once → `linkWide`; class pair at the value returned at once, `below` dropped → `argBoth`; own key hidden by the one below → `bothReturned`; the walk below shares the pairs → `linkWide`, always new → `linkSafe`; new set at the array arm (T-P6-82's survivor) → `treeSafe`/`treeWide`
  - deferral: `below` not handed over, callee excuses it, it replaces today's message → "an argument its callee only reads…"
  - `missingOnWidening`: second walk removed, run when the first gap is nested, or reporting the value's own fields; own fields not passed over → `sibling`, "names the first gap…"; the position lost at each of the three option arms, at a record, at a variant, below a field, below a container → `sibling`, `intoVariant`, "names the first gap…", "starts below the value…"
  - `unexcusedGap`: `below` never judged, always reported, judged shallowly; first gap skipped, always deep, always shallow → `sibling`, `siblingDeep`, `siblingAfter`
  - `lambdaResultGap`: gap lost, excused lambda refused, path taken from the result's walk, path always the first, guard on no return removed → `lambda`, `lambdaDeep`, `lambdaRecursiveAfter`, `lambdaThrows`
  - `nonRecordFlow` (T-P6-82's two survivors): variants not judged, only the first judged; narrowed option not judged → the two `nonRecordFlow` tests
- Hub `packages/front/src/lower/expr.ts`: clean with T-P6-88 (`git merge-tree --write-tree --name-only tsl/T-P6-88-unchecked-index-uses HEAD`: `expr.ts` auto-merges; the command exits 1 on the census, `spec/README.md` and `spec/components/008-tsl-diagnostics.md`, none of which this branch changes).
- Regenerated artifacts: unchanged. Spec: unchanged, no CCR (007 §6 already asks for a deeply exact value when the missing field is nested).
- Baseline-only: yes for the front suite (no failure); full check not run.
- Flakes: none.
- Deviations: (1) the pitfall says to keep the hub edit inside `widerRecordFlow`; the deferral also needed local edits in `WiderRecordFlow`, `widerRecordClassValue`, `PENDING_NARROWINGS` and `noteNarrowedArguments`. (2) `lambdaReturnsExact`, private to `exact.ts`, is renamed because it no longer answers yes or no. (3) `touches` lists `test/fixtures/flow-relations-below/**`, not used.
- Open: filed on `main` in `2e09c1a9a`, soundness: **T-P6-95**. `widerRecordFlow` does not relate a function's parameters, nor a record into a union below the value; both are extracted and translated with the key dropped. T-P6-EXIT and T-TRK-48 wait for it.
- Next: T-P6-85 and T-P6-88 change the generality census; after they merge, the rebase needs check-step 88 again, since a declaration they newly extract can meet the new refusals.

### 2026-12-23T03:26Z · wf133-rev-T-P6-83 · review → in-progress (changes requested)
- Verdict: **changes requested**: one test is missing. No defect found in the implementation; the probes and mutants below stand for the next review while `packages/*/src` is unchanged.
- Findings:
  - [ ] **R1. A soundness-bearing branch has no test (§7, implementer mutations).** `widerRecordClassValue` (`packages/front/src/lower/expr.ts`) takes `below` from **every** flow of the argument (`flows.flatMap(…)[0]`), not only the first. Mutant `flows.slice(0, 1).flatMap(…)` survives `flow-relations-below`, `record-class-wider-value`, `record-class-argument-unobservable` and `npx vitest run packages/front -t 'class|narrow|wider|argument'` (892 passed). It is not equivalent: under it the function below goes from `refused` to `extracted`, with `z` dropped. The first union part drops only its tag, the second also a key at `.p`:

    ```ts
    export type OwnOrBelow = { readonly kind: "own"; readonly p: Pt } | { readonly kind: "below"; readonly p: W }
    export type BothOwn = { readonly kind: "own"; readonly p: Pt } | { readonly kind: "too"; readonly p: Pt }
    export function argSecondPart(o: OwnOrBelow): number { return readsOnly(o) } // refused TSL-E214: `z` (at `.p` of the value) … Pt
    export function argBothParts(o: BothOwn): number { return readsOnly(o) }     // extracted
    ```

    Fix: add both to `packages/front/test/flow-relations-below.test.ts` and record the mutant as killed. The outcomes in the comments are the branch's today (checked), so no source change is needed.
- Acceptance re-run on `b1fe23153` (based on `main` `2e09c1a9a`):
  - `npx vitest run packages/front/test/flow-relations-below.test.ts` → exit 0, 32 passed
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 each
  - `npx vitest run packages/front` → exit 0, 197 files, 9212 passed
  - `pnpm check`: not run (not approving)
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-83`, `drt-mutation --check-fresh` → exit 0 each. Tracker diff empty. Check-steps and the train-bounce guards: left for the approving review.
- Mutations: 26 run, 25 killed, 1 survivor (R1).
- Probes: 31 throwaway functions, branch against `main`'s two source files. 16 unsound flows go from `extracted` to `refused` (a class field that is an option, a `Map`, a function, a tuple; an array of a class; a call result, a conditional, a list, a spread, a block lambda, a `map` callback for `missingOnWidening`), and no safe flow changes outcome. Two safe calls (`readsMaybe` with an option parameter, a callee of two class arguments) are refused on both sides by T-P6-70's callee judgement: not this task's.
- Deviations judged: (1) the hub edits outside `widerRecordFlow` are local and needed to carry `below` to the deferral: accepted; (2) the rename of a private function: accepted; (3) the unused fixture glob: harmless.
- Baseline-only: yes for the front suite (no failure); full check not run.

### 2026-12-23T03:36Z · wf133-impl-T-P6-83 · in-progress → review (fix of R1)
- Did: R1. `argSecondPart` and `argBothParts` added to `packages/front/test/flow-relations-below.test.ts` (test "an argument of a union type is judged below in each part, not only in the first"), commit `cf925736a`. The first is refused `TSL-E214` naming `z` (at `.p` of the value) into Pt, the second extracted. No source change. Rebased onto `main` `d412bea3a` (T-P6-88 and T-P6-85 merged), no conflict; every result below is on the rebased tree.
- Mutation: `flows.slice(0, 1).flatMap(…)` for `flows.flatMap(…)` in `widerRecordClassValue` → killed by that test (`argSecondPart` is extracted under it): `npx vitest run packages/front/test/flow-relations-below.test.ts` → exit 1, 1 failed, 32 passed; restored → exit 0, 33 passed.
- Acceptance:
  - `npx vitest run packages/front/test/flow-relations-below.test.ts` → exit 0, 33 passed
  - `npx vitest run packages/front` → exit 0, 199 files, 9347 passed
  - `pnpm check`: deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-83`, `npx vitest run packages/translate/test/convert.test.ts tests/vitest-projects.test.ts` and `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each.
- Generators and check-steps (T-P6-85 and T-P6-88 changed the generality census): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `… gen-corpus-lean.mjs --check`, `… gen-loop-examples.mjs --check`, `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 each, no row changed. Check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 85-extract-callers, 88-census-generality-fresh with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0 each.
- Hub `packages/front/src/lower/expr.ts`: clean; the co-holder T-P6-88 is merged and the rebase had no conflict.
- Baseline-only: yes for the front suite (no failure); full check not run.
- Flakes: none. Deviations: none new. Open: none new.

### 2026-12-23T03:59Z · wf133-rev-T-P6-83 · review → in-progress (changes requested, second review)
- Verdict: **changes requested**: tests only, again for an argument of a union type. R1 is fixed (its mutant is killed). No defect found in the implementation; no source change is needed.
- Findings:
  - [ ] **R2. A flow this task newly refuses has no test (§7, "a test that fails if it regresses").** An argument is deferred to its callee only when **every** part drops its key at the value (`flows.every((flow) => flow.path === "")`, `widerRecordClassValue`). The line is T-P6-70's, but the class fields this task walks are what give one part a flow only below the value. `argOwnThenOnlyBelow` and `argOnlyBelowThenOwn` (below) are `extracted` on `main`'s two source files and `refused` here. Mutant `flows.some(…)` extracts both again, with `z` dropped, and `npx vitest run packages/front` stays green under it (exit 0, 9347 passed). The first review should have found this with R1.
  - [ ] **R3. The order of the parts is tested one way only.** Mutant `flows.slice(-1).flatMap(…)` survives: `argFirstPart` (below in the first part, own key in the second) goes from `refused` to `extracted`. Mutant `messageOf(flow.below, found.type)` survives too: the message names the wrong part's type.
  - Fix, checked by the reviewer (34 passed on the branch; each of the three mutants fails one test). It is also a patch: `.tmp/r2-tests.patch` in the worktree, `git apply .tmp/r2-tests.patch`.

    ```ts
    // SRC, after argBothParts
    export type BelowOrOwn = { readonly kind: "below"; readonly p: W } | { readonly kind: "own"; readonly p: Pt }
    export function argFirstPart(o: BelowOrOwn): number { return readsOnly(o) }
    export class Kinded {
      readonly kind: "a" | "b"
      readonly p: Pt
      constructor(kind: "a" | "b", p: Pt) { this.kind = kind; this.p = p }
    }
    function readsKinded(o: Kinded): number { return o.p.x }
    export type OwnThenOnlyBelow = { readonly kind: "a"; readonly p: Pt; readonly q: number } | { readonly kind: "b"; readonly p: W }
    export type OnlyBelowThenOwn = { readonly kind: "a"; readonly p: W } | { readonly kind: "b"; readonly p: Pt; readonly q: number }
    export type OwnTwice = { readonly kind: "a"; readonly p: Pt; readonly q: number } | { readonly kind: "b"; readonly p: Pt; readonly q: number }
    export function argOwnThenOnlyBelow(o: OwnThenOnlyBelow): number { return readsKinded(o) }
    export function argOnlyBelowThenOwn(o: OnlyBelowThenOwn): number { return readsKinded(o) }
    export function argOwnTwice(o: OwnTwice): number { return readsKinded(o) }
    // expected: argFirstPart TSL-E214 `z` (at `.p`) into Pt; argOwnThenOnlyBelow TSL-E214 own property `q` into Kinded;
    // argOnlyBelowThenOwn TSL-E214 `z` (at `.p`) into Pt; argOwnTwice extracted;
    // argSecondPart's message contains: a value of type `{ readonly kind: "below"
    ```
- Reviewed at `f54093123` (base `main` `d412bea3a`). `git range-diff` against the first review: the three implementation commits are unchanged; the diff since is the R1 test and the handoff.
- Acceptance and cheap gates, exit 0 each: `npx vitest run packages/front/test/flow-relations-below.test.ts` (33 passed); `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`; `node scripts/tsl-census.mjs --corpus generality --check`; `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-83`; `drt-mutation --check-fresh`. Tracker diff empty.
- Not run, left for the approving review: the unmutated `npx vitest run packages/front`, the check-steps, the train-bounce guards, `pnpm check`.
- Mutations: 22 run, 19 killed, 3 survivors (R2, R3 twice). The full front suite ran under R2's mutant; the two of R3 ran against this file and the `record-class*` tests (the message one also `*exact*` and `*widen*`).
- Deviations: none new claimed, none found.
- Baseline-only: not applicable (no failure); full check not run.

### 2026-12-23T04:18Z · wf133-impl-T-P6-83 · in-progress → review (fix of R2 and R3)
- Did: tests only, in `packages/front/test/flow-relations-below.test.ts`; no source change. Commits: 2fe706885 b8069a110 (on `main` `8de90bad0`; the rebase had no conflict).
  - R2: `argOwnThenOnlyBelow` refused `TSL-E214` (`q` into Kinded), `argOnlyBelowThenOwn` refused `TSL-E214` (`z` at `.p` into Pt), `argOwnTwice` extracted. The reviewer's patch, applied as it was.
  - R3: `argFirstPart` refused `TSL-E214` (`z` at `.p` into Pt), and `argSecondPart`'s message names the type of the part that drops the key. Same patch.
  - Added beyond the patch: `argBelowTwice` (each part drops another key below; the message names the first). It kills a survivor I found in the same expression.
- Red first: with `main`'s `expr.ts` and `exact.ts`, both tests of a union argument fail (exit 1).
- Mutations in `widerRecordClassValue`, each by `npx vitest run packages/front/test/flow-relations-below.test.ts` → exit 1, 1 failed, 33 passed; 6 run, 6 killed on the final tests:
  - R2: `flows.some(…)` for `flows.every(…)` → "an argument with one part that only drops a key below…" (`argOwnThenOnlyBelow`)
  - R3: `flows.slice(-1).flatMap(…)` → "an argument of a union type is judged below in each part…" (`argFirstPart`)
  - R3: `messageOf(flow.below, found.type)` → the same test (`argSecondPart`'s message)
  - R1 again: `flows.slice(0, 1).flatMap(…)` → the same test (`argSecondPart`)
  - new: `.at(-1)` for the `[0]` of the gaps below → the same test (`argBelowTwice`); it survived the reviewer's patch alone. It changes only which gap the message names, not the refusal
  - new: `flows.at(-1)` for `flows[0]` → `argOwnThenOnlyBelow`
- Acceptance, on the rebased tree:
  - `npx vitest run packages/front/test/flow-relations-below.test.ts` → exit 0, 34 passed
  - `npx vitest run packages/front` → exit 0, 199 files, 9348 passed
  - `pnpm check`: deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-83`, `node scripts/drt-mutation.mjs --check-fresh`, `npx vitest run packages/translate/test/convert.test.ts tests/vitest-projects.test.ts` → exit 0 each.
- Generators and check-steps: `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check`, `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 each. Check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 85-extract-callers, 88-census-generality-fresh with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0 each. After `argBelowTwice` was added, this file, the front suite, typecheck, hygiene and step 85 ran again; the rest do not read this test file.
- Hub `packages/front/src/lower/expr.ts`: clean; no other active task holds it.
- Regenerated artifacts: unchanged. Baseline-only: yes for the front suite (no failure); full check not run.
- Flakes: none. Deviations: none. Open: none new.

### 2026-12-23T04:29Z · wf133-rev-T-P6-83 · review → review (third review)
- Verdict: **approved (train)**. R1, R2 and R3 are fixed; no new finding.
- Reviewed at `fb59fb4d2`, already on `main` `8de90bad0` (no rebase needed). Tree: `8d3ced595955e398f16c7f162bc68ea46fa870f5`. `git range-diff` against the second review (`f54093123`): the earlier commits are unchanged; what is new is 26 lines of tests and the handoffs. `packages/*/src` has not changed since the first review, so its 31 throwaway probes stand; they were not repeated.
- Acceptance, exit 0 each:
  - `npx vitest run packages/front/test/flow-relations-below.test.ts` → 34 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `… gen-corpus-lean.mjs --check`, `… gen-loop-examples.mjs --check`, `node scripts/tsl-census.mjs --corpus generality --check`
  - `npx vitest run packages/front` → 199 files, 9348 passed
  - `pnpm check`: not run, left for the train (§9.1)
- Cheap gates, exit 0 each: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-83`, `node scripts/drt-mutation.mjs --check-fresh`. Tracker diff empty.
- Check-steps with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, exit 0 each: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 85-extract-callers, 88-census-generality-fresh.
- Train-bounce guards: the 8 files → exit 0, 312 passed. `npx vitest run packages/tsir packages/translate/test/convert.test.ts` → exit 0, 40 files, 2232 passed.
- Mutations, each by `flow-relations-below.test.ts`: 21 run, 21 killed.
  - `widerRecordClassValue`: `every` → `some`, → `found.path === ""`, → removed; `flows.slice(0, 1)`; `flows.slice(-1)`; `found.type`; `.at(-1)` for the first gap below; `flows.at(-1)` for the first flow; `below` given the flow's own message
  - `widerRecordClassFlows`: only the first part of the value related
  - `widerRecordFlow`: own key returned without `below`; pairs shared with the walk below; class fields not walked
  - `exact.ts`: `below` never judged; judged shallowly; second walk removed; `below` excused by the callee; position lost at a variant
  - tests: the unsafe part of `BelowOrOwn`, `OwnThenOnlyBelow` and `OnlyBelowThenOwn` made safe
- Hub `packages/front/src/lower/expr.ts`: no other active task on `main` lists it.
- R4: the task lists no regenerated artifact; the generators' `--check` pass. Spec: unchanged, no CCR.
- Deviations judged: `argBelowTwice` beyond the reviewer's patch: accepted, it kills a survivor. Those of the first entry stay accepted.
- Baseline-only: yes (no failure at all in the suites run); full check not run. Flakes: none.
- train: ready

### 2026-12-23T05:03Z · wf133-train-1 · review → done
- full gate: train wf133-train-1, `TSL_CHECK_PROFILE=ci pnpm check` exit 0 on the stack top 7cb4a38a4 (T-TRK-50, T-P6-83 on `main` 8de90bad0): "run-check: all steps passed"; Test Files 1 failed | 636 passed, Tests 3 failed | 17814 passed: the 3 failures are the KNOWN-FAILURE baseline `tests/differential/evaluate-decision.differential.test.ts`; baseline-only: yes. 1-minute load 5.52 at start, 5.01 at the end.
- Acceptance: `pnpm check` exits 0 → ticked from that run.
- Rebase: no conflict. R4: no carried task lists a regenerated artifact, so nothing was re-run beyond the gate's own freshness steps.
- `main` moved during the gate to 18478ed95 by one plan commit (the T-P6-89 task file only): after the final rebase the tree outside `.plan` and `.tasks` is identical to the gated one, and `node scripts/check-plan.mjs` → exit 0.
