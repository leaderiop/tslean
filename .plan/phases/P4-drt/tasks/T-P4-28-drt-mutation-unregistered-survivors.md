---
id: T-P4-28
title: "The full DRT mutation run exits 0 on main again: kill or register the 7 unregistered survivors"
phase: P4
lane: drt
status: review
owner: wf90-impl-T-P4-28
claimed_at: "2026-12-16T05:24:22Z"
size: S
priority: critical-path
depends_on: [T-P6-49]
human_gate: null
touches:
  - "scripts/drt-mutation.mjs"
  - ".reports/tsl/drt/mutation.json"
  - "tests/drt-mutation-survivors*.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-28 — Unregistered DRT mutation survivors on main

## Goal
`node scripts/drt-mutation.mjs` (the full run) exits 0 on main: each of the 7 survivors below is killed by a DRT input that tells the mutant apart from the original, or registered in `EQUIVALENT` with its argument.

## Why
The T-P2-139 reviewer (wave 85, 2026-12-16) found that the full run exits 1 on main. Each survivor reproduces on base 1541df812 without T-P2-139:
- `apps/group-by-head.ts#groupByHead`: `const+1:1`, `const-1:1`, `if-negate:1`
- `apps/json-parse.ts#entryCount`: `drop-right-and:0`
- `apps/json-parse.ts#scoreOf`: `const+1:0`, `const-1:0`
- `apps/number-guard-erasure.ts#isBoundedValue`: `drop-left-and:0`

PROTOCOL §9 has reviewers sample the DRT mutation run. A red full run hides new survivors.

## Read first
- `scripts/drt-mutation.mjs`: the header comment on survivors, `stillborn` and `EQUIVALENT` (around lines 70–90 and 221).
- The three app fixtures under `fixtures/apps/`.
- `git log` of those fixtures and of `packages/drt/src/arbitrary.ts` since the last green full run, to find what changed.

## Deliverables
1. For each survivor, either:
   - **(a) kill:** a generator or input change that reaches the distinguishing case, preferred; or
   - **(b) register:** an `EQUIVALENT` entry with a short argument about this corpus, for example the guard is unreachable for every value of the declared type.

   No blanket entries.
2. Regenerate `.reports/tsl/drt/mutation.json`.
3. A test that pins each kill, or that each `EQUIVALENT` claim is still needed (the existing stale-claim seam).

## Acceptance criteria
- [x] `node scripts/drt-mutation.mjs` exits 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5; solo merge, `scripts/**`)

## Pitfalls
- An `EQUIVALENT` entry is an argument about the code. If a short counter-input exists, the mutant is not equivalent.
- Changing the fixtures themselves changes what is being tested. Prefer generators and inputs.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 orchestrator: filed
- Filed from the T-P2-139 reviewer finding (wave 85).

### 2026-12-16T09:45Z · wf90-impl-T-P4-28 · in-progress → blocked
- Blocked (PROTOCOL §6.3(c)) on **T-P6-49**: the fix changes the normative text of the harness mutation check, EL-COMP-009 §8.7 (`spec/components/009-drt-encoding.md`: "runs the PR profile", "A survivor counts against the score unless…", the `uncompared` definition) and EL-BEH-006 (`spec/behaviors/006-p4-drt.md`: "measures that the PR profile catches…"). Both files are in the touches of T-P6-49 (claimed, wf88-impl-T-P6-49). **Unblocking condition:** T-P6-49 `done`. Then: a §6.3 plan commit adds `spec/components/009-drt-encoding.md`, `spec/behaviors/006-p4-drt.md`, `spec/README.md` (CCR Change History, append-only) and reserves the next CCR-EL (the branch's `vitest.config.ts` hunk is a `SPAWNING_TESTS` entry only, §8); rebase the branch onto main; write the spec text; regenerate `.reports/tsl/drt/mutation.json` by one full run on the rebased tree (T-P6-49 changes the DRT, so a report made now would be stale); `status: review`.
- Work done on branch `tsl/T-P4-28-drt-mutation-survivors` (worktree `../tsl-T-P4-28`), commits `e6d24c7d1`, `8fa1fb2bf`, all inside touches (`node scripts/check-plan.mjs --touches-diff T-P4-28` → exit 0):
  - **4 generator-power survivors killed by escalation** (`entryCount:drop-right-and:0`, `scoreOf:const±1:0`, `isBoundedValue:drop-left-and:0`): the distinguishing inputs (`"null"`, `{"score":null}`, value `+Inf` with a finite bound) are in each declaration's case stream but not in its first 200 cases (probe of `generateCases` at the default seed). A PR survivor is now judged again under the **nightly** profile (same seed, the stream extended to the nightly count; TSL-S3 is the nightly configuration, KPI-GATES P4 row 1), against an unmutated nightly run of the same modules; a kill there records `profile: "nightly"` and the PR run, totals count `killedNightly`; registered equivalences are escalated too, so a claim the nightly run refutes fails the run. Killed at nightly: `scoreOf` ok/ok case 334, `isBoundedValue` ok/ok case 315, `entryCount` outside-drift (`fail:unsupported` 0 → 20).
  - **3 `groupByHead` survivors registered in `EQUIVALENT`** (b): every path through the three sites calls the opaque external `ext_es_Map_prototype_get_*` (`groups.get(head)`), whose compiled default is `ExceptT.mk none` (`lean/TsLean/Result.lean`), so the oracle answers `none:external` for original and mutant alike; inputs with no non-empty tail never reach the sites (`TsLean.Array.slice` is total on integer bounds). They survive the nightly run too. T-P2-138 (interpret `Map#get`) makes them killable: the run then reports WRONG EQUIVALENCE CLAIM and the entries go; T-P2-138's touches are amended in this commit for that.
  - **An 8th survivor found on current main** (not in the T-P2-139 list): `policy-relationship-signature.ts#hasCustom:if-negate:0`, in a declaration the gate does not run (`notRun`: an `unknown` parameter has no tsl-value/0 codec, T-P0-45) and nothing calls. Not equivalent (the branches differ), not killable by any input: a coverage limit. Fixed by refining `uncompared` to the declaration for translator mutants (`declarationReachers`: the declaration and every corpus declaration whose body names it, transitively, as an over-approximating word match; `uncompared` when none of them has a compared case in the unmutated run).
- Evidence (worktree `.tmp/`, not committed):
  - full run on the first commit (`node scripts/drt-mutation.mjs --jobs 3`, ~4.5 h under load 30–67) → exit 1: `499 mutants: killed 361 (4 by the nightly profile), survived 1, equivalent 9, uncompared 121, outside-only 5, unreachable 2, stillborn 0, errors 0; score 99.72 %`; the one survivor was `hasCustom:if-negate:0`, wrongEquivalenceClaims 0, staleEquivalenceClaims 0 (`.tmp/full-run-1.mutation.json`);
  - after the declaration-level fix, the 8 ids with `--only` → exit 0: `killed 4 (4 by the nightly profile), survived 0, equivalent 3, uncompared 1`; the same 7 ids on the code before escalation → `killed 0, survived 7` (the escalation removed is the T-P2-139 reviewer's result).
- Implementer mutations (each → killing test in `tests/drt-mutation-survivors.test.ts`): escalated kill branch dropped → "killed by the nightly run…"; error branch dropped → "an error of the nightly run…"; nightly record dropped → "survived, outside-only or uncompared at nightly…"; declaration guard off → "no compared case among the reaching declarations…"; `every` → `some` → same; transitive closure removed → "a declaration is reached by itself and by every declaration naming it…"; left word boundary removed → "a name is matched as a whole word…"; right word boundary removed → "a declaration is reached…"; body end at `end`/`namespace` removed → "a name is matched as a whole word…". The escalation wiring in `main()` is shown by the `--only` runs above (removed = the pre-escalation result).
- Gates on the branch: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `npx vitest run tests/drt-mutation-post-state.test.ts` 45/45; `npx vitest run tests/drt-mutation-survivors.test.ts packages/drt/test/mutation.test.ts tests/vitest-projects.test.ts` 31/32, the one failure is the committed-report pin, which passes only after the report is regenerated (deferred, see unblocking). `pnpm check` exits 0: deferred (§7 exception (a) full run on the final tree, after the rebase).

### 2026-12-16T16:00Z · wf96-impl-T-P4-28 · blocked → in-progress
- Unblocked: T-P6-49 is `done`.
- The spec amendment planned in the previous entry is not possible now: `spec/components/009-drt-encoding.md`, `spec/behaviors/006-p4-drt.md` and `spec/README.md` are in the touches of **T-P6-63** (claimed, wf95-impl-T-P6-63, amended in 5260fa41c). PROTOCOL §6.3(c) forbids editing them; of its three options this task takes "file a follow-up task that depends on both": **T-P4-29** (spec text for the nightly escalation and the declaration-level `uncompared`), depends on T-P4-28 and T-P6-63, filed in this commit. Blocking again on T-P6-63 would hold T-RUN-07 and T-PIPE-11 (the RUN, PIPE and TRK epics). T-P4-28's acceptance does not need the spec text, so no CCR is reserved here.

### 2026-12-16T21:50Z · wf96-impl-T-P4-28 · in-progress → review
- Did: rebased `tsl/T-P4-28-drt-mutation-survivors` onto main `b3ae67868` (clean, no conflict; code unchanged from `e6d24c7d1`/`8fa1fb2bf`, now `c1732e82e`/`38d1e29c7`); regenerated `.reports/tsl/drt/mutation.json` by one full run on the rebased tree (`088c0f0c3`).
- **Deviation from the previous entry's plan (recorded in plan commit `b3ae67868`):** the spec text (EL-COMP-009 §8.7, EL-BEH-006) is not written here. The three spec files are held by T-P6-63 (claimed); PROTOCOL §6.3(c) forbids the edit, so this task took the option "file a follow-up task that depends on both": **T-P4-29** (depends on T-P4-28, T-P6-63; T-P4-EXIT depends on it). No CCR reserved (no spec change in this task).
- Acceptance:
  - [x] `node scripts/drt-mutation.mjs --jobs 3` (full run, profile pr, ~4.5 h at load 22–79) → **exit 0**: `499 mutants: killed 361 (4 by the nightly profile), survived 0, equivalent 9, uncompared 122, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %, kill rate 73.98 %`; `wrongEquivalenceClaims` 0, `staleEquivalenceClaims` 0. Nightly escalation of the 13 PR survivors: the 4 targets killed (`entryCount:drop-right-and:0` outside-drift `fail:unsupported` 0 → 20; `scoreOf:const±1:0` ok/ok case 334; `isBoundedValue:drop-left-and:0` ok/ok case 315); the 9 registered equivalences (3 `groupByHead` from this task, 6 older) survive the nightly run too. `hasCustom:if-negate:0` is `uncompared` (declaration level).
  - [ ] `pnpm check` exits 0 — reviewer's line (§9 step 5, solo). Implementer run under §7 exception (a) (`scripts/**`), once: `pnpm check` (worktree, load 22 at start) → **exit 0**, `run-check: all steps passed`; vitest `3 failed | 17015 passed (17018)`, the 3 failures are the known `evaluate-decision.differential` baseline tests. **baseline-only: yes.**
- Pre-review gate / cheap gates (rebased tree):
  - `npx vitest run tests/drt-mutation-survivors.test.ts tests/drt-mutation-post-state.test.ts packages/drt/test/mutation.test.ts tests/vitest-projects.test.ts` → before the report: 76/77 (only the committed-report pin fails, as expected); after it: **77/77**.
  - The diff touches no `packages/*`; no check-step reads `.reports/tsl/drt/mutation.json` (`grep -l 'drt/mutation\|drt-mutation' scripts/check-steps/*.mjs` → none).
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (738 tasks valid, 27 warnings, none for T-P4-28); `node scripts/check-plan.mjs --touches-diff T-P4-28` → exit 0 (3 changed paths besides this file, all inside touches on main; the `vitest.config.ts` hunk is a `SPAWNING_TESTS` entry only, §8).
- Implementer mutations: unchanged from the 09:45Z entry (9 mutations, each with its killing test in `tests/drt-mutation-survivors.test.ts`); the rebase changed no code.
- Reviewer notes: §9 DRT-mutation sampling exception applies (the diff changes `scripts/drt-mutation.mjs`), so the reviewer re-runs the full command. Solo merge (§7 exception (a)).
- Open: T-P4-29 (spec text). Next: T-RUN-07, T-PIPE-11 can proceed once this merges.
