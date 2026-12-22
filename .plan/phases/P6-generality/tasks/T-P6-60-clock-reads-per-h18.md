---
id: T-P6-60
title: "Clock reads per H-18 (a): each `new Date()` / `Date.now()` is a fresh, unconstrained, TimeClip-valid host read threaded in evaluation order; no shared `now`, no monotonicity; the DRT excludes clock-path inputs (PROVEN-only)"
phase: P6
lane: translate
status: done
owner: wf128-impl-T-P6-60
claimed_at: 2026-12-22T19:38Z
size: M
priority: normal
depends_on: [T-P6-52]
human_gate: null
touches:
  - "packages/tsir/src/clock.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/test/clock-reads.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/clock-reads.test.ts"
  - "packages/front/test/fixtures/clock-reads/**"
  - "packages/front/test/date-intl-model.test.ts"
  - "packages/front/test/fixtures/date-intl-model/input.ts"
  - "packages/front/test/date-objects.test.ts"
  - "packages/front/test/fixtures/date-objects/input.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/clock-reads.test.ts"
  - "packages/translate/test/fixtures/clock-reads/**"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/library-impure/input.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/clock-reads.test.ts"
  - "packages/drt/test/fixtures/clock-reads/**"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "lean/TsLean/Lib/Clock.lean"
  - "lean/TsLean/Lib/Date.lean"
  - "lean/TsLean/Tests/Clock.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests.lean"
  - "fixtures/README.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/drt/src/effect-gate.ts"
  - "packages/front/test/date-string-parse.test.ts"
  - "packages/cli/test/clock-reads.test.ts"
hub_exclusive: []
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-361
---

# T-P6-60 — Clock reads per H-18 (a)

> **Status:** `todo` · **Size:** M · **Lane:** translate (+ front, lean, drt) · **Priority:** normal
> **Depends on:** [T-P6-52](T-P6-52-date-objects-realm-7.md) (`new Date()` yields a `Date` cell)
> **Filed by:** D-17 (H-18 resolved, option (a), owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`new Date()` and `Date.now()` (today `TSL-E214`) are modelled per H-18 option (a): each call is a **fresh, unconstrained, TimeClip-valid host read**, threaded in evaluation order through the translated function (an explicit clock input sequence, one fresh value per call); no single shared `now`, and no monotonicity between reads. Every theorem quantifies over all read sequences. The DRT excludes inputs whose run reaches a clock read and reports those paths as PROVEN-only.

## Why

D-17 / H-18: every tempo core function goes through `date(inputDate)`, which calls `new Date()` on falsy input (`undefined`, `null`, `""`), and extraction is per declaration, so without a clock model no D-13 §6 property extracts. H-17 alone unlocks nothing.

## Read first

- `.plan/DECISIONS-NEEDED.md` H-18 and its resolution row; D-17 (§ H-18)
- ECMA-262 §21.4.2.1 (`new Date()` with no argument), §21.4.3.1 (`Date.now`), §21.4.1.31 (TimeClip)
- `fixtures/generality/tempo@e80e7f2/src/date.ts` (`date`)

## Instructions

1. Model each read as a fresh value drawn in evaluation order: two reads in one call are two independent values (`sameDay(null, null)` is NOT provable as `true`: Node falsifies it at midnight). A design with one shared `now` parameter is the excluded design (H-18) and is rejected at review.
2. The only constraint on a read is TimeClip validity (an integral time value in ±8.64e15); assume nothing else (no monotonicity, no relation to other reads, no relation to the zone).
3. The DRT does not compare runs that reach a clock read: such inputs are excluded and the report states those paths as PROVEN-only (a property may still be PROVEN over all read sequences).
4. Update spec 008 (`TSL-E214` narrowed), spec 016 (coverage), spec 013 (the PROVEN-only clock-path note in reports) and, if the read is described there, spec 007 §10 (no new realm assumption: a clock read is an input, not an assumption). Reserve the CCR at claim.

## Acceptance criteria

- [x] two clock reads in one function are independent in the Lean model: a probe proof that they are equal fails, and the `sameDay(null, null)` shape is not provable as `true` — `packages/translate/test/clock-reads.test.ts`
- [x] every read is TimeClip-valid and no monotonicity lemma exists — `~/.elan/bin/lake build TsLean`, `node scripts/check-lean-axioms.mjs TsLean` → exit 0
- [x] the DRT excludes clock-path inputs and reports them PROVEN-only — `pnpm vitest run packages/drt/test/clock-reads.test.ts` → exit 0
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- T-P6-32's Pitfall "`new Date()` and `Date.now()` read the clock: refuse them, never model them" governed T-P6-32's own scope (option (i)). It is superseded for this task by H-18 (a) (D-17); T-P6-32's task file is not edited.
- No clock model may be added to raise TSL-C3 (D-17, H-15): this task models reads honestly as unconstrained inputs.
- A shared `now`, a monotonic sequence or a read tied to the DRT host's actual clock is unsound.

## Out of scope

- `performance.now()`, timers, `Intl`; string parsing (T-P6-55).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T21:12Z · wf128-impl-T-P6-60 · in-progress → review
- Did:
  - Design: a function whose run can read the clock takes the reads of the run as its first parameter, a `TsLean.JsDate.Clock` (`lean/TsLean/Lib/Clock.lean`): one time value per position. A position is the path of call sites, then the read's own site; sites are numbered in evaluation order and never reused (`Clock.now c n`, `Clock.date c n`, a callee gets `Clock.sub c n`). TimeClip validity is the only constraint. `Clock.realize`: any values a run read, in any order, are given by some clock, so "for every clock" is "for every read sequence". No shared `now`, no order.
  - One place of the program is one position, so a place that can run twice is refused `TSL-E214`: the condition, update or body of a loop, a function value, an Effect computation, a reader used as a function value, a module constant. The rule is one module, `packages/tsir/src/clock.ts`; the front applies it in `effects.ts` / `extract.ts`, the translator again (`TSL-E500`, `TSL-E502`) for a TSIR from elsewhere.
  - TSIR: the call forms `Date.now` and `Date.new:now`; no schema or version change. `new Date` without an argument list (it was `TSL-E241`) is `new Date()`.
  - DRT: the oracle entry says `readsClock` and runs with one fixed clock; the worker's `Date` reports clock reads (`observeClock`); a case that read one is `outside: clock-read`, and a report warning states those paths as PROVEN-only. Only a declaration marked `readsClock` is excused. An Effect function that reads the clock has no oracle.
  - Spec (CCR-EL-361): 006 rev 1.9, 007 rev 1.36 (§10 *Clock reads*: an input, not an assumption; the realm assumptions stay eight), 008 rev 1.98, 009 rev 1.30, 013 rev 1.23, 016 rev 1.24, README rev 1.367.
- Acceptance:
  - `npx vitest run packages/translate/test/clock-reads.test.ts` → exit 0, 6 passed. The emitted `elapsed` (`Date.now() - Date.now()`) is proved NOT always 0 and NOT always ≤ 0, and `sameDay(null, null)` NOT always true (a clock with midnight between the reads); direct proofs of the opposite do not compile. 17 rows run in Node under a scripted clock and in Lean under the clock with the same reads in the same order; a wrong value is caught.
  - `lake build TsLean TsLean.Tests` → exit 0; `node scripts/check-lean-axioms.mjs TsLean` → exit 0, clean. `Tests/Clock.lean` proves that independence and the absence of monotonicity hold; no monotonicity lemma exists.
  - `npx vitest run packages/drt/test/clock-reads.test.ts` → exit 0, 8 passed (a real `tsl-oracle`; a wrong translation on a path without a read still diverges).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration.
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception applies; the `vitest.config.ts` hunk is `SPAWNING_TESTS` only).
- Pre-review gate:
  - `npx vitest run packages/tsir packages/front packages/translate packages/drt packages/cli` → 16073 passed, 3 tests and 1 suite failed: `date-string-parse` (it pins the constructor's form list), `lean-toolchain` (a DRT test imported CLI code; the seam gate), `emission-throw-sweep` (my walk ran before the emitter's own invariant), and `oracle.test.ts` (its `lake build` lost `.olean` files to parallel builds of the same cold workspace). The first three are fixed, touches amended.
  - After the fixes (they touch `translate/src/{funs,program}.ts` and tests only): `packages/translate packages/drt packages/cli` and the corrected files in full → 4879 passed, 2 failed: `vitest-projects` rule (d) (the CLI test classified, green) and `report.test.ts` F6 (30 s timeout; see Flakes). `oracle.test.ts` passed.
  - Check-steps, one module each, all exit 0: 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 80-lake-oracle, 80-drt-pr, 82, 83, 84, 85, 86, 89.
- Cheap gates on the final tree, all exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan --touches-diff T-P6-60` (57 paths), `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `drt-mutation --check-fresh`, `check-registries`, `check-links`, `check-ccr`.
- Tree: 71c4b227298e93685d58b7eef7cf9272f0e4d17c (base 0d2a11119), then this entry.
- Baseline-only: no full check was run; none of the failures above is a baseline one.
- Probes: 54 hand-applied mutants, 54 killed (D8 survived first; the probe test now runs an unmarked function first). No Stryker (D-21).
  - tsir (T1 to T16, killed by `packages/tsir/test/clock-reads.test.ts`): a form dropped, readers not closed, a value not counted, each of for-of body, loop condition, body and update, genBlock and lambda taken as "once", deferred read as loop, each of the three refusals dropped, the receiver and result guards of the forms.
  - front (F1 to F5, `packages/front/test/clock-reads.test.ts`): the missing argument list, constants admitted, misuses admitted, the pass not run, `Date.now(1)` an external.
  - translate (R1 to R8, `packages/translate/test/clock-reads.test.ts`): both guards, one site for all reads, the callee sharing the caller's clock, the call's site before its arguments, `readsClock` dropped, the Effect oracle kept, readers not closed.
  - drt and cli (D1 to D21, `packages/drt/test/clock-reads.test.ts`, D21 `packages/cli/test/clock-reads.test.ts`): an unmarked read excused, no exclusion, the observer chosen by the first function, the warning dropped or at zero, a Lean `fail` first, the probe not observing or sharing a runner, the flag not reset, each trap of the observer, `Date`'s identity, enumerability and subclasses, always on, the fact lost on a throw, a thrown value or a stack overflow, the CLI mapping.
- Regenerated artifacts: TSIR goldens, Lean corpus and digest unchanged; the census below; `mutation-catalogue` golden (two rows and the member order).
- Census: tempo's `fourDigitYear` is extracted (values 47 → 48); TSL-C3 13.52 % → 13.71 %. Both clock refusals are gone.
- Hubs: `front/src/lower/expr.ts`, `translate/src/expr.ts`, `translate/src/facade.ts`, `tsir/src/builtins/forms.ts`: clean, no co-holder. Local edits only, except the removal of the `DATE_HOST_STATICS` refusal this task replaces (the constant is now a set).
- Flakes: `report.test.ts` F6 timed out once in the full run (1-minute load up to 45); alone it passes (25 passed, load 19.7 at the start).
- Evidence: `.reports/tsl/census/generality/`; this branch.
- Deviations:
  1. Claimed fresh: the task was `todo`, no worktree existed and there were no reviewer findings.
  2. "Threaded in evaluation order" is a clock indexed by position, not a state returned by every function: a clock state would have to run through every branch, `try` and lambda of the emission. The two are the same for a statement over all clocks (`Clock.realize`), and the Node rows check the order.
  3. Reads in loops and callbacks are refused, not modelled (above).
  4. Three files were added to the touches after the claim, in two amendments: `effect-gate.ts` (exhaustive switch), `date-string-parse.test.ts`, the CLI test.
  5. Spec 009 and 006 are edited too: they named the refusal and own the `outside` reasons.
- Open: this task does not unblock tempo's core by itself. `date()` is now refused only through `fromISO` (`date.ts:14`, a default in a destructuring declaration, `TSL-E230`) and `iso8601` (`iso8601.ts:16`, `TSL-E246`; its constant `iso8601Match` `TSL-E244`), and `sameDay` and `diffDays` are overloaded (`TSL-E230`). No open task covers these and T-P6-03b does not list one; the orchestrator should file them before T-P6-03b is claimed.
- Next: T-P6-81 depends on this task; it adds the `instanceof Date` statements to spec 007 and 016. The review can board the train (no solo exception).

### 2026-12-22T21:38Z · wf128-rev-T-P6-60 · review → in-progress (changes requested)
- Verdict: changes requested. The model, the implementation, the spec and the deviations are accepted; one rule that soundness rests on has no test. No defect was found in the behaviour of the unmutated code.
- Findings:
  - [ ] **F1 (blocking, §7 implementer mutations).** Nothing tests that EVERY clock use of a function is judged. Two mutants survive, and are not equivalent:
    - `packages/front/src/effects.ts`, `clockRefusals`: `if (problem === null) continue` → `break` (only the first use is judged);
    - `packages/translate/src/funs.ts`, `emitFunction`: `break` after the first iteration of `for (const use of clockUses(…))`.
    With both applied, `npx vitest run packages/front packages/translate` exits 0 (404 files, 12459 passed), and `export function mixed(xs: readonly number[]): number { let s = Date.now(); for (const x of xs) s = s + x + Date.now(); return s }` is emitted with `Clock.now clock 1` in the loop body: one shared value for every iteration, the design H-18 excludes. Every refused fixture has its misuse as its first use.
    Fix: a refused function whose first use is `once` and a later one is not, tested in each layer on its own: `packages/front/test/clock-reads.test.ts` (`TSL-E214` at the line of the second read; a loop and a callback) and the translator's refusal test in `packages/translate/test/clock-reads.test.ts` (`probe([{ k: "expr", expr: read }, loop])` → `TSL-E500`). Record both mutants as killed.
  - [ ] **F2 (minor).** `packages/translate/src/facade.ts`: the two clock rows were inserted between the comment of `Date.new:copy` ("`new Date(d)` of a `Date`: the slot read …") and its row, so that comment now heads `Date.now`. Move the clock rows and their comment above it.
- Acceptance, re-run on 6c59f574a: the five `clock-reads` test files → exit 0, 22 passed; `lake build TsLean TsLean.Tests` → exit 0; `check-lean-axioms TsLean` → exit 0; census generality `--check` → exit 0.
- Cheap gates, all exit 0: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-60` (57 paths), `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `drt-mutation --check-fresh`, `check-registries`, `check-links`, `check-ccr`; `npx vitest run packages/tsir tests/vitest-projects.test.ts` → exit 0. Tracker diff empty.
- Mutations: 17 hand-applied, 15 killed, 2 survivors (F1). Killed: the iterable and the initialiser as loop places, a one-pass closure, value edges dropped, constants judged without the readers, `Clock.sub` and `Clock.now` sharing a position (Lean), sites reused modulo 2, a clock name that is not reserved, the oracle without its clock, the observer counting `new Date(v)`, the observer without the `constructor` identity, the `readsClock` condition dropped, `Date.now(v)` as an external, the two forms exchanged.
- Probes (throwaway, removed):
  - 44 rows over 33 further functions (destructuring, defaults, compound assignment, `switch`, `??`, `&&`/`||`, spread, `try/catch/finally`, mutual recursion, getters, `+new Date()`, setters, a parameter named `clock_0`), Node against the emitted Lean with values given in the lexicographic order of the positions: 41 agree. The other 3 discard a read, which the probe's position discovery cannot see; no difference is attributed to the emission.
  - Other routes to the clock: `globalThis.Date.now()` and `Date.now?.()` are the form; `Date()`, an alias of `Date` or `Date.now`, `.call`, `.apply`, `Reflect.construct`, a subclass, a static field, an object method and a generator are refused; reads through a call in another module have positions of their own.
  - `ts-lean analyze`'s Lean replay takes its functions from the oracle table, so it observes the clock too; the SMT encoder reports the forms unsupported.
- Deviations: 1 to 7 judged acceptable. For 2, `Clock.realize` and the unique sites give the statement of H-18 (a), and the rows above confirm the order.
- Not run: rebase, pre-merge gate and full check (§9 step 5, only on approval). Main has moved (T-TRK-10 and two claims).
- Baseline-only: no full check was run.
- Note, not this task's: `performance.now()` is an opaque external, so `performance.now() - performance.now()` is 0 in the model. It is out of scope here and was so before; it needs a task of its own.
- Next: fix F1 and F2; the next review covers the new diff, re-applies the two mutants, and runs the pre-merge gate.

### 2026-12-22T22:05Z · wf128-impl-T-P6-60 · in-progress → review
- Did: fixed the two findings of the review; the only `src` change is the position of a comment.
  - [x] **F1.** Each layer now has a refused function whose first read is admitted and a later one is not. Front: `onceThenLoop` and `onceThenCallback` in the fixture, `TSL-E214` at the line of the second read (`packages/front/test/clock-reads.test.ts`). Translator: `probe([read, loop])` → `TSL-E500`, "in a loop" (`packages/translate/test/clock-reads.test.ts`).
  - [x] **F2.** The clock rows of `packages/translate/src/facade.ts` and their comment now precede the comment of `Date.new:copy`, which heads its own row again.
- Mutations: 2 hand-applied, each alone, 2 killed (both survived before this change):
  - `packages/front/src/effects.ts`, `clockRefusals`: `if (problem === null) continue` → `break` → `packages/front/test/clock-reads.test.ts`, "a read (or a call of a reader) in a loop, …" (`onceThenLoop` is extracted) and "the readers are the functions that read, …".
  - `packages/translate/src/funs.ts`, `emitFunction`: `break` after the first iteration of `for (const use of clockUses(…))` → `packages/translate/test/clock-reads.test.ts`, "a TSIR that reads the clock in a loop, …" (the probe is emitted).
- Pre-review gate on 7b818a4672862accc0386ed5043d5ce955cc621c:
  - `npx vitest run packages/front packages/translate` → exit 0, 404 files, 12459 passed (the new cases are rows of existing tests, so the count is unchanged).
  - `npx vitest run packages/{drt,cli,tsir}/test/clock-reads.test.ts` → exit 0. The whole tsir, drt and cli suites were not re-run: this change edits no file of theirs, and in `packages/translate/src` it moves one comment.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, one module each: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean → all exit 0. The Lean and DRT steps (75, 76, 80 to 89) were not re-run: the emitted corpus is unchanged (74) and no Lean file changed.
- Cheap gates, all exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-60`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `drt-mutation --check-fresh`, `tsl-census --corpus generality --check`, `check-registries`, `check-links`, `check-ccr`.
- `pnpm check` exits 0: deferred to §9 step 5. Baseline-only: no full check was run.
- Not rebased onto `main` (§9 step 5).
- Next: review of this diff. The open points of the first handoff (tempo's `date()` chain, no task yet) stand.

### 2026-12-22T22:37Z · wf128-rev-T-P6-60 · review (approved, train)
- Verdict: approved (train). F1 and F2 of the previous review are fixed; the only `src` change since is the position of one comment in `facade.ts`.
  - [x] **F1**: both mutants, each applied alone, are killed by the `clock-reads` test of their own layer.
  - [x] **F2**: each comment of `facade.ts` heads its own row.
- Tree: 2d807cb92aacd432f263fdd2fc2c35f4ff9d97fb on `main` 3d0b68988, then this entry. The branch was rebased twice, without a conflict: onto c9639a925 (the whole gate below ran there), then onto 3d0b68988 when `main` moved. The new commits touch the plan, PROTOCOL.md and `tests/check-plan.test.ts` only, so on the final tree the cheap gates and the tests listed for it were re-run.
- Acceptance:
  - `npx vitest run packages/{tsir,front,translate,drt,cli}/test/clock-reads.test.ts` (with `tests/check-plan.test.ts` and `tests/vitest-projects.test.ts`) → exit 0, 264 passed, on the final tree.
  - `lake build TsLean TsLean.Tests` → exit 0; `node scripts/check-lean-axioms.mjs TsLean` → exit 0.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
  - `pnpm check` exits 0: the merge train's (§9.1), left unticked.
- Pre-merge gate (on c9639a925):
  - `npx vitest run packages/tsir packages/front packages/translate packages/drt packages/cli tests/vitest-projects.test.ts tests/mutation-scope.test.ts tests/t-p5-08-adapter-boundary.test.ts` → exit 0, 522 files, 16095 passed. It holds every train-bounce guard of the wave.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, one module each, all exit 0: 49, 51, 52, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 79, 80-lake-oracle, 80-drt-pr, 81, 82, 83, 84, 85, 86, 87 (on the final tree), 88, 89, 90. This covers the steps the implementer had not re-run (75, 76, 80 to 89).
- Cheap gates (final tree), all exit 0: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-60`, the five `--check` commands of the §7 generator map, `drt-mutation --check-fresh`, `check-registries`, `check-links`, `check-ccr`. Tracker diff empty.
- R4: the TSIR goldens, the Lean corpus and the generality census were regenerated after the first rebase: no change. The corpus digest is unchanged (`packages/cli` green).
- Baseline-only: no full check was run (train); the package run above has no failure at all.
- Probes: 8 hand-applied mutants, 7 killed, 1 survivor.
  - Killed: the two of F1; the translator judging only the last use; the front refusal located at the first use; a lambda, and a `for-of` body, admitted once a read precedes it; the clock passed after the arguments.
  - Survivor, not blocking: `clockRefusals` judging only the LAST use (`clockUses(…).slice(-1)`): no front fixture has a misuse followed by an admitted read. It is not a removed guard but a rewritten iteration, and it cannot make a wrong model: the translator judges every use again (`TSL-E500`), and the same mutant there is killed. A `loopThenOnce` row in the front fixture would close it.
- Hubs: `front/src/lower/expr.ts`, `translate/src/expr.ts`, `translate/src/facade.ts`, `tsir/src/builtins/forms.ts`: clean, no active co-holder (T-TRK-47 and T-TRK-48 are `todo` and wait on this task).
- Flakes: none.
- Deviations: the two of the last handoff are closed by the runs above; the seven earlier ones stand as accepted.
- Open: the refusals left behind tempo's `date()` (`TSL-E230`, `TSL-E246`, `TSL-E244`) still have no task; the orchestrator should file one before T-P6-03b is claimed. `performance.now()` as an opaque external also needs one.
- train: ready

### 2026-12-22T23:21Z · wf128-train-2 · review → done (merge train §9.1)
- full gate: train wf128-train-2, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "run-check: all steps passed", 98 steps; vitest 17543 passed, 3 failed, all three the KNOWN-FAILURE baseline of `evaluate-decision.differential`. The `ci` profile skips step 68 and six Stryker-starting test files (§14, D-21). This ticks "`pnpm check` exits 0".
- Tree of the gate: 5c62365eb on `main` 3d0b68988. T-P6-60 was the only task of the train.
- R4 on the stack top: TSIR goldens, Lean corpus and generality census regenerated, no change; no regeneration commit.
- Main moved during the gate to 8d4b7588a (plan files and trackers only). The branch was rebased without a conflict, and on that tree `pnpm typecheck:packages`, `check-plan`, `check-plan --touches-diff T-P6-60`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `tsl-census --corpus generality --check`, `drt-mutation --check-fresh`, `check-links`, `check-ccr` and `npx vitest run tests/check-plan.test.ts` → all exit 0.
- Flakes: none.
