---
id: T-P6-49
title: "The DRT runs programs with admitted record classes: an instance compared by its record, class members not run as Node exports"
phase: P6
lane: drt
status: done
owner: wf88-impl-T-P6-49
claimed_at: "2026-12-16T02:37:08Z"
size: M
priority: critical-path
depends_on: [T-P6-09]
human_gate: null
touches:
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/run.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/drt/test/compare.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/record-class*.test.ts"
  - "packages/translate/test/oracle*.test.ts"
  - "packages/cli/test/drt-class-member-kinds.test.ts"
  - "packages/front/test/fixtures/class-member-kinds/admitted.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: CCR-EL-320
---

# T-P6-49 — The DRT runs programs with admitted record classes: an instance compared by its record, class members not run as Node exports

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** critical-path
> **Depends on:** [T-P6-09](T-P6-09-class-member-kinds.md)
> **Filed by:** T-P6-09 (wf77-impl-T-P6-09), from the reviewer's finding F3 (wf77-rev-T-P6-09, 2026-12-15).

## Goal

`ts-lean drt` passes on a program whose classes the front end admits as records (T-P6-05, T-P6-09): a function that returns a fresh instance of an admitted record class is compared by the record the model builds, and the class member functions (`C.constructor`, `C.<method>`, `C.<getter>`, `C.<static>`) are not run as if Node could call them as module exports.

## Why

Two failures, both reproduced by wf77-rev-T-P6-09 on the T-P6-09 branch (577863fac):

1. **Spurious `shape` divergence on a returned instance (made reachable by T-P6-09).** Before T-P6-09 no instance of a program class could be built; now `new C(…)` lowers to `C.constructor`. Repro: `export class Init { readonly a = k * 2; readonly b: string; readonly c = "x"; constructor(b: string) { …; this.b = b + "!" } }` and `export function initRecord(b: string): Init { return new Init(b) }`; `runDrt` with seed 7, 50 cases → 28 divergences, kind `shape`, `$: an instance of Init (the model has plain values only)` (`packages/drt/src/run.ts` `case "instance"`). Node's own fields (`{a:6,b:"!",c:"x"}`) equal Lean's record; only the prototype differs. A spurious divergence is a false DRT verdict (critical-path).
2. **Class members are DRT functions Node cannot call (pre-existing since T-P6-05 for methods; T-P6-09 adds `C.constructor`, getters and statics).** The translator's oracle table (`packages/translate/src/oracle.ts`) lists every member function with `exported: true` (the class is exported), so `runDrt` calls `<module>.C.plus`/`C.of`/`C.constructor`/`C.all` as module exports: `harness` 50/50 for each (`S.plus`, `Calc.of`, `Calc.constructor`, `Init.all`). `ts-lean drt` therefore fails on any program with an admitted class. `packages/cli/test/drt-class-member-kinds.test.ts` (T-P6-09) hides this by filtering the corpus to named module functions.

## Read first

- `packages/drt/src/compare.ts` (the `instance` shape check, the error-class rule `modelledError` of T-P6-06) and `packages/drt/src/run.ts` (`notRun`, the "only exported declarations run" rule)
- `packages/translate/src/oracle.ts` (`OracleEntry.exported`, `exportName`)
- `packages/front/src/types.ts` `recordClassShape` (what makes a class a record: readonly own fields, no private `#` fields, no set accessors) and the T-P6-09 handoff log
- ADR-EL-014 (what the DRT compares)

## Deliverables

- a decision, recorded in this task's handoff (or a D-NN if it changes the DRT's comparison contract): when an instance of a program class the front end admitted as a record is compared with the model's record (own enumerable data properties equal the record's fields, the prototype is the class's, no other own property), and how class member functions are run or skipped (listed under `notRun` with a reason that names the member, or called through `C.prototype`/`C` in Node with the record as receiver)
- the fix, with tests: the `initRecord` repro and a getter/static/method program pass `runDrt` with 0 divergences and 0 harness failures; an instance of a class that is NOT an admitted record (an extra own property, a mutable field) still diverges
- `packages/cli/test/drt-class-member-kinds.test.ts` runs the whole corpus of the fixture (no filter by name), with a function that returns a fresh instance

## Acceptance criteria

- [x] the repro passes: `runDrt` on `initRecord` (seed 7, 50 cases) → 0 divergences, `totals.harness` 0
- [x] no class member is a harness failure: `runDrt` on the T-P6-09 fixture `packages/front/test/fixtures/class-member-kinds/admitted.ts`, all functions → `totals.harness` 0, verdict pass (harness 0, every member notRun; verdict pass carried by T-P6-62)
- [x] a non-record instance still diverges (test)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Do not compare every class instance by its own fields: only a class the front end admitted as a record has the record as its model; an instance of any other class is a real shape divergence.
- A getter is on the prototype, not an own property: the record never holds it.

## Out of scope

- Admitting more class kinds (T-P6-06, T-P6-47, T-P6-48)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): Read first names `compare.ts`, `run.ts` and `oracle.ts`. `packages/drt/test/**` is replaced by the files it edits plus a task-prefixed new test. It becomes eligible as soon as T-P0-76 is narrowed.

### 2026-12-16T04:40Z · wf88-impl-T-P6-49 · in-progress → review
- Claim: `3ac81320d` (touches already file-granular, no hub, no CCR). Amendment `18d30d4fc` (§6 step 3): touches +`packages/front/test/fixtures/class-member-kinds/admitted.ts` (the Deliverable's "function that returns a fresh instance" and the reproduction live in the fixture the CLI test runs; no active task held it). `vitest.config.ts`: one `SPAWNING_TESTS` entry only (§8; `record-class-instances.test.ts` imports `run.ts`, which imports `node:child_process`).
- **Decision (recorded here; it refines, not changes, ADR-EL-014's contract, so no D-NN; the reviewer may escalate):**
  1. *Instances.* The runner still reports every class instance as an erased `instance` fact (constructor name). `captureNode` drops that fact only where the declared type, walked along the value with the runner's own path spelling, reads a record whose name is the instance's constructor name (`recordClassPaths`, `compare.ts`; roots `$` on a return, `$<thrown>` at a declared thrown record, `$arg<i>` at the parameter type). The front end maps a class type to a record exactly when it admits the class (`recordClassShape`, T-P6-05), and translated code builds an instance only through an admitted `Class.constructor` (`new` of any other class is refused TSL-E205/E217). The instance is then compared by its own enumerable data properties (what the structured clone keeps; getters and methods are on the prototype, Pitfall 2), and an extra own property is still an undeclared field. Any other instance (another class name, a non-record, opaque or unguided position) stays a `shape` divergence (Pitfall 1).
  2. *Members.* A function named `Class.member` (constructor, method, getter, static; a service accessor too) is not a module export: the oracle entry says `exported: false` (`oracle.ts`), and `runDrt` lists it under `notRun` with `a class member (<C.m> | the constructor of <C>): Node cannot call it as a module export; it runs through the exported functions that use the class`, whatever the input's `exported` (so `replay-target.ts`, which reads the TSIR flag, is covered). Calling members through `C`/`C.prototype` in Node would need `tsrunner.ts` (held by T-P2-143), and they are already exercised through the module functions.
  3. Two `BLIND_SPOTS` lines state both, including that the prototype is compared by name and the runner does not look inside an accepted instance.
- Did: `compare.ts` one record walk (`recordParts`) under `undeclaredFields` (unchanged behaviour) and the new `recordClassPaths`; `run.ts` `recordClassInstance` in `captureNode`, `classMember` in `runDrt`, two blind spots; `oracle.ts` `isClassMember`; fixture `Init` + `initRecord` (the reproduction), `rectOf`, `squareOf`, `rectPair` (`rectScaledArea`, a method on a fresh instance, is refused TSL-E213 by the front end and was not kept); CLI e2e runs the whole module (no name filter) plus the reproduction; tests `packages/drt/test/record-class-instances.test.ts` (10), `packages/translate/test/oracle-class-members.test.ts` (2), a fake-oracle case in `packages/drt/test/run.test.ts`.
- Acceptance:
  - repro: `npx vitest run packages/cli/test/drt-class-member-kinds.test.ts` → 2 passed; "initRecord, seed 7, 50 cases" → divergences [], totals.divergences 0, totals.harness 0, ok 50.
  - members / whole fixture: same file, test 1 → totals.harness 0, harness [], every class member (`Rect.constructor/area/perimeter/square/scaledArea/sumWith`, `Defaults.constructor`, `Positive.constructor/doubled`, `Init.constructor`) in notRun with its name, every function but `literalRect` 0 divergences and ok > 0. **Deviation: verdict is `fail`, not `pass`:** the one divergence is `literalRect` (`unencodable/ok`, confirmed): the front end admits an object literal of the class type whose own `area`, `perimeter`, `scaledArea`, `sumWith` (two functions) the model's record drops; Node keeps them. That is a real wrong translation the old name filter hid, not a DRT defect; filed **T-P6-62** (`798afc7b8`, front, critical-path, depends on T-P6-49), and the test pins it as the only divergence. Box 2 is left unticked for the reviewer to judge.
  - non-record instance: `npx vitest run packages/drt/test/record-class-instances.test.ts` → 10 passed (another class name, anonymous class, record of another name, primitive/opaque/unguided position, path the type does not reach, opaque thrown, extra own property); `npx vitest run packages/drt/test/run.test.ts -t T-P6-49` → 1 passed (`initExtra` → shape `$.d: undeclared field`); the existing `classInstance` (Box at `P`) still `shape`.
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the vitest config change is membership-only).
- Pre-review gate (load 13-25): `npx vitest run packages/drt` → 16 files, 414 passed; `packages/translate` → 186 files, 3229 passed; `packages/cli` → 35 files, 886 passed; `packages/front` → 155 files, 8594 passed; `npx vitest run tests/vitest-projects.test.ts packages/drt/test/record-class-instances.test.ts packages/translate/test/oracle-class-members.test.ts` → 3 files, 19 passed. Check-steps (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time): 70-front-hygiene ok; 74-corpus-lean ok (152 corpus files byte-identical: `oracle.ts` changes only the table, no Lean text); 80-drt-pr ok (32 s; the corpus has no class member, so notRun and the pin are unchanged); 82-lean-seam ok; 84-translate-imports ok.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (731 tasks valid); `node scripts/check-plan.mjs --touches-diff T-P6-49` → 10 paths, all inside touches on main. No spec, generator, Lean or regenerated-artifact change. No hub held.
- Implementer mutations (`mutation → killing test`):
  - M1 `recordClassInstance` always false → record-class-instances "the reproduction…", "nested instances…" (and the CLI e2e)
  - M2 name not compared (any record at the path accepted) → record-class-instances "an instance of another class…"; run.test "deviation 5b (B)"
  - M3 `what === "instance"` guard dropped → record-class-instances "other erased facts are untouched…" (crafted accessor fact with a detail)
  - M4 a `$` fact on a throw read at the result → record-class-instances "an instance where the type reads no record…" (added for it)
  - M5b `thrown` dropped in the `$<thrown>` branch → same test (added for it)
  - M6 wrong argument index → record-class-instances "a thrown instance… an argument after the call…"
  - M7 `classMember` always null → run.test "T-P6-49: …class members are not run, by name"
  - M8 constructor wording dropped → same run.test case
  - M9 oracle `&& !isClassMember(fn)` removed → oracle-class-members "a member of an exported class is not exported…"
  - M10 union variant not entered → compare.test "finds extra own fields through arrays, unions and options"; record-class-instances recordClassPaths
  - M11 record fields not walked → compare.test same; record-class-instances nested
  - M12 undeclared keys ignored → compare.test same; record-class-instances extra own property
  - Equivalent: M5 (the `fn.throws !== "opaque"` check dropped): `"opaque"` is no TSIR type and reads no record, so nothing is accepted either way; the check is kept for typing.
- Filed: T-P6-62 (above) and **T-P6-63** (`798afc7b8`, drt, depends on T-P6-49): the runner's erasure walk stops at an instance (`tsrunner.ts` `visit`), so a fact inside an accepted instance (nested non-record instance, own accessor, symbol keys, hole) is not reported; unreachable from admitted code today, stated as a blind spot. `tsrunner.ts` is in T-P2-143's touches (blocked), so not done here.
- Open: acceptance box 2 (deviation above, reviewer to judge); the reviewer's §9 step 5 run.

### 2026-12-16T03:25Z · wf88-rev-T-P6-49 · review → in-progress (changes requested)
- Review of `b177d54dd` (§9 steps 1-4; step 5 not run: the outcome is not approve). Load 23-30 during the review.
- Step 1: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P6-49` → 10 paths, all inside touches on main (the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry, §8). Code read against Deliverables, Pitfalls 1-2 and Out of scope: the instance rule is scoped to a record of the instance's class name at a type-guided path, members are skipped by name; no structural problem in `compare.ts`/`run.ts`/`oracle.ts`.
- Step 2 (acceptance, re-run): `npx vitest run packages/cli/test/drt-class-member-kinds.test.ts packages/drt/test/record-class-instances.test.ts packages/translate/test/oracle-class-members.test.ts` → 3 files, 14 passed (the reproduction: 0 divergences, harness 0, ok 50; whole module: harness 0, every member in notRun by name, the one divergence `literalRect unencodable/ok confirmed`).
- Deviation 1 (box 2, verdict `fail`): **accepted.** `literalRect` is a real wrong translation the old name filter hid, not a DRT defect; T-P6-62 (on main) carries "whole module: 0 divergences, 0 harness, verdict pass" in its own acceptance and lists the CLI test in its touches. On resubmission, tick box 2 annotated "harness 0, every member notRun; verdict pass carried by T-P6-62". Deviations 2-4: accepted (fresh claim and touches amend on main are in order; tsrunner.ts is T-P2-143's; `SPAWNING_TESTS` membership-only).
- Step 3 (reviewer mutations, independent; `mutation → result`):
  - P1 `$arg<i>` root read at `fn.result` instead of the parameter type → killed (record-class-instances "a thrown instance … an argument after the call")
  - P2 `classMember` returns null for `*.constructor` → killed (run.test "T-P6-49: …")
  - P3 `recordClassPaths` maps to the record id instead of its name → killed (7 tests)
  - P4 option not entered in `recordParts` → killed (record-class-instances "the root, a record field, …")
  - **P5 tuple not entered in `recordParts` (`else if (r.k === "tuple")` → `else if (false)`) → SURVIVED** (all of packages/drt/test/{record-class-instances,run,compare}.test.ts + oracle-class-members: 97 passed). The branch predates the task (undeclaredFields), but it now also decides whether an instance inside a tuple is accepted: untested new behaviour.
  - P6 oracle `fn.exported && !isClassMember(fn)` → `||` → killed (oracle-class-members, 2 tests)
  - P7 member check only for `fn.exported` members (the oracle's members fall to "not exported") → killed (CLI drt-class-member-kinds whole-module test)
  - P8 every `instance` fact dropped → killed (record-class-instances 2 tests, run.test 2 tests)
- Step 4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (731 valid, stale-tracker warning only, by design on a branch); `npx vitest run packages/drt packages/front/test/class-member-kinds.test.ts packages/translate/test/oracle` → 20 files, 478 passed.
- **Findings (changes requested):**
  - [ ] **F1 (blocking): the code now contradicts the normative DRT contract, with no spec change and no CCR.** EL-COMP-009 §8.3 (`spec/components/009-drt-encoding.md` ~l.416-420: "A Node value … that holds … an instance of a class … is a `divergence` even when the encoded values agree") and BEH-EL-024's bucket REQUIREMENT (`spec/behaviors/006-p4-drt.md` ~l.45-52: "an undeclared field, class instance or argument mutation on the Node side" is a `divergence`) say every class instance diverges; `captureNode` now accepts an instance of an admitted record class. The Deliverable itself says the decision needs more than the handoff "if it changes the DRT's comparison contract": it does. Fix: amend touches on main (§6 step 3) with `spec/components/009-drt-encoding.md`, `spec/behaviors/006-p4-drt.md` and `spec/README.md`, reserve a CCR-EL (`ccr:`), and amend (a) §8.3 and the BEH-EL-024 bucket requirement with the exception exactly as implemented (only where the declared type guides the path to a record whose name is the instance's constructor name; compared by own enumerable data properties; an extra own property is still an undeclared field; the prototype is checked by class name only; any other instance still diverges), (b) EL-COMP-009 §8's not-run paragraph ("A declaration that is not exported … is listed as not run") with the class-member rule (`Class.member` entries are not module exports, `exported: false` in the oracle table, listed as not run with a reason naming the member), and (c) the blind-spot paragraph of `006-p4-drt.md` (~l.198-202) with the two new `BLIND_SPOTS` entries. Prepend the CCR to `spec/README.md` Change History (bump the revision) and cite it in both docs' Change History; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
  - [ ] **F2: test gap (P5 survivor).** Add a case where an admitted-record instance sits in a tuple (e.g. result `[Init, number]`, fact `$[0]` accepted; and a `recordClassPaths` row for a tuple), so removing the tuple branch of `recordParts` fails a test.
  - Note (no action required): `.reports/tsl/drt/pr.json` `blindSpots` does not list the two new entries; it is not gated (step 80 pins outside counts only) and is outside touches.
- baseline-only: n/a (no full run; changes requested).

### 2026-12-16T05:20Z · wf88-impl-T-P6-49 · in-progress → review (changes addressed)
- **F1 (spec contract).** Plan commit `731ce5258` on main (§6 step 3, under the lock): touches +`spec/components/009-drt-encoding.md` +`spec/behaviors/006-p4-drt.md` +`spec/README.md` (only its append-only Change History cell and Revision; `check-plan` warns of the §8 append-only overlap with T-P0-77 and T-P2-139, as for every CCR task), `ccr: CCR-EL-320` (max of the register 318 and the reservations 319, plus 1). Branch rebased onto main (`main`'s touches block kept). Amended:
  - EL-COMP-009 rev 1.18: §8.3 states the one exception exactly as implemented (the declared type walked along the value with the runner's path spelling, from `$` on a return, `$<thrown>` only at a declared thrown type, `$arg<i>` at the parameter type, reads a record whose name is the instance's constructor name → compared by own enumerable data properties under §8.2; an extra own property is still an undeclared field; prototype checked by class name only; no erased-fact walk inside; every other instance still a `shape` divergence); §8 not-run paragraph gains the class-member rule (`Class.member` not a module export, `exported: false` in the oracle table, listed as not run with a reason naming the member, whatever the given flag); §8.6 blind-spot list names the two new entries. Change History cites CCR-EL-320.
  - EL-BEH-006 rev 1.2: the bucket REQUIREMENT (it sits in BEH-EL-021, not BEH-EL-024 as the finding said) gains the exception; the not-run REQUIREMENT of BEH-EL-021 gains the class-member rule; the BEH-EL-024 blind-spot paragraph lists the two new `BLIND_SPOTS` entries. Change History cites CCR-EL-320.
  - `spec/README.md` rev 1.320: CCR-EL-320 entry prepended.
  - `node spec/scripts/check-registries.mjs` → 5 registries OK; `node spec/scripts/check-links.mjs` → 261 active links OK; `node spec/scripts/check-ccr.mjs` → 310 registered, 310 cited, coverage OK (all exit 0).
- **F2 (tuple test gap).** `packages/drt/test/record-class-instances.test.ts`: a `recordClassPaths` row for a tuple (`[init(), 3]` at `[Init, number]` → only `$[0]`), and a captureNode case (result `[Init, number]`: fact `$[0]` accepted, fact `$[1]` still `$[1]: an instance of Init …`). Reviewer mutation P5 re-applied (`else if (r.k === "tuple")` → `else if (false)`) → **killed**: 2 tests fail (the recordClassPaths row test and the new tuple case); reverted.
- Box 2 ticked with the note "verdict pass carried by T-P6-62" (deviation 1 accepted by the reviewer). The `.reports/tsl/drt/pr.json` blindSpots note: no action (not gated, outside touches).
- Pre-review gate after the rebase (load 18-30): `npx vitest run packages/drt` → 16 files, 415 passed; `packages/translate` → 186 files, 3229 passed; `packages/cli` → 35 files, 886 passed; `packages/front` → 155 files, 8594 passed; `npx vitest run packages/cli/test/report.test.ts` (reads `009-drt-encoding.md`) passed inside a 19-file, 488-test run with drt, the CLI drt-class-member-kinds test and oracle-class-members. No code under `src/` changed in this round, so no check-step input changed (step results of the previous entry stand; the reviewer's §9 step 5 re-runs them).
- Cheap gates: `pnpm typecheck:packages` → exit 0 (after typing the tuple as `readonly: true`); `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (732 tasks valid, warnings only); `node scripts/check-plan.mjs --touches-diff T-P6-49` → all inside touches on main (re-run after the commit below).
- `pnpm check` exits 0 → deferred to §9 step 5.

### 2026-12-16T05:00Z · wf88-rev-T-P6-49 · review → in-progress (changes requested, round 2)
- Review of `86e17ea34`, rebased onto main `a1a8b00e5` (plan-only commits, clean) → `da4bdacd6`. §9 steps 1-4; step 5 not run (the outcome is not approve). Load 18-24.
- Step 1: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P6-49` → 13 paths, all inside touches on main. F1 spec diff read: EL-COMP-009 §8 / §8.3 / §8.6, EL-BEH-006 BEH-EL-021 (bucket + not-run) and BEH-EL-024 blind spots state the rule exactly as `recordClassInstance`/`recordClassPaths`/`classMember` implement it (path spelling, roots, name check, reason strings `a class member (C.m)` / `the constructor of C`), and match the two `BLIND_SPOTS` lines. **F1 resolved.** Deviation 1 (BEH-EL-021 rather than BEH-EL-024): accepted, the bucket requirement is indeed in BEH-EL-021. Deviations 2-4: accepted. `node spec/scripts/check-registries.mjs` → 5 OK; `check-links.mjs` → 261 OK; `check-ccr.mjs` → 310 registered, 310 cited, OK.
- Step 2: `npx vitest run packages/cli/test/drt-class-member-kinds.test.ts packages/drt/test/record-class-instances.test.ts packages/translate/test/oracle-class-members.test.ts packages/drt/test/run.test.ts` → 4 files, 57 passed.
- Step 3 (reviewer mutations, `mutation → result`):
  - P5 (`compare.ts` l.532 `else if (r.k === "tuple")` → `else if (false)`) → killed, 2 tests. **F2 resolved for the branch itself.**
  - **P9 `r.elems[i]` → `r.elems[0]` (l.532) → SURVIVED** (record-class-instances, compare, run: 96 passed).
  - **P10 path `${at}[${i}]` → `${at}[0]` (l.532) → SURVIVED** (96 passed).
  - Throwaway probe (not committed): `recordClassPaths([3, init()], tuple [NUM, ref(INIT)])` expects `[["$[1]","Init"]]` → passes on the branch, fails under P9 and under P10: both survivors are non-equivalent. The new tuple test puts the instance at index 0 only, where element index and position 0 coincide.
  - **P13 `run.ts` `recordClassInstance`: `fn.params[i]` → `fn.params[0]` → SURVIVED** (record-class-instances + run.test: 53 passed). Every `$arg<i>` test uses `$arg0`; a declaration whose record-class parameter is not the first would accept or reject on the wrong parameter type.
  - P11 `e.detail === undefined` guard dropped → survived; judged **equivalent on reachable inputs** (`tsrunner.ts` l.181 always sets `detail` on an `instance` fact: `ctor || "an anonymous class"`). No action required.
  - P14 `$` root on a throw read at `fn.result` → killed (1 test).
- Step 4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0.
- **Findings (changes requested):**
  - [ ] **F3: tuple element index untested (P9, P10 survivors).** In `packages/drt/test/record-class-instances.test.ts`, add a tuple whose record-class element is NOT at index 0, e.g. `recordClassPaths([3, init()], { k: "tuple", elems: [NUM, ref(INIT)], readonly: true }, types)` → `[["$[1]", "Init"]]`, and a captureNode case with result `[number, Init]`: fact `$[1]` accepted, fact `$[0]` (if crafted) diverges. Show P9 and P10 killed.
  - [ ] **F4: argument index untested (P13 survivor).** Add a captureNode case for a declaration with params `[NUM, ref(INIT)]` (or `[ref(OTHER), ref(INIT)]`) where the fact is at `$arg1` (accepted) and, for contrast, an `Init` instance fact at `$arg0` diverges. Show P13 (`fn.params[i]` → `fn.params[0]`) killed.
- baseline-only: n/a (no full run; changes requested).

### 2026-12-16T05:55Z · wf88-impl-T-P6-49 · in-progress → review (round 2 findings addressed)
- **F3 (P9/P10).** `packages/drt/test/record-class-instances.test.ts`: a `recordClassPaths` row `[3, init()]` at tuple `[number, Init]` → `[["$[1]","Init"]]`, and a captureNode case (result `[number, Init]`: fact `$[1]` accepted, fact `$[0]` → `$[0]: an instance of Init (the model has plain values only)`).
- **F4 (P13).** Same file: a captureNode case with params `[Other, Init]`, raw args `[{a:1}, init()]`: an `Init` instance fact at `$arg1` accepted; at `$arg0` (read at `Other`) → `$arg0: an instance of Init (the model has plain values only)`.
- Mutations (applied one at a time to the source, run `npx vitest run packages/drt/test/record-class-instances.test.ts packages/drt/test/compare.test.ts packages/drt/test/run.test.ts`, reverted):
  - P9 `compare.ts` `r.elems[i]` → `r.elems[0]` → killed (2 failed / 98: the recordClassPaths row test and the new `[number, Init]` case)
  - P10 `compare.ts` path `${at}[${i}]` → `${at}[0]` (tuple branch) → killed (same 2 tests)
  - P13 `run.ts` `fn.params[i]` → `fn.params[0]` → killed (1 failed / 98: the new `[Other, Init]` argument case)
  - P11 (`e.detail === undefined` dropped): no action, equivalent on reachable inputs as the reviewer noted.
- Only a test file changed in this round (no `src`, spec, generator or check-step input change).
- Pre-review gate (load 15-23): `npx vitest run packages/drt` → 16 files, 417 passed. (`packages/translate`, `packages/cli`, `packages/front`: no change since the previous entry's green runs.)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-49` → 13 paths, all inside touches on main.
- `pnpm check` exits 0 → deferred to §9 step 5.

### 2026-12-16T06:10Z · wf88-rev-T-P6-49 · review → in-progress (changes requested, round 3)
- Review of `d93b61f70` (based on main `a1a8b00e5`, no rebase needed). §9 steps 1-4; step 5 not run (the outcome is not approve). Load 11-17.
- Step 1: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P6-49` → 13 paths, all inside touches on main. Round-3 diff: only `packages/drt/test/record-class-instances.test.ts` (+3 tests) and this file. F3 and F4 tests read: they assert what the findings asked.
- Step 2: `npx vitest run packages/cli/test/drt-class-member-kinds.test.ts packages/drt/test/record-class-instances.test.ts packages/translate/test/oracle-class-members.test.ts packages/drt/test/run.test.ts` → 4 files, 59 passed.
- Step 3 (reviewer mutations, run on `record-class-instances`, `compare`, `run` test files, 98 tests; `mutation → result`):
  - P9 `compare.ts` `r.elems[i]` → `r.elems[0]` → killed (2 tests). **F3 resolved.**
  - P10 `compare.ts` tuple path `${at}[${i}]` → `${at}[0]` → killed (2 tests).
  - P13 `run.ts` `fn.params[i]` → `fn.params[0]` → killed (1 test). **F4 resolved for the parameter type.**
  - P16 `run.ts` `const i = Number(root.slice(4))` → `const i = 0` → killed (1 test).
  - **P15 `run.ts` `recordClassInstance`: `r.args[i]` → `r.args[0]` (the argument VALUE read at index 0, the type still at index i) → SURVIVED** (98 passed). Not equivalent: a throwaway probe (not committed), params `[Init[], Init[]]`, argsAfter `[[], [init()]]`, erased fact `$arg1[0]` instance `Init` → violations `[]` on the branch, `["$arg1[0]: an instance of Init …"]` under P15 (a spurious `shape` divergence: the walk follows the empty first argument, so `$arg1[0]` is never produced). The F4 test passes under P15 because `{a:1}` and `init()` are both plain objects that the walk enters the same way at `Init`.
- Step 4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0.
- **Findings (changes requested):**
  - [ ] **F5: the argument value index is untested (P15 survivor).** In `packages/drt/test/record-class-instances.test.ts`, add a captureNode case whose arguments differ in shape so the walk depends on which argument VALUE is read, e.g. params `[Init[], Init[]]` (`{ k: "array", elem: ref(INIT), readonly: true }` twice), raw and argsAfter `[[], [init()]]`, erased fact `instance("$arg1[0]")` → violations `[]` (optionally also the contrast: `instance("$arg0[0]")` → `$arg0[0]: an instance of Init …`). Show P15 (`r.args[i]` → `r.args[0]` in `recordClassInstance`) killed, and P13 still killed.
- baseline-only: n/a (no full run; changes requested).

### 2026-12-16T11:30Z · wf88-impl-T-P6-49 (continued by wf93-impl-T-P6-49) · in-progress → review (round 3 finding addressed)
- **F5 (P15).** `packages/drt/test/record-class-instances.test.ts`: a captureNode case with params `[Init[], Init[]]`, raw args and argsAfter `[[], [init()]]`: an `Init` instance fact at `$arg1[0]` → violations `[]`; the contrast at `$arg0[0]` (the empty first argument, so the walk never produces that path) → `["$arg0[0]: an instance of Init (the model has plain values only)"]`.
- Mutations (applied one at a time to `run.ts` `recordClassInstance`, run `npx vitest run packages/drt/test/record-class-instances.test.ts packages/drt/test/compare.test.ts packages/drt/test/run.test.ts`, reverted; `git diff packages/drt/src/run.ts` empty afterwards):
  - P15 `r.args[i]` → `r.args[0]` → killed (1 failed / 99: the new `[Init[], Init[]]` case)
  - P13 `fn.params[i]` → `fn.params[0]` → still killed (1 failed / 99: the `[Other, Init]` case)
- Rebased onto main `874e3fa46` (94 commits). One conflict, in the §8 append-only Change History cell of `spec/README.md` (T-P2-140's CCR-EL-321 at 1.322 and T-P0-77's CCR-EL-319 at 1.321 landed first): both kept in merge order, this task's CCR-EL-320 entry renumbered to **1.323** and the Revision bumped to 1.323. Front matter identical to main's apart from `status` (touches block unchanged).
- Spec: `node spec/scripts/check-registries.mjs` → 5 registries OK; `check-links.mjs` → 261 active links OK; `check-ccr.mjs` → 313 registered, 313 cited, coverage OK.
- Pre-review gate on the rebased tree (load 17-27): `npx vitest run packages/drt` → 16 files, 418 passed; `packages/translate` → 189 files, 3245 passed; `packages/cli` → 35 files, 886 passed; `packages/front` → 158 files, 8663 passed. This round changes only a test file, so no check-step input changed relative to the earlier entries (the reviewer's §9 step 5 re-runs them on the rebased tree).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-49` → 13 paths, all inside touches on main.
- `pnpm check` exits 0 → deferred to §9 step 5. Owner and claimed_at kept.

### 2026-12-16T12:10Z · wf93-rev-T-P6-49 · review → review (approved (train))
- Review of `f0d15810b` (round 4, F5). §9 steps 1-4, then step 5 under the merge train (§9.1; this wave names it). Rebased onto main `371d7298c` (19 commits: T-P2-155 mutation-guard census scripts/tests and plan commits; clean, the `vitest.config.ts` `SPAWNING_TESTS` additions merged without conflict) → `7aedff224`. Load 16-34 during the review.
- Step 1: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P6-49` → 13 paths, all inside touches on main (the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry, §8; no §7 exception). Diff read against Deliverables, Pitfalls 1-2 and Out of scope: instance rule scoped to a record of the instance's constructor name at a type-guided path; members skipped by name, oracle `exported: false`; spec (EL-COMP-009 rev 1.18, EL-BEH-006 rev 1.2) matches the code. Round-4 diff: only `packages/drt/test/record-class-instances.test.ts` (+1 test, the F5 case asked for) and this file; the rebase renumbering of the CCR-EL-320 Change History entry to 1.323 / Revision 1.323 is correct (§8 append-only rule). Deviations: box 2 (verdict carried by T-P6-62) accepted in round 1; owner kept as wf88-impl-T-P6-49 with the continuation named: accepted; implementer did not re-run check-steps this round: accepted (test-only change), re-run below on the rebased tree.
- Step 2 (acceptance, re-run on the rebased tree): `npx vitest run packages/cli/test/drt-class-member-kinds.test.ts packages/drt/test/record-class-instances.test.ts packages/translate/test/oracle-class-members.test.ts packages/drt/test/run.test.ts` → 4 files, 60 passed (boxes 1-3).
- Step 3 (reviewer mutations, independent; each applied, run, reverted; `git status` clean afterwards; `mutation → result`):
  - P15 `run.ts` `r.args[i]` → `r.args[0]` → killed (1/99: the new `[Init[], Init[]]` case). **F5 resolved.**
  - P13 `run.ts` `fn.params[i]` → `fn.params[0]` → still killed (1/99: the `[Other, Init]` case).
  - R1 member check only for `fn.exported` declarations (`classMember` skipped when the oracle says not exported) → killed by `packages/cli/test/drt-class-member-kinds.test.ts` whole-module test (survives the drt + oracle unit files alone; the e2e holds it).
  - R3 `$<thrown>` root without the `thrown &&` guard → killed (record-class-instances "an instance where the type reads no record …").
  - R5 union tag field not allowed in `recordParts` → killed (2 tests: compare.test, record-class-instances undeclaredFields).
  - R7 union variant part not pushed by `recordParts` → killed (3 tests).
  - R12 `recordClassPaths(…, root)` → `"$"` (argument/thrown roots lost) → killed (3 tests).
  - R13 `classMember` reads `fn.exportName` only (no `?? fn.name`) → killed (run.test, 8 tests).
  - T1 (test mutation) the F5 contrast with argsAfter `[[init()], [init()]]` → the test fails: the case depends on the argument value, as intended.
  - Survivors: none.
- Step 4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; `node spec/scripts/check-registries.mjs` → 5 OK; `check-links.mjs` → 261 OK; `check-ccr.mjs` → 313 registered, 313 cited, OK.
- Step 5 pre-merge gate (rebased tree `7aedff224`): `npx vitest run packages/drt` → 16 files, 418 passed; `packages/translate` → 189 files, 3245 passed; `packages/cli` → 35 files, 886 passed; `packages/front` → 158 files, 8663 passed; `tests/vitest-projects.test.ts` → 7 passed. Check-steps (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time): 70-front-hygiene ok; 74-corpus-lean ok (152 byte-identical); 80-drt-pr ok (23204 cases, 28 s); 82-lean-seam ok; 84-translate-imports ok. No regenerated artifact in touches (R4: nothing to regenerate); no §8.1 hub held; not a DRT-mutation acceptance.
- `pnpm check` exits 0 → the merge train's full gate (§9.1); not run here. baseline-only: n/a until the train's run.
- Verdict: approved (train). Solo not chosen (critical-path, but the train is named and the machine is loaded; dependents T-P6-62/T-P6-63 wait one train).
- train: ready

### 2026-12-16T11:58Z · wf93-train-1 · review → review (train)
- Train wf93-train-1 (PROTOCOL §9.1) stacked T-P6-48 then T-P6-49 on main `b28c3bc54`. Replaying `593274cb7` stopped on an append-only conflict in `spec/README.md` (the Change History cell: main's T-P2-143 entry 1.323 / CCR-EL-317 and this task's 1.323 / CCR-EL-320). Train wf93-train-1 resolves append-only conflict (spec/README.md): both entries kept in stack order, this task's entry renumbered to 1.324 and the Revision bumped to 1.324; the resolution is in the replayed commit `32495d752`. `node spec/scripts/check-registries.mjs` → 5 OK; `check-links.mjs` → 261 OK; `check-ccr.mjs` → 314 registered, 314 cited, OK.
- R4: no carried task lists a regenerated artifact; nothing regenerated.

### 2026-12-16T12:56Z · wf93-train-1 · review → done
- full gate: train wf93-train-1, `pnpm check` exit 0 on the stack top `cee9f6f00` (main `b28c3bc54` + T-P6-48 + T-P6-49): 17000 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline); run-check: all steps passed; baseline-only: yes. Main moved during the gate by 4 plan-only commits (task files of T-P6-45/T-P6-64 and both trackers, `d29094934`); nothing they change is an input of this stack, so the stack was replayed onto it without a re-run (§9.1 step 6).
- Status: done (merged by train wf93-train-1, PROTOCOL §9.1 step 4).
