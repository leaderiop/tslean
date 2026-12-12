---
id: T-P2-100
title: "Audit profile: replace the IGNORE_STATIC table with an iterate/audit profile table (Phases A, B, C at one commit, full scope)"
phase: P2
lane: process
status: done
owner: wf48-impl-T-P2-100
claimed_at: 2026-12-12T03:21:30Z
size: M
priority: normal
depends_on: [T-P2-99]
human_gate: null
touches:
  - "stryker.config.gate.mjs"
  - "stryker.config.mjs"
  - "scripts/check-steps/65-mutation.mjs"
  - "scripts/mutation-ledger.mjs"
  - "tests/mutation-gate.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-296
---

# T-P2-100 — Audit profile

> **Status:** `done` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 8. **§7 exception (a):** the diff touches `scripts/**` and the stryker configs, so this is a solo merge with the implementer's one full check. Reserve a CCR in the claim commit (DoD row 45).

## Goal

`IGNORE_STATIC` becomes a profile table with two entries: `iterate` (`ignoreStatic`, for work units only) and `audit` (the only profile the verifier accepts). Audit measures every mutant at one commit, at full scope, through the seeded primitive, in three phases.

## Why

D-15: `ignoreStatic` drops 573 only-static translate mutants and is not conservative for hybrids (runtime-only activation builds load-time state with the original code). The audit profile restores "nothing excluded" for the authoritative score without sampling.

## Read first

- D-15 Decision 8; T-P2-99's measurement table; `stryker.config.gate.mjs` (`IGNORE_STATIC`, `ignoreStaticFailures`, `consistencyFailures`); `scripts/mutation-ledger.mjs` (T-P2-96).

## Deliverables

- `stryker.config.gate.mjs`: `PROFILES = { iterate: {...}, audit: {...} }`; `consistencyFailures` covers the profile table (every measured package has a profile entry; unknown profiles rejected).
- `scripts/mutation-ledger.mjs`: the audit run = Phase A (the iterate run) + Phase B (exactly the only-static mutants, `ignoreStatic` off, full reload) + Phase C (every hybrid mutant Phase A reported Killed or Timeout, re-confirmed with full activation; Phase A survivors stay survivors), all at full scope at one commit, merged by key; the verifier rejects `iterate` reports as attestations.
- A CCR returning DoD row 45 to "nothing excluded" (`spec/process/definitions-of-done.md`, `spec/README.md` Change History).

## Instructions

1. Replace the table; keep T-P2-70's behaviour as `iterate`.
2. Implement Phases B and C on the T-P2-96 seeded primitive; the manifest records the phase of every result.
3. Tests first for the table and the verifier's profile check.

## Acceptance criteria

- [x] tests in `tests/mutation-gate.test.ts` cover the profile table, the three phases' merge, and the verifier's rejection of an `iterate` report — `npx vitest run tests/mutation-gate.test.ts`
- [x] `consistencyFailures` covers the profile table (test: a missing or unknown profile fails)
- [x] DoD row 45 says "nothing excluded" with a CCR; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- The runner (T-P2-101); raising scores (T-P2-64, T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-100"; record D-15.

### 2026-12-12T04:07Z · wf48-impl-T-P2-100 · in-progress → review
- Did:
  - `stryker.config.gate.mjs`: `IGNORE_STATIC` and `ignoreStaticFailures` replaced by `PROFILES = { iterate, audit }` (each `{ attestation, phases, packages: { tsir, front, translate: { ignoreStatic } } }`; `packages.<pkg>.ignoreStatic` is Phase A's setting, `translate: true` keeps T-P2-70's behaviour as `iterate`), `DEFAULT_PROFILE` (`iterate`), `PROFILE_SHAPES`, `RECONFIRM_PHASE`, `profileFailures` (unknown or missing profile, wrong phases or attestation flag, missing/unknown/malformed package entry, audit Phase A ≠ iterate run) and `ignoreStaticOf(pkg, { profile, phase })` (Phase A = table; B, C and `reconfirm` = false; throws on an unknown profile, unmeasured package, a phase the profile lacks, `reconfirm` outside the attestation profile). `consistencyFailures(root, profiles = PROFILES)` reports `profileFailures` with the skip-list failures.
  - `stryker.config.mjs`: `ignoreStatic: ignoreStaticOf(pkg, { profile: TSL_STRYKER_PROFILE || "iterate", phase: TSL_STRYKER_PHASE || "A" })`; an unknown profile fails the config.
  - `scripts/check-steps/65-mutation.mjs`: `strykerEnv` pins `TSL_STRYKER_PROFILE=iterate`, `TSL_STRYKER_PHASE=A` (step 65's runs are iterate, early warning); the only-static count reads `ignoreStaticOf`.
  - `scripts/mutation-ledger.mjs`: `auditTargets(report)` (B = Ignored with `STATIC_REASON`; C = `static: true` and Killed/Timeout; survivors stay survivors), `auditRuns(options)` (Phase A = cold run with `TSL_STRYKER_PROFILE=audit, TSL_STRYKER_PHASE=A`; when it set `ignoreStatic`, Phase B and Phase C each one `seededRerun` at full scope seeded from the merge of every earlier run, env phase B/C so `ignoreStatic` is off; empty phases not run; the phase is stamped on each returned run), `phaseOf`, `resultPhases` (the phase of every run and every result: a seeded run produces only its `executed` keys; the manifest gets `phases`), and `auditFailures` in verify's existing `profile` clause (no new clause, `VERIFY_CLAUSES` unchanged): phases known and in order A → B → C → reconfirm, B and C at most once, only a run recorded `phase: "A"` may set `ignoreStatic` (the old message otherwise), Phase A runs agree on it, B/C present iff their target set is non-empty and Phase A set `ignoreStatic`, each a full-scope seeded run seeded from every earlier run with targets exactly `auditTargets(Phase A)`, and no merged mutant still Ignored for the `ignoreStatic` reason. `reconfirmTimeouts` runs its re-run as the `reconfirm` stage (`TSL_STRYKER_PROFILE=audit`, `TSL_STRYKER_PHASE=reconfirm`, so full activation) and stamps that phase; its run function is injectable (`options.seeded`) like `auditRuns`'. `workerEnv` drops the caller's `TSL_STRYKER_PROFILE`/`TSL_STRYKER_PHASE` (only the run's `extra` sets them). `verify` takes an optional `inputHash` function (tests inject one; the CLI and step 66 use the real one).
  - Spec (CCR-EL-296): DoD row 45 says "nothing excluded" (profiles, phases, verifier and consistency check), the planned-gates row likewise; EL-PROC-02 revision 1.116 and EL-00 revision 1.295 Change History entries.
  - `tests/mutation-gate.test.ts`: the T-P2-70 IGNORE_STATIC tests become profile-table tests; new describe "the audit profile" (21 tests): the table and `profileFailures` (every failure kind), the consistency check, `ignoreStaticOf`, `stryker.config.mjs` under each profile/phase (and the unknown-profile failure), `workerEnv`, `auditTargets`, a green A+B+C audit merged by key (5/6 detected, 0 Ignored), a Phase C reversal and a Phase B survivor, `resultPhases`/manifest, `auditRuns` with fake runs (env, targets, seeds with B's result in C's seed, phases stamped), the re-confirmation stage, and the verifier's rejections (iterate profile, unphased `ignoreStatic` run, missing B/C, wrong targets/seed/kind/order, twice, mixed A, B/C after a full-activation A, unknown/misplaced phase, forged still-Ignored merge). The file now runs one `git rev-parse HEAD` (header updated; it was already in `SPAWNING_TESTS`).
- Acceptance:
  - `npx vitest run tests/mutation-gate.test.ts` → exit 0, 64 passed (profile table, three phases' merge, verifier rejects an iterate report)
  - consistencyFailures covers the profile table: tests "rejects an unknown profile, a missing one…", "rejects a missing, unknown or malformed package entry…", "the consistency check (step 65, every pnpm check) reports a bad profile table…" → pass
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (261 links; 291 registered, 291 cited)
  - `pnpm check` exits 0 → reviewer's line, deferred to §9 step 5. Implementer's one full run under §7 exception (a) (`scripts/**`): `pnpm check` in the worktree → exit 0, "run-check: all steps passed", vitest 3 failed | 15624 passed, the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests (baseline-only: yes).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0; no generator output changes (no regenerated artifact touched).
- Pre-review gate: no `packages/<pkg>/` in the diff. Affected root vitest files: `npx vitest run tests/mutation-ledger.test.ts tests/mutation-timeouts.test.ts tests/mutation-runner.test.ts tests/mutation-enumerate.test.ts tests/mutation-equivalents.test.ts tests/mutation-incremental.test.ts tests/nightly-workflow.test.ts tests/mutation-gate.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts` → exit 0, 441 passed. Check-steps whose input changed, one module at a time: `65-mutation` exit 0 ("consistent for tsir, front, translate"); `66-mutation-attestation` exit 0 (re-verifies the existing tsir attestation at da5c014bbfb4 with the new verifier: ">= 80 attested … 85.49 %", so phase-less legacy evidence still verifies).
- Tree: b0b4be45a197f2f4a4bce6c8e008ce76560369db at 3bf75780 (handoff commit follows); base main 59503ad5.
- Baseline-only: yes (implementer's full run).
- Probes (implementer mutations, each a single replace, `npx vitest run tests/mutation-gate.test.ts`): 52 run, 52 killed, 0 survivors. profileFailures: unknown profile / missing profile / phases / attestation / packages-not-object / extra entry / missing entry / non-boolean / audit≠iterate drift / not-a-table → the four `profile table` rejection tests; `ignoreStaticOf`: `hasOwn` dropped ("toString"), unmeasured package, reconfirm outside audit, reconfirm returns table, phase membership, B/C keep ignoreStatic → the two `ignoreStaticOf` tests; config ignores phase env / profile env → "stryker.config.mjs takes ignoreStatic from …"; step 65 env not pinned → "runs Stryker with its break threshold at 0…"; static print guard inverted → "prints both scores…"; auditTargets reason / static / Timeout → "auditTargets: …"; phaseOf recorded phase → green audit test; phaseOf reconfirm default, resultPhases seeded counts all, manifest phases dropped → manifest test; unknown phase, misplaced reconfirm, mixed A, B/C after full A → "rejects Phases B or C after a Phase A that measured everything…"; ignoreStatic allowed anywhere / allowed by phaseOf, missing phase, still-Ignored check, auditFailures not called → "rejects an ignoreStatic run not recorded as Phase A…"; order, twice, kind/scope, seedFrom, targets → "rejects Phase B or C runs whose targets…"; expected targets without statics (first a survivor; killed after adding the full-activation-A acceptance), auditRuns early return, empty phase run → "auditRuns: a Phase A without ignoreStatic…"; auditRuns env, seed from A only (first a survivor; killed after the seed statuses were asserted), phase not stamped (A; B/C) → "auditRuns: Phase A cold, then B and C…"; workerEnv keeps shell profile → "the ledger's worker takes the profile…"; reconfirm env not audit, reconfirm phase not stamped → "the timeout re-confirmation after Phase C…"; verify ignores the inputHash option → green audit test. A third survivor (coldRun dropping its `phase` option) was removed by design: the callers (`auditRuns`, `reconfirmTimeouts`) now stamp the phase on whatever the run function returns, so `coldRun`/`seededRerun` are unchanged.
- Regenerated artifacts: unchanged (none listed).
- Flakes: none.
- Evidence: none new (T-P2-99's pilot `.reports/tsl/mutation-pilot/` is the cost basis); commits 24d645ac, 3bf75780.
- Deviations:
  1. The audit run is the API `auditRuns` in `scripts/mutation-ledger.mjs`; the runner (`scripts/mutation-runner.mjs`, T-P2-101, outside touches) still skips an `ignoreStatic` package. Filed T-P2-118 (plan commit on main, "plan(tasks): file T-P2-118 …"), and T-P2-69 now depends on it. Accepted as follow-up.
  2. `verify` gained an optional `inputHash` injection and `reconfirmTimeouts` an optional `seeded` injection, for in-process tests only (same power as the existing `readSource` option). Reviewer to judge.
  3. Phase-less runs: a run with no `phase` and no `ignoreStatic` is Phase A (or the re-confirmation run named by `evidence.reconfirmation`), so the runner's existing single-run tsir evidence and the existing ledger/timeouts fixtures verify unchanged; a run that sets `ignoreStatic` must be recorded `phase: "A"`.
  4. The audit's per-package entries duplicate the iterate ones (Phase A is the iterate run); `profileFailures` rejects any drift between them.
- Open: T-P2-118 (runner wiring). Translate audit cost per T-P2-99: Phase B ≈ 68 machine-h, Phase C ≈ 306 machine-h central (H-16 context, unchanged).
- Next: reviewer runs the solo §9 step 5 full gate (§7 exception (a)); spec/README.md Change History is append-only (CCR-EL-296 prepended at revision 1.295; T-P4-17 also edits it — keep both on rebase and re-bump).


### 2026-12-12T04:17Z · wf48-rev-T-P2-100 · review → in-progress (changes requested)
- Reviewed: branch head c4835651 against main d4391174 (diff vs Deliverables, Out of scope, D-15 decision 8, §7). Tracker diff empty; diff inside touches (7 touches + the task file); no leftover `IGNORE_STATIC`/`ignoreStaticFailures` reference in scripts, tests, packages or the stryker configs.
- Acceptance re-run from the worktree:
  - `npx vitest run tests/mutation-gate.test.ts` → exit 0, 64 passed
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (261 links; 291 registered, 291 cited)
  - `pnpm check` → not run (the review bounces before §9 step 5)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0 (652 tasks valid, stale-tracker warnings only).
- Pre-review gate: the 10 root mutation/plan vitest files (`tests/mutation-{ledger,timeouts,runner,enumerate,equivalents,incremental,gate}.test.ts`, `tests/nightly-workflow.test.ts`, `tests/vitest-projects.test.ts`, `tests/check-plan.test.ts`) → 441 passed; check-steps `65-mutation` exit 0, `66-mutation-attestation` exit 0 (tsir 85.49 % at da5c014bbfb4 still verifies). Load 12.5.
- Reviewer mutations (independent; each one replace, `npx vitest run tests/mutation-gate.test.ts tests/mutation-ledger.test.ts tests/mutation-timeouts.test.ts`): 24 run, 23 killed, **1 survivor**. Killed: C without `static`, C without Timeout, still-Ignored check off, seedFrom check off, order off-by-one, mixed-A check off, auditRuns seed from Phase A only, reconfirm env phase A, resultPhases seeded counts all keys, phaseOf no reconfirm default, ignoreStatic allowed in B, B/C twice allowed, misplaced reconfirm allowed, workerEnv keeps shell phase, ignoreStaticOf C keeps table, audit≠iterate drift unchecked, unknown profile accepted, step 65 phase not pinned, auditRuns no early return, targets check off, B/C after full-activation A allowed, manifest phases dropped, reconfirm outside attestation allowed. Test-fixture mutations (Phase A line 5 Timeout→Survived; Phase B report ignoreStatic true; Phase C targets + a survivor) → 9, 7, 8 tests fail.
- **Survivor:** `scripts/mutation-ledger.mjs` `auditFailures`, `if (run.kind !== "seeded" || run.scope !== "full")` → `if (run.kind !== "seeded")`: all tests pass. Not equivalent: a throwaway probe (a Phase B with `scope: [FILE]` and `config.mutate: [FILE]`, a recorded exact shard the `scope` clause accepts) verifies with no failure under the mutation and is refused only by this guard. D-15 decision 8 requires B and C "at full scope", so the guard is load-bearing and untested; the handoff's "kind/scope → killed" line covered the kind half only.
- Findings (changes requested):
  - [ ] Add a test in `tests/mutation-gate.test.ts` ("rejects Phase B or C runs whose targets, seeds, kind or order…" or its own) that a shard-scoped seeded Phase B (or C) run, e.g. `{ ...phaseB(), scope: [FILE], report: { ...phaseB().report, config: { ...phaseB().report.config, mutate: [FILE] } } }`, is refused with exactly `profile: the Phase B run phase-B must be a full-scope seeded run (the seeded primitive)`, and record the mutation `run.scope !== "full"` dropped → that test in the handoff.
- Deviations judged: 1 (runner wiring as T-P2-118, filed on main 7df08595, T-P2-69 depends on it) accepted: the runner is out of scope (T-P2-101) and outside touches. 2 (`inputHash`, `seeded` injection) accepted: test seams of the same power as `readSource`, defaults unchanged. 3 (phase-less run = Phase A or the named re-confirmation run; `ignoreStatic` requires a recorded `phase: "A"`) accepted: step 66 re-verifies the existing tsir attestation. 4 (audit packages duplicate iterate, drift rejected) accepted, killed by a mutation above. 5 (spec/README.md append-only cell shared with T-P4-17) noted for the rebase.
- Baseline-only: n/a (no full run). Flakes: none.
- Next: implementer adds the test and the mutation line, sets review; the next review repeats §9 steps 1–4 on the new diff, the finding's mutation, then the solo §9 step 5 (§7 exception (a): `scripts/**`).

### 2026-12-12T04:20Z · wf48-impl-T-P2-100 · in-progress → review
- Did: fixed the reviewer's finding. `tests/mutation-gate.test.ts`, test "rejects Phase B or C runs whose targets, seeds, kind or order are not the audit's": a seeded Phase B over an exact recorded shard (`{ ...phaseB(), scope: [FILE], report.config.mutate: [FILE] }`) produces no `scope:` failure (the scope clause accepts the shard) and exactly `profile: the Phase B run phase-B must be a full-scope seeded run (the seeded primitive)` (D-15 decision 8: B and C at full scope). No source change.
- Mutation (the finding's): `scripts/mutation-ledger.mjs` `auditFailures` `if (run.kind !== "seeded" || run.scope !== "full")` → `if (run.kind !== "seeded")`; `npx vitest run tests/mutation-gate.test.ts tests/mutation-ledger.test.ts tests/mutation-timeouts.test.ts` → 1 failed | 118 passed, killed by "rejects Phase B or C runs whose targets, seeds, kind or order are not the audit's". File restored (git diff of scripts/ empty). The earlier "kind/scope → killed" line covered the kind half; both halves are now killed.
- Acceptance:
  - `npx vitest run tests/mutation-gate.test.ts` → exit 0 (part of the run below)
  - `pnpm check` exits 0 → reviewer's line, deferred to §9 step 5 (§7 exception (a); the implementer's one full run is recorded in the 04:07Z entry, at 3bf75780; the diff since is one test assertion block).
- Pre-review gate: `npx vitest run tests/mutation-{ledger,timeouts,runner,enumerate,equivalents,incremental,gate}.test.ts tests/nightly-workflow.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts` → exit 0, 10 files, 441 passed (assertions added inside an existing test). No check-step input changed (test file only). Load 14.2.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0.
- Regenerated artifacts: unchanged. Flakes: none. Baseline-only: n/a (no new full run).
- Deviations: none new.
- Next: reviewer repeats §9 steps 1–4 on the new diff, then the solo §9 step 5 full gate.

### 2026-12-12T06:05Z · wf48-rev-T-P2-100 · review → done (approved, solo)
- Reviewed: the change since the 04:17Z request (one assertion block in `tests/mutation-gate.test.ts`, test "rejects Phase B or C runs whose targets, seeds, kind or order are not the audit's"; no source change), §9 steps 1-4 repeated on the new diff. Tracker diff vs main empty; diff inside touches (7 touches + the task file). Finding of 04:17Z resolved:
  - [x] shard-scoped seeded Phase B refused with exactly `profile: the Phase B run phase-B must be a full-scope seeded run (the seeded primitive)`, and the scope clause raises nothing for it.
- Acceptance re-run (rebased tree):
  - `npx vitest run tests/mutation-gate.test.ts tests/mutation-ledger.test.ts tests/mutation-timeouts.test.ts` → exit 0, 119 passed
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (261 links; 291 registered, 291 cited)
  - `pnpm check` → exit 0, "run-check: all steps passed"; vitest 1 file failed | 469 passed, 3 failed | 15624 passed, the 3 failures the KNOWN-FAILURE `evaluate-decision.differential` tests. Baseline-only: yes. Run once (solo, §7 exception (a): `scripts/**` and the stryker configs) on the tree rebased onto d4391174.
- Finding mutation: `auditFailures` `run.kind !== "seeded" || run.scope !== "full"` → `run.kind !== "seeded"` → 1 failed | 118 passed, killed by "rejects Phase B or C runs whose targets, seeds, kind or order are not the audit's". File restored.
- Reviewer probes of the new test: shardB without `scope: [FILE]` (full scope over a one-file mutate) → the scope-clause assertion fails (the shard really is an exact recorded one); shardB `mutate: [FILE, "x.ts"]` (inexact shard) → the scope-clause assertion fails. Both killed: the test pins the guard, not the scope clause.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0.
- Pre-merge gate: `npx vitest run tests/mutation-{ledger,timeouts,runner,enumerate,equivalents,incremental,gate}.test.ts tests/nightly-workflow.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts` → 10 files, 441 passed; check-steps `65-mutation` exit 0 ("consistent for tsir, front, translate"), `66-mutation-attestation` exit 0 (tsir 85.49 % at da5c014bbfb4 still verifies).
- Main moved during the full run (d4391174 → 923e080e: train wf48-train-1, T-P2-117 in packages/translate, T-P2-23 in proof/ and the digest, a SPAWNING_TESTS entry). None touches this task's files; rebased again and re-ran what they can affect here: typecheck exit 0, the 10 root vitest files above 441 passed (incl. `tests/vitest-projects.test.ts`), check-steps 65 and 66 exit 0, check-plan exit 0, front hygiene ok. Load 7.6.
- R4: no regenerated artifact listed; none changed. Flakes: none. Deviations: as judged at 04:17Z (all accepted); none new.
- train: solo (§7 exception (a)).

