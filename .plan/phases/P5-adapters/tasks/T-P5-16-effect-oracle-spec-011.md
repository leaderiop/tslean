---
id: T-P5-16
title: "EL-COMP-011 §10 states the Lean oracle's answer for an Effect function (T-P5-14's encoding)"
phase: P5
lane: adapters
status: done
owner: wf110-impl-T-P5-16
claimed_at: 2026-12-18T05:49Z
size: S
priority: normal
depends_on: [T-P5-14, T-P6-72]
human_gate: null
touches:
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
ccr: CCR-EL-338
---

# T-P5-16 — EL-COMP-011 §10 states the Lean oracle's answer for an Effect function

> **Status:** `review` · **Size:** S · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-14](T-P5-14-effect-oracle-answer.md), [T-P6-72](../../P6-generality/tasks/T-P6-72-port-operation-contract.md)

## Goal

EL-COMP-011 §10 no longer says that the DRT oracle refuses every position holding an Effect value: it states, by reference to EL-COMP-009 §7, that the oracle answers an Effect function's result (the services argument, the three-channel answer, the unscripted port call) and refuses an Effect value only where T-P5-14 still refuses it.

## Why

T-P5-14 had to record its two semantic decisions (stub reply sequences vs a pure `R`; the port-call log) in EL-COMP-009 §7 and EL-COMP-011 §10, but `spec/components/011-effect-adapter.md` is in the touches of T-P6-72 (claimed by wf105-impl-T-P6-72, amended in 20870165b) when T-P5-14 was claimed. PROTOCOL §6.3(c): T-P5-14 finishes without it and files this follow-up, which depends on both. The normative text lives in EL-COMP-009 §7 (T-P5-14's CCR); this task brings §10's sentence "An Effect value is no `tsl-value/0` value: the DRT oracle and the record codecs refuse a position that holds one" in line with it.

## Read first

- EL-COMP-009 §7 as T-P5-14 leaves it (the Effect request and answer forms, the two decisions)
- EL-COMP-011 §10 (the sentence above), `packages/translate/src/oracle.ts` (`effectOracleOf`)

## Deliverables

- EL-COMP-011 §10: the refusal sentence narrowed to the positions that still have no codec (an Effect value inside a record field, a parameter, a constant), and a pointer to EL-COMP-009 §7 for the answer form and the two decisions; a CCR (Change History of EL-COMP-011 and `spec/README.md`).

## Instructions

1. Reserve the next CCR-EL in the claim commit. Edit only the text; no code changes.

## Acceptance criteria

- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Do not restate the encoding in two places: EL-COMP-009 §7 is normative for the wire forms; §10 points to it.

## Out of scope

- Any change to the oracle or the DRT gate (T-P5-14, T-P5-11).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T14:00Z · wf105-impl-T-P5-14 · (new) → todo
- Did: filed from T-P5-14 (PROTOCOL §6.3(c), §6 step 5): `spec/components/011-effect-adapter.md` is held by the claimed T-P6-72; T-P5-14 records its decisions in EL-COMP-009 §7 and drops 011 from its touches. Added to T-P5-EXIT `depends_on`.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → exit 0
- Deviations: none
- Open: none
- Next: eligible once T-P5-14 and T-P6-72 are `done`.

### 2026-12-18T12:00Z · wf110-impl-T-P5-16 · claimed → in-progress → review
- Did: claimed in plan commit 04d3c20cd (CCR-EL-338 reserved; touches unchanged: both are files, no §5.1 glob). EL-COMP-011 §10 (revision 1.12): the sentence "An Effect value is no `tsl-value/0` value: the DRT oracle and the record codecs refuse a position that holds one" becomes the paragraph **The DRT oracle (T-P5-14, CCR-EL-338)**: an Effect function's result, and a module constant of Effect type, are answered by the run under a services script (success / typed failure / defect / unscripted port call); the wire forms and T-P5-14's two decisions (one reply per argument list; no port-call log) are only pointed to, normative in EL-COMP-009 §7.6 (Pitfall: no second statement of the encoding). The refusal is narrowed to what §7.6 "Still refused" and `packages/translate/src/oracle.ts` still refuse (`codecOf` `EFFECT_NO_CODEC` on a parameter / record field / element / constant whose type holds an Effect below its top level; `channelCodec` `EFFECT_DATA_NO_CODEC`; the port shape refusal; the backward-mode refusal). CCR-EL-338 prepended to the Change History of EL-COMP-011 and `spec/README.md` (revision 1.341).
- Acceptance:
  - `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `node spec/scripts/check-links.mjs` → exit 0 (288 active links OK); `node spec/scripts/check-ccr.mjs` → exit 0 (coverage OK)
  - `pnpm check` exits 0: deferred to §9 step 5 (or the §9.1 train); the diff is spec text only, no §7 exception (a)/(b)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0 (V11 glob warnings of other todo tasks only); `node scripts/check-plan.mjs --touches-diff T-P5-16` → exit 0 (3 changed paths, all inside its touches on main; the task file is its own). Pre-review gate: no `packages/*` file changed, so no package vitest suite applies; no check-step's input (refusal codes, TSIR, translator output, Lean) changes.
- Mutations (text-only task, the gates are the guards): CCR-EL-338 citation in EL-COMP-011 renamed → `check-ccr` FAIL ("CCR-EL-338 registered but never cited"), restored → OK. Probe: a broken target in the new EL-COMP-009 link is not reported by `check-links` (it checks no link inside `spec/components/`; observed, pre-existing scope of the gate, not changed here); the target `spec/components/009-drt-encoding.md` and its heading `### 7.6 Effect functions` (slug `76-effect-functions`) were checked by hand.
- Deviations: the Deliverables list "a constant" among the positions with no codec; on `main` (T-P5-14, `oracle.ts` constant branch) a module constant whose type IS `Effect<…>` is answered like a function's result, so the text says "a constant whose type holds an Effect inside another type" and names the answered constant explicitly. The narrowed list also names the two refusals §7.6 adds beyond the Deliverables (port shape, backward mode) and T-P5-18's `Option`/`Result` positions, so §10 claims no more than the code answers.
- Open: none.
- Next: reviewer (§9); train candidate.

### 2026-12-18T13:30Z · wf110-rev-T-P5-16 · review → in-progress (changes requested)
- Reviewed: diff `main...181eb0491` (3 paths, all inside touches on main: `check-plan --touches-diff T-P5-16` → exit 0; tracker diff empty). Acceptance re-run from the branch: `check-registries` → exit 0, `check-links` → exit 0 (288 links), `check-ccr` → exit 0 (331/331); `node scripts/check-plan.mjs` → exit 0. Probes: CCR-EL-338 renamed in `spec/README.md` → `check-ccr` exit 1 (killed), restored; a bogus target in the new EL-COMP-009 link → `check-links` still exit 0 (confirms the implementer's note: pre-existing gap of the gate, not this task's). Deviations 1 and 2 accepted (the Effect constant is answered on main: `oracle.ts` constant branch, `effectChannelsOf(c.type)`).
- Findings:
  - [ ] **§10 over-claims "only".** The new paragraph says the oracle refuses "only the positions EL-COMP-009 §7.6 still refuses" and then lists, for ports, only "a port whose operations are not required functions returning `Effect<A, E>` with no requirement of their own". `packages/translate/src/oracle.ts#portsOf` also refuses, with tests pinning each reason in `packages/translate/test/effect-oracle.test.ts` (lines 146-158): (a) a requirement `R` that is not a services record ("the requirement `R` is not a services record"); (b) an optional port ("the port `P` is optional"); (c) a port that is not an operations record; (d) an operation that IS a required function returning `Effect<A, E>` with no requirement but has a rest parameter ("has a rest parameter"). (a)–(c) are not "a port whose operations are …", and (d) satisfies the stated admission condition yet is refused, so the text names positions as answered that the code refuses (contrary to the handoff's "§10 claims no more than the code does"). Fix: replace that clause with a non-enumerating one, e.g. "a requirement `R` or a port shape the oracle does not admit (EL-COMP-009 §7.6: a services record of required, non-optional ports, each an operations record of required functions with no rest parameter returning `Effect<A, E>` with no requirement of their own)", or simply "a services record or port shape EL-COMP-009 §7.6 does not admit", so the list neither restates nor contradicts §7.6 (Pitfall) and stays true when T-P5-21 (claimed; `oracle.ts`, port records with a data field) widens the admitted port shape. Mirror the wording in the CCR-EL-338 rows of EL-COMP-011 and `spec/README.md`. Re-run the three spec gates.
- Mutations (reviewer, independent): 1 run, 1 killed (CCR rename → check-ccr); link-target probe not caught by check-links (pre-existing gate scope).
- baseline-only: n/a (no full gate: changes requested).

### 2026-12-18T14:30Z · wf110-impl-T-P5-16 · in-progress → review
- Fixed:
  - [x] **§10 over-claims "only".** EL-COMP-011 §10 *The DRT oracle* no longer says the oracle refuses "only the positions EL-COMP-009 §7.6 still refuses" nor enumerates the admitted port shape: it now reads "refuse, with a reason, every Effect position §7.6 does not answer: …; a requirement `R` or port shape EL-COMP-009 §7.6 does not admit; and a backward-mode Effect function". The non-enumerating clause covers all four `oracle.ts#portsOf` refusals the reviewer named (R not a services record, optional port, port not an operations record, rest parameter), restates nothing of §7.6 (Pitfall) and stays true when T-P5-21 widens the admitted port shape. Wording: "a requirement `R`" rather than the suggested "a services record", so case (a) (an `R` that is no services record at all) is named literally. The same wording replaces "an unadmitted port shape" / the enumerated port clause in the CCR-EL-338 rows of EL-COMP-011 (Change History 1.12) and `spec/README.md` (1.341; no revision bump: same CCR, unmerged).
- Acceptance:
  - `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `node spec/scripts/check-links.mjs` → exit 0 (288 active links OK); `node spec/scripts/check-ccr.mjs` → exit 0 (331 registered, 331 cited)
  - `pnpm check` exits 0: deferred to §9 step 5 (or the §9.1 train); spec text only, no §7 exception
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (756 tasks valid, warnings only: stale tracker on the branch by design, V11 globs of other todo tasks); `node scripts/check-plan.mjs --touches-diff T-P5-16` → exit 0 (3 paths, all inside touches on main). Pre-review gate: no `packages/*` file changed; no check-step input changes.
- Mutations: CCR-EL-338 renamed in EL-COMP-011 → `check-ccr` exit 1 ("CCR-EL-338 registered but never cited"), restored → exit 0.
- Load: 17.39 21.72 18.42 at the gates.
- Open: none.
- Next: reviewer (§9 re-review of the finding); train candidate.

### 2026-12-18T15:30Z · wf110-rev-T-P5-16 · review → review (approved (train))
- Re-review of the finding (diff `main...49e5f4d39`): [x] fixed. §10 no longer says "only" and no longer enumerates the admitted port shape; "a requirement `R` or port shape EL-COMP-009 §7.6 does not admit" covers the four `oracle.ts#portsOf` refusals (R not a services record, optional port, port not an operations record, rest parameter) and stays true if T-P5-21 widens §7.6. The remaining list matches §7.6 *Still refused* (`EFFECT_NO_CODEC`, `EFFECT_DATA_NO_CODEC` on a channel and a port operation's channel, backward mode); the encoding is pointed to, not restated (Pitfall). Deviation ("a requirement `R`" over the suggested wording; README revision kept 1.341 for the same unmerged CCR) accepted. Tracker diff empty; 3 paths, all inside touches on main.
- Acceptance (re-run on the branch and again on the rebased tree): `check-registries` → exit 0; `check-links` → exit 0 (288 links); `check-ccr` → exit 0 (331 registered, 331 cited).
- Mutations (reviewer, independent): CCR-EL-338 row removed from `spec/README.md` → `check-ccr` exit 1 ("cited but not in the Document History register"), killed; CCR-EL-338 citations removed from EL-COMP-011 → `check-ccr` exit 1 ("registered but never cited"), killed. 2/2 killed, restored.
- Pre-merge gate (rebased onto main c8a235c33): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P5-16` → exit 0; no `packages/*` file changed (no package suite), no check-step input changed. R4: no regenerated artifact listed (n/a). No §8.1 hub held. Not a solo exception (spec text only, not an exit task).
- Load: 14.72 20.35 18.26.
- baseline-only: n/a (full gate is the train's, §9.1).
- Verdict: approved (train)
train: ready

### 2026-12-18T16:30Z · wf110-rev-T-P5-16 · review → review (approved (train), re-board)
- Context: train wf110-train-1 ran T-P5-16 green below the culprit T-P5-21 (231319901, on the T-P5-21 branch, not main); per §9.1 step 5 the green prefix boards the next train. The implementer (wf110-impl-T-P5-16) made no change (accepted: a new implementer entry would push `train: ready` off the end of the handoff). Re-reviewed independently on the tree rebased onto main ca1926fb6 (main moved by 2 plan commits only: T-P5-21 and T-P6-73 task-file amendments, no overlap).
- Diff `main...HEAD`: 3 paths (task file, `spec/README.md`, `spec/components/011-effect-adapter.md`), all inside touches on main (`check-plan --touches-diff T-P5-16` → exit 0); tracker diff empty. Text re-checked against EL-COMP-009 §7.6 *Still refused* and `packages/translate/src/oracle.ts` on main (`EFFECT_NO_CODEC`, `EFFECT_DATA_NO_CODEC` on a channel and a port operation's channel, backward-mode refusal, `portsOf` shape refusals covered by "a requirement `R` or port shape EL-COMP-009 §7.6 does not admit"); encoding pointed to, not restated (Pitfall); link anchor `#76-effect-functions` matches the heading "### 7.6 Effect functions".
- Acceptance (rebased tree): `check-registries` → exit 0 (5 registries OK); `check-links` → exit 0 (288 links); `check-ccr` → exit 0 (331 registered, 331 cited).
- Mutations (reviewer, independent): CCR-EL-338 in the README row renamed to CCR-EL-998 → `check-ccr` exit 1 (killed); CCR-EL-338 citations removed from EL-COMP-011 → `check-ccr` exit 1 ("registered but never cited", killed); link anchor changed to `#99-nope` → `check-links` exit 0 (survivor: pre-existing gate scope, it checks no anchor inside `spec/components/`; anchor checked by hand). 2/2 gate mutations killed, restored.
- Pre-merge gate (rebased onto main ca1926fb6): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (756 tasks valid, warnings only: stale tracker on the branch by design, V11 globs); no `packages/*` file changed (no package suite), no check-step input changed. R4: no regenerated artifact listed (n/a). No §8.1 hub held. Not a solo exception.
- Load: 8.32 11.17 16.09.
- baseline-only: n/a (full gate is the train's, §9.1).
- Verdict: approved (train)
train: ready

### 2026-12-18T08:55Z · wf110-train-2 · review → done
- Merge train wf110-train-2 (§9.1), carrying T-P6-73, T-P5-16, T-P5-21 in that order onto `main` 58b3e4776; this agent reviewed none of them.
- Stack position 2: on T-P6-73. Append-only conflict in `spec/README.md` (Change History cell and Revision) in the rebased forms of 82448be66 and 206282a33, resolved by the train per §9.1 step 2: both entries kept in stack order, T-P5-16's CCR-EL-338 entry renumbered 1.341 → 1.342 above T-P6-73's CCR-EL-340 (1.341), Revision 1.342; each such rebased commit message names the resolution (`T-P5-16: train wf110-train-2 resolves append-only conflict (spec/README.md)`); `check-registries`, `check-links`, `check-ccr` exit 0 (332 registered, 332 cited). The 'revision 1.341' in the implementer entry above now reads 1.342.
- R4 on the stack top (0be818523): `gen-tsir-goldens.mjs`, `gen-corpus-lean.mjs`, `tsl-census.mjs --corpus generality` → no diff (no regeneration commit; digest inputs unchanged, `verify.test.ts` green in the gate).
- full gate: train wf110-train-2, `pnpm check` on the stack top 0be818523 (detached worktree ../tsl-train-wf110-2): exit 0, run-check: all steps passed; vitest 3 failed | 17368 passed (17371), the 3 failures are the known baseline KNOWN-FAILURE evaluate-decision.differential tests only (baseline-only); no flake re-runs needed. Load during the run: 1-min 14.5-21.0 (loadavg samples 18.57 at start, 20.93, 19.43, 16.01, 15.84, 17.59, 15.20 at end). `main` did not move during the gate.
- Ticks the "`pnpm check` exits 0" acceptance line. Status: done; merged with `git merge --ff-only` in stack order.
