---
id: T-P6-63
title: "The DRT runner looks inside an instance of a class for erased facts (an accessor, symbol keys, a hole, a nested instance), so an instance compared by its record hides none"
phase: P6
lane: drt
status: done
owner: wf95-impl-T-P6-63
claimed_at: 2026-12-16T13:46:15Z
size: S
priority: critical-path
depends_on: [T-P6-49]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/instance-walk*.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-323
---

# T-P6-63 — The DRT runner looks inside an instance of a class for erased facts, so an instance compared by its record hides none

> **Status:** `review` · **Size:** S · **Lane:** drt · **Priority:** critical-path
> **Depends on:** [T-P6-49](T-P6-49-drt-record-class-members.md)
> **Filed by:** T-P6-49 (wf88-impl-T-P6-49). `packages/drt/src/tsrunner.ts` was held by T-P2-143 when T-P6-49 ran, so T-P6-49 could not change it.

## Goal

The runner's erasure walk (`erasedIn`/`visit` in `packages/drt/src/tsrunner.ts`) reports an `instance` fact for a class instance and then descends into its own properties as it does for a plain object, so the facts inside it (an own accessor, symbol keys, an array hole, a nested instance) are reported too.

## Why

Since T-P6-49 an `instance` fact is dropped where the declared type reads the record of the instance's class (an admitted record class, `recordClassPaths` in `packages/drt/src/compare.ts`): the instance is compared by its own data properties. The walk returns at the instance without entering it, so a fact inside it is never reported, and once the instance fact is dropped nothing signals it: the structured clone turns a nested instance into a plain object and drops a hole or an accessor's identity. A record class's fields are typed and built by admitted code, so no corpus program reaches this today; it is a blind spot T-P6-49 states in `BLIND_SPOTS`, which this task removes.

## Read first

- `packages/drt/src/tsrunner.ts` `visit` (the `instance` branch returns early)
- `packages/drt/src/run.ts` `recordClassInstance`, `BLIND_SPOTS` (the T-P6-49 line on instances)
- the T-P6-49 handoff log

## Deliverables

- the walk descends into an instance after reporting it (bounded as today: depth, node budget, `MAX_FACTS`)
- tests: a record-class instance whose field holds a non-record instance, or carries an own accessor or a symbol key, still diverges with that fact
- the T-P6-49 `BLIND_SPOTS` line narrowed (the prototype is still compared by name)

## Acceptance criteria

- [x] a test per nested fact kind (nested instance, accessor, symbol keys, hole) inside an accepted instance → a `shape` violation naming its path
- [x] the existing `instance` facts keep their wording and order where nothing is nested (packages/drt suite green)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): train wf95-train-2 full gate, exit 0

## Pitfalls

- The Effect data-class path (`state.isData`, T-P5-03c) already enters a data instance: keep its behaviour.
- The fact order is pinned by tests (deviation 5b in `packages/drt/test/run.test.ts`).

## Out of scope

- Comparing the prototype by identity instead of by constructor name.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16T14:30Z · wf95-impl-T-P6-63 · claimed → in-progress → review
- Did: claimed on main (0d6e3c480). `packages/drt/src/tsrunner.ts` `visit`: an instance that is not an Effect data instance is reported (`instance`, constructor name) and then entered like a plain object (symbol keys, Map/Set entries, array elements and holes, own keys and accessors), bounded as before by depth 64, `MAX_NODES` and `MAX_FACTS`; a typed array or `DataView` (`ArrayBuffer.isView`, read before user code) is reported but not entered (the clone keeps its elements; avoids a per-index walk). The Effect data-class path (`state.isData`) is unchanged. `packages/drt/src/run.ts` `BLIND_SPOTS`: the T-P6-49 line now ends "the prototype is checked by the class name, not by identity; the facts inside the instance (…) are still reported (T-P6-49, T-P6-63)". New `packages/drt/test/instance-walk.test.ts` (7 tests, real runner in a worker thread, no child process, so no SPAWNING_TESTS entry): end to end runner → `captureNode` → `classify` against a Lean answer equal to the record.
- Scope amendment (§6.3, plan commit 5260fa41c): touches + `spec/components/009-drt-encoding.md`, `spec/behaviors/006-p4-drt.md`, `spec/README.md`, ccr CCR-EL-323. Reason: EL-COMP-009 §8.3/§8.6 and EL-BEH-006 normatively said "the runner does not look inside it for further erased facts", which this task makes false. Spec: EL-COMP-009 1.19 (§8.3 paragraph, §8.6 blind-spot quote), EL-BEH-006 1.3, register 1.325 (CCR-EL-323 entry). `spec/README.md` is also in T-P6-45's touches, but only the append-only Change History cell is edited (§8 exemption).
- Acceptance:
  - per nested fact kind → shape violation naming its path: `npx vitest run packages/drt/test/instance-walk.test.ts` → exit 0, 7 passed (nested instance `$.inner: an instance of Point`, accessor `$.a: an accessor property`, symbol keys `$: symbol-keyed properties`, hole `$.xs[1]: an array hole`, each `{bucket: divergence, kind: shape}`)
  - existing facts keep wording and order where nothing is nested: same file (an admitted instance with a plain field or a dense array: one `instance` fact, verdict agree) and `npx vitest run packages/drt` → exit 0, 18 files, 429 passed (tsrunner.test.ts instance/Date/RegExp/shared-instance rows and run.test.ts deviation 5b unchanged)
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): no scripts/, package.json, lockfile, lakefile, schema.ts or vitest.config change)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` exit 0 (warnings only, pre-existing V11/V9); `node scripts/check-plan.mjs --touches-diff T-P6-63` exit 0 (6 paths, all inside touches on main); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (315 registered, 315 cited).
- Pre-review gate: `npx vitest run packages/drt` exit 0 (429/429); check-step 80-drt-pr run alone (node --input-type=module import of ./scripts/check-steps/80-drt-pr.mjs) exit 0: PASS seed 1592606800, 23204 cases, outside pin 120 held, 0 rises, 0 stale. No TSIR/translator/Lean/refusal input changes, so steps 71–76 are not affected.
- Tree: 8d09fb9e313b6b797ffa75c4bb7b2e9c49403ec7 (before this handoff commit); base 5260fa41c.
- Baseline-only: n/a (no full run by the implementer, §7).
- Probes (implementer mutations): (1) restore the early `return` after the instance fact (no descent) → killed by the 4 nested-fact tests of instance-walk.test.ts; (2) drop the typed-array guard (`false && isView(v)`) → killed by "a typed array and a Date are reported as instances and not entered" (`Bytes extends Uint8Array` with an own `Point` field reports one fact, not two); (3) BLIND_SPOTS line reverted → killed by "the blind spot of T-P6-49 is narrowed". No survivors.
- Regenerated artifacts: none touched. `.reports/tsl/drt/pr.json` does not carry the T-P6-49/T-P6-63 blind-spot lines and step 80 passes against it unchanged.
- Flakes: none. Loads: 27.7 at the drt suite, 22.7 at step 80.
- Evidence: commits 250671846, 250eed5f3, 2dbdcaa09 on tsl/T-P6-63-runner-walks-inside-record-class-instance.
- Deviations: 1. spec amendment + CCR-EL-323 beyond the task's touches (accepted by plan commit 5260fa41c, reason above).
- Open: none.
- Next: reviewer: the prototype is still compared by constructor name (out of scope per the task).

### 2026-12-16T15:20Z · wf95-rev-T-P6-63 · review → approved (train)
- Verdict: approved (train). Merge train named by the wave prompt; no task depends on T-P6-63, no §7 exception (a)/(b), not an exit task, so no solo run: the train's full gate ticks the "`pnpm check` exits 0" line.
- Step 1 (diff): 7 paths (`packages/drt/src/tsrunner.ts`, `packages/drt/src/run.ts`, `packages/drt/test/instance-walk.test.ts`, the three spec docs, this task file), all inside touches on main (`node scripts/check-plan.mjs --touches-diff T-P6-63` exit 0); tracker diff vs main empty. Deliverables met: the walk reports the instance then enters it (bounded by depth 64, `MAX_NODES`, `MAX_FACTS`), the Effect `state.isData` path unchanged, the fact order of the existing rows unchanged (instance fact first, inner facts after). Out of scope respected (prototype still by name). No hub touched. Deviation 1 (spec amendment, CCR-EL-323, plan commit 5260fa41c) accepted: EL-COMP-009 §8.3/§8.6 and EL-BEH-006 normatively stated "no erased-fact walk inside the instance", which the code change makes false; the `spec/README.md` edit is the append-only Change History cell plus its revision. Deviation 2 (fresh claim) matches main's history (0d6e3c480 claim, no earlier review).
- Step 2 (acceptance, re-run): `npx vitest run packages/drt/test/instance-walk.test.ts` exit 0, 7/7 (nested instance `$.inner`, accessor `$.a`, symbol keys `$`, hole `$.xs[1]`, each a `shape` divergence; nothing nested: one `instance` fact, agree); `npx vitest run packages/drt` exit 0, 18 files, 429/429 (on the rebased tree, load 62).
- Step 3 (independent mutations, all killed): M1 instance fact no longer pushed for a non-view instance → 6 tests of instance-walk; M2 symbol-keys skipped on instances (`PLAIN.has(proto) &&`) → "symbol keys on an accepted instance"; M3 own keys of an instance not walked (`if (!PLAIN.has(proto)) return` before the key loop) → nested-instance, accessor and hole tests; M4 view guard disabled (`isView = () => false`) → "a typed array and a Date …"; M5 test fixture `delete xs[1]` removed → hole test fails; M6 test accessor fixture made a data property → accessor test fails; M7 `captureNode` drops every instance fact (`e.what !== "instance"`) → nested-instance test. Survivors: none. Throwaway probes through `openTsRunner` (file deleted): a `DataView` → one fact; a self-cyclic instance → one fact, no hang; a `Map` subclass holding an instance → `$` M + `$<value #0>` P; a returned `Error` with an own instance field → `$` Error + `$.p` P (still a divergence as before, one more fact); an instance holding 200000 objects → one fact, bounded by `MAX_NODES`; a boxed `String` → one fact.
- Step 4 (cheap gates, rebased tree): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (315 registered, 315 cited). No generator output changes (no TSIR/translator/Lean/refusal input).
- Step 5 (pre-merge gate): rebased onto main e4abdca0d (plan-only commit, no conflict); R4: no regenerated artifact listed, nothing to regenerate. `npx vitest run packages/drt` 429/429; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` exit 0 (23204 cases, all steps passed; load 51). Steps 71–76 not affected (no TSIR, translator, Lean or refusal change).
- Full gate: train (§9.1). Baseline-only: n/a until the train's run.
- Flakes: none. Loads: 59.7 at gates, 62.4 at the drt suite, 51.4 after step 80.
- train: ready

### 2026-12-16T16:25Z · wf95-train-1 · review → in-progress (changes requested, train red)
- Train wf95-train-1 (stack on main 37bf095dd: T-P6-63 then T-P6-62, clean cherry-picks, no R4 artifact). Full gate on the stack top 3f4657115: `pnpm check` exit 1, 5 failed / 17011 passed; 3 are the known evaluate-decision.differential baseline, 2 are new.
- Bisect (targeted reruns, `npx vitest run tests/vitest-projects.test.ts packages/tsir/test/spread-calls.test.ts`): main 37bf095dd green (16/16); prefix T-P6-63 (stack e66bd7a99) red.
- Changes requested:
  - [x] `tests/vitest-projects.test.ts` rule (d) fails: "packages/drt/test/instance-walk.test.ts (reaches a child-process API via packages/drt/src/run.ts): add it to SPAWNING_TESTS in vitest.config.ts". Classify the new test as spawning (an `SPAWNING_TESTS`-only change needs no touches amendment, §8), re-run tests/vitest-projects.test.ts and packages/drt, then back to review.
- Load at bisect: 29.38 29.30 32.94. Not a flake: deterministic static classification.
- train: bounced (wf95-train-1)

### 2026-12-16T16:27Z · wf95-impl-T-P6-63 · in-progress → review
- Fix (train finding): `packages/drt/test/instance-walk.test.ts` added to `SPAWNING_TESTS` in `vitest.config.ts` (one line, after `error-throws.test.ts`). A `SPAWNING_TESTS`-only hunk: no touches amendment (§8), counted inside by `--touches-diff`; §7 exception (b) does not apply (membership-only), so the targeted run below replaces the full check.
- Rebased onto main b3ae67868 (two plan-only commits, no conflict).
- `npx vitest run tests/vitest-projects.test.ts packages/drt/test/instance-walk.test.ts` exit 0 (2 files, 14/14). Mutation: the entry removed → rule (d) fails with "packages/drt/test/instance-walk.test.ts (reaches a child-process API via packages/drt/src/run.ts): add it to SPAWNING_TESTS" (1 failed / 6 passed); restored → green.
- `npx vitest run packages/drt` exit 0 (18 files, 429/429). `npx vitest run packages/tsir/test/spread-calls.test.ts` (the train's other new failure, bisected with this prefix) exit 0, 9/9 on this branch.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (warnings only, stale tracker on a branch by design); `node scripts/check-plan.mjs --touches-diff T-P6-63` exit 0 (7 paths, all inside touches on main); spec registries/links/ccr exit 0.
- `pnpm check` exits 0: deferred to §9 step 5 / the merge train. Baseline-only: n/a.
- Flakes: none. Load: 24.03 26.57 31.33.
- Open: none.

### 2026-12-16T17:40Z · wf95-rev-T-P6-63 · review → approved (train)
- Verdict: approved (train), re-review after the wf95-train-1 change request. Not a solo exception: the `vitest.config.ts` hunk only adds one `SPAWNING_TESTS` entry (§7 exception (b) excluded, §8), no `scripts/**`/package/lock/lakefile/schema change, not an exit task.
- Step 1 (diff): new commit 3562e3c35 adds `"packages/drt/test/instance-walk.test.ts"` to `SPAWNING_TESTS` (sorted position after `error-throws.test.ts`) plus this task file; source diff unchanged from the first review (`visit` reports the instance, returns only for `ArrayBuffer.isView`, else enters it). Tracker diff vs main empty. `node scripts/check-plan.mjs --touches-diff T-P6-63` exit 0 (8 paths, all inside touches on main). Train finding checklist item ticked and fixed.
- Step 2 (finding + acceptance, re-run): `npx vitest run tests/vitest-projects.test.ts packages/drt/test/instance-walk.test.ts packages/tsir/test/spread-calls.test.ts` exit 0, 3 files, 23/23 (spread-calls green on this branch alone: the train's second failure is not reproduced here; left to the train's bisect of T-P6-62). `npx vitest run packages/drt` exit 0, 18 files, 429/429.
- Step 3 (mutations): R1 the `SPAWNING_TESTS` entry removed → `tests/vitest-projects.test.ts` rule (d) fails naming instance-walk.test.ts (1 failed / 6 passed), restored; R2 `if (isView(v)) return` replaced by `return` (no descent) → 4 of 7 instance-walk tests fail, restored. Survivors: none.
- Step 4 (cheap gates): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0; spec registries/links/ccr exit 0 (315 registered, 315 cited).
- Step 5 (pre-merge gate): branch already on main b3ae67868 (merge-base = main); R4: no regenerated artifact listed. `npx vitest run packages/drt` 429/429; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` exit 0 ("all steps passed"). Steps 71–76 not affected.
- Full gate: train (§9.1). Baseline-only: n/a until the train's run.
- Flakes: none. Loads: 35.9 at the targeted run, 34.3 at the drt suite, 48.7 at step 80.
- train: ready

### 2026-12-16T20:12Z · wf95-train-2 · review → done
- Train wf95-train-2 (§9.1) carried T-P6-63 then T-P6-62. First full gate on main b3ae67868 (stack 636d7bfaa): red only on a load flake, `packages/drt/test/tsrunner.test.ts` "a nested timer (20 ms then 20 ms) that exits is the same" (`faults()` length 0, load ~40-50 at the time); re-run alone passed 1/1 and the whole file 131/131 (load 24.12 / 27.35, §11 rule 10). Main then moved (T-P6-45 merged, front/src/lower + regenerated goldens): stack rebuilt on main 595853e27 and gated again (§9.1 step 6).
- Train resolved an append-only conflict on rebase: `spec/README.md` Change History (T-P6-45 merged CCR-EL-322 as 1.325 first; this task's CCR-EL-323 entry renumbered 1.326, Revision 1.326; spec registries/links/ccr exit 0, 316 registered/cited). Recorded in commit 83163f139's rebased equivalent as "T-P6-63: train wf95-train-2 resolves append-only conflict (spec/README.md ...)".
- full gate: train wf95-train-2, `pnpm check` exit 0 on stack top a99cb1c78 over main 595853e27 ("run-check: all steps passed"; ratchet 17048 tests, 0 unexpected, 3 known failures still failing = the baseline evaluate-decision.differential KNOWN-FAILUREs; baseline-only). R4: no carried task lists a regenerated artifact; steps 72/74/75/88 green in the gate.
- Status: done.
