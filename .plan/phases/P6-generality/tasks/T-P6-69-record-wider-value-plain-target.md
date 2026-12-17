---
id: T-P6-69
title: "A value of a wider record type that flows to an interface or alias record type: decide and close the DRT divergence"
phase: P6
lane: front
status: done
owner: wf101-impl-T-P6-69
claimed_at: 2026-12-17T04:01:46Z
size: M
priority: critical-path
depends_on: [T-P6-67]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/record-wider-value-plain*.test.ts"
  - "packages/cli/test/drt-record-wider-value-plain*.test.ts"
  - "packages/cli/test/fixtures/record-wider-value-plain*/**"
  - "packages/front/test/record-wider-value-plain*.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: CCR-EL-326
---

# T-P6-69 — A value of a wider record type that flows to an interface or alias record type: decide and close the DRT divergence

> **Status:** `review` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P6-67](T-P6-67-record-class-wider-value.md)
> **Filed by:** T-P6-67 (wf98-impl-T-P6-67), from its DRT probe of the task's claim that an interface or alias target is unaffected.

## Goal

A value whose type is a record with keys beyond the fields of an interface or alias record type, flowing to a position of that type (a return, an argument, an annotated binding, a field, an element), either is refused, located, or is shown not to diverge, by one decision written down here with its evidence. Today it is extracted, and the DRT reports a confirmed divergence.

## Why

T-P6-67's task file assumed "an interface or alias record target is unaffected as far as the DRT is concerned (it compares a plain record by its declared fields); confirm that rather than assume it". The DRT probe refutes it. With a temporary fixture (`interface IPt { readonly x: number; readonly y: number }`):

```ts
export function wideIface(n: number): IPt { const o = { x: n, y: 2, z: 3 }; return o }
```

`wideIface` is extracted, and the DRT (profile `test`, seed `0x7e0f0667`, 100 cases) reports 100 divergences of kind `shape`: `$.z: undeclared field on the Node value` (`packages/drt/src/compare.ts` `undeclaredFields`: "the model's records are exact (EL-COMP-015 §4), so a JavaScript object with an extra own property is observably different"). This is the same narrowing T-P6-67 refuses at a record class type, at a plain record type. It is a missed or spurious DRT divergence either way (critical-path): either the translation narrows silently, or the DRT's exact-record rule is too strict at a declared-type boundary.

## Read first

- T-P6-67's handoff log (the DRT before/after evidence) and `packages/front/src/lower/expr.ts` `widerRecordClassValue` / `widerRecordFlow` (T-P6-67), which stop at a record class target
- `packages/drt/src/compare.ts` `undeclaredFields`, `recordParts`; EL-COMP-015 §4; spec 007 §6 (R-Exact, realm assumption 6)
- `packages/front/src/ownership/exact.ts` header (structural typing: "a subtype with extra fields flows into the supertype-typed parameter")

## Deliverables

- the decision (refuse at the flow, as T-P6-67 does for a record class, or a DRT comparison rule for a declared plain record type), with its TSL-C3 cost measured on the generality census (a refusal of every wider flow to an interface may refuse idiomatic code)
- tests in `packages/front/test/record-wider-value-plain*.test.ts` (or the DRT package, by §6.3 amendment), and a DRT row (temporary fixture) with the divergence before and none after

## Acceptance criteria

- [x] `wideIface` and its field, element and argument variants are refused, located, or the DRT reports no divergence on them, by the decision recorded in the handoff
- [x] a value of exactly the interface's record still flows unchanged (front test)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `packages/front/src/lower/expr.ts` is a §8.1 shared hub: local edits only, cap 2. T-P6-67's `widerRecordFlow` is the same function: this task depends on it (§8.1 rule 3).
- A refusal here moves TSL-C3 (H-15 keeps it a hard P6 gate): measure the census before choosing.
- A parameter of an interface type may hold a wider object at run time from any caller; the DRT generates exact inputs, so only values the program itself widens diverge.

## Out of scope

- A record class target (T-P6-67).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T07:40Z · wf101-impl-T-P6-69 · in-progress → review
- Claim: `plan(claim)` 05d637e4f (hub `packages/front/src/lower/expr.ts` shared 2/2 with T-P6-58). Touches amended on main BEFORE the edits, `plan(amend)` 8a7fe5a90: + `packages/drt/src/{run,compare}.ts`, `packages/drt/test/run.test.ts`, `packages/{drt,cli,front}/test/*record-wider-value-plain*.test.ts`, `packages/cli/test/fixtures/record-wider-value-plain*/**`, `spec/components/009-drt-encoding.md`, `spec/behaviors/006-p4-drt.md`, `spec/README.md`; − `packages/front/src/lower/expr.ts` (not edited in the end: the hub slot is released); `ccr: CCR-EL-326`. Estimate miss: a second and third package (drt, cli) and spec.
- **Decision: a DRT comparison rule at a declared plain record type, not a front-end refusal.** In the result and the thrown value, a plain object (no admitted record-class instance at that path) at a declared record type is compared by its declared fields; its extra own keys are no `undeclared field` divergence. An admitted record class's instance (T-P6-49) and an argument after the call stay strict. Spec: EL-COMP-009 1.20 §8.3 (+ §8.6 blind spot), EL-BEH-006 1.4 (BEH-EL-021), README 1.327, CCR-EL-326.
  - Why: (1) the model never claims that key set: R-Exact (EL-COMP-007 §6) says a value that is not a fresh literal is exact only at its own declared type (`const narrow: Point = wide` is its own example) and refuses every reflective read of a value that is not exact, so no verified code reads the dropped keys (pinned in the front test: `Object.keys`, `JSON.stringify`, `Object.hasOwn`, a spread copy reflected on → TSL-E305); (2) D-02 and the FLOW epic convert a narrowed record at every flow site, and the translator's Node-agreement tests (T-FLOW-05/06/16/17/19/20) treat that conversion as agreement: only the DRT's exact-key walk disagreed; (3) the read-only argument `wideReadArgument` (`takeI(o)`) never diverged even before.
  - The front-end refusal was built and measured first (kept out of the branch; the attempt is `.tmp/expr.ts.front-refusal-attempt` in the worktree, not committed): extending T-P6-67's `widerRecordFlow` to interface/alias/object targets (with a union-variant tag and a field-less `object` library-argument exemption) failed 25 front-end tests in 7 files (T-P3-11 narrowing-then-widening E305 probes, T-FLOW-18 `excessField`, T-P6-14 literal-tag unions, T-P6-41 variant-shape-collision, T-CHK-43 `useAu`, T-P6-24/T-BUG-05 reflective reads, lower-panic SWEEP) and 28 translator tests in 7 files (flow-conversions T-FLOW-05/19/20, cast-option-unwrap, callee-option-unwrap, library-callback-flows, gen-type-arguments, literal-tag-unions, predicate-intersection-narrowing). TSL-C3 cost measured on the generality census (`node scripts/tsl-census.mjs --corpus generality`): 12.95 % → 12.57 % (68 → 66 of 525: `std-semver` `formatComparator` (`format(comparator)`, `Comparator extends SemVer`, a read-only argument) and `formatRange` refused); qadi census: 91/986 extracted unchanged, 2 refusal codes changed. The decision taken costs 0: no extraction outcome changes (front untouched).
- Did: `packages/drt/src/compare.ts` `undeclaredFields(…, instances?)`: with the instance paths, only the parts at an admitted record-class instance's path are held to their record's keys. `packages/drt/src/run.ts` `captureNode`: the result/thrown walk passes the paths of the `instance` facts `recordClassInstance` admits; the argument walk is unchanged (strict); one new `BLIND_SPOTS` entry.
- Tests: new `packages/drt/test/record-wider-value-plain.test.ts` (8: the walk with/without instance paths, root/field/element/option/thrown/union-variant plain parts skipped, admitted instances still checked (root, field, thrown, a plain object below an instance and an instance below a plain object), another erased fact at the path does not admit, an argument after the call strict (declared-mutated or not), the blind spot); new `packages/cli/test/drt-record-wider-value-plain.test.ts` + fixture `packages/cli/test/fixtures/record-wider-value-plain/` (2: all 15 functions extracted; real-Lean DRT 0 divergences, 0 harness, every wide* function agrees on > 50 cases, the Node object does hold `z`); new `packages/front/test/record-wider-value-plain.test.ts` (5: 14 wide* variants extracted (return, alias, field, element, argument, read-only argument, binding, parameter, option, spread, array, nested field, union below a field, `concat`), the value keeps its own type in TSIR (converted by the translator), 11 exact flows unchanged with TSIR pinned, R-Exact refuses the 4 reflective reads TSL-E305, a record CLASS target stays TSL-E214 (T-P6-67)); `packages/drt/test/run.test.ts`: `extraField` (`{ a: 1, b: n } as P`) now agrees (ok 40, 0 divergences) instead of `shape`. Both new spawning-reachable files added to `SPAWNING_TESTS` (membership-only hunk); `npx vitest run tests/vitest-projects.test.ts <the two files>` → exit 0.
- DRT row (acceptance 1), `packages/cli/test/fixtures/record-wider-value-plain/input.ts`, `runDrt` profile `test`, seed `0x7e0f0669`, 100 cases, real Lean oracle: BEFORE (main drt code) 15 functions run, 572 divergences, all `shape` `undeclared field`: `wideIface` 100 (`$.z`), `wideAlias` 100, `wideField` 100 (`$.p.z`), `wideElement` 100 (`$[0].z`), `wideArgument` 100, `wideOption` 33, `wideThrow` 39 (`$<thrown>.z`); `wideReadArgument` 0; AFTER (branch): 0 divergences, 0 harness, verdict pass (1494 agree, 6 outside `fail:nonIntegral`).
- Acceptance:
  - `npx vitest run packages/cli/test/drt-record-wider-value-plain.test.ts packages/drt/test/record-wider-value-plain.test.ts tests/vitest-projects.test.ts` → exit 0, 3 files, 16 passed
  - `npx vitest run packages/front/test/record-wider-value-plain.test.ts` → exit 0, 5 passed
  - `pnpm check` exits 0: deferred to §9 step 5 (or the merge train §9.1)
- Implementer mutations (each alone, `npx vitest run packages/drt/test/{record-wider-value-plain,run,record-class-instances,compare}.test.ts`): M1 instance filter in `undeclaredFields` removed → killed (6 tests, incl. run.test `extraField`); M2 filter inverted → killed (6, incl. record-class-instances extra-own-property); M3 `captureNode` passes no instance paths → killed (5); M4 every erased path counted as an instance → killed (2: accessor-fact test, admitted-instance test); M5 blind spot dropped → killed (1). 5/5 killed, no survivor.
- Pre-review gate (§7), tree 2677664ea, base main 8a7fe5a90 (load 1-min 26–103, other waves):
  - `npx vitest run packages/drt` → exit 0, 19 files, 437 passed
  - `npx vitest run packages/cli` → exit 0, 37 files, 892 passed
  - `npx vitest run packages/front` → exit 0, 166 files, 8812 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0 (`drt: PASS`, 23204 cases, outside pin: 120 held, 0 rise, 0 stale)
  - No TSIR, translator, Lean or extraction input changes: steps 71/72/73/74/75/76/88 not affected (the census, goldens and corpus Lean are unchanged; `--step 72-tsir-goldens` → exit 0 on the tree with no src change).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (742 tasks valid); `node scripts/check-plan.mjs --touches-diff T-P6-69` → exit 0 (13 paths inside touches on main); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (317 registered, 317 cited); no tracker change on the branch.
- Hub: none held (expr.ts not edited, released from touches by 8a7fe5a90).
- Regenerated artifacts: none changed. `.reports/tsl/drt/pr.json` (held by T-P5-03b) is not re-pinned: the pin compares outside counts only, and only its `blindSpots` text would differ.
- Baseline-only: not run (the full gate is the reviewer's / train's).
- Flakes: none.
- Deviations: 1. the decision is the DRT rule (Deliverables' second option); T-P6-67's class-target refusal stands. 2. estimate miss (drt, cli, spec).
- Open: none. The `std-semver` `formatComparator` case (a read-only argument) stays extracted under this decision; T-P6-70 (class arguments) is unaffected.
- Next: reviewer: §9 step 5; the BEFORE row is reproducible by running the cli test with `packages/drt/src/{run,compare}.ts` from main.

### 2026-12-17T07:25Z · wf101-rev-T-P6-69 · review (approved (train))
- Verdict: **approved (train)**. Status stays `review`; the merge train (§9.1) runs the full gate and merges.
- §9 step 1: diff (13 paths) matches the Deliverables' second option (a DRT comparison rule); Out of scope (record class target) untouched, T-P6-67's TSL-E214 at a class target is pinned by the front test. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P6-69` → exit 0 (13 paths inside touches on main; the `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only, not §7 exception (b)). No hub held (expr.ts unedited, released by 8a7fe5a90). Deviations judged: (1) fresh claim instead of a bounce: correct, the task was `todo` on main; (2) DRT rule over refusal: sanctioned by the Deliverables and not a gate weakening (§11.4): the relaxed walk only skips keys no verified code can observe, and a caller that does observe them would still diverge on its own result. Reviewer probe (throwaway front extraction, not committed) of reflective reads of a CALL result: `Object.keys(wideIface(n))`, `JSON.stringify(wideIface(n))`, `Object.hasOwn(wideIface(n), "z")`, `Object.keys({ ...wideIface(n) })` → refused TSL-E305; `Object.entries`/`Object.values` → TSL-E100, `for…in` → TSL-E233, `"z" in` → TSL-E201; so R-Exact also covers the call-result path the handoff did not test. (3) estimate miss: amended on main before edits (8a7fe5a90). (4) `.reports/tsl/drt/pr.json` not re-pinned: check-step 80 passes on the branch (below), so the pin is not stale.
- §9 step 2 (acceptance, re-run from the branch): `npx vitest run packages/cli/test/drt-record-wider-value-plain.test.ts packages/drt/test/record-wider-value-plain.test.ts tests/vitest-projects.test.ts packages/front/test/record-wider-value-plain.test.ts` → exit 0, 4 files, 22 passed. BEFORE row reproduced: with `packages/drt/src/{compare,run}.ts` from main, the cli test fails with `$.z` / `$[0].z: undeclared field on the Node value` divergences; restored. New drt tests with main's src: 7 of 50 fail (`record-wider-value-plain` 6, `run.test` `extraField` 1), so they are not vacuous.
- §9 step 3 (independent mutations, each alone, `npx vitest run packages/drt/test/{record-wider-value-plain,run,record-class-instances,compare}.test.ts packages/cli/test/drt-record-wider-value-plain.test.ts`): R1 instance filter widened to every part below an instance path (prefix) → killed (drt record-wider-value-plain, plain-below-instance); R2 thrown value walked strict → killed (2: cli real-Lean `wideThrow`, drt thrown); R3 argument walk given an empty instance set (lenient) → killed (2: drt argument-strict, run.test); R4 thrown path spelled `$` → killed (drt thrown instance); R5 only root instance paths passed → killed (drt field instance); R6 an empty instance set treated as "check all" → killed (7); R7 admitted instances kept as violations → killed (12). 7/7 killed, 0 survivors.
- §9 step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (742 valid, 27 warnings); `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` → exit 0 (317 registered, 317 cited); `npx vitest run tests/vitest-projects.test.ts <the two classified files>` → exit 0, 17 passed.
- §9 step 5 (pre-merge gate): rebase onto main 8a7fe5a90 is a no-op (main has not moved; branch head e84bb3f4e). R4: no regenerated artifact listed or changed. `npx vitest run packages/drt` → exit 0, 19 files, 437 passed; `npx vitest run packages/cli` → exit 0, 37 files, 892 passed; `npx vitest run packages/front` → exit 0, 166 files, 8812 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → exit 0 (all steps passed). No TSIR/translator/Lean/extraction input change, so 71-76/88 are not affected. Load 1-min 20–33 (other waves).
- Notes (non-blocking): a wider plain object written into a declared-mutated parameter is still a `shape` divergence (the argument walk stays strict); that is conservative, not unsound, and the spec states it.
- Full gate: not run (train). baseline-only: n/a until the train's run.
- Flakes: none.
train: ready

### 2026-12-17T08:10Z · wf101-train-1 · review → done
- full gate: train wf101-train-1, `pnpm check` exit 0 on the stack top (main 66b292623 + T-P0-80 + T-P6-69, top 713614ef4): `run-check: all steps passed`; vitest 553 files, 17092 tests, 3 failed = the 3 known `evaluate-decision.differential` (ratchet: 0 unexpected, 3 known): baseline-only: yes. Ticks the "`pnpm check` exits 0" line.
- Earlier run (gate 1, stack on main 8a7fe5a90, top 5ab20c40c): only extra failure `packages/drt/test/tsrunner.test.ts > … a nested timer (20 ms then 20 ms) that exits is the same: returned, one fault` (timing; load1 about 30); re-run alone on the same tree → 131/131 passed (load 22.07 before, 32.62 after), a load flake per §11.10. Main then moved (T-P5-03b, touches front/translate/spec), so the stack was rebased and gate 2 above was run (§9.1 step 6).
- Main moved again during gate 2 by plan-only commits (66b292623..a9d4e4570: task files, trackers, PROTOCOL §14 note, D-21); stack rebased onto a9d4e4570 (code tree unchanged: `git diff 713614ef4 <new top>` equals `git diff 66b292623 a9d4e4570`, plan files only); re-run on the new top: `node scripts/check-plan.mjs` exit 0, `--step 10-plan-lint` all passed, `npx vitest run tests/check-plan.test.ts` 213 passed.
- Train rebase: the rebase onto main 66b292623 stopped on `spec/README.md` only (append-only Change History cell, against T-P5-03b's CCR-EL-325 entry). Resolved by the train per §9.1 step 2: both entries kept in stack order, this task's entry renumbered 1.328, Revision 1.328; folded into the rebased commit 'T-P6-69: DRT compares a plain object …' with the message line 'T-P6-69: train wf101-train-1 resolves append-only conflict (spec/README.md …)'. `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` → exit 0 (318 registered, 318 cited). No other conflict.
- touches-diff: this task's own diff over T-P0-80 (13 paths: drt src/tests, cli/front tests and fixture, spec 006/009/README, vitest.config.ts SPAWNING_TESTS) is the reviewer's 13-path list, all inside its touches on main. R4: not applicable (no regenerated artifact listed or changed). Hub: none held.
- Merge: second of the train, ff-only onto main after T-P0-80 under the §5 lock.