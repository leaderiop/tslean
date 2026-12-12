---
id: T-P4-16
title: "Nightly record: runner heartbeat in the liveness check, then 7 consecutive green nights recorded"
phase: P4
lane: drt
status: done
owner: wf50-impl-T-P4-16
claimed_at: 2026-12-12T10:39:38Z
size: M
priority: normal
depends_on: [T-P4-08, T-P2-100]
human_gate: null
touches:
  - ".reports/tsl/nightly/README.md"
  - ".github/workflows/nightly.yml"
  - "tests/nightly-workflow.test.ts"
  - "scripts/mutation-runner.mjs"
  - "tests/mutation-runner.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-16 — Nightly record: runner heartbeat, then 7 consecutive green nights

> **Status:** `todo` · **Size:** M (plus 7 nights of calendar time) · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-08](T-P4-08-nightly-ci.md) (the workflow), [T-P2-100](../../P2-translator/tasks/T-P2-100-mutation-audit-profile.md) (translate attestable, so `mutation-liveness` can be green)
> **Unblocks:** [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

The nightly workflow of T-P4-08 records 7 consecutive green nights in `.reports/tsl/nightly/README.md`, and its `mutation-liveness` job stays green while the T-P2-101 runner is alive but has nothing new to attest.

## Why

Filed 2026-12-12 by wf47-impl-T-P4-08 from the T-P4-08 review (wf47-rev-T-P4-08, findings F3 and F4). The T-P4-08 acceptance line "after H-10: 7 consecutive green runs recorded" cannot be met before T-P4-08 merges: it needs the merge, the push of `main` and of `mutation-ledger` to `origin` (CI reads `origin`; the runner writes only the local branch), front and translate attested (translate waits on T-P2-100), and then 7 nights of calendar time. PROTOCOL §7 lets a task reach review or done only with every box ticked, so the record moves here. Recording a night is a hand edit of the record page, which §11.9 does not list as a plan-commit kind on `main`; here it is task work on this task's branch, merged at the end (F4).

T-P4-08 deviation 3: the T-P2-101 runner posts no heartbeat, and the liveness check judges liveness by the age of the newest attestation only. A live runner whose `main` inputs have not changed for more than `STALE_DAYS` (7) attests nothing new, and every night turns red. That must be fixed before 7 consecutive green nights are possible.

## Read first

- `.github/workflows/nightly.yml` (the `mutation-liveness` and `record` jobs) and `.reports/tsl/nightly/README.md` (T-P4-08)
- T-P4-08's handoff log (deviations 3 and 4, review findings F3 and F4)
- `scripts/mutation-runner.mjs` (`staleRequest`, `attestedAt`, `STALE_DAYS`) and [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) decisions 11 and 12; T-P2-108 owns the binding staleness bound
- [DECISIONS-NEEDED H-10](../../../DECISIONS-NEEDED.md) (2026-12-03: the orchestrator pushes `main` and enables the scheduled workflow)

## Deliverables

- A runner heartbeat or skip record: when a run finds a package's inputs unchanged since its latest attestation (`attestedAt` hit), the runner records that on `mutation-ledger` (for example `heartbeat/<pkg>.json` with the date, `main`'s commit and the input hash of the attestation it confirms), through the same git plumbing as its other ledger writes. The liveness step accepts a package when its newest attestation **or** a heartbeat confirming that attestation's input hash is within the bound, and still fails on a missing ledger, a missing package and an unreadable date. Tests for both sides (runner unit tests; liveness against fixture ledgers with and without a heartbeat).
- `.reports/tsl/nightly/README.md`: one row per night (the `record` job's printed row), until 7 consecutive green nights are recorded.

## Instructions

1. Implement and test the heartbeat (`scripts/mutation-runner.mjs`, the liveness step of `nightly.yml`). This is §7 exception (a) (`scripts/**`): one implementer full check.
2. Ask the orchestrator to push `main` and `mutation-ledger` to `origin` and to enable the scheduled workflow (H-10, resolved: the orchestrator does it; an agent never pushes). Front, tsir and translate must be attested first.
3. Each night, copy the `record` job's row into the record page on this task's branch (commit `T-P4-16: record night <date>`). A red night resets the count; record it, with its cause, and keep going.
4. When 7 consecutive green rows exist, move to review.

> **Split 2026-12-12 (orchestrator decision):** Instructions 2 to 4 and the 7-night acceptance line moved to [T-P4-19](T-P4-19-nightly-seven-green-nights.md). This task delivers the heartbeat (Instruction 1) and goes to review with it.

## Acceptance criteria

- [x] heartbeat tests: `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts` → exit 0, including a fixture ledger whose newest attestation is older than the bound but confirmed by a fresh heartbeat (passes) and one whose heartbeat confirms a different input hash (fails)
- [x] ~~7 consecutive green runs recorded in `.reports/tsl/nightly/README.md`, each row with its run link (T-P4-08's acceptance line, moved here)~~ moved to [T-P4-19](T-P4-19-nightly-seven-green-nights.md) (filed 2026-12-12 in plan commit 0c6ffc44 on the orchestrator's decision to split this task; T-P7-01 now also depends on T-P4-19). Ticked as moved, **not met**: no night is recorded here.
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): wf51-rev-T-P4-16, solo (§7 exception (a)), exit 0, baseline-only: yes

## Pitfalls

- A heartbeat must confirm an input hash that has an attestation; a heartbeat alone (no attestation) is never liveness.
- The bound is `STALE_DAYS` until T-P2-108 binds one; never hard-code a second value.

## Out of scope

- The binding staleness bound and its enforcement on merges (T-P2-108); dedicated runner hardware (H-16).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf47-impl-T-P4-08 · created
- Filed (PROTOCOL §6 step 5) from the T-P4-08 review findings F3 (the 7-night record cannot be met before the merge) and F4 (recording a night is not a §11.9 plan-commit kind; the runner heartbeat of T-P4-08 deviation 3). T-P7-01 depends_on += T-P4-16. Note for the orchestrator: the DECISIONS-NEEDED H-10 resolution log (2026-12-03) says "the 7 consecutive green nights are still recorded by T-P4-08"; this filing moves that record to T-P4-16, T-P4-08's follow-up. The push and enabling stay the orchestrator's, as resolved.

### 2026-12-12T12:45Z · wf50-impl-T-P4-16 · in-progress → blocked
- Did (Instruction 1, the heartbeat): `scripts/mutation-runner.mjs`: a package skipped because the ledger already attests `main`'s input hash posts `heartbeat/<pkg>.json` on `mutation-ledger` (`{ format: "tsl-mutation-heartbeat/1", package, date, commit (main's), inputHash, attestation }`), through the same plumbing as the filing requests (private index, `commit-tree`, compare-and-swap `update-ref`; `appendRequest` now shares that code as `commitToLedger`), at most once per package, day and input hash (hourly timer: one commit a day per package). It is a stage (`DEFAULT_STAGES.heartbeat`); a heartbeat that cannot be posted leaves the package `skipped` with `heartbeatError`, is logged, and makes `run` exit 1. New `liveness(root, { now, packages })` holds the check: per package MISSING (no attestation; a heartbeat alone never passes), UNREADABLE (manifest date not a real YYYY-MM-DD; a heartbeat does not rescue it), `ok` when the newest attestation is <= `STALE_DAYS` old, else `ok … confirmed by the heartbeat of <date>` when a heartbeat <= `STALE_DAYS` old of that package and format confirms the newest attestation's input hash (the hash in its ledger path), else STALE with the reason (no heartbeat / confirms input hash X, not Y / heartbeat N days old / no date / not JSON / wrong package or format). Missing ledger still fails. `nightly.yml`'s liveness step now calls `liveness` (one source for the reader and the writer of the heartbeat format); the bound is still `STALE_DAYS` only. The record page names the heartbeat and the 2026-12-12 preconditions.
- Deviations for the reviewer: (1) the liveness logic moved from the YAML heredoc into `liveness()` of `scripts/mutation-runner.mjs`; the nightly test that pinned the heredoc's imports now pins `liveness` + `appendFileSync` and no process start in the heredoc, and a new test shows the step leaves every ref and the work tree unchanged. (2) Date parsing is slightly stricter than T-P4-08's: a day the month does not have (2026-02-30) is UNREADABLE instead of rolling over to March (new test). (3) The heartbeat must confirm the **newest** attestation's input hash, as the Deliverables say; if `main` reverts to an older, attested input hash, the heartbeat confirms that older hash and liveness stays red until a new attestation (a deliberate reading of "confirming that attestation's input hash"; the Pitfall's looser reading would accept any attested hash).
- Acceptance:
  - [x] heartbeat tests: `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts` → exit 0, 68 passed (39 + 29), including `passes when a fresh heartbeat confirms the stale newest attestation's input hash` and `fails when the heartbeat confirms a different input hash` (fixture ledgers through the YAML step), and on the runner's own end-to-end ledger: a skip posts the heartbeat, a same-day skip posts none, a skip at another hash the same day posts one, `liveness` accepts C1's 8-day-old attestation with a 7-day-old heartbeat and refuses C2's newest attestation with C1's heartbeat.
  - [ ] 7 consecutive green nights: not started; blocked (below).
  - [ ] `pnpm check` exits 0: the reviewer's (§9 step 5). Implementer's §7 exception (a) run (scripts/**): `pnpm check` (detached, worktree, base 74a6f245f) → exit 0, `run-check: all steps passed`; vitest 15749 passed, 3 failed = the 3 KNOWN-FAILURE evaluate-decision.differential tests only; baseline-only: yes. Load 6 at start, about 11 at peak.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 672 tasks valid (1 warning: stale tracker on the branch, by design); no generator output can change (no packages/, TSIR, Lean or corpus input). Affected vitest files: `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts tests/mutation-gate.test.ts` → 3 files, 165 passed. Pre-review gate: no `packages/<pkg>` touched; no check-step reads the changed code (step 66/67 read `mutation-ledger.mjs`/`mutation-policy.mjs`, unchanged; `mutation-gate.test.ts` imports only `requestDir`, unchanged).
- Implementer mutations (each applied alone, the file restored after; all 23 killed):
  - M1 heartbeat acceptance removed → `passes when a fresh heartbeat confirms …`
  - M2 input-hash comparison removed → `fails when the heartbeat confirms a different input hash …`
  - M3 heartbeat age check removed, M4 its `>` → `>=` → `the heartbeat's bound is inclusive too …`
  - M5 format/package check removed, M5b package check only → `refuses a heartbeat with no readable date, of another package or format, or that is not JSON`
  - M6 heartbeat date check removed, M8 unparsable heartbeat treated as confirming → same test
  - M7 real-date round-trip removed → `fails on a day the month does not have (2026-02-30) …`
  - M9 same-day skip removed → `at most one per package, day and input hash …`; M10 skip ignores the hash → `the same day, a skip at another input hash posts a new heartbeat …`
  - M11 no heartbeat on skip → `a package skipped at an attested input hash posts heartbeat/<pkg>.json …`
  - M12 heartbeat error rethrown, M13 CLI ignores `heartbeatError` → `a heartbeat that cannot be posted leaves the package skipped …`
  - M14 MISSING branch removed → `a heartbeat alone is never liveness …`, `fails on a package that has no attestation at all`
  - M15 heartbeat rescues an unreadable manifest date → `a fresh heartbeat does not rescue an attestation whose date is unreadable`
  - M16 unreadable previous heartbeat not replaced, M17 post without a ledger not refused → `replaces a heartbeat that is not JSON; refuses to post where there is no ledger`
  - M18 absent heartbeat throws → `a stale attestation with no heartbeat still fails, and says there is none`
  - M19 missing-ledger branch removed → `fails when the ledger branch does not exist`; M20 attestation bound `<=` → `<` → `the bound is inclusive …`
  - M21 YAML `process.exit(0)`, M22 STALE not failing → `fails on a ledger whose newest attestation of one package is past the bound …`
  - M23 `commitToLedger` ignores the already-filed check (the `appendRequest` refactor) → `a run that cannot attest files one stale request per stale attestation`
- `git diff --stat main...HEAD`: `.github/workflows/nightly.yml`, `.reports/tsl/nightly/README.md`, `scripts/mutation-runner.mjs`, `tests/mutation-runner.test.ts`, `tests/nightly-workflow.test.ts` (all in touches) and this task file; no tracker on the branch.
- **Blocked** (§10), unblocking conditions, all outside an agent's remit:
  1. Instruction 2, for the orchestrator (H-10, resolved: the orchestrator does it): push `main` (`origin/main` is 64+ commits behind) and `mutation-ledger` (not on `origin`) and enable the scheduled `nightly` workflow.
  2. The runner must attest `front` and `translate` and keep running: on 2026-12-12 the local ledger holds only `tsir` (da5c014bbfb4, 2026-12-11), `liveness` on the primary checkout reports `front: MISSING`, `translate: MISSING`, and `systemctl --user is-active tsl-mutation-runner.timer` → `inactive` (the T-P2-101 timer is not installed or not enabled). Until both are attested every night is red.
  3. 7 nights of calendar time after 1 and 2.
- **Plan finding for the orchestrator** (§10, recommendation): the heartbeat only works once it is on `main` (the systemd runner runs `main`'s `scripts/mutation-runner.mjs`, and CI runs `main`'s `nightly.yml`), but this task merges only after 7 green nights, so on quiet inputs (> 7 days unchanged) the nights it needs can be red for want of its own code. Recommended: review and merge this branch's heartbeat now, moving the 7-night record line to a follow-up task (as T-P4-08 did for this one), or let the reviewer merge the heartbeat commits ahead of the record by a plan decision. Until then this task stays `blocked`; the nightly rows go on this branch per Instruction 3 once nights run.

### 2026-12-12T12:25Z · wf50-impl-T-P4-16 · blocked → in-progress → review
- Orchestrator decision (taking this task's §10 recommendation, as T-P4-08 did): split the task. The heartbeat (Instruction 1) goes to review now; the 7-night record moves to a follow-up. The orchestrator pushed `main` and `mutation-ledger` to `origin` on 2026-12-12 and the scheduled `nightly` workflow is active on GitHub; the runner's systemd timer stays uninstalled until H-16 is answered. Continuation by the same owner (wf50-impl-T-P4-16; owner and claimed_at unchanged, no re-claim).
- Did:
  - Filed **T-P4-19** "Nightly record: 7 consecutive green nights recorded in the record page" (plan commit 0c6ffc44 on `main`, under the §5 lock with a trap release, §6 step 5): `depends_on: [T-P4-16, T-P2-100, T-P2-120, T-P2-136, T-P2-137]` (the heartbeat; translate attestable; front's mutation run past its dry run: T-P2-120 and the two tasks filed from its dry run), `human_gate: H-16` (the runner timer stays uninstalled until it is answered), touches the record page only. T-P7-01 depends_on += T-P4-19; the P4 README lists it and notes the split. `node scripts/check-plan.mjs --write` → 675 tasks valid; `--check-trackers` → exit 0; lock released (absent afterwards).
  - This task: the 7-night acceptance line is struck and ticked as **moved to T-P4-19, not met**; an Instructions note says Instructions 2 to 4 moved. The record page now says the record is T-P4-19's (nights are committed on T-P4-19's branch as `T-P4-19: record night <date>`), that the push and the enabling were done on 2026-12-12, and that the runner timer stays uninstalled until H-16.
  - Rebased onto `main` 0c6ffc44 (clean, 4 commits). The code diff (scripts/, tests/, .github/) is byte-identical before and after the rebase (`diff <(git diff 74a6f245f 71c841029 -- scripts tests .github) <(git diff 0c6ffc447 HEAD -- scripts tests .github)` → empty), and no commit on `main` since 74a6f245f touches those files.
- Acceptance:
  - [x] heartbeat tests: `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts` → exit 0, 2 files, 68 passed (re-run on the rebased tree).
  - [x] 7 consecutive green nights: moved to T-P4-19 (not met here).
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (the diff touches `scripts/**`, §7 exception (a): the implementer's one run, base 74a6f245f, exit 0, baseline-only: yes, is in the previous entry; the code is unchanged since).
- Cheap gates (rebased tree, load 3.57): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 675 tasks valid (1 warning: stale tracker on the branch, by design); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → ok; no generator output can change. Affected vitest files: `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts tests/mutation-gate.test.ts` → 3 files, 165 passed.
- Pre-review gate: no `packages/<pkg>` in `git diff --name-only main...HEAD`; no check-step reads the changed code (unchanged from the previous entry).
- Implementer mutations: this round adds no guard, branch, refusal or fallback (plan and record-page text only); the 23 mutations of the previous entry, all killed, stand for the unchanged code.
- `git diff --stat main...HEAD`: `.github/workflows/nightly.yml`, `.reports/tsl/nightly/README.md`, `scripts/mutation-runner.mjs`, `tests/mutation-runner.test.ts`, `tests/nightly-workflow.test.ts` (all in touches) and this task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Note for the orchestrator (unchanged from T-P4-08's): the DECISIONS-NEEDED H-10 resolution log (2026-12-03) still says the 7 nights are recorded by T-P4-08; the record is now T-P4-19's. I did not edit DECISIONS-NEEDED.
- Open: none for this task. Next: T-P4-19 once T-P4-16 is merged, front and translate are attested on `origin`, and H-16 is answered.

### 2026-12-12 · wf51-rev-T-P4-16 · review → done (approved, solo: §7 exception (a))
- Verdict: **approved**. `train: solo` (the diff touches `scripts/mutation-runner.mjs`, §7 exception (a), so §9.1 does not apply: the reviewer runs the full gate once and merges alone).
- §9 step 1: diff read against Deliverables, Pitfalls and Out of scope. Files: `.github/workflows/nightly.yml`, `.reports/tsl/nightly/README.md`, `scripts/mutation-runner.mjs`, `tests/mutation-runner.test.ts`, `tests/nightly-workflow.test.ts` (all in touches) and this task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Pitfall 1 holds (a package with no attestation is MISSING whatever its heartbeat); Pitfall 2 holds (the only bound is `STALE_DAYS`, used for both the attestation and the heartbeat). Every other ledger reader (`latestAttestations`, `attestedAt`, `mutation-policy.mjs`, check-step 66) is scoped to `attestations/`, so `heartbeat/<pkg>.json` cannot disturb them. Deviations judged: (1) liveness moved from the YAML heredoc into `liveness()`: accepted, one owner for the writer and reader of the heartbeat format, and the heredoc imports only `liveness` + `appendFileSync` (pinned by test); (2) stricter real-date parsing: accepted, tested; (3) the heartbeat must confirm the **newest** attestation's input hash: accepted, it is the Deliverables' literal reading (consequence: after an exact revert of a package's inputs to an older attested hash, liveness stays red until a new attestation; rare, and fails safe). Plan-side deviations (T-P4-19's extra depends_on on T-P2-136/T-P2-137, `human_gate: H-16`, title kept) are reasonable and recorded in plan commit 0c6ffc44.
- §9 step 2 (acceptance, own run): `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts` → 2 files, 68 passed. The 7-night line is struck and moved to T-P4-19 (not met here; checked T-P4-19 on `main` carries it).
- §9 step 3 (independent mutations, each applied alone, both test files run, file restored; 11/11 killed):
  - P1 heartbeat format check removed (package check kept) → `refuses a heartbeat with no readable date, of another package or format, or that is not JSON`
  - P3 same-day dedupe `&&` → `||` → `at most one per package, day and input hash …`
  - P5 `continue` after the fresh-attestation ok line removed → `passes when the newest attestation of tsir, front and translate is within the bound` (+5)
  - P6 CLI exit `&& r.heartbeatError === undefined` → `||` → `a heartbeat that cannot be posted … fails the CLI run`
  - P7 `commitToLedger` default `wanted` → `() => false` → `a package skipped at an attested input hash posts heartbeat/<pkg>.json …` (+6)
  - P9 heartbeat bound `STALE_DAYS` → `STALE_DAYS * 2` → `the heartbeat's bound is inclusive too …`
  - P10 heartbeat date fixed instead of `now()` → `at most one per package, day and input hash …` (+2)
  - P11 STALE line without `failed = true` → `fails on a ledger whose newest attestation of one package is past the bound …` (+8)
  - P12 liveness compares the heartbeat against the attestation dir instead of its input hash → `passes when a fresh heartbeat confirms …` (+6)
  - T1 (test mutation) the passing heartbeat fixture confirms another hash → `passes when a fresh heartbeat confirms …` fails (the test is not vacuous)
  - Probe at the public interface: `liveness(<repo>)` on the real local ledger → `tsir: ok … da5c014bbfb4 of 2026-12-11`, `front: MISSING`, `translate: MISSING`, FAIL; with `now` 2026-12-30 → `tsir: STALE … 19 days old (> 7); no heartbeat`. Read-only, as documented.
- §9 step 4 (cheap gates, tree 805d3a99a): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 675 tasks valid (stale-tracker warning, by design); `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts tests/mutation-gate.test.ts` → 3 files, 165 passed. No generator output can change.
- §9 step 5: R4 n/a (no regenerated artifact listed). Full gate once: `pnpm check` (detached, worktree, HEAD 805d3a99a on `main` 0c6ffc447) → exit 0, `run-check: all steps passed`; vitest 472 files passed / 1 failed, 15749 tests passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests only. **baseline-only: yes.** Load 11.4 at start, about 21 at peak.
- `main` moved during the gate (0c6ffc447 → 859030a95: T-P4-18's merge in packages/front, tsir, translate, drt plus plan-only commits; none touches this task's files, and this task touches no package). Rebased (clean, 6 commits); the code diff (scripts, tests, .github, .reports) is byte-identical before and after. Re-ran what the new commits can affect, on the rebased tree: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 675 tasks valid (3 active-touch-overlap warnings among T-P0-79/T-P2-110/T-P2-137/T-P2-64, not this task's, + stale tracker); `npx vitest run` on this task's 3 test files + T-P4-18's `packages/drt/test/run.test.ts packages/front/test/mono.test.ts packages/translate/test/oracle.test.ts packages/tsir/test/version.test.ts` → 7 files, 396 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 72-tsir-goldens` → all steps passed.
- Notes for the orchestrator (non-blocking, not this task's files):
  - The heartbeat reaches CI only when `mutation-ledger` is pushed: with a quiet `main`, the ledger then changes once a day per package (heartbeats), not only "with every new attestation" as the record page's precondition and T-P4-19's Instruction 1 and Pitfall 2 say. T-P4-19 (which owns the record page next) should push, or ask for a push of, the ledger after each heartbeat too, or the nights turn red after `STALE_DAYS` despite a live runner.
  - As the implementer reported: the DECISIONS-NEEDED H-10 resolution log (2026-12-03) still says T-P4-08 records the 7 nights; the record is T-P4-19's.
  - Nit: the implementer's previous entry is stamped 12:25Z but follows a 12:45Z entry (a clock slip in the log; content checked independently).
