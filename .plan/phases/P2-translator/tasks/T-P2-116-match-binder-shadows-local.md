---
id: T-P2-116
title: "Fixed `v` binder in the emitted `match` arms shadows a mutable source local named `v`"
phase: P2
lane: translate
status: done
owner: wf47-impl-T-P2-116
claimed_at: 2026-12-12T01:50:11Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/nullish-binder.test.ts"
  - "packages/translate/test/fixtures/nullish-binder/**"
  - "packages/translate/test/alias-lens.test.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/nullish-non-option-left.test.ts"
  - "packages/translate/test/spread-merge.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "lean/TsLean/Examples/EmittedLoops.lean"
kpis: [TSL-C1]
adrs: []
evidence: []
---

# T-P2-116 — Fresh binders in emitted `match` arms

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Found by:** T-P0-61 (wf39-impl-T-P0-61, 2026-12-03).

## Goal

No emitted `match … with | some v => …` arm can capture or shadow a source local: every such binder is a fresh name from the declaration's name supply (`ctx.names.fresh`), as `nullishOf` already does (`present_<n>`).

## Why

`a ?? b` whose right operand is fallible, over a `let` local named `v`, emits (`packages/translate/src/expr.ts` near line 587):

```lean
let mut v := (if gt_1 then (some x) else none)
let nullish_3 ← match v with
  | some v => pure v
  | none => do …
```

Lean rejects the module: `error: mutable variable `v` cannot be shadowed`. Repro (found by T-P0-61 while adding `??=` rows; the source uses no T-P0-61 form):

```ts
export interface Zero { readonly _tag: "Zero" }
function failNum(): number { throw { _tag: "Zero" } as Zero }
export const plainNullish = (x: number): number => {
  let v: number | undefined = x > 0 ? x : undefined
  const r = v ?? failNum()
  v = 2
  return r + v
}
```

Both declarations extract; the emitted Lean fails to elaborate (`Probe.lean:73:13: error: mutable variable `v` cannot be shadowed`). The same fixed `v` binder appears at `expr.ts` ~1198, ~1442, ~1505–1506 and `convert.ts` ~656; each is either the same loud failure or, where the arm's body mentions a source `v`, a silent capture.

## Read first
- `packages/translate/src/expr.ts` `case "logic"` (the `nullish` arm with fallible `r`), `nullishOf` (already fresh), the `match … | some v` sites listed above
- `packages/translate/src/convert.ts` ~656
- `packages/translate/test/support/lean-probe.ts` (real-Lean `#guard` harness)

## Deliverables
- every fixed `some v` binder in emitted Lean replaced by a fresh name from the declaration's name supply
- `packages/translate/test/nullish-binder.test.ts`: the repro above (and one per other site that a source can reach), compiled by the real Lean with a Node-checked `#guard`

## Instructions
1. Write the failing real-Lean test from the repro first.
2. Replace each fixed binder with `ctx.names.fresh(...)` (or the site's scope equivalent); keep emitted text otherwise byte-identical.
3. Regenerate the Lean corpus and confirm it is unchanged unless a corpus function had a local named `v` reaching one of these sites (justify any change).

## Acceptance criteria
- [x] the repro elaborates and its `#guard` rows agree with a fresh Node run — `npx vitest run packages/translate/test/nullish-binder.test.ts` → exit 0
- [x] `rg -n '\| some v =>' packages/translate/src` prints nothing
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0 (or the corpus change is justified)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1) — train wf47-train-4, exit 0, baseline-only

## Pitfalls
- A binder inside a pure term (`(match t with | some v => … )`) must still be fresh: the arm's body may mention a source `v`.

## Out of scope
- Any other naming change in the emission.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T02:20Z · wf47-impl-T-P2-116 · in-progress → review
- Did: `packages/translate/src/expr.ts` (the `??` arm with a fallible right operand, `truthiness` of an option, `landedTest`'s `inOption`, `stringPart` of an option) and `packages/translate/src/convert.ts` (`spreadReadAt`): each fixed `some v` binder is now `ctx.names.fresh("present")` (`scope.names.fresh` in convert.ts), the base `nullishOf` already uses; the arm text is otherwise unchanged. New `packages/translate/test/nullish-binder.test.ts` + fixture `packages/translate/test/fixtures/nullish-binder/` (the task's repro `plainNullish` plus one probe per other reachable site: `optTruthy`, `optOr`, `optTemplate`, `optSpread`; each keeps a `let mut v`), real Lean, 16 `#guard` rows from a fresh Node run, plus a control guard Lean must reject. Written first and red on the branch base (`Probe.lean:127:13: error: mutable variable `v` cannot be shadowed`, commit 5fd01121), green after 4e2cf5c4. Test classified in `vitest.config.ts` `SPAWNING_TESTS` (membership-only, §8). Nine existing tests pinned the old text and were updated (commit 2c4395ea): exact texts now name `present_<n>` (unit tests with a shared scope normalise its number to `present_N`).
- Acceptance:
  - `npx vitest run packages/translate/test/nullish-binder.test.ts` exit 0, 4/4 passed (real Lean ran; the red run on 5fd01121 failed 2/4 with the shadowing error).
  - `rg -n '\| some v =>' packages/translate/src` prints nothing (exit 1).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0, "142 corpus files byte-identical" (no corpus function reaches these sites: `grep -r "some v =>" lean/TsLeanCorpus` had no `| some v =>` arm before the change).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: no scripts/**, package.json, lockfile, lakefile, toolchain or schema.ts change; the vitest.config.ts hunk is SPAWNING_TESTS membership only).
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` exit 0 (652 tasks valid, 1 warning: stale tracker, by design on a branch); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/nullish-binder.test.ts` exit 0 (11 passed).
  - Pre-review gate: `npx vitest run packages/translate` exit 0, 167 files, 3143 tests passed; check-step `74-corpus-lean` exit 0 (142 byte-identical); check-step `75-lake-corpus` exit 0 (build ok, check-lean-axioms clean). Steps 71-73 and 76 have no input this diff can change (translator emission only; no front-end, TSIR, assumption or Lean-library change).
- Tree: 72a7bc65c1e5398848d7d5d780176ea1c052796b before this handoff commit; base main 82d37814.
- Baseline-only: n/a (no full run by the implementer; §9 step 5 is the reviewer's).
- Probes: implementer mutations, each site reverted to the fixed `"v"` binder alone, all killed: nullish (expr.ts `case "logic"`) → nullish-binder "every probe elaborates…" (real Lean shadowing error) + "no emitted arm binds `some v`…" + mutation-expr-s03 "runs a fallible right operand only in the none arm"; truthiness → nullish-binder "no emitted arm…", mutation-expr-s06 option truthiness (3 tests), mutation-expr-s03 "value operators"; landedTest inOption → mutation-expr-s03 (2) and mutation-expr-s07 (3); stringPart → nullish-binder "no emitted arm…", alias-lens "stringPart: alias of an option", mutation-expr-s07 "an option is its payload's string…"; spreadReadAt → nullish-binder "no emitted arm…", convert.test.ts (3), mutation-expr-s06 spread. Survivors: none.
- Regenerated artifacts: unchanged (Lean corpus byte-identical; TSIR goldens and the digest have no input in this diff).
- Flakes: none (load 1.7-4.9 throughout).
- Evidence: commits 5fd01121 (red test), 4e2cf5c4 (fix), 2c4395ea (pinned tests).
- Deviations:
  1. §6.3 scope amendment: `touches` gains the probe fixture `packages/translate/test/fixtures/nullish-binder/**` (the real-Lean test needs a front-end-extracted source) and nine tests that pinned the old `some v` text or the fresh-name counter after it (`alias-lens`, `convert`, `flow-conversions`, `mutation-expr-s03/s06/s07`, `nullish-non-option-left`, `spread-merge`, `truthiness`). The module's fresh supply is one counter (`LeanNames.moduleFresh`), so a fresh binder also moves the numbers of names handed out after it in the same module (`or_2` → `or_3`, `str_1` → `str_2` in those unit tests); instruction 2's "byte-identical otherwise" holds for the arm text and for every module that reaches none of these sites (the whole Lean corpus). No active task touches any of these paths (checked against claimed/in-progress/review tasks at amendment time: only T-P0-74, disjoint). Keeps the Goal and the decision; for the reviewer.
- Open: finding for the record, no task filed: in the real-Lean probe only the do-level `match` (the `??` site) failed to elaborate; the pure-term `(match … with | some v => …)` sites elaborated with a fixed `v` over a `let mut v`, and their bodies only ever read the binder, so before the fix they were latent rather than loud; they are fresh now per the Goal. The union-arm binders `| .<tag> v =>` (`truthiness` of a union, `landedTest`'s `asHeld`, `typeof-unions.ts`) are not `some v` arms and stay out of scope ("Any other naming change"). T-P2-117 depends on this task (same `truthiness` site).
- Next: reviewer: §9 step 5 full run; the nullish-binder test spawns Lean (spawning project).

### 2026-12-12T03:15Z · wf47-rev-T-P2-116 · review → in-progress (changes requested)
- Reviewed: diff main...5ad8b3ac (base 82d37814). Tracker diff empty. Files inside `touches` (+ SPAWNING_TESTS membership hunk, §8). The five source edits are correct: each fixed `some v` binder is `ctx.names.fresh("present")` / `scope.names.fresh("present")` and its arm body uses the same name; the supply's `reservingFresh` keeps it off source names. Deviation 1 (§6.3 amendment, nine pinned tests, counter shift `or_2` → `or_3`) accepted: the shift is the unavoidable effect of the declaration supply the Goal mandates, and the Lean corpus is byte-identical.
- Acceptance re-run (clean branch, load 1-5):
  - `npx vitest run packages/translate/test/nullish-binder.test.ts` → exit 0, 4/4
  - `rg -n '\| some v =>' packages/translate/src` → no output (exit 1)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 142 byte-identical
  - `pnpm check`: not run (not approving)
- Cheap gates / pre-review gate: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (stale-tracker warning, by design); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/nullish-binder.test.ts` 11 passed; `npx vitest run packages/translate` 167 files, 3143 passed.
- Reviewer mutations (each site: binder fresh, arm BODY built on a fixed `"v"`, i.e. the capture the Pitfall names), against nullish-binder.test.ts alone:
  - truthiness `truthiness("v", …)` → killed (real-Lean guards)
  - stringPart `stringPart("v", …)` → killed (real-Lean guards)
  - nullish site binder `"v"` → killed (2 tests)
  - landedTest inOption `inner("v")` → SURVIVED (killed only by text tests in the whole suite: mutation-expr-s03/s07, 10 failures)
  - spreadReadAt `at("v")` → SURVIVED (killed only by text tests: convert/flow-conversions/…, 20 failures)
- Findings (changes requested):
  - [ ] **The real-Lean probe does not reach `landedTest`'s `inOption`** (Deliverable: "one per other site that a source can reach"). `optOr` (`o || p`, landed at an option) falls back to `truthiness`: the emitted `optOr` body is `(match or_l_1 with | some present_2 => (match present_2 with | TsLean.JsNum.int 0 => false …) …)` and the `inner("v")` mutant leaves it unchanged. The site is source-reachable: `o || n` with `o: number | undefined`, `n: number` landed at `number` (the shape of mutation-expr-s07 "an optional `a` of `a || b` at a non-optional result…"). Add a probe such as `export const optOrNum = (o: number | undefined): number => { let v = 1; const r = o || 5; v = v + 1; return r + v }` with rows for 4, 0, NaN and undefined, and correct the handoff's claim that `optOr` covers `landedTest`. Confirm with the `inner("v")` mutant that the new probe's guards kill it.
  - [ ] **`optSpread`'s guards cannot tell the payload from the source `v`**: after `v = v + 1` the local is 2, and the only present-`o.n` row is `{ n: 2 }`, so the `at("v")` capture mutant computes the same record and survives. Use a present value different from the final `v` (e.g. `{ n: 7, k: 0 }`) and confirm the `at("v")` mutant is killed by nullish-binder.test.ts.
  - [ ] Optional, no action required for approval: `typeofTerm` (expr.ts ~1847) still emits a fixed `| some u =>` in a pure term; its body only reads the binder (`Sum_X.tsTypeof u` or a constant), so it cannot capture and Lean accepts it over a `let mut u`. Outside the Goal's literal `some v`; note it in the handoff, or make it fresh if you consider it the same class.
- Baseline-only: n/a (no full run).
- Next: implementer fixes the two test gaps; re-review repeats §9 steps 1-4 for the new diff plus these mutants.

### 2026-12-12T02:25Z · wf47-impl-T-P2-116 · in-progress → review (changes addressed)
- Did (test-only; no source change since 5ad8b3ac):
  - Finding 1 (landedTest not reached): new probe `optOrNum` in `packages/translate/test/fixtures/nullish-binder/input.ts` (`let v = 1; const r = o || 5; v = v + 1; return r + v`, `o: number | undefined` landed at `number`), with `#guard` rows 4, 0, NaN, undefined in `nullish-binder.test.ts`. Correction of my first handoff: `optOr` (`o || p` landed at an option) does NOT reach `landedTest`'s `inOption`; it tests `o` through `truthiness`. The fixture and test doc comments now say so; `optOrNum` is the `inOption` probe.
  - Finding 2 (optSpread data): the present row is now `{ n: 1, k: 0 }, { n: 7, k: 0 }` (7 ≠ the final source `v`, 2), so a payload read as the local `v` gives a different record.
  - Finding 3 (optional, `typeofTerm`'s fixed `| some u =>`, expr.ts ~1847): left as is, noted here. Its body only reads the binder (`Sum_X.tsTypeof u` or a constant `JsString`), so it cannot capture a source name, and Lean accepts it in a pure term over a `let mut u`; it is not the Goal's `some v`, and making it fresh would move the fresh-name counter pinned by `mutation-expr-s05/s08` and `truthiness` tests outside the task's scope ("Any other naming change"). A follow-up may make it fresh if wanted.
- Mutations (each applied alone, then reverted; run against `npx vitest run packages/translate/test/nullish-binder.test.ts`):
  - expr.ts `landedTest` `inOption`: `inner(payload)` → `inner("v")` → killed: "every probe elaborates and agrees with Node in the real Lean compiler" (failing guards `optOrNum (some (JsNum.int 0))` and `optOrNum (some JsNum.nan)`), 1 failed / 3 passed.
  - convert.ts `spreadReadAt`: `at(payload)` → `at("v")` → killed: same test (failing guard `optSpread … { n := some (JsNum.int 7) }`), 1 failed / 3 passed.
- Acceptance:
  - `npx vitest run packages/translate/test/nullish-binder.test.ts` → exit 0, 4/4 (20 `#guard` rows, real Lean).
  - `rg -n '\| some v =>' packages/translate/src` → no output (unchanged; no source edit).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "142 corpus files byte-identical".
  - `pnpm check` exits 0: deferred to §9 step 5.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0 (652 tasks valid, 1 warning: stale tracker, by design on a branch); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/nullish-binder.test.ts` 11 passed.
- Pre-review gate: `npx vitest run packages/translate` exit 0, 167 files, 3143 tests passed. Check-steps 71-76: no input changed by this round (test fixture and test only; the fixture is not part of the Lean corpus or the TSIR goldens); 74/75 were green on 5ad8b3ac with the same source.
- Tree: 8fa354b6 before this commit; base main 82d37814.
- Baseline-only: n/a (no full run by the implementer).
- Flakes: none (load 1.8-5.4).
- Deviations: none new (files inside `touches`).
- Next: reviewer: re-review the two test changes and the two mutants; §9 step 5 full run.

### 2026-12-12T03:40Z · wf47-rev-T-P2-116 · review → review (approved (train))
- Re-review of 14635782 (round diff 8fa354b6..14635782: test fixture `nullish-binder/input.ts` and `nullish-binder.test.ts` only, plus this file; source identical to 5ad8b3ac, already reviewed). Whole diff main...HEAD: tracker diff empty; every file inside `touches` (+ the `SPAWNING_TESTS` membership hunk, §8). Both required findings addressed; the optional `typeofTerm` `| some u =>` note accepted (body only reads the binder, not the Goal's `some v`, renumbering tests outside touches).
- Rebase: main 82d37814 is HEAD's base (no move), nothing to rebase. R4: the task lists no regenerated artifact; `gen-corpus-lean --check` byte-identical.
- Acceptance re-run (reviewer, clean branch, load 2-5):
  - `npx vitest run packages/translate/test/nullish-binder.test.ts` → exit 0, 4/4 (real Lean)
  - `rg -n '\| some v =>' packages/translate/src` → no output (exit 1)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "142 corpus files byte-identical"
  - `pnpm check` exits 0: left to the merge train (§9.1), not run by the reviewer
- Reviewer mutations (each alone, reverted, against nullish-binder.test.ts):
  - expr.ts `landedTest` `inOption` `inner(payload)` → `inner("v")` → killed: "every probe elaborates and agrees with Node…" (Lean guard failures `optOrNum (some (JsNum.int 0))`, `optOrNum (some JsNum.nan)`), 1 failed / 3 passed
  - convert.ts `spreadReadAt` `at(payload)` → `at("v")` (both arms) → killed: same test (guard failure on `optSpread … n := some (JsNum.int 7)`), 1 failed / 3 passed
  - earlier round (8fa354b6): truthiness, stringPart and the `??` binder mutants killed. Survivors: none.
- Pre-merge gate (= pre-review gate + cheap gates) on 14635782: `npx vitest run packages/translate` exit 0, 167 files, 3143 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` all steps passed; `--step 75-lake-corpus` all steps passed; `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0 (652 tasks valid, stale-tracker warning by design on a branch); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/nullish-binder.test.ts` 11 passed.
- Baseline-only: n/a (no full run; the train runs it).
- Flakes: none.
- Verdict: approved (train)
- train: ready

### 2026-12-12T04:20Z · wf47-train-3 · review → in-progress (changes requested: full gate red)
- Merge train wf47-train-3 (§9.1), stack = main 82d37814 + this branch at 23d3d13e (sole carried task; no rebase needed, R4 n/a: no regenerated artifact listed).
- Full gate: `pnpm check` on the stack top 23d3d13e → exit 1 (load 2.6-4.5). First failure: check-step `53-loop-examples` FAILED (1): "gen-loop-examples: lean/TsLean/Examples/EmittedLoops.lean differs from the emission of packages/translate/test/fixtures/loops/input.ts; run: node --experimental-strip-types scripts/gen-loop-examples.mjs, then re-check the proofs in lean/TsLean/Examples/EmittedLoopProofs.lean". The gate aborted there, so later check-steps were not reached on this tree.
- Bisect (targeted, one module): `node --input-type=module -e '…' ./scripts/check-steps/53-loop-examples.mjs` → exit 1 on 23d3d13e, exit 0 on main 82d37814 alone. Culprit: this task (not a main failure, not a flake).
- Cause: the fresh `present_<n>` binder changes the emission of `nullishAssign` (and renumbers every later fresh name) in `lean/TsLean/Examples/EmittedLoops.lean`: regenerating it gives a 240+/240- diff, e.g. `| some v => pure v` → `| some present_167 => pure present_167`, `gt_167` → `gt_168`. That file is not a §8 regenerated artifact and is outside `touches`.
- Changes requested:
  - [ ] amend `touches` (§6.3) with `lean/TsLean/Examples/EmittedLoops.lean` (and `lean/TsLean/Examples/EmittedLoopProofs.lean` if the proofs need an edit), run `node --experimental-strip-types scripts/gen-loop-examples.mjs`, and re-check the proofs (`52-lake-tslean-examples`, `53-loop-examples`)
  - [ ] search for other checked-in emissions of the translator that pin the old `some v` binder or the fresh-name numbering (grep the check-steps from 49 up for generator `--check` forms) and run each such step individually, since the train's full gate stopped at 53
  - [ ] pre-review gate again, then back to review; the next train re-runs the full gate
- train: not ready

### 2026-12-12T02:45Z · wf47-impl-T-P2-116 · in-progress → review (train bounce addressed)
- Did: regenerated `lean/TsLean/Examples/EmittedLoops.lean` with `node --experimental-strip-types scripts/gen-loop-examples.mjs` (240+/240-: the two `nullishAssign` arms `| some v => pure v` become `| some present_<n> => pure present_<n>` and every later fresh name of the module shifts by one, e.g. `gt_167` → `gt_168`; no other change: every changed line is a fresh-name rename). `lean/TsLean/Examples/EmittedLoopProofs.lean` needed no edit (it names no numbered fresh name; it re-elaborates green against the new text).
- Deviation (§6.3 scope amendment): `touches` gains `lean/TsLean/Examples/EmittedLoops.lean`, a checked-in translator emission pinned by check-step 53 (`gen-loop-examples --check`), which is not a §8 regenerated artifact; its change is the expected effect of the fresh binder the Goal mandates. No claimed/in-progress/review task touches it or `lean/TsLean/Examples/**` (checked on main at amendment time: only T-P0-74 active, disjoint).
- Other pinned emissions (train finding 2): every check-step from 49 up was run individually on the fixed tree (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN-name>`, one command per module, sequential, load 1.3-4.7): 49-lean-grids, 50-lake-tslean, 51-lake-tslean-tests, 52-lake-tslean-examples (rebuilt `TsLean.Examples.EmittedLoops` and `EmittedLoopProofs`), 53-loop-examples, 60-typecheck-packages, 65-mutation (default consistency mode), 66-mutation-attestation, 68-test-time-budget, 70-front-hygiene, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-drt-pr, 80-lake-oracle, 81-lean-scenarios, 82-lean-seam, 83-builtin-ids, 84-translate-imports, 85-extract-callers, 88-census-generality-fresh, 90-report-claims: each exit 0 ("all steps passed"). The generators those steps `--check` are gen-lean-grids, gen-loop-examples, gen-tsir-goldens, gen-corpus-lean; only gen-loop-examples changed output. `grep -rln "some v =>"` over `lean proof fixtures` finds only hand-written library/proof files and `fixtures/golden/*.lean` hand-written goldens that no test or step compares with the translator's output.
- Acceptance (unchanged source since 14635782):
  - `npx vitest run packages/translate/test/nullish-binder.test.ts` → covered by the package run below (exit 0)
  - `rg -n '\| some v =>' packages/translate/src` → no output
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 via check-step 74 (142 byte-identical)
  - `pnpm check` exits 0: deferred to §9 step 5 / the merge train (no §7 exception: no scripts/**, package.json, lockfile, lakefile, toolchain, schema.ts or vitest.config change this round)
- Cheap gates: `pnpm typecheck:packages` exit 0 (check-step 60); `node scripts/check-front-hygiene.mjs` ok (check-step 70); `node scripts/check-plan.mjs` exit 0 (652 tasks valid, 1 warning: stale tracker, by design on a branch); `gen-loop-examples.mjs --check` exit 0 (check-step 53); determinism: a second `gen-loop-examples.mjs` run left the file byte-identical.
- Pre-review gate: `npx vitest run packages/translate` exit 0, 167 files, 3143 tests passed.
- Mutations: none new (no new guard/branch; regenerated emission only). Sanity: on main 82d37814's `EmittedLoops.lean` with this branch's translator, check-step 53 fails (the train's bisect); with the regenerated file it passes.
- Baseline-only: n/a (no full run by the implementer).
- Flakes: none.
- Tree: 46c8cdb1 before this commit; base main 82d37814.
- Next: merge train: full gate (`pnpm check`) on the stack.

### 2026-12-12T03:58Z · wf47-rev-T-P2-116 · review → review (approved (train))
- Re-review of b2a94569 (round diff 46c8cdb1..b2a94569: `lean/TsLean/Examples/EmittedLoops.lean` and this file; translator source and tests identical to 14635782, already reviewed). Whole diff main...HEAD: tracker diff empty; every file inside `touches` (+ the `SPAWNING_TESTS` membership hunk, §8). Deviation (§6.3 amendment adding `EmittedLoops.lean`) accepted: it is a checked-in translator emission pinned by check-step 53, outside the §8 regenerated class, and its change is the direct effect of the fresh binder the Goal mandates; `node scripts/check-plan.mjs` reports no active overlap. `EmittedLoopProofs.lean` unchanged and re-elaborates.
- EmittedLoops.lean diff audit (reviewer script, each `-`/`+` line pair with every `_<digits>` normalised): 240/240 lines, 0 non-rename lines; 7 lines change the binder `some v` → `some present_<n>` (2 `nullishAssign` `??` arms and 5 `truthiness` arms of `or_l_*`; the implementer's handoff names only the two `nullishAssign` arms, a harmless understatement), the rest are fresh-name renumbering.
- Rebase: main 82d37814 is HEAD's base (no move), nothing to rebase. R4: the task lists no §8 regenerated artifact; `gen-corpus-lean --check` byte-identical.
- Acceptance re-run (reviewer, load 2.5-4.4):
  - `npx vitest run packages/translate/test/nullish-binder.test.ts` → exit 0 (in the package run below and with `tests/vitest-projects.test.ts`: 2 files, 11 passed)
  - `rg -n '\| some v =>' packages/translate/src` → no output (exit 1)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "142 corpus files byte-identical"
  - `pnpm check` exits 0: left to the merge train (§9.1), not run by the reviewer
- Generator: `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0; two further regenerations leave the file byte-identical (determinism).
- Reviewer probe: main's `EmittedLoops.lean` restored over this branch's translator → `gen-loop-examples --check` exit 1 (the train's failure reproduces), restored → exit 0. No new guard or branch in this round, so no new mutations; earlier-round mutants (all five sites) killed, survivors none.
- Pre-merge gate on b2a94569: `npx vitest run packages/translate` exit 0, 167 files, 3143 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 52-lake-tslean-examples, 53-loop-examples, 74-corpus-lean, 75-lake-corpus → each "all steps passed"; `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0 (652 tasks valid, stale-tracker warning by design on a branch); `node scripts/check-lean-axioms.mjs TsLean` clean.
- Baseline-only: n/a (no full run; the train runs it).
- Flakes: none.
- Verdict: approved (train)
- train: ready

### 2026-12-12T03:19Z · wf47-train-4 · review → done (merge train)
- Train wf47-train-4 (§9.1), carrying T-P2-116 alone; board written to `.git/tsl-train` under the §5 lock with head 65616efe.
- Stack: detached worktree `../tsl-train-wf47-4` at main 82d37814; the branch is already based on main 82d37814, so the stack top is 65616efe itself (a cherry-pick onto main gave a tree-identical result). R4: the task lists no §8 regenerated artifact; nothing regenerated.
- full gate: train wf47-train-4, `pnpm check` on 65616efe → exit 0, "run-check: all steps passed" (95 steps); vitest 3 failed | 15605 passed (15608), the 3 failures being the KNOWN-FAILURE `evaluate-decision.differential` tests; baseline-only: yes. Load 2.8-4.9 during the run.
- Main did not move during the gate (82d37814 before and after).
- Acceptance: `pnpm check` exits 0 ticked from this run.
- Flakes: none.
- Status: done; merged by the train with `git merge --ff-only` from the primary checkout.
