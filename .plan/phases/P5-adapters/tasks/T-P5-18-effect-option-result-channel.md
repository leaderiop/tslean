---
id: T-P5-18
title: "An Effect Option or Result value on an Effect channel: a faithful Node capture and an oracle wire form"
phase: P5
lane: drt
status: done
owner: wf107-impl-T-P5-18
claimed_at: 2026-12-17T17:26Z
size: M
priority: normal
depends_on: [T-P5-14]
human_gate: null
touches:
  - "packages/drt/src/effect.ts"
  - "packages/drt/test/effect-data*.test.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/effect-data*.test.ts"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Lib/EffectOracle.lean"
  - "packages/translate/test/effect-oracle.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/cli/test/effect-oracle-drt.test.ts"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
ccr: CCR-EL-333
---

# T-P5-18 — An Effect `Option` or `Result` value on an Effect channel: a faithful Node capture and an oracle wire form

> **Status:** `review` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P5-14](T-P5-14-effect-oracle-answer.md)

## Goal

The two corpus Effect computations T-P5-14 still refuses, `v:apps/workflow-effect-rows.ts#optionRow` (`Effect<Option<number>>`) and `#resultRow` (`Effect<Result<number, LookupError>>`), get an oracle answer that Node's `runEffect` can be compared with: one wire form for an Effect `Option` and an Effect `Result`, produced by the Lean oracle from `Option A` / `TsLean.Lib.Effect.Either E A` and by the Node runner from the runtime value.

## Why

T-P5-14 refuses them with `EFFECT_DATA_NO_CODEC`: in effect 4.0.0-rc.117 an `Option`/`Result` instance keeps its `_tag` on the prototype (own keys: `value`, `success`, `failure`), so the worker's structured clone keeps only `{value: 1}` / `{}`, an ambiguous capture (Some(undefined) vs None), and `ValueCodec` reads a `lib` type as raw. Defining a Lean wire form alone would compare against nothing faithful.

## Read first

- `packages/drt/src/effect.ts` (`asRecords`, the worker's capture of tagged data), `packages/translate/src/oracle.ts` (`channelCodec`, `EFFECT_DATA_NO_CODEC`), EL-COMP-009 §7.6, EL-COMP-011 §4 (`Effect.option`, `Effect.result`)

## Deliverables

- the runner reads an Effect `Option`/`Result` inside an Effect outcome as a tagged record (`{_tag: "None"}`, `{_tag: "Some", value}`, `{_tag: "Success", success}`, `{_tag: "Failure", failure}`), as it reads tagged data (EL-COMP-011 §6);
- the oracle encodes `Option A` / `Either E A` on an Effect channel the same way; `EFFECT_DATA_NO_CODEC` retired for the channels;
- EL-COMP-009 §7.6 states the form (CCR); tests in task-prefixed files compare both sides for `optionRow` and `resultRow`.

## Acceptance criteria

- [x] `optionRow` and `resultRow` are answered and agree with Node's `runEffect` on success and failure inputs — `packages/translate/test/effect-data*.test.ts` → exit 0
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0 after regeneration; check-steps 74, 75, 80-lake-oracle pass
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `Option.some(undefined)` and `Option.none()` must not capture alike.

## Out of scope

- Wiring Effect runs into the DRT gate (T-P5-11).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T15:30Z · wf105-impl-T-P5-14 · (new) → todo
- Did: filed from T-P5-14 (PROTOCOL §6 step 5): the two Effect rows whose success channel holds an Effect `Option`/`Result` stay refused there. Added to T-P5-EXIT `depends_on`.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → exit 0
- Deviations: none
- Open: none
- Next: eligible once T-P5-14 is `done`.

### 2026-12-17T19:40Z · wf107-impl-T-P5-18 · todo → claimed → in-progress → review
- Did: claimed (035dce1d9, CCR-EL-333) and amended touches on main (f043c796f: +`lean/TsLean/Lib/EffectOracle.lean`, where T-P5-14 moved the Effect half of the oracle runtime; +`packages/translate/test/effect-oracle.test.ts`, `packages/translate/test/oracle.test.ts`, `packages/cli/test/effect-oracle-drt.test.ts`, which pinned optionRow/resultRow as refused). Wire form: the tagged record, `_tag` first, payload at its own type (`{rec: [["_tag","None"]]}`, `{rec: [["_tag","Some"],["value",v]]}`, `{rec: [["_tag","Success"],["success",v]]}`, `{rec: [["_tag","Failure"],["failure",e]]}`).
  - Node: the worker reads every effect `Option`/`Result` inside an Effect outcome (success, failure, defect value, args after, port-call args, any depth) as that record (`taggedOf` in `asRecords`), and as data in the erased walk (no `instance` fact). `Option.some(undefined)` captures as `{_tag: "Some", value: undefined}`, `Option.none()` as `{_tag: "None"}` (the pitfall). New export `encodeEffectChannel(codec, x, ty)` in `packages/drt/src/effect.ts` encodes a capture at the channel type (through aliases, nested Option/Result), and throws `TslValueError` on any other shape. `EFFECT_OPTION_MODEL` and `EFFECT_RESULT_MODEL` are exported too.
  - Lean: `TsLean.Lib.EffectOracle.encOption` / `encResult`. `oracle.ts` `channelEnc` renders them for an entry's success/failure channel, through aliases and when nested directly in each other. `EFFECT_DATA_NO_CODEC` now covers only what stays refused: an Option/Result inside another value on a channel, or on a port operation's channel (a scripted reply would be a plain record on Node). Its text is reworded.
  - Corpus regenerated: only `lean/TsLeanCorpus/Apps/WorkflowEffectRows/Oracle.lean` changes.
  - Spec: EL-COMP-009 rev 1.22 §7.6 + "Still refused"; spec/README rev 1.334 entry CCR-EL-333.
  - `vitest.config.ts`: SPAWNING_TESTS += `packages/translate/test/effect-data-channel.test.ts`. This is a membership-only change (§8), and the file builds a native Lean oracle.
- Acceptance:
  - `npx vitest run packages/translate/test/effect-data-channel.test.ts` → exit 0, 5 tests. The test builds a native oracle of `apps/workflow-effect-rows.ts` and compares it with `TsRunner.runEffect`. optionRow at 5, 1, 0, -7 gives Some/Some/None/None; resultRow at 5, 0, -2 gives Success/Failure(NotFound)/Failure. Lean and Node agree on every case and match the expected literal. A swapped tag is a disagreement. Generation covers alias, nested, the failure channel, and the refusals in an array, in a failure tuple and on a port channel.
  - `npx vitest run packages/drt/test/effect-data-capture.test.ts` → exit 0, 7 tests (runner capture and `encodeEffectChannel`).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0. Check-steps run one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`: 74-corpus-lean ok, 75-lake-corpus ok, 76-lake-proofs ok, 77-regeneration ok, 80-lake-oracle ok, 80-drt-pr ok. The `.reports/tsl/drt/pr.json` pin is not touched: the two rows move from one notRun reason to `EFFECT_NOT_WIRED`, and no outside count changes.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (324 registered, 324 cited).
  - `pnpm check` exits 0: deferred to §9 step 5 / the merge train.
- Pre-review gate (load 20-37):
  - `npx vitest run packages/drt` → exit 0, 20 files, 444 tests.
  - `npx vitest run packages/translate` → exit 0, 197 files, 3287 tests.
  - `npx vitest run packages/cli` → exit 0, 38 files, 893 tests.
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/effect-data-channel.test.ts` → exit 0.
  - These suite runs predate one assertion added to effect-data-capture (for M15). After it: `npx vitest run packages/translate/test/effect-data-channel.test.ts packages/drt/test/effect-data-capture.test.ts packages/translate/test/effect-oracle.test.ts` → exit 0, 24 tests.
- Cheap gates: `pnpm typecheck:packages` → exit 0. The first gate run hit TS2305 on a `ChildProcessWithoutNullStreams` import in the new test; it now uses `OracleChild` like effect-oracle.test.ts. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → exit 0. `node scripts/check-plan.mjs --touches-diff T-P5-18` → exit 0. `node scripts/check-lean-axioms.mjs TsLean` → exit 0.
- Mutations (all killed; 21/21):
  - oracle.ts: Option branch of channelEnc removed (M1) → effect-data-channel "answers optionRow and resultRow"; Result branch removed (M2) → same; encResult payload encoders swapped (M3) → same; failure channel via channelCodec (M4) → "an Option/Result through an alias…"; port-channel `mentionsEffect` refusal removed (M5) → same.
  - EffectOracle.lean: Some tagged None (M6) → "optionRow: Some on a found key…"; Some payload dropped (M7) → same; Failure tagged Success (M8) → "resultRow: Success…".
  - effect.ts runner: taggedOf → null (M9) → "Some, None and Some(undefined)…"; isSome inverted (M10) → same; Result branch removed (M11) → "Success and Failure are tagged records…"; isData ignores taggedOf (M12) → "Some, None…" (erased instance fact); tagged payload not converted (M13) → "Success and Failure…"; tagged branch in asRecords removed (M14) → "Some, None…".
  - effect.ts encodeEffectChannel: alias not resolved (M15) → "a value that is not the tagged record…". It first SURVIVED: the codec reads a lib type raw, so the valid inputs encoded alike. I added the alias case `{_tag:"Some"}` → TslValueError, and it is now killed. Key-count check removed (M16), key-set check removed (M17), isPlainRecord check removed (M18), Object.hasOwn → `in` (M19), Option branch removed (M21) → same test. Result payload types swapped (M20) → "Option and Result: the tag first…".
- Deviations: touches amended on main (above; adds a second package, cli test only: estimate miss). `lean/TsLean/Oracle.lean` stays listed but is unchanged: the encoders belong to the adapter-side EffectOracle (INV-EL-021).
- Open: none. A port operation's Option/Result channel stays refused; a stub would need to build real instances on Node. The DRT gate wiring is T-P5-11.
- Next: reviewer (§9; train).

### 2026-12-17T20:10Z · wf107-rev-T-P5-18 · review → review (approved (train))
- Review (§9 step 1): diff read against Deliverables, Out of scope, Pitfalls and §7. Tracker diff vs main: empty. Rebased onto main twice (5cb6ddbc3, then 2ac497d72, T-TRK-43: plan files, `scripts/check-plan.mjs` and `tests/check-plan.test.ts` only, no input of this task); `node scripts/check-plan.mjs --touches-diff T-P5-18` → exit 0, 13 paths inside touches on main. No §8.1 hub held. Deviations judged:
  - Touches amendment f043c796f on main is a valid §6.3 amendment, logged as an estimate miss.
  - `lean/TsLean/Oracle.lean` listed but unchanged: correct. The encoders belong in EffectOracle.lean (INV-EL-021).
  - Port-operation channel still refused: consistent with EL-COMP-009 §7.6 "Still refused". A stub reply is a plain record on Node, so answering it would compare unlike things. Accepted.
  - `.reports/tsl/drt/pr.json` untouched: step 80-drt-pr passes on the rebased tree. Accepted.
- Acceptance (re-run on the rebased tree):
  - `npx vitest run packages/translate/test/effect-data-channel.test.ts packages/drt/test/effect-data-capture.test.ts` → exit 0, 12 tests. With effect-oracle.test.ts and oracle.test.ts added after the mutation probes: 4 files, 40 tests.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 157 corpus files byte-identical, run after each rebase (R4: the only listed regenerated artifact is the Lean corpus; no digest listed).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → all passed for 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 80-lake-oracle and 80-drt-pr.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (324 registered, 324 cited).
  - `pnpm check` exits 0: left to the merge train (§9.1).
- Reviewer mutations (independent; 7/7 killed):
  - R1 runner `Result.isSuccess` inverted → effect-data-capture "Success and Failure…", "nested…", "Effect.option and Effect.result…".
  - R2 oracle `channelEnc` without `unaliased` → effect-data-channel "an Option/Result through an alias…".
  - R3 oracle Option payload via `channelCodec` instead of `channelEnc` → same test.
  - R4 EffectOracle.lean `encResult` success key `"success"` → `"value"` → effect-data-channel "resultRow: Success…" (native Lean vs Node).
  - R5 runner Some(undefined) read as None (the pitfall) → effect-data-capture "Some, None and Some(undefined)…".
  - R6 `encodeEffectChannel` Result branch disabled → effect-data-channel "resultRow: Success…" (the Node side of the native comparison).
  - R7 `encodeEffectChannel` recursion path not extended → effect-data-capture "a value that is not the tagged record…".
- Pre-merge gate (rebased tree; load 22-29):
  - `npx vitest run packages/drt` → exit 0, 20 files, 444 tests.
  - `npx vitest run packages/cli` → exit 0, 38 files, 893 tests.
  - `npx vitest run packages/translate` → exit 0, 197 files, 3287 tests.
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/effect-data-channel.test.ts` → exit 0. The SPAWNING_TESTS hunk is membership-only.
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (751 tasks; stale-tracker warning only, by design on a branch); `node scripts/check-lean-axioms.mjs TsLean` → clean.
- Note (non-blocking, not a finding against this diff's answered surface): `asRecords` shares one `seen` set across the outcome, the args and the port-call args. An object reached twice (such as the `Option.none()` singleton, passed as two arguments) is returned raw the second time, so its clone drops the tag. No answered channel can hold two Options: a whole channel nests at most one per level, and anything inside another value stays refused. It matters only if Option arguments are ever compared (T-P5-11/T-P5-19 territory).
- baseline-only: n/a (no full run; train).
- Verdict: approved (train)
train: ready

### 2026-12-17T22:10Z · wf107-impl-T-P5-18 · in-progress → review (train bounce: reboard)
- Finding (merge train wf107-train-1): "reboard: its prefix is green on the targeted 80-drt-pr rerun, but the train's full gate never ran on that prefix alone, so it is not merged." No defect in this diff: no code change. Per §9.1 step 5 the green prefix boards the next train.
- Found while checking: `main` moved (T-P2-158 merged, eda54e1e3) and `git merge-tree --write-tree main 71f06c20f` reported a conflict, in `spec/README.md` (Change History cell, §8 append-only); `vitest.config.ts` (`SPAWNING_TESTS`) auto-merged. Rebased onto main eda54e1e3: kept both Change History entries, T-P2-158's CCR-EL-328 as 1.334 and this task's CCR-EL-333 renumbered to 1.335, Revision bumped to 1.335. New head chain fff946bf1, cefdf5a66, 7796eb135 (same diff as 71f06c20f apart from the renumber).
- R4 on the rebased tree: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 157 corpus files byte-identical (no regeneration needed after T-P2-158's tsir/0.14 corpus).
- Pre-review gate (rebased tree, load 14-41):
  - `npx vitest run packages/drt` → exit 0, 21 files, 450 tests.
  - `npx vitest run packages/cli` → exit 0, 38 files, 893 tests.
  - `npx vitest run packages/translate` → exit 0, 198 files, 3292 tests.
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/effect-data-channel.test.ts` → exit 0, 12 tests (SPAWNING_TESTS hunk membership-only).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one per command → all passed for 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 80-lake-oracle, 80-drt-pr.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (752 tasks; stale-tracker warning only, by design on a branch); `node scripts/check-plan.mjs --touches-diff T-P5-18` → exit 0, 13 paths inside touches on main; `node scripts/check-lean-axioms.mjs TsLean` → clean; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (325 registered, 325 cited). Tracker diff vs main: empty.
- Mutations: none new (no code change); the 21 implementer and 7 reviewer mutations above stand.
- `pnpm check` exits 0: deferred to §9 step 5 / the merge train.
- Open: none. Next: reviewer re-approves the rebased tree (the rebase replaced the `train: ready` head 71f06c20f); then the next train.

### 2026-12-17T21:15Z · wf107-rev-T-P5-18 · review → review (approved (train), re-approval after rebase)
- Review (§9 step 1): head 7f28e4ae8 on main eda54e1e3 (merge-base = main; main unmoved during this review). `git range-diff 71f06c20f~4..71f06c20f eda54e1e3..HEAD` and a diff of the two patch sets (`git diff 2ac497d72 71f06c20f` vs `git diff eda54e1e3 7796eb135`): the only change is the `spec/README.md` Revision 1.334 → 1.335 and this task's Change History entry renumbered to 1.335 above T-P2-158's CCR-EL-328 (1.334), both entries kept (§8 append-only rule), plus the `SPAWNING_TESTS` hunk offset. Code, tests, Lean and corpus patches are identical to the head approved at 20:10Z. Tracker diff vs main: empty. `node scripts/check-plan.mjs --touches-diff T-P5-18` → exit 0, 13 paths inside touches on main. No §8.1 hub held.
- Deviations judged: (1) the implementer's reading that a §9.1 step 5 "reboard" bounce needs no implementer action is correct per the protocol; the prompt/protocol conflict is reported, not a finding. (2) The rebase was warranted (`spec/README.md` Change History conflict with T-P2-158) and its resolution follows §8. Accepted.
- Acceptance (re-run on 7f28e4ae8):
  - `npx vitest run packages/translate/test/effect-data-channel.test.ts packages/drt/test/effect-data-capture.test.ts packages/translate/test/effect-oracle.test.ts packages/translate/test/oracle.test.ts packages/cli/test/effect-oracle-drt.test.ts` → exit 0, 5 files, 41 tests.
  - R4: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 157 corpus files byte-identical (only listed regenerated artifact; no digest listed).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one per command → all passed for 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 80-lake-oracle, 80-drt-pr.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (325 registered, 325 cited).
  - `pnpm check` exits 0: left to the merge train (§9.1).
- Reviewer mutations on the rebased tree (independent, new; 3/3 killed):
  - P1 EffectOracle.lean `encOption` Some fields ordered payload-before-tag → effect-data-channel "optionRow: Some on a found key…" (native Lean vs Node).
  - P2 runner: failure channel not passed through `asRecords` → effect-data-capture "nested in one another, inside an array, on the failure channel and as a defect value".
  - P3 `isPlainRecord` accepts any prototype → effect-data-capture "a value that is not the tagged record…".
- Pre-merge gate (rebased tree; load 10-15):
  - `npx vitest run packages/drt` → exit 0, 21 files, 450 tests.
  - `npx vitest run packages/cli` → exit 0, 38 files, 893 tests.
  - `npx vitest run packages/translate` → exit 0, 198 files, 3292 tests.
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/effect-data-channel.test.ts` → exit 0, 12 tests (SPAWNING_TESTS hunk membership-only).
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (752 tasks; stale-tracker warning only, by design on a branch); `node scripts/check-lean-axioms.mjs TsLean` → clean.
- baseline-only: n/a (no full run; train).
- Verdict: approved (train)
train: ready

### 2026-12-17T21:28Z · wf107-rev-T-P5-18 · review → review (approved (train), re-board after wf107-train-2)
- Train wf107-train-2 (§9.1) recorded on T-P5-11 (843e13ec0): T-P5-18's prefix `main + T-P5-18` passed the bisect files (3 files, 46 tests); the culprit is T-P5-11; T-P5-18 is not merged only because the full gate never ran on its prefix alone. No defect in this diff.
- Deviation judged: the implementer made no change and no handoff entry for this reboard. Correct per §9.1 step 5 (the green prefix boards the next train); the prompt asked for a handoff, the protocol needs none. Accepted; the prompt/protocol conflict is reported to the orchestrator, not a finding.
- Review (§9 step 1): rebased onto `main` 8b9bfb308 (one plan commit, T-P5-11's task file and `.plan/TRACKER.md`; no overlap), clean; patch set unchanged. Tracker diff vs main: empty. `node scripts/check-plan.mjs --touches-diff T-P5-18` → exit 0, 13 paths inside touches on main.
- Acceptance (rebased tree): `npx vitest run` of the 5 acceptance files → exit 0, 41 tests; `gen-corpus-lean --check` (R4, the only listed regenerated artifact) → 157 byte-identical; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → ok for 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 80-lake-oracle, 80-drt-pr; `check-registries && check-links && check-ccr` → exit 0.
- Train-2 bisect files on this tree: `npx vitest run tests/t-p5-08-adapter-boundary.test.ts tests/test-tree-purity.test.ts packages/tsir/test/spread-calls.test.ts tests/vitest-projects.test.ts` → exit 0, 4 files, 53 tests.
- Reviewer mutations (new, independent; 2/2 killed): Q1 `encodeEffectChannel` Result payload always at `t.args[0]` → effect-data-capture "Option and Result: the tag first…"; Q2 `taggedRecord` key-count check removed → effect-data-capture "a value that is not the tagged record…". Earlier 21 implementer, R1-R7 and P1-P3 mutations stand (code unchanged).
- Pre-merge gate (rebased tree; load 5-11): `npx vitest run packages/drt` → 21 files, 450 tests; `packages/cli` → 38 files, 893 tests; `packages/translate` → 198 files, 3292 tests; all exit 0. Cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan.mjs` → 0; `check-lean-axioms TsLean` → 0.
- `pnpm check` exits 0: left to the merge train (§9.1). baseline-only: n/a (no full run; train).
- Note: T-P5-11's branch is stacked on the pre-rebase head b70d0eaf5; the train stacks by rebase, so no action here.
- Verdict: approved (train)
train: ready

### 2026-12-17T22:39Z · wf107-train-3 · review → done (merge train §9.1)
- Train wf107-train-3 carried T-P5-18 alone, stacked by cherry-pick on `main` 819ae4d1d (one plan commit, T-P5-11's task file; no overlap); clean apply; branch rebased to the stack position, tree identical to the gated stack top.
- R4: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 157 corpus files byte-identical (the only listed regenerated artifact; no TSIR goldens or digest listed); no regeneration commit.
- full gate: train wf107-train-3, `pnpm check` exit 0 (run-check: all steps passed; vitest 568 files passed, 17214 tests passed; the only failures are the 3 KNOWN-FAILURE tests/differential/evaluate-decision.differential.test.ts baseline tests: baseline-only; load 9-14)
