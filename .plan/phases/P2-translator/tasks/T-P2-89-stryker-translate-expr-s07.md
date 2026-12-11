---
id: T-P2-89
title: "Translate Stryker raise, expr.ts slice s07: `thunkList` … `stringPart` ≥ 80 (strict full-denominator, cold run)"
phase: P2
lane: translate
status: done
owner: wf44-impl-T-P2-89
claimed_at: 2026-12-11T02:56:58Z
size: M
priority: normal
depends_on: [T-P2-72, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-expr-s07*.test.ts"
  - "packages/translate/test/fixtures/mutation-expr-s07*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-89 — expr.ts slice s07 reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> One of ten slices that replace T-P2-72's whole-file goal (re-plan 2026-12-02, orchestrator, owner standing instruction). Read T-P2-72's handoff (measured cost, the model test file `mutation-expr.test.ts`) and T-P2-65's.

## Goal

This slice of `packages/translate/src/expr.ts` reaches a **strict full-denominator** score ≥ 80 over the slice's mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15). This is a work unit: its acceptance is progress evidence, not a claim about the file. The file and package claim comes only from T-P2-69's attestation.

Slice s07: from the doc comment of `export function thunkList` to the line before the doc comment of `function assertNoNestedOption`. At main 29a2620c that is lines **1218-1438**, 365 mutants (Stryker's instrumenter count, static ones included). The anchors are the contract: re-derive the line range from them on your rebased tree, and cite it.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4, so the whole of `expr.ts` (about 3,050 mutants) is 9 to 24 h of wall time, which no single session can run, fix and re-run. A slice of 365 mutants is about 70 to 189 min per run. Re-scoped by the owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15 (`.tasks/decisions/D-15-mutation-ledger.md`): slices stay as work units, but their scores do not add up to the file's. Stryker 10.1.1's `locationIncluded` mutates only nodes lying entirely inside a range, so **cut-spanning mutants belong to no slice**: at least the `emitExprInner` body `BlockStatement` (331-949 at 29a2620c), plus every other node crossing a slice boundary (T-P2-94 lists them). They are covered only by the T-P2-69 attestation. Slices are also scored at different commits while `expr.ts` keeps changing.

## Instructions

1. Re-derive the range from the anchors; run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs` (never with `TSL_STRYKER_INCREMENTAL=1` for the final run) detached (nohup, exit file, wait with repeated foreground `timeout 540` polls) under the §14 load guard. Copy the JSON report to `.tmp/` in the worktree.
2. Kill survivors and no-coverage mutants in new in-process files `packages/translate/test/mutation-expr-s07*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-expr-s07*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them. Check each kill by applying the mutant alone and restoring the source (`git diff --quiet packages/translate/src`).
3. Re-run the narrowed slice once at the end, **cold** (no incremental file, `TSL_STRYKER_INCREMENTAL` unset) at the branch's head commit. Compute the strict full-denominator score with T-P2-95's `fullDenominatorScore`: Survived, NoCoverage, Ignored (static, under the iterate profile), missing, unregistered-equivalent and unconfirmed time-based Timeout mutants count as undetected. If the slice's only-static share makes 80 unreachable under the iterate profile, stop and report (§10): the audit profile (T-P2-100) measures those mutants, and the threshold is never lowered.
4. Timeouts: "Hit limit reached" counts as detected; a time-based Timeout counts as detected only if it times out again when re-run at 1-minute load ≤ 24 with `timeoutFactor` ×2 (record the re-run); otherwise it is undetected. Equivalent mutants count as undetected unless they are entries of the committed register `.plan/mutation-equivalents.json` (T-P2-109) that passed §9 review; a handoff-only equivalent never adjusts the score (above 2 % registered equivalents: stop and report, §10).

## Acceptance criteria

- [x] the final **cold, non-incremental** narrowed run of the slice at the branch's head reaches a strict full-denominator score ≥ 80 over the slice's mutants; cite the head commit, the range, the standard and the strict score, the Killed/Survived/NoCoverage/Ignored/Timeout (Hit-limit vs time-based) counts and the report path
- [x] the reviewer cites the cold run's commit and both scores (re-running it, or confirming its sources equal the head's)
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1) → full gate: train wf44-train-6, exit 0

## Pitfalls

- The reviewer samples mutants of the slice, not of the whole file.
- Cut-spanning mutants (at least the `emitExprInner` body `BlockStatement`, 331-949) are in no slice; do not claim the file's score from the slices. They are covered only by the T-P2-69 attestation.
- An incremental run, or a run at another commit, is not acceptance evidence (D-15).
- Other tasks edit `expr.ts` (T-P0-36, T-FLOW-32, T-P2-80): if a rebase moves the anchors, re-derive the range and re-run once.

## Out of scope

- Other slices; the config (T-P2-70); the file and package claim (T-P2-69's attestation, D-15).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from T-P2-72's blocker (whole-file run 9 to 24 h). Decision (orchestrator recommendation, owner standing instruction "cleanest solution"): split by mutant-balanced slices with exact narrowed runs; no sampling, no smaller test set, no config change.

### 2026-12-02 · orchestrator · re-scoped (agent panel)
- Decision: owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15. Accepted on a COLD non-incremental narrowed run at its own head, strict full-denominator ≥ 80 over the slice's enumerated mutants; the reviewer cites the cold run's commit and both scores.
- Deleted the claim that ten slices at ≥ 80 give the file ≥ 80 exactly: cut-spanning mutants (at least the `emitExprInner` body `BlockStatement`, 331-949) belong to no slice and are covered only by the T-P2-69 attestation.
- depends_on += T-P2-95 (the strict scoring function). Title, Goal, Why, Instructions 1, 3, 4, Acceptance, Pitfalls and Out of scope edited.

### 2026-12-11T04:40Z · wf44-impl-T-P2-89 · in-progress → review
- Did: `packages/translate/test/mutation-expr-s07.test.ts`, 38 in-process tests (`translateOne` on hand-built TSIR, plus the backward-module helpers for a write-back callee; no child processes, so no SPAWNING_TESTS entry). Commits 2a923221, 6636eebb. Rules asserted from the exact Lean: flat chains (T-OUT-23): only nodes of the chain's operator and type join (`c && b8`, `ob || b1`, `n ?? o1`, `undefined ?? o1` and a `??` node at another type stay one operand, the last converted to the chain's type); a pure `??` chain is `List.findSome?`; a fallible operand makes one binding over thunks (`anyM` / `allM` / `findSomeM?`, thunk text of `thunkList`); an operand that writes a local back keeps the nested emission for `||`, `&&` and `??` (`writesLocal`). Value `||` / `&&` (ECMA-262 §13.13, T-FLOW-32): the left value bound once and tested by its own ToBoolean, `b` only on the path that reaches it, an optional `a` unwrapped (`getDM`), a union left tested by its own tag (own type, not the result's member: `s || n` at `"a" | number` tests emptiness), `_` for an arm that does not read its payload; refusals TSL-E500 for no ToBoolean (also inside an option) and for a landing with no test (`||` and `&&`). String parts (ECMA-262 §7.1.17): str, num (bound), bool, literals by value kind, undefined/void/null names, option (own absent value's name, pure and monadic), alias, enum, bigint; refusals for an option of both, an array, a record. Index reads (T-BLT-13/15): array and string reads, a fallible index, an optional-chain receiver (pure and fallible index), the join of `(W | undefined)[]` (through an alias too), refusals of `T | null`, `T | null | undefined` and nested option elements.
- Range: anchors `thunkList`'s doc comment (1311) to the line before `assertNoNestedOption`'s doc comment (1594) → **1311-1593** (unchanged on main 522ce334: main's new commits do not touch `packages/translate/src/expr.ts`). 429 mutants (instrumenter count, 0 only-static; `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:1311-1593 --json` → `.tmp/enum.json`). The title's "… `stringPart`" predates the anchors' move; the anchors are the contract, and the range also holds `emitIndex` and `elementOptionOf`.
- Acceptance:
  - [x] cold, non-incremental narrowed run (`env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1311-1593 npx stryker run stryker.config.mjs`, incremental file and old report deleted first, nohup + exit file) at head **6636eebbfb6827cb3cfcb2759289512103c4cc95** (tree clean; the report's `expr.ts` source byte-equal to head's), start 2026-12-11T04:15:10Z at load 12.71 with 1 other real Stryker run (`pgrep -f '^npm exec stryker run'`; `pgrep -fc 'exec stryker run'` also counts agents' shells), done in 15 min 47 s, exit 0. **standard 97.20, strict full-denominator 97.20** (417/429; `fullDenominatorScore`, stryker.config.gate.mjs, enumeration above; `.plan/mutation-equivalents.json` has no `expr.ts` entry): Killed 416, Survived 12, NoCoverage 0, Ignored 0, Timeout 1 (Hit-limit 1: #351 1514:84 `new Set([])`, "Hit limit reached (2301/2300)"; time-based 0), RuntimeError 0, CompileError 0, missing 0, extra 0. Report `<worktree>/.tmp/cold2.json` (sha256 7c5c3e06…fa65), log `.tmp/cold2.log`, meta `.tmp/cold2.meta`. The task-file commit after it changes no source or test. An earlier cold run at 2a923221 (`.tmp/cold.json`: strict 96.97, 13 survivors) is superseded.
  - [ ] reviewer cites the cold run's commit and both scores → reviewer.
  - [x] `npx vitest run packages/translate` → exit 0, 156 files, 3005 passed (at 6636eebb).
  - [x] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → empty (0 bytes).
  - [ ] `pnpm check` exits 0 → deferred to §9 step 5 / merge train (no §7 exception: the diff is one test file and this task file).
- Cheap gates (at 6636eebb): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, 1 warning: the stale tracker on a branch, by design). No generator output and no check-step input changes (test-only diff). `npx vitest run tests/vitest-projects.test.ts` → 7 passed. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `git diff --stat main...HEAD` → the test file and this task file, both inside `touches`.
- Pre-review gate: translate is the only touched package; its whole suite is green (above).
- Mutation kills: the warm-up run at 82cbd4b5 (`.tmp/r1.json`, non-incremental, start 03:01Z, load 9.91: standard 75.99, 88 survived, 15 no coverage, 1 hit-limit timeout) left 103 undetected. Each was applied alone (the report's replacement written over its location), only `mutation-expr-s07.test.ts` run, the source restored and `git diff --quiet packages/translate/src` checked (`.tmp/kills1.tsv`, `.tmp/kills2.tsv`, `.tmp/kills3.tsv`): 92 failed a test, 91 of them confirmed Killed by the cold run (103 − 91 = the 12 survivors below). By group: `chainOperands` joins (#20, #24, #31, #33, #34, #36, #37, #38, #44, #60) → the "one operand of the chain" cases; `flatChain` write-back fallback and pure/thunk choice (#86-#90, #93) → the `writesLocal` and "fallible operand" cases; `valueLogic` (#156, #161, #162, #165, #167, #168, #175, #190-#192) → the value `||` / `&&` cases and refusals; `landedTest` (#206, #223-#227, #232-#242, #251) → the union, `_`, option and refusal cases; `stringPart` (#271-#316, #332) → the string-part cases; `emitIndex` / `elementOptionOf` (#358-#394, #426, #431, #433) → the index cases. One manual kill was not a Stryker kill: #40 is the AST mutant `(A || B) && C && D` on 1335; the text splice gave `A || B1 || (B2 && C && D)`, a different program, so it is listed below.
- Undetected mutants (12 survived, all counted undetected in the strict score; none registered):
  - Equivalent on every input: #21 1333:9 (`e.k !== "logic"` → false: no other TSIR expression kind has an `op` of `and`/`or`/`nullish`, so `e.op !== expr.op` already returns false for every other node); #142 1394:7 (`expr.op === "and"` → true: differs only for a `||` whose left landed off the result's type, but `logicLeftFlows` is true for every `||`, so `landed` is the result's type); #247 1464:9 (`optionL` implies an option left, line 1390); #322 1504:23 and #325 1504:67 (`present` is read only when `some.monadic` is defined, so its pure alternative is dead); #352 1517:5 (`default: return undefined` emptied: the function returns undefined implicitly).
  - Equivalent on what the TSIR decoder accepts: #229 1456:13 (`truth === undefined` in a union arm: every tagged member has a ToBoolean, as T-P2-88's #254).
  - Unreachable from a well-typed program: #39, #40 1335:12, #42 1335:45, #47 1335:122 (the `??` join clauses: they differ only for a `??` node with an option left whose right is neither an option nor nil while the node is an option, or whose right is an option while the node is not; the checker types `a ?? b` as `NonNullable<A> | B`, and `neverNullish` is false for every option, so a false first clause implies a false third); #130 1390:19 (`expr.op === "or"` → true: differs only for `a && b` with an optional `a` at a non-optional result, but the type of `a && b` keeps `a`'s falsy `undefined`).
- Observation (not filed): `c && f` with `f` of an alias of `boolean` is refused TSL-E500 (the left `Bool` lands at `Alias_Flag`); the test pins today's refusal, which is conservative (never a wrong value). Same for `s || nm` at an alias of `string`.
- Evidence: `.tmp/cold2.json` (acceptance), `.tmp/cold.json` (superseded cold run at 2a923221), `.tmp/r1.json` (warm-up), `.tmp/kills*.tsv` (worktree scratch, gitignored). The mutant-apply script is in the implementer's private scratch dir (not committed).
- Next: reviewer §9 (merge train): re-run or confirm the cold run (the slice sources at the merge head equal 6636eebb's) and cite both scores; sample slice mutants.

### 2026-12-11T04:50Z · wf44-rev-T-P2-89 · review → review (approved (train))
- Verdict: **approved (train)**. Merge train (§9.1) named in this wave; not a solo exception (diff is one test file and this task file: no §7 (a)/(b), not an exit task, priority normal). `pnpm check` left to the train.
- Step 1 (diff): `git diff --stat main...HEAD` → `packages/translate/test/mutation-expr-s07.test.ts` (+428) and this task file, both inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; the test file spawns nothing (no `child_process`/`spawn`/`exec`), so no SPAWNING_TESTS entry. Deviation (range re-derived from the anchors, title stale) accepted: `/** A flat chain's evaluation` is line 1311 and `assertNoNestedOption`'s doc comment starts at 1594, so 1311-1593 is the anchor range; the slice holds `emitIndex` / `elementOptionOf` because the anchors say so. Stryker concurrency deviation (sequential runs, load 9.9-12.7) has no effect on the evidence.
- Step 2 (acceptance, reviewer-run):
  - [x] cold run: reviewer did not re-run Stryker; confirmed instead that the cold run's sources equal the head's: `.tmp/cold2.meta` records head 6636eebb; `git diff --quiet 6636eebb HEAD -- packages/translate/src/expr.ts packages/translate/test/mutation-expr-s07.test.ts` → equal at the rebased head a830910b; `git diff --quiet main HEAD -- packages/translate/src` → equal; the report's embedded `expr.ts` source byte-equals the worktree file; report sha256 `7c5c3e06db061709d75ed91629e567113b7dc81c1d1a87e5889edefa71618f65` (matches the implementer's). Reviewer's own enumeration `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:1311-1593 --json` → exit 0, 429 mutants, 0 only-static, mutant set identical to the implementer's `.tmp/enum.json` (only per-mutant `tests` counts differ, as the new tests now cover them). `fullDenominatorScore(cold2.json, {enumerated, register: .plan/mutation-equivalents.json entries (empty)})` → **standard 97.20, strict 97.20** (417/429): killed 416, survived 12, noCoverage 0, ignored 0, timeout 1 (hitLimit 1 = #351, timeBased 0), runtime/compile error 0, missing 0, extra 0, equivalent 0. ≥ 80: met.
  - [x] `npx vitest run packages/translate` (rebased tree) → exit 0, 157 files, 3055 passed.
  - [x] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src | wc -c` → 0.
  - [ ] `pnpm check` exits 0 → merge train (§9.1).
- Step 3 (independent probes): sample of 12 of the 91 mutants the warm-up run `.tmp/r1.json` left undetected and the cold run reports Killed, chosen by `sha256("T-P2-89" + id)` (reviewer script, not the implementer's list): #364, #162, #297, #239, #165, #380, #378, #44, #225, #431, #175, #286; each applied alone from the report's location/replacement, `npx vitest run packages/translate/test/mutation-expr-s07.test.ts` only, source restored (`git diff --quiet` clean): **12/12 killed by the new file** (1-4 failing tests each). Survivor justifications spot-checked against the source: #247 (1464, `optionL` implies an option left), #322/#325 (`present` read only when `some.monadic` is defined), #352 (default `return undefined` = implicit return), #39 (an option is never `neverNullish`) hold; all 12 survivors count undetected anyway, so no justification moves the score. Test-file mutations: (a) first chain shortened to 7 operands (below FLAT_CHAIN_MIN) → 1 test fails (killed); (b) the own-type arm test skipped + mutant #225 → still 3 tests fail (redundant coverage, fine); (c) `translated` ignoring its `params` argument → 38 passed (survivor: the expressions carry their own types, so the per-test `params` overrides at the `Nums` alias and `void`/`null` cases are inert; harmless, the cases still exercise the alias and nil paths through the `var` nodes' types). Observation on the pinned `c && f` alias-of-boolean refusal: agreed it is conservative (refusal, not a wrong value); not a finding for this test-only task.
- Step 4 (cheap gates, rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, 1 warning: stale tracker on a branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed. No generator output and no check-step input changes (test-only diff), so no check-step module applies.
- Step 5 (pre-merge gate): rebased onto main 522ce334 (clean; head a830910b). R4: the task lists no regenerated artifact, nothing to regenerate. Pre-review gate: translate is the only touched package, whole suite green (above); cheap gates green (above). baseline-only: n/a (no full check run by the reviewer; the train runs it).
- train: ready

### 2026-12-11T05:25Z · wf44-train-6 · review → done
- full gate: train wf44-train-6, `pnpm check` exit 0 ("run-check: all steps passed"; vitest 3 failed | 15212 passed (15215), the 3 failures = the baseline KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` INV-QD-018 tests, baseline-only), on the stack top 7a09fac3 (= this branch's head, main 522ce334 + T-P2-89 only) in detached worktree `../tsl-train-wf44-6`, started 04:51Z at load 21.37, done 05:24Z. Ticks the "`pnpm check` exits 0" acceptance line.
- Stack: T-P2-89 alone, applied cleanly (branch already on main 522ce334). R4: no regenerated artifact listed by the carried task, nothing regenerated. Main did not move during the gate.
- Status: done; merged `--ff-only` from the primary checkout under the §5 lock, trackers regenerated on main.
