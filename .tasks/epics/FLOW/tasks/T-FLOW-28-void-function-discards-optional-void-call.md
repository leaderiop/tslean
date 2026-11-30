---
id: T-FLOW-28
title: "A function declared `void` may discard the value of an optional void call (`(cb?: () => void): void => cb?.()` is refused TSL-E512)"
phase: FLOW
lane: translate
status: done
owner: wf7-impl-T-FLOW-28
claimed_at: "2026-11-30T00:10:11Z"
size: S
priority: normal
depends_on: [T-FLOW-26, T-FLOW-17, T-FLOW-27]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/void-discards-option-void.test.ts"
  - "packages/translate/test/fixtures/void-discards-option-void/**"
  - "vitest.config.ts"          # §6.3 scope amendment: void-discards-option-void.test.ts reaches the Lean toolchain, so it is listed in SPAWNING_TESTS (tests/vitest-projects.test.ts rule (d))
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.22]
fulfils: []
relates: [T-FLOW-17, T-FLOW-05]
---

# T-FLOW-28 — A void function discards `void | undefined`

> **Filed 2026-10-10 under PROTOCOL §6.5** ([claude-filer-flow17-chk35-gaps]) from the T-FLOW-17 reviewer's handoff (gap (b)). Pre-existing on main; sound and loud (a refusal at translate), a completeness gap on the commonest optional call. Order: V8 on `convert.ts` / `convert.test.ts` after T-FLOW-26 (which follows T-FLOW-24).

## Goal
A function whose declared result is `void` and whose body returns the value of an optional void call (`(cb?: () => void): void => cb?.()`, `{ return cb?.() }`) is translated, discarding the value as TypeScript does, and agrees with Node. No refusal for a shape TypeScript accepts and whose value cannot be observed.

## Why
Reproduced 2026-10-10 on main at 54e86f71 (`extractProgram` + `translate`):

```ts
export const f = (cb?: () => void): void => cb?.()
export const g = (cb?: () => void): void => { return cb?.() }
```

The front extracts both; `translate()` refuses both `TSL-E512` "result at body[0].value: void | undefined -> void has no conversion". With an inferred result (`(cb?: () => void) => cb?.()`) the function is emitted with result `Option Unit` and elaborates (T-FLOW-17 review), so only the declared-`void` result is refused. The conversion catalogue (`convert.ts`) has no rule from `void | undefined` to `void`; in a position whose target is `void` the source's value cannot be observed (no caller can read it), so the rule is total and safe: the value is discarded. (The value `cb?.()` carries no information beyond whether `cb` was present, and that is already the effect.)

## Findings addressed
- **C01.22** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-02 Decision 6:** one conversion point; add the rule to the catalogue (`convert.ts`) with its probe, never a special case at the call. The rule applies to a `void` TARGET only (a result, a callback result whose target is `void`); `void | undefined` into `number`, `string`, `Option _` stays refused or unchanged.

## Read first
- `packages/translate/src/convert.ts` (rule list, the `void` rows, `refusal` at about line 338); T-FLOW-05 (the catalogue), T-FLOW-17 handoff (gap (b)).

## Deliverables
- The catalogue rule `void | undefined -> void` (discard) and its row in the rule table test.
- `void-discards-option-void.test.ts` + fixture: both shapes above, a callback whose declared result is `void` returning `cb?.()`, the callee present (it runs, its throw agrees) and absent, a loop and a `try` around it; Node-vs-real-Lean rows and a refusal control for `void | undefined -> number`.

## Instructions
1. Reproduce; red first.
2. Implement; mutation (rule for every target, rule dropped, the callee not run when present, the callee run when absent): each fails a named test.
3. Translate suite, five generators `--check`, census `cmp`.

## Tests replaced (deleted / moved)
- **New at the interface:** `void-discards-option-void.test.ts`, rule rows in `convert.test.ts`.
- **Deleted (waste):** none.
- **Kept unchanged (regression guards):** `callee-option-unwrap.test.ts` (`voidArg`, `voidNone`, `voidKept`), `flow-conversions.test.ts`.

## Acceptance criteria
- [x] Both shapes are emitted, elaborate in real Lean and agree with Node (present and absent); `void | undefined -> number` is still refused.
- [x] Mutations as in step 2 each fail a named test.
- [x] Goldens, corpus and census unchanged or justified; generators `--check` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- A module constant initialised by an optional call (`export const R0 = OPTF?.(4)`, `TSL-E502`): spec 008 specifies that every fallible constant initialiser is refused ("Make it a function"), `dbl(4)` is refused the same way, so this is not a hole of `?.()`; no task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T00:35Z · wf7-impl-T-FLOW-28 · in-progress → review
- Did: `packages/translate/src/convert.ts` `plan()` gains the catalogue rule `void | undefined` → `void` (source `option` with `none: "undef"` and a `void` payload through aliases, target `void`): the term `(_root_.Function.const _ () <v>)`, `absent: []`; the optional call's bindings (the `isNone` test, the callee run in the present arm) stay, only the value is discarded. A `void` target only: `void | undefined` into `num`, `str`, `num | undefined`, `num | undefined` into `void`, `void | null` into `void` stay `TSL-E512`. The callback case (`() => void | undefined` at a `() => void` slot) needs nothing more: `etaFunction` converts the result covariantly by the same rule. The catalogue's doc comment lists the rule. `convert.test.ts`: 2 term rows (the rule, the fn-result case) and 6 refusal rows. New `void-discards-option-void.test.ts` + `fixtures/void-discards-option-void/` (both shapes of the finding, the union spelling, a declared-`void` callback and an inferred one passed to a function that calls it, a loop around the call, the callee present at one iteration only, `return cb?.()` inside a loop and inside `try … finally`, a `try … catch` around the call): 4 tests, 29 Node-vs-real-Lean rows (present returning, present throwing, absent), a wrong-guard control, and the non-`void` refusal control on the same bodies (the extracted TSIR with the declared result replaced by `num`, `num | undefined`, `str`). `vitest.config.ts` lists the new test in SPAWNING_TESTS.
- Acceptance:
  - [x] 1 (both shapes emitted, real Lean, Node present/absent; `void | undefined -> number` refused): `pnpm exec vitest run packages/translate/test/void-discards-option-void.test.ts` → exit 0, 4 passed (`exprBody`, `blockBody`, `unionParam`, `returnInLoop`, `returnInTry` emitted with result `JsResult _ Unit` and the `Function.const _ () cond_N` discard; 29 `#guard` rows elaborate and pass; `exprBody`/`blockBody` at `num`, `num | undefined`, `str` → refused TSL-E512 "result at body[0].value: void | undefined → … has no conversion"). Red first on this branch before the rule: the first test failed `exprBody` refused TSL-E512, as in the finding. `pnpm exec vitest run packages/translate/test/convert.test.ts` → exit 0, 106 passed.
  - [x] 2 (mutations, script `mutate-T-FLOW-28.py` in the implementer's scratchpad, each restores `convert.ts`): M1 rule for every target (`dst.k === "void"` dropped) → killed by 4 `convert.test.ts` refusal rows + "the rule is for a void target only"; M2 rule dropped → killed by the 2 term rows, "every declaration … emitted", the Lean row test, the control test; M3 the callee not run when present (`applyConversion` drops the bindings of the discard) → killed by "every entry point agrees with Node in the real Lean compiler" (the present callee's throw is gone); M4 the callee's absence observed as a run (the discard replaced by the `getDM` unwrap, a model failure on `none`) → killed by the Lean row test (every `…Absent` row), the term row and 2 refusal rows. 4/4 killed, 0 survivors.
  - [x] 3 (generators, census, plan): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 49 goldens byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 132 corpus files byte-identical; `gen-lean-grids.mjs --check`, `gen-lean-tokens.mjs --check`, `gen-loop-examples.mjs --check` → exit 0 each; census `node --experimental-strip-types scripts/tsl-census.mjs` on the branch and on the branch with `main`'s `convert.ts` → both exit 0, `cmp` of the two `qadi.json` identical (the committed file restored with `git checkout -- .reports`); `node scripts/check-plan.mjs` → exit 0, 526 tasks valid (2 warnings: the trackers are stale on a branch by design).
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `pnpm exec vitest run packages/translate` → exit 0, 89 files, 1048 tests; `pnpm exec vitest run tests/vitest-projects.test.ts` → exit 0, 7 passed.
  - Full `pnpm check` (required by §7: the diff touches `vitest.config.ts`), detached in the worktree at HEAD 77863bc2 → exit 0, "run-check: all steps passed"; ratchet `10877 tests, 0 unexpected failure(s), 3 known failure(s)` (the 3 `evaluate-decision.differential` KNOWN-FAILURE lines); vitest 622 s.
  - `git diff --stat main...HEAD` → 7 files, all in touches (task file, convert.ts, convert.test.ts, the new test, the fixture's 2 files, vitest.config.ts); no tracker changed on the branch.
- Tree: b5c9d0572fa07412e83f62988238045699e38edf (before this handoff commit); base 4794cb5f.
- Baseline-only: yes
- Probes: 4 mutations, 4 killed, 0 survivors (above).
- Regenerated artifacts: unchanged (goldens and corpus byte-identical; no digest input changed).
- Flakes: none (loadavg 7.31 10.51 8.98 after the full run).
- Evidence: this entry; commits 657aa429, 77863bc2.
- Deviations:
  1. Scope amendment (§6.3): `vitest.config.ts` (SPAWNING_TESTS: the new test reaches the Lean toolchain, `tests/vitest-projects.test.ts` rule (d)). Open tasks T-TRK-16, T-TRK-29, T-BLT-21 also touch it (V8), so plan commit 4794cb5f on `main` added the path to this task's touches and T-FLOW-28 to their `depends_on` (the T-FLOW-24 precedent, 0c428f34). That made the full check mandatory (§7), run above.
  2. The term is `Function.const _ () v`, not a bare `()`: it keeps the value referenced (no unused-binding warning for the optional call's result) and type-checked. The emitter ascribes the option (`(none : (Option Unit))`), so the `_` is always inferred.
  3. Fixture: the absent callee is passed as `undefined` explicitly; `exprBody()` (an omitted trailing optional argument) is T-FLOW-27's gap (in flight), not this one. A loop counter bumped from the callback was dropped (a closure that writes a captured local is refused at extraction, unrelated); the per-iteration run is observed by `loopAt` (the callee present at iteration 2 only) and `loopThrows` instead.
- Open: none.
- Next: the reviewer re-runs the two vitest files, the 4 mutations (they target the rule block in `plan()`, the `term` case of `applyConversion` and the `planned` line of `conversion()`), the generator `--check`s, the census cmp and the full gate per §9.

### 2026-11-30T02:20Z · wf7-rev-T-FLOW-28 · review → done
- Reviewed (§9, a different agent than wf7-impl-T-FLOW-28): the diff (7 files, all in touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty) against Deliverables, Out of scope, Pitfalls and D-02 Decision 6. The rule is a single catalogue entry in `plan()` guarded on a `void` target, an `undef` option and a `void` payload (through aliases); the optional call's bindings (the `isNone` test, the callee run in the present arm) stay in the emission, as the dumped Lean of `exprBody`, `returnInLoop`, `returnInTry` and `declaredCallback` shows (`return (_root_.Function.const _ () cond_N)` after the guarded call). Deviations judged: (1) `vitest.config.ts` in touches is required by `tests/vitest-projects.test.ts` rule (d) for a Lean-spawning test, the V8 edges were added on main in 4794cb5f, accepted; (2) `Function.const _ () v` keeps the value referenced, accepted; (3) explicit `undefined` for the absent callee (omitted argument is T-FLOW-27's gap), accepted.
- Acceptance re-run (clean checkout of the branch, before and after rebase):
  - `pnpm exec vitest run packages/translate/test/void-discards-option-void.test.ts packages/translate/test/convert.test.ts` → exit 0, 2 files, 110 passed.
  - Red on main: the branch with `main`'s `convert.ts` → the new test file fails 3 of 4 (`exprBody` refused TSL-E512, the Lean rows, the void-target control).
  - Generators `--check` (gen-tsir-goldens, gen-corpus-lean, gen-lean-grids, gen-lean-tokens, gen-loop-examples) → exit 0 each; `node scripts/check-plan.mjs` → exit 0, 526 tasks valid (2 stale-tracker warnings, by design on a branch).
- Mutations (reviewer's own, script `rev-mutate-flow28.py` in the reviewer's scratchpad, each restores the file): R1 `src.none === "undef"` dropped (void | null discarded) → killed (refusal row "void | null into void"); R2 the void-payload test dropped → killed ("number | undefined into void"); R3 the value unreferenced (bare `()`) → killed (2 term rows, the emitted-body test); R6 `dst.k === "void"` dropped → killed (4 refusal rows, the void-target control); R7 a non-empty `absent` → killed (2 term rows); M-skip (the term replaced by the absent `none`) → killed; M-get! (absence observed as a failure) → killed; T1 test-side: the fixture callee never throws → killed (Lean-row test's throw-count floor and the wrong-guard control). 8 run, 0 survivors.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-lean-axioms.mjs TsLeanCorpus` → 0; `pnpm exec vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 90 files, 1055 tests.
- Rebased onto main 6763ae20 (plan-only commits: T-P5-05 touches, CHK depends_on); R4: the task lists no regenerated artifact, generators `--check` byte-identical, no digest input changed.
- Full `pnpm check` once on the rebased tree (HEAD 2283cd9e), detached → exit 0, "run-check: all steps passed"; ratchet `10877 tests, 0 unexpected failure(s), 3 known failure(s)` (the 3 `evaluate-decision.differential` KNOWN-FAILURE lines). loadavg 9.88 11.86 11.43 after the run.
- Baseline-only: yes
- Flakes: none.

### 2026-11-30T02:30Z · wf7-rev-T-FLOW-28 · done → blocked (merge not performed)
- The review above approved the work, but the merge cannot land. While the full check ran, plan commit 3234a6d9 on `main` ([wf7-impl-T-FLOW-27]) added `T-FLOW-27` to this task's `depends_on` (V8: both tasks now touch `vitest.config.ts`). The `--ff-only` merge failed because `main` had moved. After a rebase onto 3234a6d9, `node scripts/check-plan.mjs` exits 1 with: `T-FLOW-28-…md: done task depends on T-FLOW-27 (claimed)`. A merge would leave `main` failing check-step 10, so this reviewer did not merge.
- Blocker: T-FLOW-27, which is `in-progress` on its branch at 135e0c9d after two review rounds (`claimed` on main).
- Unblocking condition: T-FLOW-27 is `done` on `main`. Then: rebase this branch onto `main`. `vitest.config.ts` gets both SPAWNING_TESTS lines, which sit at different sorted positions. Re-run the two test files of this task, `tests/vitest-projects.test.ts`, the translate suite, the generators' `--check`, and `node scripts/check-plan.mjs`. Re-run the full gate, because T-FLOW-27 touches the same package (`packages/translate`, §9), then set `status: done` and merge. No code change is needed. The review findings above (8 mutations, 0 survivors; full check exit 0, baseline-only: yes on 2283cd9e) remain valid for the T-FLOW-28 diff.
- Alternative, a plan decision this reviewer does not take: a plan commit reverses the edge (T-FLOW-27 depends on T-FLOW-28), since T-FLOW-28 had been approved first.

### 2026-11-30T03:05Z · wf7-rev2-T-FLOW-28 · blocked → done
- Unblocked: T-FLOW-27 is `done` on `main` (a3900918). This agent (wf7-rev2-T-FLOW-28) is a different agent from the implementer. It rebased the branch onto `main` a3900918. The rebase was clean: `vitest.config.ts` SPAWNING_TESTS now holds both `packages/translate/test/omitted-optional-argument.test.ts` (T-FLOW-27) and `packages/translate/test/void-discards-option-void.test.ts` (this task). `git diff --stat main...HEAD` → 7 files, all in touches. No tracker changed on the branch.
- Re-verified on the rebased tree (HEAD 4f326506 before this entry):
  - `pnpm typecheck:packages` → 0. `node scripts/check-front-hygiene.mjs` → 0. `node scripts/check-plan.mjs` → 0, 526 tasks valid (2 stale-tracker warnings, expected on a branch). `node scripts/check-lean-axioms.mjs TsLeanCorpus` → 0.
  - Generators `--check` (gen-tsir-goldens, gen-corpus-lean, gen-lean-grids, gen-lean-tokens, gen-loop-examples) → 0 each. R4: the task lists no regenerated artifact.
  - `pnpm exec vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 91 files, 1060 tests (this covers T-FLOW-27's new test beside this task's tests).
  - Mutations (reviewer's own, `convert.ts` restored after each): Q1, the void-payload guard replaced by `true`, was killed by the refusal row "number | undefined into void". Q2, the rule disabled (`false &&`), was killed by 3 `void-discards-option-void.test.ts` tests and the term row "void | undefined into void is discarded". 2 run, 0 survivors.
- Full `pnpm check`, run once on the rebased tree (HEAD 4f326506), detached → exit 1. All steps ran and every step except `vitest` passed. Ratchet: `10882 tests, 1 unexpected failure(s), 3 known failure(s)`. The 3 known failures are the `evaluate-decision.differential` KNOWN-FAILURE lines. The unexpected one is `packages/cli/test/oracle-build.test.ts` › "processProgramOracleAsync (SIGTERM ignored …)": the fake lake's `lake env lean --version` reported `""`. This is the documented fake-lake flake (same symptom in the T-BLT/T-CHK/T-OUT handoffs), in a package this diff does not touch.
  - Re-run of that file alone: the first run failed the same test again (loadavg 4.81 6.77 6.63; the concurrent T-P5-05 agent was active). The next 4 consecutive runs alone → 22/22 passed each (loadavg 2.89 5.83 6.31 to 4.29 5.56 6.17). Explained as the known intermittent fake-lake race, not related to the T-FLOW-28 diff (`packages/translate` only, plus one SPAWNING_TESTS line).
- Baseline-only: no (the 3 known failures plus 1 known fake-lake flake in `oracle-build.test.ts`, which passes alone 4/4).
- The earlier review's findings (8 mutations, 0 survivors) still hold. No code change since that review.
