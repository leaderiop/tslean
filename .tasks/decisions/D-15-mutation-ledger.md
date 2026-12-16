---
id: D-15
title: "How is the Stryker ≥ 80 mutation gate (DoD merge-gate 45) met and measured, and where does its evidence live?"
status: decided
decided_by: "owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64): 3 proposers, 2 judges, synthesis, adversarial review, revision, under the owner's standing instruction (2026-12-02) that decisions are made by multi-agent panels on the owner's behalf and that quality comes before simplicity"
date: 2026-12-02
epics: []
adrs: []
reopens: ["T-P2-72 re-scope (2026-12-02): 'ten slices at ≥ 80 give the file ≥ 80 exactly'", "T-P2-70: `ignoreStatic` as the definition of translate's score", "T-P2-69 re-plan (2026-12-02): full run plus narrowed proofs as a composite acceptance"]
human_gate: null
---

# D-15 — The ≥ 80 mutation claim is a single-commit attestation, kept on an orphan ledger branch

> **Amended in part by [D-16](D-16-mutation-gate-scope.md) (2026-12-14):** for `@ts-lean/front` only, the exit binding of decision 12 and the work-unit acceptance of decision 1 are narrowed. Exits and releases need a scoped front-core attestation (decision 3 recorded scope, `.plan/mutation-scope.json#front-core`) plus a 100 % front refusal-guard census; front-rest is advisory. Stryker runs only on the runner. Decision 11 PR mode is runner-only. tsir and translate are unchanged; the threshold stays 80.

> Registers the orphan branch `mutation-ledger` as an evidence store, and `.reports/tsl/mutation/` as its regenerable local cache. The PROTOCOL §8 **Evidence** row names both since [T-P2-96](../../.plan/phases/P2-translator/tasks/T-P2-96-mutation-ledger-verifier.md)'s §5-locked plan commit of 2026-12-03 (made after `npx vitest run tests/check-plan.test.ts` passed on the amended text); the §8 row is the register, and this record is its rationale.

## Question

On 2026-12-02 the translate raise was organised as area tasks (T-P2-71..76) and ten line-range slices of `expr.ts` (T-P2-83..92), each accepted on a narrowed Stryker run under `ignoreStatic`. Their weighted mean was taken as the file's score, and a full package run plus narrowed proofs as the package's. The question put to the panel: is that measurement sound, and if not, how is the ≥ 80 gate met, measured and kept true on `main`, at a cost the shared machine can carry?

## Findings (measured against Stryker 10.1.1 and the reports on `main` @ c6ec02b7)

| Claim in the plan | Finding |
|---|---|
| Ten slices at ≥ 80 give `expr.ts` ≥ 80 exactly | **False.** `locationIncluded` mutates only nodes lying entirely inside a range. A mutant whose node crosses a cut (at least the `emitExprInner` body `BlockStatement`, lines 331-949) falls in no slice. Slices are also scored at different commits while `expr.ts` keeps changing, and the planned weights are instrumenter counts. |
| An incremental run of a test-only diff is exact | **False as written.** Stryker locates a test only by its start position and closes its range at the next test's start. Edits to module preludes, helpers, imports, `vi.mock` calls, fixtures and describe-level hooks are attributed to no test, so stale kills survive. |
| Source byte-equality catches incremental carry-over | **False.** `incremental-differ.js:130-155` pushes out-of-scope mutants with current, diff-shifted locations and current sources, so a stale status passes byte-equality and the key-set check. |
| `ignoreStatic` defines translate's score | **Unsound.** It drops 573 only-static translate mutants (`SCALARS`, `NUM_OP_TABLE`, facade `JS_KEY_*`, all of `lean-tokens.ts`). For hybrids, runtime-only activation builds load-time state with the original code and can give false kills. |
| T-P2-74 is at 76.6 % | **Stale.** The area2 report reads 88.91 % standard, 87.59 % strict full-denominator (2203/2515; 7 Hit-limit timeouts detected, 1 time-based at `stmt.ts:596` not). 1,920 of its 2,515 results were reused across commits, so it is not acceptance evidence. |
| T-P2-75 meets 80 | **No.** 95.75 standard, 78.72 full-denominator; 280 only-static mutants, 224 of them in `lean-tokens.ts`. |
| A full non-`ignoreStatic` translate run is affordable | **Not shown.** The T-P2-68/70 handoffs put it at about 150 machine-hours. A 7-day staleness bound is therefore not binding until measured (T-P2-99, T-P2-102). |

## Decision

1. **Work units and claims are different things.** Slices and areas stay as work units. Each is accepted on a **cold, non-incremental, narrowed run at its own head**, with a **strict full-denominator** score ≥ 80 over its enumerated mutants. That acceptance is progress evidence only. A file or package claim comes only from an **attestation**. (amended for front by D-16)
2. **Attestation.** One measurement of the whole package at one pinned commit C, made by a committed runner in a clean dedicated worktree, never in an agent session. Its input hash covers the package `src` and the `src` of its workspace dependencies; tests, test support and fixtures; vitest `setupFiles`, `globalSetup` and config; the stryker configs and the skip list; the committed equivalence register; the lockfile; the Stryker and Node versions.
3. **Shards and scope.** Every seeded run used as evidence (incremental, seeded re-run or shard) runs at **full-package mutate scope**, unless the manifest records a shard's exact scope and the verifier drops every mutant outside it before the merge. Merging is by mutant key (file, mutator, location, replacement). The merged key set must **equal** the enumeration at C made by a committed plan-only reporter (`onMutationTestingPlanReady`) with the real run's options.
4. **Seeded re-run primitive.** Missing mutants (seam or cut-spanning) are filled by an incremental run at C, at full scope, seeded with the merged report minus the target set R. The guarantee is a **superset of R**: the verifier checks every mutant of R executed, and every other mutant is byte-identical to the seed or recorded as re-executed. Exact `line:col` residual ranges are never used. The same primitive serves timeout re-confirmation, the audit phases B and C, and step 65 PR mode.
5. **Verifier.** A committed verifier refuses evidence unless: every `report.files` source and `testFiles` entry is byte-equal to `git show C:<path>`; every seeded run had full scope or its recorded shard scope was enforced; the mutant set equals the enumeration at C; the superset checks pass; the dry run was green; the profile is `audit`; versions and the input hash match; equivalents come only from the committed register; the recomputed full-denominator score is ≥ 80.
6. **Evidence store.** Evidence lives **only** on the orphan branch `mutation-ledger`: a gzipped full report plus a manifest (commit, input hash, versions, concurrency, sampled load, per-shard mutate scope, provenance chain, status counts, timeout split, the report's sha256). The runner writes only to that branch, never to `main` and never to task files, so PROTOCOL §5 and §11.9 need no amendment. Check steps read attestations from the ledger branch by commit and input hash; no attestation summary is committed to `main`. Local copies under `.reports/tsl/mutation/` (gitignored) are a regenerable cache, never the authority. Files under `.reports/tmp/` are never evidence.
7. **Incremental reuse (one rule).** Baseline B may seed head T only if B..T changes only the package's `*.test.ts` files, every changed hunk lies strictly inside the body of a single `test()`/`it()` call (TypeScript-AST parse of both sides), no test was added, removed or renamed outside that rule, and every other hashed input is identical. A test file with any hunk outside a test body loses its `testFiles` entry from the seed, so every mutant it killed re-runs. Any other change forces a cold run. Resuming an interrupted run at an identical hash is allowed. A sidecar plus a wrapper enforce it; agent judgement never does.
8. **Profiles.** `IGNORE_STATIC` becomes a profile table: `iterate` (`ignoreStatic`, work units only) and `audit` (the only profile the verifier accepts). Audit = Phase A (the iterate run) + Phase B (exactly the only-static mutants, `ignoreStatic` off, full reload) + Phase C (every hybrid mutant Phase A reported Killed or Timeout, re-confirmed with full activation; Phase A survivors stay survivors). Until the audit profile exists, every cited score is the **strict full-denominator** score: Ignored-static, missing, unregistered-equivalent and unconfirmed-timeout mutants count as undetected. DoD row 45 returns to "nothing excluded" through a CCR.
9. **Timeouts.** "Hit limit reached" counts as detected. A time-based Timeout counts as detected only if it times out again when re-run through the seeded primitive at 1-minute load ≤ 24 with `timeoutFactor` ×2, inside the attestation, before publication. A mutant killed only by a known-flaky test is re-verified the same way.
10. **Equivalent mutants** count as undetected in every cited score unless listed in the committed, §9-reviewed register `.plan/mutation-equivalents.json`, keyed by mutant key, pinned commit and source hash of the enclosing function, each with its reason. An entry whose source changed is void. More than 2 % registered equivalents per package stops for an owner decision (PROTOCOL §10). `// Stryker disable` stays forbidden without an owner decision.
11. **Staying true on `main`.** Step 65 PR mode is an early warning, not the claim: it selects every enumerated mutant overlapping a changed hunk (enclosing nodes included) plus the mutants the latest attestation's `killedBy` assigns to changed tests, support, fixtures or setup, and runs them through the seeded primitive. A continuous runner re-attests the newest `main` package by package in one §14 slot. A red attestation (< 80) makes the runner append a filing request to the ledger, which the orchestrator turns into a §5-locked plan commit; while red, a merge touching the package is admitted only if it is the remediation task (or named in its handoff), or its cold PR-mode run shows zero new survivors and it neither removes nor modifies a `killedBy`-relied test. Only a new attestation restores green. (amended for front by D-16)
12. **Staleness and exits.** The staleness bound is set from the measured audit-cycle projection (T-P2-99, T-P2-102; target 7 days), or, if it does not fit, escalated as owner gate **H-16** with the frozen-input exit procedure (an exit commit is valid when it equals an attested commit plus plan-only commits). It is never loosened silently. T-P2-EXIT, every later phase exit and every release require audit attestations of tsir, front and translate whose input hash equals the exit commit's. DoD row 45 and the trackers read "≥ 80 attested at `<sha>` (`<date>`); PRs since gated diff-scoped (early warning)", never a bare "≥ 80 on main". (amended for front by D-16)
13. **Cost at the root.** Profile first (T-P2-102); then only the changes the profile justifies (vitest-runner per-file coverage-copy fix, per-test time budget, front harness caching, TSIR-JSON fixtures for translate), each gated on identical mutant statuses at the same commit. Never sample, drop or weaken tests, and never lower the threshold.

## Rejected

- The slice weighted mean as the file or package claim (incomplete, instrumenter-weighted, mixed commits).
- Reuse allowed under in-scope `src` changes (unsound against `mutantCanBeReused`); the earlier "any `*.test.ts`-only diff" exactness rule.
- Source byte-equality as the carry-over check; claiming the seeded primitive re-tests exactly R.
- `file:start-end` hunk ranges in PR mode; exact `line:col` residual ranges.
- `ignoreStatic` as a score definition; handoff-only equivalents adjusting a score.
- A runner committing attestation summaries to `main` or auto-filing tasks (conflicts with §5, §11.9 and the closed D-11 class); a committed `.reports/mutation/` path (off the §8 EV register); a content-addressed store outside the worktrees.
- Reusing the resolved gate H-10 for runner hardware (the new gate is H-16).
- Binding a 7-day staleness bound before feasibility is measured; blocking every merge into a red package (deadlocks remediation).
- Editing the task files of claimed tasks (T-P2-72/74/75/76) on `main` (§6.3, §11.9); citing T-P2-74's incremental area2 score as acceptance.
- Excluding generated `--check`-pinned files such as `lean-tokens.ts` from the mutate scope; unconditional TSIR-JSON fixture migration; sampling, dropping slow tests or lowering the threshold.

## Consequences for the plan

- New tasks (all phase P2): T-P2-94 enumerator, T-P2-95 full-denominator scoring, T-P2-96 ledger, seeded primitive and verifier (amends PROTOCOL §8's EV row for this record), T-P2-97 exactness wrapper, T-P2-98 timeout re-confirmation, T-P2-99 static/hybrid pilot, T-P2-100 audit profile, T-P2-101 dedicated runner (PROTOCOL §14 slot), T-P2-102 cost profile, T-P2-103 coverage-copy fix, T-P2-104 per-test time budget, T-P2-105 TSIR-JSON fixtures (conditional), T-P2-106 front lib cache (conditional), T-P2-107 audit of done areas, T-P2-108 main-line enforcement, T-P2-109 equivalence register.
- Owner gate H-16 (runner hardware, frozen-input exit fallback), filed **Open**.
- Re-scoped (todo): T-P2-83..92, T-P2-64, T-P2-66, T-P2-69, T-P2-EXIT, T-P4-08.
- Claimed T-P2-72, T-P2-74, T-P2-75, T-P2-76 are not edited on `main`. The orchestrator delivers each amendment through the next spawned agent for that task, for a §6.3 amendment in the owner's worktree; §9 review checks it is present. If no owner session resumes, the task is released and re-claimed with the amended acceptance. T-P2-107 recomputes their strict score if they merge under the old acceptance.

## Verification

- T-P2-96's verifier rejects a carried-over stale Killed mutant from a narrowed seeded run, a report missing a cut-spanning mutant, and a handoff-only equivalent.
- T-P2-101: one end-to-end tsir attestation lands on `mutation-ledger` and the T-P2-96 check step verifies it from `main`.
- T-P2-69: a verified translate attestation ≥ 80 at its landing commit. T-P2-EXIT: attestations of tsir, front and translate whose input hash equals the exit commit's, checked by the T-P2-108 step.

## Open risks

| Risk | Mitigation |
|---|---|
| The audit cycle does not fit the staleness target on the shared machine. | T-P2-99 and T-P2-102 measure it first; if it does not fit, H-16 goes to the owner (dedicated hardware, or the frozen-input exit procedure). Never loosened silently, no phase dropped. |
| Stryker upgrades change incremental or instrumenter behaviour. | Versions are in the input hash; T-P2-103's equivalence comparison re-runs on every Stryker bump. |
| Registered equivalents creep. | §9 review per entry, source-hash pinning, the 2 % per-package owner stop. |

## Note (2026-12-16, D-20)

> Appended by the [D-20](D-20-front-core-cost-calibration.md) plan commit (owner-delegated agent panel, 2026-12-16); the text above is unchanged, and D-20 reopens no decision of this record.

- **Decision 13 pattern applied.** T-P2-160 (front harness: default-library filter in `project.ts`, one tsgo API session per worker in `tsapi.ts`) and T-P2-161 (optional killer-first vitest sequencer, mutation runs only) are admitted only on identical mutant statuses at one commit: a runner equivalence job of T-P2-151's scope at `ee7bf9f12c9f` plus the patch against report sha256 `e924ab14a8be939c43b0c3efbc16f349676ea936700251d1096faff8c96d5c65` (610 mutants), plus byte-equal TSIR goldens and the determinism check. A single status difference blocks the change (T-P2-161 is then dropped, not forced).
- **Decision 1 (work units)** is unchanged: D-20 decision 5's area acceptance by hand-verified kills is progress evidence, like every area result.
- **Decision 7** is used by T-P2-159's in-run budget: a run paused at its stop line resumes only at an identical input hash.
