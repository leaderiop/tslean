---
id: T-P2-88
title: "Translate Stryker raise, expr.ts slice s06: record and spread helpers (`RecordDecl` … `truthiness`) ≥ 80 (strict full-denominator, cold run)"
phase: P2
lane: translate
status: done
owner: wf40-impl-T-P2-88
claimed_at: 2026-12-03T06:52:06Z
size: M
priority: normal
depends_on: [T-P2-72, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-expr-s06*.test.ts"
  - "packages/translate/test/fixtures/mutation-expr-s06*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-88 — expr.ts slice s06 reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> One of ten slices that replace T-P2-72's whole-file goal (re-plan 2026-12-02, orchestrator, owner standing instruction). Read T-P2-72's handoff (measured cost, the model test file `mutation-expr.test.ts`) and T-P2-65's.

## Goal

This slice of `packages/translate/src/expr.ts` reaches a **strict full-denominator** score ≥ 80 over the slice's mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15). This is a work unit: its acceptance is progress evidence, not a claim about the file. The file and package claim comes only from T-P2-69's attestation.

Slice s06: from `type RecordDecl` to the line before the doc comment of `export function thunkList`. At main 29a2620c that is lines **951-1217**, 369 mutants (Stryker's instrumenter count, static ones included). The anchors are the contract: re-derive the line range from them on your rebased tree, and cite it.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4, so the whole of `expr.ts` (about 3,050 mutants) is 9 to 24 h of wall time, which no single session can run, fix and re-run. A slice of 369 mutants is about 71 to 191 min per run. Re-scoped by the owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15 (`.tasks/decisions/D-15-mutation-ledger.md`): slices stay as work units, but their scores do not add up to the file's. Stryker 10.1.1's `locationIncluded` mutates only nodes lying entirely inside a range, so **cut-spanning mutants belong to no slice**: at least the `emitExprInner` body `BlockStatement` (331-949 at 29a2620c), plus every other node crossing a slice boundary (T-P2-94 lists them). They are covered only by the T-P2-69 attestation. Slices are also scored at different commits while `expr.ts` keeps changing.

## Instructions

1. Re-derive the range from the anchors; run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs` (never with `TSL_STRYKER_INCREMENTAL=1` for the final run) detached (nohup, exit file, wait with repeated foreground `timeout 540` polls) under the §14 load guard. Copy the JSON report to `.tmp/` in the worktree.
2. Kill survivors and no-coverage mutants in new in-process files `packages/translate/test/mutation-expr-s06*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-expr-s06*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them. Check each kill by applying the mutant alone and restoring the source (`git diff --quiet packages/translate/src`).
3. Re-run the narrowed slice once at the end, **cold** (no incremental file, `TSL_STRYKER_INCREMENTAL` unset) at the branch's head commit. Compute the strict full-denominator score with T-P2-95's `fullDenominatorScore`: Survived, NoCoverage, Ignored (static, under the iterate profile), missing, unregistered-equivalent and unconfirmed time-based Timeout mutants count as undetected. If the slice's only-static share makes 80 unreachable under the iterate profile, stop and report (§10): the audit profile (T-P2-100) measures those mutants, and the threshold is never lowered.
4. Timeouts: "Hit limit reached" counts as detected; a time-based Timeout counts as detected only if it times out again when re-run at 1-minute load ≤ 24 with `timeoutFactor` ×2 (record the re-run); otherwise it is undetected. Equivalent mutants count as undetected unless they are entries of the committed register `.plan/mutation-equivalents.json` (T-P2-109) that passed §9 review; a handoff-only equivalent never adjusts the score (above 2 % registered equivalents: stop and report, §10).

## Acceptance criteria

- [x] the final **cold, non-incremental** narrowed run of the slice at the branch's head reaches a strict full-denominator score ≥ 80 over the slice's mutants; cite the head commit, the range, the standard and the strict score, the Killed/Survived/NoCoverage/Ignored/Timeout (Hit-limit vs time-based) counts and the report path
- [x] the reviewer cites the cold run's commit and both scores (re-running it, or confirming its sources equal the head's)
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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

### 2026-12-11T00:25Z · wf40-impl-T-P2-88 (continued by wf44-impl-T-P2-88) · in-progress → review
- Continuation of the wf40 claim (owner and claimed_at kept, no re-claim). Reports from before 2026-12-03 18:40 (`.tmp/r1.json`, 991-1257 at the old base) are reference only. The branch had no implementer handoff entry. Deleted the untracked scratch probe `packages/translate/test/zz-probe.test.ts` (never committed) and the stray `.lake/.lake` copy artefact. Rebased onto main 0f368d9b, then onto 1645d137 (T-P0-61 and T-P2-111 merged meanwhile; neither touches `packages/translate/src` or `stryker.config.*`).
- Did: `packages/translate/test/mutation-expr-s06.test.ts` (in-process `translateOne` on hand-built TSIR; no spawning, so not a SPAWNING_TESTS entry), 56 tests. Commit d1de1506 (wf40, rebased): spreadMerge (later source wins, optional spread keys refine, a fallible conditional-spread branch runs only in its branch), truthiness per type (ECMA-262 §7.1.2), `??` / `&&` / `||` evaluation order, type-predicate filter unwrapping (T-BLT-34), flat chains (T-OUT-23). Commit bcce324d (this session): an option of a boolean literal tests its payload itself; an option with `none: "both"` and a ref to an undeclared type are refused TSL-E500; only a filter is unwrapped (`ys.map(x => x ?? 0)` is not); a filter with a non-array receiver, a non-array result or an optional result is not unwrapped. It also fixes a typecheck error in the wf40 file: `{ k: "unknown" }` is not a `TsirType` kind on the rebased tree, so the "names the tested value's own kind" case now uses `opaque`.
- Range: anchors `type RecordDecl` (1044) to the line before `thunkList`'s doc comment (1311) → **1044-1310** on the rebased tree, 369 mutants (instrumenter count, 2 only-static; `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:1044-1310 --json`).
- Acceptance:
  - [x] cold, non-incremental narrowed run (`env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1044-1310 npx stryker run stryker.config.mjs`, incremental file and old report deleted first, nohup + exit file) at head **bcce324dc41e1b611d4856498ea97859db8eb738** (tree clean, the report's `expr.ts` source byte-equal to head's), start 2026-12-11T00:03:56Z at load 9.42 with 0 other Stryker runs (§14: load ≤ 24, < 3 runs), end 00:19:06Z, exit 0. **standard 96.71, strict full-denominator 95.66** (`fullDenominatorScore`, stryker.config.gate.mjs, enumeration above, register: `.plan/mutation-equivalents.json` has no `expr.ts` entry): Killed 351, Survived 12, NoCoverage 0, Ignored 2 (only-static 1301:27, 1301:38, under the iterate profile), Timeout 2 (Hit-limit 2: #269 1216:11, #270 1217:57; time-based 0), RuntimeError 2, CompileError 0, missing 0, extra 0. Report `<worktree>/.tmp/cold2.json` (sha256 1a0ef9dc…a270), log `.tmp/cold2.log`, meta `.tmp/cold2.meta`. An identical cold run at the pre-rebase head 5ef987a0 (`.tmp/cold.json`, same sources) gave the same counts and scores; it is superseded.
  - [ ] reviewer cites the cold run's commit and both scores → reviewer.
  - [x] `npx vitest run packages/translate` → exit 0, 152 files, 2929 passed (at bcce324d).
  - [x] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → empty (0 bytes).
  - [ ] `pnpm check` exits 0 → deferred to §9 step 5 / merge train (no §7 exception: the diff is a test file and this task file).
- Cheap gates (at bcce324d): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, 1 warning: the stale tracker on a branch, by design). No generator output and no check-step input changes (test-only diff). `npx vitest run tests/vitest-projects.test.ts` → 7 passed. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Pre-review gate: translate is the only touched package; its whole suite is green (above).
- Mutation kills (each mutant applied alone from `.tmp/r2.json`, the warm-up run at 3054d09c, with only `mutation-expr-s06.test.ts` run and the source restored, `git diff --quiet packages/translate/src` checked):
  - #172 1178:14 `typeof type.value === "boolean"` → `false`, and #174 1178:36 `"boolean"` → `""` → killed by "an option of the boolean literal false/true is falsy when absent, else its payload itself" (2 failed).
  - #215 1196:11 `type.none === "both"` → `false`, and #217 1196:25 `"both"` → `""` → killed by "an option whose absent value is both `null` and `undefined` has no ToBoolean" (1 failed).
  - #227 1202:11 `decl === undefined` → `false` → killed by "a reference to a type the program does not declare has no ToBoolean" (1 failed).
  - #282 1236:7 form guard → `false` → killed by "only a filter is unwrapped: `ys.map(x => x ?? 0)` …" (1 failed).
  - #291, #292 (1237:7 whole condition → `false` / `||` → `&&`) → killed by the three "a filter with … is not unwrapped" cases (3 failed); #293, #294, #297 (receiver half) → killed by "… a receiver that is not an array …" (1 failed); #300 1237:62 `resultType.k !== "array"` → `false` → killed by "… a result that is not an array …" and "… an optional result …" (2 failed).
- Undetected mutants (16, all counted undetected in the strict score; none registered):
  - Equivalent on every input: #31 1085:50, #118 1134:27 and #125 1138:27 (the `"spread"` tag → `""`; `Supplier`/`MergeItem` tags are only compared with `"props"`); #56 1102:13 and #58 1102:21 (`if (s.k === "props") continue` → never; every props supplier sets `base`, so none follows it); #99 1129:13 (`decl === undefined` → `true`: a record ref is never a tuple, so `tupleOf` is undefined when `decl` is defined); #160 1162:32 (`type.k === "lit"` → `true`: no other kind has a boolean `value`); #271 1219:5 (`default: return undefined` → empty `default:`, which returns undefined implicitly).
  - Equivalent on what the TSIR decoder accepts: #254 1211:15 (`truth === undefined` in the typeof-union arm: every tagged member, i.e. str/num/bigint/bool/literal/enum or an alias of one, has a ToBoolean; a member without a tag is refused by `memberTags`/the decoder, probed).
  - Unreachable from the front end: #295 1237:7 (`receiverType === null` → `false`): `Array.filter`/`Array.filter:idx` are member forms, always with a receiver.
  - Not killed on purpose: #311 1241:30 and #313 1241:41 (`kept.k === "option"` → `false` / `""`). They differ only for a nested option element `Option (Option W)` filtered to `Option W`, where the mutant unwraps and the source keeps `filterM`'s list. The source's result there is arguably ill-typed, so a killing test would pin it. The front end refuses nesting with different absent kinds (TSL-E123, `front/src/types.ts` mapUnion); same-kind nesting arises only from an instantiated type parameter.
  - RuntimeError (the worker dies): #128 1143:22 (`sources.slice(index + 1)` → `sources`) and #129 1143:36 (`index - 1`). These make `emitFrom` recurse without a bound when a source is a `when`. Running the file under #129 exits 1 ("Worker exited unexpectedly"), so the tests do fail, but Stryker records RuntimeError, which D-15 counts as undetected. Only a source change could make it a kill, and that is out of scope.
- Evidence: `.tmp/cold2.json` (acceptance), `.tmp/cold.json` (pre-rebase cold run), `.tmp/r2.json` (warm-up run at 3054d09c: strict 92.4, 24 survivors), `.tmp/m129.log` (worktree scratch, gitignored).
- Open: (observation for the orchestrator, not filed) `expr.ts` 1241: `predicatePayload` does not unwrap a same-kind nested option element (instantiated generic `T | undefined` with `T = W | undefined`). File a gap only if a front-end path to `filter` over such elements appears.
- Next: reviewer §9 (merge train): re-run or confirm the cold run (the slice sources at the merge head equal bcce324d's) and cite both scores; sample slice mutants.

### 2026-12-11T01:05Z · wf44-rev-T-P2-88 · review → review (approved (train))
- §9 step 1: diff vs main is `packages/translate/test/mutation-expr-s06.test.ts` (new, in-process, no spawning, so no SPAWNING_TESTS entry) and this task file, both inside `touches`. `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → empty. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Range re-derived: `type RecordDecl` at 1044, `thunkList`'s doc comment at 1311 → 1044-1310; `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:1044-1310 --json` → 369 mutants, byte-identical to the implementer's enumeration. Deviations judged: continuation without re-claim (owner and claimed_at kept) is fine; task-file edits on the branch are the protocol's place for them (§11.9); the `pgrep -fc 'exec stryker run'` overcount is real (it also matched agents' bash wrappers and my own pgrep shell: 4 counted, 1 real `npm exec stryker run`, in ../tsl-T-P2-86), so I counted real runs as well; the `unknown` → `opaque` typecheck fix is inside touches. Equivalence and unreachability claims checked against the source: #56/#58 (base is the last props-or-required index, so no props follows it), #99, #160, #271, #31/#118/#125 hold; #254 and #295 are reachable only through TSIR the decoder or form selection refuses. #311/#313 (nested same-kind option filtered to an option) agreed as an observation: the source's output there would fail Lean elaboration (not a silent wrong translation) and TS flattens `W | undefined | undefined`, so no front-end path is known; not filed.
- §9 step 2, reviewer cold run (re-run, not only confirmed): `env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1044-1310 npx stryker run stryker.config.mjs`, incremental and old report deleted first, nohup + exit file, at head **e435b09365a5** (pre-rebase head; its `packages/translate` tree is byte-identical to bcce324d's and to the rebased head's, `git diff e435b093 HEAD -- packages/translate` empty), start 2026-12-11T00:29:52Z at load 15.85 with 1 other real Stryker run, end 00:46:16Z, exit 0. Report `<worktree>/.tmp/rev-cold.json`, its `expr.ts` source equal to the head's. `fullDenominatorScore` (stryker.config.gate.mjs, enumeration above, no `.plan/mutation-equivalents.json` entry for expr.ts): **standard 96.71, strict 95.66** (353/369): Killed 351, Survived 12 (#31, #56, #58, #99, #118, #125, #160, #254, #271, #295, #311, #313), NoCoverage 0, Ignored 2 (#365, #366, only-static 1301), Timeout 2 (hit limit 2: #269, #270; time-based 0), RuntimeError 2 (#128, #129), missing 0, extra 0. Same ids and counts as the implementer's cold run at bcce324d (strict 95.66, standard 96.71), so its citation is confirmed.
- `npx vitest run packages/translate` → exit 0, 152 files, 2929 passed (pre-rebase at e435b093, and again on the rebased tree 1c40812a).
- §9 step 3, independent probes (each applied alone, only `mutation-expr-s06.test.ts` run, `git diff --quiet packages/translate/src` after restore): FLAT_CHAIN_MIN 8 → 9 → killed ("a pure chain of 8 operands …"); bigint truthiness `!= 0` → `== 0` → killed ("… a bigint when 0"); spreadMerge base `!s.source.optional` → `s.source.optional` → killed ("an optional spread key refines …"); spread value always let-bound (`e.doc.k === "ident"` → false) → killed (2 tests); alias-cycle guard returns `"true"` → killed ("a self-referential alias …"); number-literal truthiness inverted → killed ("a literal is decided by its value"); `form !== "Array.filter:idx"` guard dropped → killed ("the index form is unwrapped the same way"). Survivor: dropping `|| isNilType(kept)` at 1241 (not a Stryker mutant of the slice): equivalent on reachable input, since the following `tyOf(elem.some) === tyOf(kept)` test already fails for a nil `kept` unless the element is an option of a nil type, which the front end does not produce. Test-side mutation: `expect(out).not.toContain("getDM")` → `toContain` → 4 failed, so those assertions are reached. The cold run above is a whole-slice re-run, which covers the sampling Pitfall.
- §9 step 4 / step 5 pre-merge gate on the rebased tree (rebased onto main f58ae25c; main's new commits touch cli, spec and plan files only, not translate): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, 1 warning: stale tracker on a branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed; `npx vitest run packages/translate` → 2929 passed. No check-step input changes (test-only diff); no regenerated artifacts listed, so R4 has nothing to regenerate. No §7 exception, not an exit task, priority normal → merge train.
- `pnpm check` exits 0: left to the merge train (§9.1).
- baseline-only: n/a (no full gate run by the reviewer; the train runs it).
- Verdict: approved (train)
train: ready

### 2026-12-11T01:37Z · wf44-train-3 · review → done
- Train wf44-train-3 (PROTOCOL §9.1), carrying T-P2-88 alone. Boarded at branch head e69e9754 on main f58ae25c (`.git/tsl-train`). Stack: detached worktree `../tsl-train-wf44-3`; the branch was already on main f58ae25c, so the stack top is e69e9754 unchanged. R4: no regenerated artifact listed, nothing regenerated.
- full gate: train wf44-train-3, `pnpm check` on e69e9754 → exit 0, "run-check: all steps passed"; vitest 442 files, 15056 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline-only: yes). Start 2026-12-11T01:07:26Z at load 23.90, end 01:35Z. Main did not move during the gate (still f58ae25c).
- Ticked: `pnpm check` exits 0.
