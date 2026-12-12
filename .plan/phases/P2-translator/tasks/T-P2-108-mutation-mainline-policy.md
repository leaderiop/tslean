---
id: T-P2-108
title: "Main-line mutation enforcement over the ledger: red-package admission rule, staleness bound, attested phase exits and releases"
phase: P2
lane: process
status: in-progress
owner: wf48-impl-T-P2-108
claimed_at: 2026-12-12T04:51:09Z
size: L
priority: normal
depends_on: [T-P2-96, T-P2-99, T-P2-101, T-P2-102]
human_gate: null
touches:
  - "scripts/check-steps/67-mutation-policy.mjs"
  - "scripts/mutation-policy.mjs"
  - "tests/mutation-gate.test.ts"
  - "tests/fixtures/mutation-policy/**"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-298
---

# T-P2-108 — Main-line mutation enforcement policy

> **Status:** `todo` · **Size:** L · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 11 and 12. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check. Fallback: owner gate **H-16** (Open) if the projection does not fit the staleness target.

## Goal

Check steps over the `mutation-ledger` branch enforce: (a) the red-package admission rule, (b) the staleness bound, (c) audit attestations whose package input hash equals the exit commit's for phase exits and releases.

## Why

D-15 keeps the ≥ 80 claim true on `main` without deadlocking remediation: while a package is red, only its fix (or a provably harmless merge) gets in; a stale attestation is re-attested; an exit is valid only against an attestation of exactly its inputs. The panel rejected binding a 7-day bound before measuring feasibility (a full non-`ignoreStatic` translate run was about 150 machine-hours), and rejected blocking every merge into a red package.

## Read first

- D-15 Decision 11 and 12; T-P2-99's projection and T-P2-102's table; `scripts/mutation-ledger.mjs` and check-step 66 (T-P2-96); the runner's filing requests (T-P2-101).

## Deliverables

- `scripts/mutation-policy.mjs` and `scripts/check-steps/67-mutation-policy.mjs`:
  - (a) **red-package admission:** while a package's latest attestation is < 80, a merge touching its inputs passes only if it is the filed remediation task (or a task its handoff names as part of it), or its cold PR-mode run (T-P2-66) shows zero new survivors among the selected mutants **and** it neither removes nor modifies any test that the latest attestation's `killedBy` relies on. Only a new attestation restores green.
  - (b) **staleness:** the bound is set from the T-P2-99/T-P2-102 projection (target 7 days). If the projection does not fit, the step does not bind a bound; the handoff escalates to owner gate H-16 with the frozen-input exit procedure (an exit commit is valid when it equals an attested commit plus plan-only commits, so its package input hash equals the attestation's). A stale attestation produces a re-attestation filing request (the orchestrator files it under §5) and blocks phase exits. The bound is never loosened silently.
  - (c) **exits and releases:** T-P2-EXIT, every later phase exit and every release require an audit-profile attestation of tsir, front and translate whose package input hash equals the exit commit's (frozen-input procedure), checked mechanically against the ledger. A change to a workspace dependency's `src` marks every dependent's attestation stale.

## Acceptance criteria

- [x] tests in `tests/mutation-gate.test.ts` for the red-admit, red-reject, stale and exit-hash cases — `npx vitest run tests/mutation-gate.test.ts`
- [x] the handoff records the projection figures behind the chosen bound (or the H-16 escalation, with the figures that show it does not fit)
- [x] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` exits 0 on the branch
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- PR-mode selection itself (T-P2-66); the runner (T-P2-101); dedicated hardware (H-16).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-108"; record D-15.

### 2026-12-12T07:10Z · wf48-impl-T-P2-108 · in-progress → review
- Did: `scripts/mutation-policy.mjs` (the rules, pure parts exported) and `scripts/check-steps/67-mutation-policy.mjs` (prints, writes nothing). (a) red-package admission: for every task of base..HEAD (commit subject `T-…:`, else the branch's id; commits with neither are "unattributed") whose files touch a package whose latest re-verified attestation is red: admitted iff the task is the remediation (a task file at HEAD citing the runner's red filing request dir `filing-requests/<pkg>/red/<commit>/<hash>`) or a task id that task's handoff log names, or a cold PR-mode result at HEAD (`TSL_MUTATION_PR_EVIDENCE`, `tsl-mutation-pr/1`) with zero new survivors and no change to a test file holding a `killedBy`-relied test. An admitted merge leaves the package red ("stays red until a new attestation"). (b) staleness bound from the committed projection (below); stale-by-input lines name what changed (a workspace dependency's src marks every dependent stale). (c) exits (T-P2-EXIT and later phases, from the branch or a commit subject; `TSL_MUTATION_RELEASE=1` for a release): tsir, front, translate each need a green, audit-profile, intact attestation at HEAD's input hash, not older than a bound when one is bound; otherwise the step fails and prints a re-attestation filing request. 18 tests in a new describe block of `tests/mutation-gate.test.ts` (throwaway git repos with a hand-built `mutation-ledger`; the verifier is stubbed, step 66 covers it); 2 projection fixtures in `tests/fixtures/mutation-policy/`. DoD merge-gate row 52 + CCR-EL-298 (EL-PROC-02 1.117, spec/README 1.296).
- **Projection figures behind the bound (H-16 escalation, no bound bound):** `.reports/tsl/mutation-pilot/projection.json` (T-P2-99, at 715115e8; T-P2-102's cost profile feeds it): audit cycle of tsir + front + translate at one runner slot = 4,961.9 machine-h central (low 2,232.4, high 5,417.3); wall-days central 51.72 / 51.72 / 64.65 / 80.81 / 96.97 / 113.13 at load 20 / 30 / 40 / 50 / 60 / 70; low bracket 23.28 to 50.93; high 56.46 to 123.51. Per package (central): front 4,439 machine-h (46.25 to 101.18 wall-days), translate 519.4 (5.43 to 11.87), tsir 3.4 (0.04 to 0.08). Rule (`stalenessBound`): the bound is 7 only when the central cycle is ≤ 7 wall-days at every projected load; here the best case is 51.72 > 7, so no bound is bound, the step prints the H-16 escalation on every run (dedicated runner capacity, or the frozen-input exit procedure), and exits/releases are bound by input-hash equality alone. The bound is the target or none, never a larger number; a missing/unreadable projection fails the step. H-16 stays Open (owner gate; not decided here).
- Acceptance:
  - `npx vitest run tests/mutation-gate.test.ts` → exit 0 (in the 9-file run below); red-admit (remediation; named in handoff), red-reject (other task; no remediation filed; mention outside the handoff; unattributed commits on a detached stack; PR result with a survivor / not cold / other head / other package / bad format / relied test modified or removed), stale (bound vs none, 7-day edge, dependency src marks dependents stale), exit-hash (plan-only commits keep the hash; red, iterate, missing, broken, time-stale, input change; release; T-P1-EXIT and T-FLOW-EXIT not exits; T-PS-EXIT commit on a detached stack is one)
  - projection figures → above
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → exit 0 (tsir green at da5c014bbfb4, stale by input; front, translate no attestation; not an exit)
  - `pnpm check` exits 0 → the reviewer's line (left unticked). §7 exception (a) (`scripts/**`): implementer full runs 2: run 1 failed at check-step 11-dod-table ("check-step 67-mutation-policy.mjs has no DoD merge-gate row", DoD 17); fixed with row 52; run 2 (confirming the fix) at 173c07ac (tree 0939d892, base e226a44a) → exit 0, "run-check: all steps passed", vitest 1 file failed | 470 passed, 3 failed | 15646 passed, the 3 failures the KNOWN-FAILURE `evaluate-decision.differential` tests. Baseline-only: yes.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0 (warnings: the T-P0-74/T-P4-17 overlap, T-P2-108/T-P4-17 on spec/README.md (append-only Change History cell), stale tracker on the branch); `node spec/scripts/check-dod-table.mjs` (47 rows, 35 modules agree), `check-registries` exit 0, `check-links` 261 OK, `check-ccr` 292 registered, 292 cited.
- Pre-review gate: `npx vitest run tests/mutation-{gate,ledger,runner,incremental,timeouts,enumerate,equivalents}.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts` → 9 files, 441 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 66-mutation-attestation 67-mutation-policy 11-dod-table` → all ok. No package touched. Load 4.1.
- Implementer mutations (each one replace in place, `npx vitest run tests/mutation-gate.test.ts -t "main-line mutation policy"`, file restored): 36 run, 36 killed, 0 survivors. bound `<=`→`<` → "binds exactly the 7-day target…"; bound = projected figure → same; malformed-projection refusal off → same; missing projection → no bound instead of failure → "fails the step when the projection is missing"; time-stale `>`→`>=` and null-bound check off → "with a bound, an attestation older than it…"; deps src / attestation test files / shared config / reached packages / dependency graph not touching → "a merge that does not touch the red package passes; …" (and "marks every dependent's attestation stale"); handoff scope = whole file, handoff names ignored → "red-admit: a task the remediation's handoff log names…"; unattributed admitted → "judges each task of the range…"; relied tests ignored, PR survivors/cold/head/package/format/newSurvivors checks off → "red-admit by a cold PR-mode run…"; green also enforced → "a green latest attestation enforces no admission rule"; red never enforced → "red-admit: the remediation task…"; exit phases unrestricted, release ignored → "a release … T-P1-EXIT and epic exits are not"; exit profile/verdict unchecked, no re-attestation request, branch task ignored → "exit-hash: an input change after the attestation…"; exit integrity/time-stale unchecked → "exit-hash: a broken ledger entry…"; stale-by-input off, dependency reason lost → "marks every dependent's attestation stale…"; time-stale request not printed → "with a bound…"; step swallows an unreadable PR result → "the step fails on an unreadable TSL_MUTATION_PR_EVIDENCE"; status 0 with errors → "red-admit: a task the remediation's handoff log names…".
- Regenerated artifacts: none listed, none changed. Flakes: none.
- Deviations (for the reviewer):
  1. Touches amended (§6.3): `spec/process/definitions-of-done.md` (merge-gate row 52) and `spec/README.md` (CCR). DoD 17 / check-step 11 fails on a check-step without a row (found by full run 1). CCR-EL-298 reserved by plan commit e226a44a on main under the §5 lock (precedent 3f9df017, T-P0-74), since the claim commit had not reserved one. Both edits are append-only regions (§8); spec/README.md's Change History cell is shared with in-flight T-P4-17 (V9 warning only): on a rebase conflict keep both entries and re-bump the revision.
  2. "Touches the package" for admission is narrower than the input hash (which covers every tracked file outside plan/docs): its directory, transitive workspace-dependency `src`, the `src` of packages its files reach by a static relative import (translate reaches cli, drt, front, smt; front reaches cli, translate at HEAD), the attestation report's test files, and the shared Stryker/vitest configs, skip list, register and lockfile. Using the hash would make one red package block every code merge, the deadlock D-15 rejected; a miss is caught by the next attestation. Staleness and exits use the full input hash.
  3. The killedBy rule is applied per test file (any change to, or removal of, a file holding a relied test counts as modifying it): Stryker locates tests by start position only, so prelude/helper/hook edits change tests without touching their bodies (D-15 decision 7). Conservative: it can only refuse the PR-mode route, never admit wrongly.
  4. PR-mode evidence contract defined here: `TSL_MUTATION_PR_EVIDENCE` → `{ format: "tsl-mutation-pr/1", package, head, cold: true, selected, newSurvivors: [] }`. T-P2-66 (todo, out of scope) must emit it; until then a red package admits only its remediation.
  5. Remediation link: the orchestrator, when filing the task from a red filing request, writes the request's ledger dir (`filing-requests/<pkg>/red/<commit>/<hash>`) into the task file; the step reads task files at HEAD. A test pins that the runner's `requestDir` yields the same path.
  6. Exit context = branch `tsl/T-<P2|P3|P4|PS|P5|P6|P7|P8>-EXIT-…` or such an id as a commit subject in base..HEAD (so the train's detached stack and the solo reviewer's rebased branch both trigger it); releases via `TSL_MUTATION_RELEASE=1` (no release script exists yet). Epic exits (`T-<EPIC>-EXIT`) are not phase exits. Exits require green (≥ 80), not only an attestation, since the attestation's purpose is the ≥ 80 claim.
- Open: none filed. Note for T-P2-EXIT: with today's ledger (tsir only, front/translate unattested) its branch will fail step 67 until the runner attests all three at its input hash: that is the frozen-input procedure working, and H-16 (Open) is the owner's lever.
- Next: reviewer: §9 solo (§7 exception (a)); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` is empty.


### 2026-12-12T07:55Z · wf48-rev-T-P2-108 · review → in-progress (changes requested)
- Reviewed §9 steps 1–4 from the worktree at 4b7b0f62 (base e226a44a = main; no rebase needed). Load 2.7–4.4. No full check run (a bounce never wastes one, §9).
- Step 1: diff inside touches (the §6.3 amendment for DoD row 52 + CCR-EL-298 accepted: DoD 17 needs the row; both regions append-only). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations: 2 accepted (verified that `isInputPath` hashes every tracked file outside the plan and docs, so admission by hash would block every code merge); 3, 4, 6, 7 accepted; 5 is the root of finding 1 below.
- Step 2: `npx vitest run tests/mutation-gate.test.ts` → 1 file, 82 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → exit 0 ("run-check: all steps passed"; tsir green at da5c014bbfb4, stale by input; front and translate not attested; not an exit). Projection figures re-read from `.reports/tsl/mutation-pilot/projection.json` (715115e8): central 51.72–113.13 wall-days at load 20–70, 4,961.9 machine-h, low from 23.28, as the handoff says; no bound, H-16 escalation printed.
- Step 3 (independent probes; each a single in-place replacement, `npx vitest run tests/mutation-gate.test.ts -t "main-line mutation policy"`, restored): 15 run, 7 killed (reached-path dirname, ageInDays ceil, survivors >1, exit integrity `&&`, exit time-stale off, PS dropped from EXIT_PHASES, attestation testFiles ignored), 8 survived: M1 `--no-renames` → `-M` in rangeCommits; M2 step 67 `release: env.TSL_MUTATION_RELEASE === "1"` → `false`; M3 step 67 `base: env.TSL_MUTATION_BASE` → `undefined` (equivalent in production: evaluate falls back to process.env); M4 refused re-verification enforced as red; M6 per-commit branch-task fallback dropped; M11 remediation matched on any red request of the package; M15 latest-attestation broken check `||` → `&&` (info line only); M18 namedTasks leading boundary removed. Interface probe (throwaway repo, reviewer scratch `probe-churn.mjs`): finding 1 reproduced.
- Step 4 cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0; check-registries 0, check-links 0, check-ccr "292 registered, 292 cited", check-dod-table "47 merge-gate rows and 35 check-step modules agree".
- Findings (fix, then the next review repeats steps 1–4 and the solo full gate):
  - [ ] **1 (blocking): the remediation route deadlocks under the runner's re-attestation.** `evaluate` admits only a task that cites `redRequestDir(pkg, latest.commit, latest.inputHash)`, the latest attestation's exact request directory. But the input hash covers every tracked file outside the plan, so any task merge into `main` changes it, and the continuous runner (T-P2-101) re-attests and, while the package is still red, appends a NEW red request (`requestDir(pkg, "red", commit, hash)`, one per attestation). The filed remediation task cites only the old one, so its own merge is refused. Reproduced: tsir red at C1 (R1), T-P2-900 filed citing R1, an unrelated `T-P2-901` smt merge moves main to C2, the runner re-attests tsir red at C2 (R2 ≠ R1); then the branch `tsl/T-P2-900-fix` touching tsir gets `status 1`, "tsir is red: the merge is not admitted for T-P2-900: no remediation task cites the red filing request". This is the deadlock D-15 decision 11 exists to avoid. Fix: admit a task that cites the red request of ANY attestation in the package's current red streak (the red attestations after its last green one, in ledger order), not only the latest one, and keep a red request from before an intervening green attestation non-admitting. Add tests for both cases (the churn case above, and an older streak). Update deviation 5 and the module header to match.
  - [ ] **2: step 67's release wiring is untested (M2 survived).** Replacing `release: env.TSL_MUTATION_RELEASE === "1"` with `false` in `scripts/check-steps/67-mutation-policy.mjs` passes every test, so rule (c) for releases, whose only trigger is this env var, can be silently disabled. Add a test that runs `runPolicyStep` with `env: { TSL_MUTATION_RELEASE: "1" }` on an unattested repo and expects status 1 and three release errors (and status 0 without the variable).
  - [ ] **3: the `--no-renames` guard in `rangeCommits` is untested (M1 survived).** With rename detection `--name-status -z` emits three fields for an `R` entry and the pair parsing misreads the range. Add a test that renames (`git mv`) a killedBy-relied test file under the PR-mode route and expects the relied-test refusal.
  - [ ] **4 (minor test gaps; pin the chosen behaviour or justify equivalence in the handoff):** M6, an id-less commit on a `tsl/<id>-…` branch is attributed to the branch's task (e.g. a remediation branch commit without the `T-…:` prefix is admitted); M4, a latest attestation whose re-verification is `refused` is not enforced as red (state it and test it); M18, `namedTasks` does not read `XT-P2-901` as `T-P2-901`. M3 and M15 need no test (equivalent in production / info line only).
- Verdict: changes requested. baseline-only: n/a (no full check run). status: in-progress.
