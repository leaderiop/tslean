---
id: T-P4-28
title: "The full DRT mutation run exits 0 on main again: kill or register the 7 unregistered survivors"
phase: P4
lane: drt
status: done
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
- [x] `pnpm check` exits 0 (reviewer §9 step 5; solo merge, `scripts/**`)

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

### 2026-12-17T11:09Z · wf96-rev-T-P4-28 · review → in-progress
- Verdict: **changes requested** (one blocking defect in the new nightly escalation; the committed report must be regenerated after the fix).
- Step 1 (diff vs Deliverables / §7): diff is `scripts/drt-mutation.mjs`, `tests/drt-mutation-survivors.test.ts`, `.reports/tsl/drt/mutation.json`, the task file, and a `SPAWNING_TESTS`-only `vitest.config.ts` hunk. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P4-28` → exit 0. Deviation (spec text moved to T-P4-29 under §6.3(c)) **accepted**: T-P6-63 held the three spec files, and "file a follow-up that depends on both" is one of §6.3(c)'s options. The three `groupByHead` `EQUIVALENT` arguments were checked against `lean/TsLeanCorpus/Apps/GroupByHead.lean` (slice before the opaque `ext_es_Map_prototype_get_f5d10786`, `opaque` in `TsLeanCorpus/External.lean`) and **accepted**. The declaration-level `uncompared` rule: a probe over all 99 translator-mutant declarations against `.reports/tsl/drt/pr.json` shows every seed key `v:<module>#<decl>` is a DRT key, and the rule changes the outcome of exactly one declaration, `hasCustom` (not run: no oracle; no caller in the corpus). **Accepted.**
- Step 2 (acceptance, reviewer re-runs in full because the diff changes `scripts/drt-mutation.mjs`):
  - Rebased onto `39e394eb7`: `node scripts/drt-mutation.mjs --jobs 3` → exit 1: `499 mutants: killed 360 (4 by the nightly profile), survived 0, equivalent 9, uncompared 122, outside-only 4, unreachable 2, stillborn 0, errors 2`. The 2 errors were load artefacts (load 1 at about 400: "module did not load within 60000 ms", oracle out of step). Re-run alone (`--only` for both, load about 22) → exit 0, and both records are byte-identical to the committed report. Every other record matched the committed report.
  - `pnpm check` (rebased on `39e394eb7`, started at load 22.2) → **exit 0**, `run-check: all steps passed`; vitest `3 failed | 17059 passed (17062)`, and the 3 failures are the known `evaluate-decision.differential` baseline. baseline-only: yes. This run is void for the merge because of the finding below.
  - Main then moved to `66b292623` (T-P5-03b translates the Effect modules), and I rebased again. `--list` now enumerates **529** mutants; the committed report has 499, and 30 are new in authorization-service, decisions-fail-closed, ledger-service, payment-port, payment-service and service-port. The full run on this tree, `node scripts/drt-mutation.mjs --jobs 3`, → **exit 2**: `the UNMUTATED oracle fails the nightly gate; PR survivors cannot be escalated`, with `DIVERGENCE v:apps/ledger-service.ts#lookupBalance [ok/ok]`. The same nightly replay against the real oracle (`pnpm ts-lean drt --profile nightly --seed 1592606800 --cases 8621 --only v:apps/ledger-service.ts#lookupBalance`) → PASS, 8621/8621 agree. So the "unmutated" nightly baseline was not unmutated.
- Findings (checklist):
  - [ ] **F1 (blocking): the nightly baseline runs a stale mutant binary.** The nightly baseline is `drt(repo, root, base, modules, nightly)` in `main()`, and it runs with `--no-build` against `base/.lake/build/bin/tsl-oracle`. `base` is `trees[0]`, and corpus mutants run in it. `runMutant`'s `finally` restores the sources but does not rebuild, so the binary is the last mutant built in `base`. The PR baseline is not affected because it runs right after `build(base)`. Consequences: the run can exit 2 for no reason (seen above: the last mutant in `base` was a model or json-parse mutant), and worse, every nightly `outside-drift` judgement (for example the `entryCount:drop-right-and:0` kill) is made against a mutated baseline, so a nightly kill or miss can be wrong. **Deterministic repro:** `node scripts/drt-mutation.mjs --only 'apps/json-parse.ts#scoreOf:const+1:0' --only 'apps/json-parse.ts#settingsRetries:const+1:0' --jobs 1` → exit 2, `DIVERGENCE v:apps/json-parse.ts#settingsRetries … 8082 case(s)` in the "unmutated" nightly baseline. **Verified fix (probe copy, not committed):** add `if (!(await build(base)).ok) return 2` before the nightly-baseline `drt(...)` call. The same command then → exit 0: `killed 2 (1 by the nightly profile)`, `scoreOf:const+1:0` killed at nightly case 334. Pin the fix: record this two-mutant `--jobs 1` command as its killing run in the handoff, or make `main()`'s build/drt injectable and test that the nightly baseline follows a build of the unmutated tree.
  - [ ] **F2 (blocking, follows from F1): regenerate `.reports/tsl/drt/mutation.json`** with one full run on the tree rebased onto current `main` (≥ `66b292623`: 529 mutants). The committed report predates T-P5-03b, and its nightly `outside-drift` kill was judged against an unreliable baseline. Triage any survivor among the 30 new Effect-module mutants (kill or register per this task's Deliverable 1; if one is T-P5-03b's, file it).
  - [ ] **F3 (minor): survivor of a reviewer probe.** In `judgeCorpusRun`'s declaration-level check, `reaching.every((f) => f.ok + f.throw === 0)` → `reaching.every((f) => f.ok === 0)` survives `tests/drt-mutation-survivors.test.ts` (14/14). Add a case where the only reaching declaration has throw-only compared cases (`ok: 0, throw: n`): the mutant must be judged (`survived`), not `uncompared`.
- Step 3 probes (reviewer, independent; `tests/drt-mutation-survivors.test.ts` unless noted):
  - Killed: `reaching.length > 0 &&` guard added → "no compared case among the reaching declarations…"; `pr: pr.run` dropped → "killed by the nightly run…"; seed key dropped from `declarationReachers` → "a declaration is reached by itself…"; `private |partial …` prefix dropped in `declarationReachers` (line 799) → "a declaration is reached by itself…"; notRun reasons dropped → "no compared case…"; nightly `detail` dropped → "survived, outside-only or uncompared at nightly…"; declaration check disabled → "no compared case…".
  - Survived: F3.
  - Wiring probe (`--only scoreOf:const+1:0 --only hasCustom:if-negate:0`, with the escalation and the declaration list both disabled in a probe copy) → exit 1, `survived 2`: removing either wiring is caught by the full run.
- Step 4 cheap gates (rebased on `39e394eb7`): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (742 valid); `npx vitest run tests/drt-mutation-survivors.test.ts tests/drt-mutation-post-state.test.ts packages/drt/test/mutation.test.ts tests/vitest-projects.test.ts` 77/77.
- Flakes: the 2 mutation-run errors above (load about 400, both agree with the committed report when run alone at load about 22, §11.10); in `pnpm check`, `test-time-budget` over budget on `panic-survivors.test.ts`, within budget alone (load 16): load.
- Branch state: rebased onto `66b292623` (no conflict); the report is unchanged from the implementer's commit.
- Next: fix F1, add the F3 case, rebase, run the full `node scripts/drt-mutation.mjs` once on the final tree and commit the report, then the pre-review gate; `status: review`. Solo merge stays (§7 exception (a)).

### 2026-12-18T00:30Z · wf96-impl-T-P4-28 · in-progress → review
- Fixed every finding of the 11:09Z review. The branch is rebased onto main `32d81cf16` with no conflict. Commits: `b3a2cfe6a` (F1, F3), `b74898d45` and `8eee292d2` (the `model:nat-sub` claim text, see Deviation), `1a38e6f2a` (F2, the report). The two earlier report commits `4ddae943f` and `acb467205` are superseded by `1a38e6f2a`: main moved during each run.
- **F1 (fixed):** in `main()` of `scripts/drt-mutation.mjs`, the run now does `build(base)` before the nightly-baseline `drt(...)` call. A failed rebuild exits 2 (`does not rebuild for the nightly baseline`). `main(argv, deps)` gains the `deps.build` and `deps.drt` seams, and `runMutant` takes them as `tools`. The real ones are renamed `buildTree` and `drtRun`. The synthetic path keeps `buildTree`.
  - Pinned by the new `tests/drt-mutation-survivors-nightly-baseline.test.ts` (in-process, stubbed seams, light corpus root, nothing built or spawned). It is classified in `SPAWNING_TESTS`, because rule (d) flags its import of the script. That is a membership-only `vitest.config.ts` hunk (§8).
  - Its first test runs one translator mutant with `--jobs 1`. The mutant survives under PR and is escalated. The test checks that the nightly baseline ran in the first scratch tree against an oracle built from the unmutated sources, the same as the PR baseline's and not the mutant's. It also checks that the nightly mutant run is built from the mutated sources.
  - Its second test fails the rebuild and expects exit 2 before any nightly run.
  - The reviewer's repro on the rebased tree: `node scripts/drt-mutation.mjs --only 'apps/json-parse.ts#scoreOf:const+1:0' --only 'apps/json-parse.ts#settingsRetries:const+1:0' --jobs 1 --out .tmp/repro.json` → **exit 0**: `killed 2 (1 by the nightly profile)`, with `scoreOf:const+1:0` killed at nightly case 334 (the review saw exit 2 before the fix).
- **F3 (fixed):** in `tests/drt-mutation-survivors.test.ts`, the case "a reaching declaration whose compared cases all throw (ok 0, throw n) is compared: judged (survived), not uncompared".
- **F2 (fixed):** `.reports/tsl/drt/mutation.json` comes from one full run, `node scripts/drt-mutation.mjs --jobs 3`, on the tree rebased onto main `2ac497d72` (2026-12-17 19:24Z → 23:23Z, load 10–24) → **exit 0**: `551 mutants: killed 361 (4 by the nightly profile), survived 0, equivalent 9, uncompared 174, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %, kill rate 66.85 %`, with `wrongEquivalenceClaims` 0 and `staleEquivalenceClaims` 0.
  - Nightly escalation of the 13 PR survivors: the same 4 kills as before. `entryCount:drop-right-and:0` is an outside-drift kill (`fail:unsupported` 0 → 19, now judged against a rebuilt unmutated baseline). `scoreOf:const±1:0` are killed at nightly case 334 and `isBoundedValue:drop-left-and:0` at case 315. The 9 registered claims survive both profiles.
  - Triage of the new mutants: 52 new since the 499 report (30 from T-P5-03b in authorization-service, decisions-fail-closed, ledger-service, payment-port, payment-service and service-port, plus 22 in workflow-effect-rows). All 52 are `uncompared`, none survived: their declarations are Effect functions the gate lists under `notRun`, which T-P5-11 wires. None is killable today, so there is nothing to register and nothing to file: T-P5-11 and T-P5-19 already own the Effect run.
  - Every pre-existing mutant has the same status as in the `af576438e` full run (also exit 0, 551 mutants, same totals).
  - Main then moved to `32d81cf16`, which changes `packages/drt/src/arbitrary.ts`, `TsLean/Map.lean` and `SchemaStructWidening`. I rebased and checked:
    - `--list` gives the same 551 ids as the report.
    - The 13 escalated mutants were re-run with `--only` (each exact id, `--jobs 3`, out `.tmp/esc.json`) → exit 0, and all 13 records are **byte-identical** to the committed report.
  - Main is now at `f5b04da5a`. The reviewer's full re-run (§9, the diff changes `scripts/drt-mutation.mjs`) on the final tree is authoritative.
- **Deviation: the `model:nat-sub` claim.** T-P5-03b added a second `JsNum.sub` site, `transfer`'s `a.balance - amount` in ledger-service. The claim's old text said that `shapeOf` held the only site, which is now false. The site is **not** equivalent in general: with two accounts of the same name, the guard reads the first one's balance, and the debit can make a later one negative. It is unobservable only because the gate does not run Effect functions yet. I rewrote the claim to say exactly that, and it stays registered. Once T-P5-11 lets the gate compare `transfer`, a kill makes it a WRONG EQUIVALENCE CLAIM and fails the run, and the claim is then removed or narrowed to `shapeOf`. Reviewer: accept this, or ask for a different classification, such as a model-mutant counterpart of the declaration-level `uncompared` rule. That would be a follow-up.
- Acceptance:
  - [x] `node scripts/drt-mutation.mjs` exits 0: the full run above (exit 0 on `2ac497d72`, and on `af576438e` before it).
  - [ ] `pnpm check` exits 0: this is the reviewer's line (§9 step 5, solo). The implementer ran it once under §7 exception (a) (`scripts/**`), in the worktree on `32d81cf16` + branch, starting at load 16.6 → **exit 0**, `run-check: all steps passed`. Vitest: `3 failed | 17231 passed (17234)`. The 3 failures are the known `evaluate-decision.differential` baseline. **baseline-only: yes.**
- Pre-review gate and cheap gates (final tree):
  - `npx vitest run tests/vitest-projects.test.ts tests/drt-mutation-survivors.test.ts tests/drt-mutation-survivors-nightly-baseline.test.ts tests/drt-mutation-post-state.test.ts packages/drt/test/mutation.test.ts` → 80/80.
  - The diff touches no `packages/*`, and no check-step reads the report.
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → exit 0.
  - `node scripts/check-plan.mjs` → exit 0 (755 tasks valid).
  - `node scripts/check-plan.mjs --touches-diff T-P4-28` → exit 0 (6 changed paths, all inside its touches on main; the `vitest.config.ts` hunk is `SPAWNING_TESTS` only).
- Implementer mutations (new in this round):
  - nightly rebuild removed (`rebuilt = { ok: true }`) → "a PR survivor run in the first scratch tree is escalated, and the nightly baseline's oracle is built from the unmutated sources" fails.
  - rebuild-failure branch disabled (`if (false)`) → "the unmutated oracle that does not rebuild … stops the run (exit 2)" fails.
  - `f.ok + f.throw === 0` → `f.ok === 0` (the reviewer's F3 probe) → "a reaching declaration whose compared cases all throw …" fails.
  - The 9 mutations of the 09:45Z entry are unchanged.
- Flakes: none. Evidence (`.tmp/` in the worktree, not committed): `full-run3.log`, `full-run3-final.mutation.json`, `full-run2*.`, `esc.log`/`esc.json`, `repro.log`, `full-check.log`.

### 2026-12-18T04:25Z · wf96-rev-T-P4-28 · review → in-progress
- Verdict: **changes requested**. F1 and F3 of the 11:09Z review are fixed, and the full run is green and reproduces the committed report. Two guards of the new escalation in `main()` still have no killing test (§7 implementer mutations), and the committed report's `corpus` digest is from an older tree. All three fixes are in tests or the report; none changes `scripts/drt-mutation.mjs`.
- Step 1 (diff vs Deliverables / §7): rebased onto main `f5b04da5a` with no conflict. Main moved only by plan commits since `32d81cf16`, so the code tree is the implementer's final tree. The diff is `scripts/drt-mutation.mjs`, `tests/drt-mutation-survivors.test.ts`, `tests/drt-mutation-survivors-nightly-baseline.test.ts`, `.reports/tsl/drt/mutation.json`, the task file, and a `SPAWNING_TESTS`-only `vitest.config.ts` hunk (2 entries). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P4-28` → exit 0 (6 paths, all inside the touches on main).
  - The F1 fix (`build(base)` before the nightly-baseline `drt`, exit 2 on a failed rebuild) is correct. `runMutant`'s doc now states that the binary is not restored.
  - **Deviation 1 (`model:nat-sub` claim text): accepted.** `transfer`'s `a.balance - amount` (fixtures/apps/ledger-service.ts:66) is checked: the guard reads `lookupBalance`'s first match, and a later account of the same name can go negative, so the site is not equivalent. The new text says so, names why the gate cannot see it today (`transfer` is in `notRun`, Effect, T-P5-11), and names the tripwire (WRONG EQUIVALENCE CLAIM once it is compared). The record in both runs is `survived` at PR (1200 cases) and nightly (50850 cases). The tripwire fires only if T-P5-11's inputs produce a duplicate account name. Whoever reviews T-P5-11 should check that this claim is narrowed to `shapeOf` once `transfer` is compared.
  - Deviation 2 (several full runs while main moved): superseded by the reviewer's run below. Deviation 3 (`SPAWNING_TESTS` entry): accepted (§8, membership-only).
- Step 2 (acceptance; the diff changes `scripts/drt-mutation.mjs`, so the reviewer re-runs the full command):
  - `node scripts/drt-mutation.mjs --jobs 3 --out .tmp/rev-full.mutation.json`, on the rebased tree `f5b04da5a` + branch, from 2026-12-18 01:26Z to about 04:20Z at load 5–44 → **exit 0**. Summary: `551 mutants: killed 361 (4 by the nightly profile), survived 0, equivalent 9, uncompared 174, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %, kill rate 66.85 %`. `wrongEquivalenceClaims` 0, `staleEquivalenceClaims` 0. Nightly: the same 4 kills (`entryCount` outside-drift `fail:unsupported 0 -> 19`; `scoreOf:const±1:0` at case 334; `isBoundedValue:drop-left-and:0` at case 315). The 9 registered claims survive both profiles.
  - Compared with the committed report: the same 551 ids, and all 551 mutant records are byte-identical (`json.dumps(sort_keys)` per id: 0 differ). **The only difference in the file is the top-level `"corpus"` digest**: committed `93f218405b05aa45` (tree `2ac497d72`), and the final tree gives `c33ff911cfc452ec`. See F6.
  - `pnpm check`: not run. The outcome is not approve, so §9 step 5 does not apply.
- Step 3 probes (reviewer, independent; a detached probe worktree; `tests/drt-mutation-survivors-nightly-baseline.test.ts` + `tests/drt-mutation-survivors.test.ts`, 17 tests):
  - Killed:
    - rebuild moved after the nightly-baseline `drt` call → both nightly-baseline tests fail;
    - `return 2` after a failed rebuild dropped → "the unmutated oracle that does not rebuild…" fails;
    - `f.ok + f.throw === 0` → `f.throw === 0` → 3 tests fail.
  - **Survived (2):**
    - **P9:** the nightly-baseline guard `nightlyBaseline.report === null || nightlyBaseline.report.verdict !== "pass"` → `nightlyBaseline.report === null || false`. 17/17 pass.
    - **P2:** `build(base)` → `build(trees[trees.length - 1])`, which rebuilds the wrong tree when `--jobs` > 1. 17/17 pass, because both tests use `--jobs 1`, where the two are the same tree.
  - Both survivors are killable with the existing stubs. A throwaway probe test (not committed) killed each:
    - P9: the stub `drt` answers `verdict: "fail"` for the first nightly call, and the test expects exit 2;
    - P2: `--jobs 2`, and the test expects the nightly baseline's `builtFrom` to equal the PR baseline's in `pr[0].dir`. It fails on the mutant and passes on the branch.
- Step 4 cheap gates (rebased tree):
  - `pnpm typecheck:packages` → exit 0;
  - `node scripts/check-front-hygiene.mjs` → exit 0;
  - `node scripts/check-plan.mjs` → exit 0 (755 valid, 28 warnings, the stale-tracker warning expected on a branch);
  - `npx vitest run tests/vitest-projects.test.ts tests/drt-mutation-survivors.test.ts tests/drt-mutation-survivors-nightly-baseline.test.ts tests/drt-mutation-post-state.test.ts packages/drt/test/mutation.test.ts` → 80/80.
- Findings (checklist):
  - [ ] **F4 (blocking, §7 implementer mutations): pin the nightly-baseline verdict guard.** In `tests/drt-mutation-survivors-nightly-baseline.test.ts`, add a case where the stub `drt` answers a non-`pass` verdict, and a `report: null`, for the unmutated nightly baseline (the first `nightly` call). Expect exit 2, the `the UNMUTATED oracle fails the nightly gate` message, and no nightly mutant run. Reviewer mutation P9 must then fail it.
  - [ ] **F5 (minor): pin the rebuilt tree at `--jobs` > 1.** Add a run of the first test, or a new one, with `--jobs 2`. Assert that the nightly baseline runs in the PR baseline's tree, built from the same unmutated sources. Reviewer mutation P2 must then fail it.
  - [ ] **F6 (blocking): the committed report must come from the final tree.** `.reports/tsl/drt/mutation.json`'s `corpus` digest is `2ac497d72`'s (`93f218405b05aa45`); the tree that merges gives `c33ff911cfc452ec`. Every mutant record is otherwise identical. Commit the report of a full run on the final tree. The reviewer's run above is one: `/home/yopu/Project/Perso/tsl-T-P4-28/.tmp/rev-full.mutation.json`, exit 0, on `f5b04da5a` + this branch's script. Copy it if main's corpus inputs have not moved since; otherwise re-run. The committed-report pin test must still pass.
- Flakes: none (no test failure in steps 2–4).
- Next: F4–F6 are test and report changes only, and `scripts/drt-mutation.mjs` stays as it is. Then the pre-review gate, `status: review`. Solo merge stays (§7 exception (a)). Under §9 step 2, the next review re-runs the full command if the script changes; this run is the reference for the unchanged script.

### 2026-12-18T17:25Z · wf96-impl-T-P4-28 · in-progress → review
- Did: fixed F4, F5 and F6 of the 04:25Z review. Rebased three times with no conflict; the final base is main `9d093508a`. Commits: `79ad5ca5f` (F4, F5), `5265ee208` (the register after T-P5-11, see Deviation 1), `4298943a1` (F6, the report).
  - **F4 (fixed):** `tests/drt-mutation-survivors-nightly-baseline.test.ts`, `it.each(["fail", "null"])` "an unmutated nightly baseline that does not pass (report: %s) stops the run (exit 2) before any nightly mutant run". The stub `drt` answers the first nightly call with `verdict: "fail"`, or with `report: null`. The test expects exit 2, `the UNMUTATED oracle fails the nightly gate` on stderr, and the DRT calls `["pr", "pr", "nightly"]` (no nightly mutant run).
  - **F5 (fixed):** the same file, "with --jobs 2, the rebuilt tree is the one the nightly baseline runs in (the PR baseline's), from the unmutated sources". It runs two mutants (`bump:const+1:0`, `bump:const-1:0`) with `--jobs 2`, so each tree ends on a mutant build. It asserts that the PR baseline's tree ran one of the mutants, and that the nightly baseline runs in that tree with `builtFrom` equal to the PR baseline's and different from that mutant's.
  - **F6 (fixed, by a new run and not the reviewer's copy):** main's corpus inputs and gate had moved since `f5b04da5a` (T-P5-11, T-P6-72, T-P6-44, T-P2-163, T-P5-15, T-P5-20, then T-P5-21, T-P6-73, T-P5-12, T-P6-52, T-P5-17, T-P6-46). The committed report comes from one full run, `node scripts/drt-mutation.mjs --jobs 3 --out .tmp/full-run8.mutation.json`, on main `57cfc50e1` + this branch's final script (2026-12-18 13:39 → 17:37 CET, load 4–20) → **exit 0**. Result: `551 mutants: killed 413 (4 by the nightly profile), survived 0, equivalent 9, uncompared 122, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %, kill rate 76.48 %`, with `wrongEquivalenceClaims` 0, `staleEquivalenceClaims` 0 and `corpus` `09260e4eb1c41d03`.
    - Main then moved to `9d093508a`. That range has plan commits and T-P5-22 (spec) and T-P6-53. T-P6-53 changes only `packages/front/src/lower/receiver-mutation.ts`, `packages/translate/src/{builders,expr}.ts`, its tests and spec: no `lean/`, `fixtures/`, `.reports/`, `packages/drt` or `packages/cli/src` path.
    - The `corpus` digest on the final tree is still `09260e4eb1c41d03` (`digest(corpusFiles(root))`, `.tmp/digest.mts`). So this run is the final tree's run under the review's own rule.
  - Nightly escalation: the same 4 kills. `entryCount:drop-right-and:0` is an outside-drift kill (`fail:unsupported 0 -> 16`). `scoreOf:const±1:0` are killed at nightly case 334, and `isBoundedValue:drop-left-and:0` at case 315. The 13 escalated records' nightly case counts differ from the 13:28 run (`.tmp/full-run5.mutation.json`, base `4272e189c`), because the gate on main changed (T-P5-21, T-P5-12). Every status is the same.
- **Deviation 1 (the register follows T-P5-11; inside touches, `scripts/drt-mutation.mjs`):** T-P5-11 merged after the review, and the gate now runs Effect functions. The first full run on the rebased tree, `.tmp/full-run4.log` on `4272e189c`, **exited 1**:
  - **`model:nat-sub`: WRONG EQUIVALENCE CLAIM.** It is killed at `v:apps/ledger-service.ts#transfer` (`success/success`, case 73), the site the claim had already declared not equivalent. As the claim's own text prescribed, the entry is removed, and the mutant now counts as killed. The T-P5-11 reviewer note about narrowing this claim is therefore moot.
  - **`apps/workflow-effect-rows.ts#genRow:const+1:0` survived** PR (2400 cases) and nightly (87600 cases); `genRow` is now compared. Registered in `EQUIVALENT` with this argument:
    - `n > 100` versus `n > 101` differ only for `n` in (100, 101]. `n` is `lookup(key)` = `JsNum.mul key (int 10)` after `key <= 0`.
    - An `int` key gives a multiple of 10, NaN gives NaN, and an infinity stays an infinity. In each case both comparisons agree.
    - A `frac` key fails `nonIntegral` at `JsNum.le` (Num.lean:300) before the guard (outside). `JsNum.mul` with a `frac` also fails `nonIntegral` (Num.lean:130). An unsafe product fails `unsafeNumber` in both.
    - JavaScript's `10.1 * 10 === 101` distinguishes them, but that key is outside the model, so no compared input reaches the difference.
    - The other 6 `genRow` mutants are killed (`gt->ge` and `const-1` at key 10, n = 100), which shows the boundary is reached.
  - New tests in `tests/drt-mutation-survivors.test.ts`:
    - "the genRow claim names a current mutant, and the generated Lean it argues from still has that shape". It pins `lookup`'s `JsNum.le key (int 0)` before `JsNum.mul key (int 10)`, and `genRow`'s `n := yielded_15` and `JsNum.gt n (int 100)`.
    - "`model:nat-sub` has no claim once `transfer` is compared (T-P5-11): the committed report records it killed at transfer". It also checks that genRow is `survived` with its claim.
  - Reviewer: accept, or ask for a kill instead. A kill would need a generator for the model's integer keys that gives `n = 101`, and `n = 10·key` never does.
- Acceptance:
  - [x] `node scripts/drt-mutation.mjs` exits 0: the full run above (`.tmp/full-run8.log`, exit 0).
    - A targeted cross-check on the `d2dd28a2b` tree, `--only` every Effect module, `schema-*-widening` and `model:` (80 mutants, `.tmp/sub6.log`) → exit 0.
    - Its records match the 13:28 full run, except genRow's nightly case count, as explained above.
  - [ ] `pnpm check` exits 0: this is the reviewer's line (§9 step 5, solo). Under §7 exception (a) (`scripts/**`), the implementer ran it a second and last time, in the worktree on `9d093508a` + branch (17:39 CET, load 9.0) → **exit 0**, `run-check: all steps passed`. Vitest: `3 failed | 17443 passed (17446)`. The 3 failures are the known `evaluate-decision.differential` baseline. The `RangeError: Maximum call stack size exceeded` lines are the `asyncStack` behaviour fixture's expected output. **baseline-only: yes.**
- Tree: `b9ff4ce1cfded47d8f2f739681ef3d379ab0cf57` before this handoff commit; base `9d093508a`.
- Pre-review gate and cheap gates (final tree):
  - `npx vitest run tests/drt-mutation-survivors.test.ts tests/drt-mutation-survivors-nightly-baseline.test.ts tests/drt-mutation-post-state.test.ts packages/drt/test/mutation.test.ts tests/vitest-projects.test.ts` → exit 0, 85/85.
  - The diff touches no `packages/*`, and no check-step reads the report.
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → exit 0.
  - `node scripts/check-plan.mjs` → exit 0 (759 tasks valid, 19 warnings).
  - `node scripts/check-plan.mjs --touches-diff T-P4-28` → exit 0 (6 paths, all inside its touches on main).
- Implementer mutations (this round; each was hand-applied and then restored, and `git diff scripts/` was empty afterwards):
  - P9: `nightlyBaseline.report.verdict !== "pass"` → `false` → the `fail` case of "an unmutated nightly baseline that does not pass …" fails.
  - P2: `build(base)` → `build(trees[trees.length - 1])` → "with --jobs 2, the rebuilt tree is …" fails.
  - The `report === null` disjunct dropped (`false || report?.verdict !== "pass"`) → all 5 pass. This is equivalent: `undefined !== "pass"` holds, so a null report still exits 2.
  - `model:nat-sub` re-registered → "`model:nat-sub` has no claim …" fails.
  - The genRow claim removed → "the genRow claim names a current mutant …" and "`model:nat-sub` has no claim …" (its genRow expectation) fail.
- Regenerated artifacts: `.reports/tsl/drt/mutation.json` (from the full run). No D-11 artifact.
- Flakes: none.
- Evidence (worktree `.tmp/`, not committed): `full-run8.log`/`.mutation.json` (the committed report), `full-run4.log` (exit 1 before Deviation 1), `full-run5.*` (exit 0 on `4272e189c`), `sub6.*`, `full-check2.log`/`.exit`.
- Open: none.
- Next: the reviewer's §9 step 2 re-runs the full command (the script changed). If main's corpus moves again before the merge, re-check that the digest is `09260e4eb1c41d03`. Solo merge stays (§7 exception (a)).

### 2026-12-19T03:40Z · wf96-rev-T-P4-28 · review → done
- Verdict: **approved, solo** (§7 exception (a): the diff touches `scripts/drt-mutation.mjs`; `train: solo`). F4, F5 and F6 of the 04:25Z review are fixed.
- Step 1 (diff vs Deliverables / §7): the diff is `scripts/drt-mutation.mjs`, `tests/drt-mutation-survivors.test.ts`, `tests/drt-mutation-survivors-nightly-baseline.test.ts`, `.reports/tsl/drt/mutation.json`, the task file and a `SPAWNING_TESTS`-only `vitest.config.ts` hunk. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P4-28` → exit 0 (6 paths, all inside the touches on main).
  - **Deviation 1 accepted.** `model:nat-sub`: its claim had already declared the `transfer` site not equivalent and prescribed removal on a kill; the reviewer's runs record it killed at `v:apps/ledger-service.ts#transfer`. `genRow:const+1:0`: checked against `lean/TsLeanCorpus/Apps/WorkflowEffectRows.lean` (`lookup`: `JsNum.le key (int 0)` before `JsNum.mul key (int 10)`; `genRow`: `n := yielded_15`, `JsNum.gt n (int 100)`) and `lean/TsLean/Num.lean` (`le` fails `nonIntegral` on `frac`/`int`; `mul` on `frac` fails `nonIntegral` except against `int 0`, which `key <= 0` already sent to `NotFound`). An `int` key gives a multiple of 10, so `n > 100` and `n > 101` agree on every compared input. The argument holds, and a test pins the generated-Lean shape it rests on.
  - Deviations 2 and 3: superseded by the reviewer's own runs below.
- Step 2 (acceptance; the reviewer re-runs the full command because the diff changes `scripts/drt-mutation.mjs`, including the equivalence register):
  - `node scripts/drt-mutation.mjs --jobs 3` on main `9d093508a` + branch (2026-12-18 18:28 → 22:27 CET, load 9–34) → **exit 0**: `551 mutants: killed 413 (4 by the nightly profile), survived 0, equivalent 9, uncompared 122, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %`. Its report was **byte-identical** to the committed one (`cmp`).
  - Main then moved to `4dbb3f306`: T-P6-74 extracts `projectRec`/`project` in `apps/field-path-project.ts`, and T-P6-75 changes `lean/TsLean/Value.lean` and `TsLeanCorpus/External.lean`. `--list` now enumerates **600** mutants (49 new, all in field-path-project; none removed), and the corpus digest changed. A targeted run, `--only apps/field-path-project.ts` (71 mutants), → exit 0: all 71 are `uncompared` (no exported declaration of that module is compared).
  - **Reviewer full run on the rebased tree (F6 rule: the report comes from the final tree):** `node scripts/drt-mutation.mjs --jobs 3 --out .tmp/rev4-full.mutation.json` on `4dbb3f306` + branch (22:30 → 02:31 CET, load 7–30) → **exit 0**: `600 mutants: killed 413 (4 by the nightly profile), survived 0, equivalent 9, uncompared 171, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %, kill rate 70.12 %`; `wrongEquivalenceClaims` 0, `staleEquivalenceClaims` 0; corpus `27d3bc9b48cbc03a`. Against the implementer's report: the 49 new ids are `uncompared`; the 22 old field-path-project records differ only in the `detail` text (the module's new declarations in the reach list); every other record is byte-identical. Committed as `446ed6ef9` ("regenerate .reports/tsl/drt/mutation.json after rebase").
  - `pnpm check` (solo, §9 step 5) on `096f10f97` + branch, which has the same non-plan tree as `4dbb3f306` (started 02:33 CET at load 6.8) → **exit 0**, `run-check: all steps passed`. Vitest: `3 failed | 17502 passed (17505)`. The 3 failures are the known `evaluate-decision.differential` baseline. **baseline-only: yes.**
  - **Main moved during the check** to `9b05831f4`/`2397e991b`: T-P6-56 and T-P2-28 change `packages/drt/src/{arbitrary,compare}.ts`, `lean/TsLean/{Value,Oracle,Nullish}.lean`, the translator, front and tsir, but not `lean/TsLeanCorpus/**`. Rebased with no conflict. Under §9 step 3 ("re-run what the new commits can affect"; the task touches no package):
    - the corpus digest on the final tree is still `27d3bc9b48cbc03a`;
    - a fresh `ts-lean drt --profile pr` → PASS, 27604 cases. Its 142 per-function records (cases, distinctInputs, ok, throw, outside), `notRun` and `inputDomains` are identical to the committed `.reports/tsl/drt/pr.json`, so the PR case streams over the corpus did not change;
    - `--only` for the 9 registered claims, the 4 nightly kills and the 9 model mutants (22 ids, both PR and nightly profiles) → exit 0. All 22 records are **byte-identical** to the committed report;
    - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (759 valid); `npx vitest run packages/drt tests/drt-mutation-survivors.test.ts tests/drt-mutation-survivors-nightly-baseline.test.ts tests/drt-mutation-post-state.test.ts tests/vitest-projects.test.ts` → 573/573.
- Step 3 probes (reviewer, independent, hand-applied to `scripts/drt-mutation.mjs` and restored; `tests/drt-mutation-survivors-nightly-baseline.test.ts` + `tests/drt-mutation-survivors.test.ts`, 22 tests):
  - Killed:
    - `return 2` → `return 1` after the failing nightly baseline → both `it.each` cases fail;
    - nightly baseline run in `trees[trees.length - 1]` instead of `base` → the `--jobs 2` test fails;
    - nightly baseline run with the PR `args` instead of `nightly` → 4 tests fail.
  - Survived (1, not blocking):
    - passing `null` instead of `nightlyBaseline.report` to the nightly `runMutant` survives the unit tests, because the stubs do not check escalated statuses. With `null`, `judgeCorpusRun` returns `error` ("no unmutated run…") for every escalated mutant, so the full run (the acceptance command) would report 13 errors and exit non-zero. This wiring dates from the first round, and the first review already judged it covered by the full run.
- Step 4 cheap gates: as listed under the final rebase above; all green.
- Flakes: none.
- Note for T-P4-29 / T-P4-EXIT: the committed report records a moving target. Any merge that changes `lean/TsLeanCorpus/**`, `packages/drt` case generation or the gate makes it stale, and no check-step reads it. This review re-ran the full command twice because main moved under it.
- Merged solo (`train: solo`).
