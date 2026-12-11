---
id: T-P2-98
title: "Timeout re-confirmation inside the attestation: time-based Timeouts re-run through the seeded primitive at load ≤ 24, timeoutFactor ×2"
phase: P2
lane: process
status: done
owner: wf45-impl-T-P2-98
claimed_at: "2026-12-11T11:14:01Z"
size: M
priority: normal
depends_on: [T-P2-96]
human_gate: null
touches:
  - "scripts/mutation-ledger.mjs"
  - "tests/mutation-timeouts.test.ts"
  - "tests/fixtures/mutation-timeouts/**"
  - "stryker.config.gate.mjs"
  - "tests/mutation-ledger.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-98 — Timeout re-confirmation

> **Status:** `done` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 9. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.

## Goal

Before an attestation is published, every time-based Timeout is re-run through the seeded primitive at 1-minute load ≤ 24 with `timeoutFactor` ×2; only Hit-limit timeouts and timeouts that repeat count as detected, and a mutant killed only by a flaky-list test is re-verified the same way.

## Why

On a machine at load 20 to 70, a slow test looks like a non-terminating mutant. T-P2-74's area2 report holds one time-based timeout (`stmt.ts:596`) beside 7 Hit-limit ones. D-15 counts an unconfirmed time-based timeout as undetected.

## Read first

- D-15 Decision 4 and 9; `scripts/mutation-ledger.mjs` (T-P2-96: the seeded primitive, the manifest's timeout split); the flaky-test list used by §11.10 reviews.

## Deliverables

- `scripts/mutation-ledger.mjs`: a `reconfirmTimeouts` stage run inside the attestation before `publish`, recording in the manifest each re-run (mutant key, load samples, factor, outcome).
- Tests in `tests/mutation-timeouts.test.ts`.

## Instructions

1. Wait (re-checking `/proc/loadavg`) until the 1-minute load is ≤ 24 before the re-run; record the samples.
2. R = every time-based Timeout plus every mutant whose only killers are on the flaky list; run R through the seeded primitive at full scope with `timeoutFactor` ×2.
3. A repeat timeout (or a kill by a non-flaky test) is detected; anything else is undetected, and the manifest says why.

## Acceptance criteria

- [x] tests show the attestation is refused (not published) while any time-based timeout is unconfirmed
- [x] a repeated timeout counts as detected and a non-repeating one as undetected — test
- [x] a flaky-only kill is re-verified — test
- [x] `npx vitest run tests/mutation-timeouts.test.ts` green
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- The runner (T-P2-101); scoring (T-P2-95).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-98"; record D-15.

### 2026-12-11T11:30Z · wf45-impl-T-P2-98 · claimed → in-progress
- §6.3 scope amendment: `stryker.config.gate.mjs` (fullDenominatorScore gains an `unconfirmedKills` option, so a mutant still killed only by a known-flaky test after the re-run scores undetected without rewriting the stored merged report) and `tests/mutation-ledger.test.ts` (its `VERIFY_CLAUSES` pin gains the new `timeouts` clause). No claimed, in-progress or review task lists either path (checked 2026-12-11: T-P2-97, T-P2-100, T-P2-108, T-P2-114, T-P2-66 are todo). `vitest.config.ts` changes only by a `SPAWNING_TESTS` entry (PROTOCOL §8: no touch).

### 2026-12-11T13:20Z · wf45-impl-T-P2-98 · in-progress → review
- Did (`scripts/mutation-ledger.mjs`): the re-confirmation stage `reconfirmTimeouts(evidence, options)`: R = every time-based Timeout (not `Hit limit reached`) plus every mutant whose killers are all on the flaky list, from the merge of the evidence's runs (`reconfirmTargets`); R empty returns the evidence unchanged; otherwise it checks the checkout is the evidence's commit, waits until a 1-minute load sample is <= 24 (`waitForLoad`, 60 s between samples, no time limit, every sample recorded), and re-runs R through `seededRerun` at full scope, seeded from every earlier run, with `timeoutFactor` = 2 x the earlier runs' one (new `timeoutFactor` option of `seededRerun`/`seededOptions`, passed to the worker). The run is appended as `reconfirm-timeouts` with `evidence.reconfirmation = { run, loadLimit, loadSamples, factor }`. `attest(evidence)` = stage, then `publish`; CLI `attest <evidence.json>`.
- verify gains clause `timeouts` (after `superset`): with no re-confirmation run, any time-based Timeout or flaky-only kill refuses the evidence (so `publish` writes nothing); with one, it must be the last run, a full-scope seeded run seeded from every earlier run, with targets exactly R, timeoutFactor x2 the earlier runs' single factor, and a last load sample <= 24. Each mutant of R is judged from the re-run's own report (`judgeReconfirmation`): a repeat timeout (or a Hit-limit one) or a kill with a non-flaky killer is detected; anything else is undetected, with the reason. The judgement is `result.reconfirmation` and the manifest's `reconfirmation` (run, loadLimit, loadSamples, factor, timeoutFactor {base, rerun}, outcomes [{key, reason, before, after, detected, why}]); the manifest also records `kills.unconfirmed`. Scoring: repeated time-based timeouts are `confirmedTimeouts`; every mutant of the final merge still killed only by flaky tests is `unconfirmedKills`.
- `stryker.config.gate.mjs` (touch amended, see the entry above): `fullDenominatorScore` gains `unconfirmedKills` (a Killed mutant listed is undetected, counted in `kills.unconfirmed`; the standard score is unchanged).
- The flaky list: no committed list existed ("the flaky-test list used by §11.10 reviews" is only in handoffs). Deviation, kept inside touches: `FLAKY_TESTS` is a committed, file-granular constant in `scripts/mutation-ledger.mjs` built from the handoffs' recorded load flakes (front scale-sweep, translate scale-translate, smt check-isolation, cli oracle-build, cli drt), each with its source. File granularity is conservative (re-verifies more). Consequence, documented in the code: adding an entry makes verify refuse an older attestation that relied on that file without a re-run (re-attest). `verify`/`publish`/`readAttestation`/`reconfirmTimeouts` accept `flakyTests` for tests.
- Tests: `tests/mutation-timeouts.test.ts` (19 tests) on a real fixture, `tests/fixtures/mutation-timeouts/repo` (a `settle` whose mutants never settle a promise: real time-based Timeouts that repeat; a `double` tested only by the fixture's "flaky" file). Load-induced timeouts are not reproducible on demand, so the cold report is doctored as load would leave it (a survivor and a killed mutant made time-based Timeouts, a killed mutant's killer made the flaky test). Added to `SPAWNING_TESTS` (membership-only, PROTOCOL §8). `tests/mutation-ledger.test.ts`: the `VERIFY_CLAUSES` pin gains `timeouts`.
- Acceptance:
  - refused while unconfirmed → tests "verify refuses evidence holding time-based Timeouts with no re-confirmation run, and publish writes nothing", "the real cold run alone is refused too", "a flaky-only kill alone … is refused", "refuses a re-confirmation run that is not the one the stage makes" → pass
  - repeated timeout detected, non-repeating undetected → test "a repeated timeout counts as detected; a non-repeating one as undetected" → pass (real `settle` timeouts: `timed out again at timeoutFactor x2`; doctored survivor: `Survived in the re-run: the timeout did not repeat`)
  - flaky-only kill re-verified → test "a flaky-only kill is re-verified: …" → pass (`double` mutants: killed again only by the flaky file, undetected; the doctored one: killed by calc.spec, detected)
  - `npx vitest run tests/mutation-timeouts.test.ts` → exit 0, 19 passed (15.4 s)
  - `pnpm check` exits 0: left unticked for the reviewer. §7 exception (a) (the diff touches `scripts/**`): the implementer's one full run, detached in the worktree at f80433b8 → exit 0, 95 steps, `run-check: all steps passed`; vitest 15362 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` (ratchet: 0 unexpected), baseline-only: yes; load 5.2 at start, up to about 21 during.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 645 tasks valid (only the stale-tracker warning a branch has by design); no generator output can change (no regenerated artifact touched).
- Pre-review gate: no `packages/<pkg>` file changed. Affected vitest files: `npx vitest run tests/mutation-ledger.test.ts tests/mutation-gate.test.ts tests/mutation-equivalents.test.ts tests/mutation-enumerate.test.ts tests/vitest-projects.test.ts` → 5 files, 136 passed. Check-steps whose input changes: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 66-mutation-attestation 10-plan-lint` → all ok.
- Implementer mutations (each applied alone, `npx vitest run tests/mutation-timeouts.test.ts`; script in the private scratch dir), all killed: no-record time-based refusal removed → "verify refuses evidence holding time-based Timeouts…"; no-record flaky refusal removed → "a flaky-only kill alone…"; last-run check removed, full-scope/seeded check removed, seedFrom check removed, factor x2 check removed, load `>` 24 shifted to 25, empty-samples check removed → "refuses a re-confirmation run that is not the one the stage makes"; targets==R check removed → same + "the strict score counts exactly…"; repeat timeout judged undetected → "a repeated timeout counts as detected…"; Hit-limit branch removed, flaky-reason timeout judged detected → "judgeReconfirmation decides each re-run result"; non-flaky kill judged undetected → "a repeated timeout…"; flaky-again kill judged detected → "a flaky-only kill is re-verified…"; `killedBy.length > 0` removed → "judgeReconfirmation…"; `file@` boundary removed → "a test of a flaky-list file is flaky…"; gate ignores `unconfirmedKills` → "a flaky-only kill is re-verified…"; verify passes no `confirmedTimeouts` → "a repeated timeout…"; verify passes no `unconfirmedKills` → "a flaky-only kill…"; `waitForLoad` `<=` → `<` → "waitForLoad starts at once at load 24 exactly…"; empty-R early return removed, HEAD check removed, base-factor error ignored, second stage allowed → "returns the evidence unchanged when R is empty…"; factor not doubled, `seededOptions` drops `timeoutFactor`, worker ignores the factor → "refuses a re-confirmation run…" and "re-runs R …"; no load wait → "waits for a load sample at most 24…"; manifest drops `reconfirmation`, publish/readAttestation ignore `flakyTests` → "attest re-confirms and publishes…"; CLI `attest` routed to `publish` → survived first, then killed by the added CLI assertion in "a manifest with nothing to re-confirm records null; the CLI attest command publishes it"; base factor single-value and `> 0` checks removed → "refuses a re-confirmation run…" / "the earlier runs' timeoutFactor…"; Hit-limit Timeout counted time-based → "a Hit-limit Timeout needs no re-confirmation". Equivalent, not run: dropping `outcome.reason === "time-based-timeout"` or `outcome.after === "Timeout"` from the `confirmedTimeouts` filter (a flaky-reason outcome is detected after a Timeout only when it is Hit limit, which the score counts anyway; `confirmedTimeouts` affects only Timeout statuses).
- Machine: the test's Stryker runs are 15-mutant in-process fixture runs like `tests/mutation-ledger.test.ts` (no `exec stryker run` process); `pgrep -fc 'exec stryker run'` showed 5 runs of other agents at the time, and I started no CLI Stryker run.
- `git diff --stat main...HEAD`: only touches paths (+ `vitest.config.ts` one `SPAWNING_TESTS` line, §8) and this task file; no tracker edit.
- Open / for the reviewer: (1) `scripts/check-steps/65-mutation.mjs`'s header still says "No time-based Timeout is confirmed until T-P2-98 supplies them": true for step 65's PR/nightly runs (early warning, not attestations; D-15 puts re-confirmation inside the attestation), and outside touches, so left as is. (2) The end-to-end use of `attest` on a real package is T-P2-101's runner.

### 2026-12-11T14:45Z · wf45-rev-T-P2-98 · review → done (approved, train: solo)
- Solo merge: §7 exception (a) (the diff touches `scripts/**`), so §9.1 does not apply; one full gate run by the reviewer.
- §9.1 (diff): matches Deliverables (stage `reconfirmTimeouts` before `publish` via `attest`; manifest records run, load samples, factor, per-mutant key/outcome/why), Out of scope respected (no runner, no scoring change beyond the `unconfirmedKills` option), D-15 decision 9 followed (Hit limit detected; time-based detected only on repeat at load ≤ 24, `timeoutFactor` ×2, inside the attestation; flaky-only kills re-verified). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Diff inside touches (+ one `SPAWNING_TESTS` line, §8). Score/verify consistency checked by reading: the final merge holds the re-run's statuses for R, `confirmedTimeouts` only from repeated time-based outcomes, flaky-only kills of the final merge undetected; fresh non-R results of the re-run that time out or are flaky-only count undetected (conservative).
- Deviations judged: (2) committed `FLAKY_TESTS` constant: accepted; all 5 listed files exist on main (`ls`), and test keys are repo-relative (the `source` clause compares `testFiles` paths with `git show C:<path>`), so the `<file>@` prefix match is live. (3) doctored load timeouts: accepted, the repeating timeouts and flaky-only kills are real Stryker results (assertions in "the fixture (real Stryker results)" pass). (4) step 65 header: agreed, out of touches; note T-P2-97 (in review) edits that header.
- Finding (non-blocking, recorded): the §6.3 amendment's statement "no claimed, in-progress or review task lists either path" was wrong for `stryker.config.gate.mjs`: T-P2-97 was claimed at 11:14:06Z (a9e027a0, 4 s after this task's claim) with that path in its touches, before the 11:30Z amendment; `node scripts/check-plan.mjs` warns `active touch overlap: T-P2-97 and T-P2-98: stryker.config.gate.mjs`. Not a bounce: T-P2-97's branch (405287b3) leaves `stryker.config.gate.mjs` unchanged (its handoff says so; `git diff --name-only` of its branch confirms), so there is no conflicting edit; T-P2-97 rebases onto this merge.
- Acceptance re-run (worktree, clean): `npx vitest run tests/mutation-timeouts.test.ts` → 19 passed (16.5 s). The first three acceptance lines are covered by the tests named in the implementer entry, read and confirmed to assert them (refusal + `ledgerHead` null; repeat Timeout detected / Survived undetected; flaky-only kill re-verified both ways).
- Reviewer mutation probes (each alone, restored; `npx vitest run tests/mutation-timeouts.test.ts`): killed: verify computes pre-R from all runs incl. the re-run; missing re-run result judged detected; `unconfirmedKills` emptied in verify; `record.run !== last.id` removed. Survivors (all fail-closed or out of threat model, recorded): stage `seedFrom` = first run only, stage merge ignores shard `include`, stage factor `base + 1.5` (each equivalent on the one-run fixture; verify refuses the resulting evidence, so publish fails closed); negative load sample accepted by verify (load samples are producer-written like any other sample); a typo/rename in a `FLAKY_TESTS` path (the pure test checks only the path shape, not existence: a renamed flaky file would silently leave the list; follow-up suggestion: assert `existsSync` for each entry).
- Rebased onto main 4dbf047f (new commits: T-P2-53 merge, T-P2-54 claim; no lockfile/toolchain change). R4: no regenerated artifact listed, nothing to regenerate.
- Cheap gates on the rebased tree: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 645 tasks valid, 2 warnings (the T-P2-97 overlap above; stale tracker by design on a branch).
- Full gate (reviewer's single run, detached, worktree at 0fcd7c9b, load 9.5 at start, up to ~25 during): `pnpm check` → exit 0, 95 steps, `run-check: all steps passed`; vitest 15369 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` (ratchet: 0 unexpected); `tests/mutation-timeouts.test.ts` 19 passed, `tests/mutation-ledger.test.ts` 36 passed. baseline-only: yes.
- Verdict: approved; train: solo (§7 exception (a)).
