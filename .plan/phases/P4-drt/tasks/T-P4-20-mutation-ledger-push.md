---
id: T-P4-20
title: "Mutation runner pushes mutation-ledger to origin after every run, so heartbeats and attestations reach the nightly liveness check"
phase: P4
lane: drt
status: in-progress
owner: wf56-impl-T-P4-20
claimed_at: 2026-12-12T16:25:59Z
size: S
priority: normal
depends_on: [T-P4-16]
human_gate: null
touches:
  - "scripts/mutation-runner.mjs"
  - "tests/mutation-runner.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-20 — Mutation runner pushes `mutation-ledger` to `origin` after every run

> **Status:** `todo` · **Size:** S · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-16](T-P4-16-nightly-record.md) (the heartbeat) · **Unblocks:** [T-P4-19](T-P4-19-nightly-seven-green-nights.md) (7 consecutive green nights)

## Goal

Every run of the mutation runner (T-P2-101) that held its lock ends by pushing the local `mutation-ledger` branch to `origin` (fast-forward only, that one ref only), so the nightly `mutation-liveness` job, which reads `origin`'s ledger, sees each new attestation, heartbeat and filing request within an hour of the runner writing it.

## Why

Filed 2026-12-12 by wf55-impl-T-P4-19 (orchestrator finding on T-P4-19, from T-P4-16's review note): the runner writes only the local `mutation-ledger` (T-P2-101), while `.github/workflows/nightly.yml` fetches `mutation-ledger` from `origin`. Until now the orchestrator pushed it by hand "after each new attestation" (H-10, delegated to the orchestrator on 2026-12-03). With a quiet `main` the ledger changes every day without a new attestation: the runner posts one heartbeat per package and day (T-P4-16), and the liveness check accepts an attestation older than `STALE_DAYS` (7) only when a heartbeat within the bound **on `origin`** confirms it. A ledger pushed only after attestations therefore turns every night red `STALE_DAYS` after the last attestation, with a live runner, and T-P4-19 can never record 7 consecutive green nights on a quiet `main`. On 2026-12-12 the local ledger (1ac547ef7, tsir at 1281d1f48f73) was already ahead of the remote-tracking `origin/mutation-ledger` (48a83d60f).

The push belongs in the runner, not in a recurring manual step: the runner is the only writer of the ledger (D-15, §8 EV row), it runs hourly as the systemd `--user` timer `tsl-mutation-runner.timer` on this machine (H-16 resolved 2026-12-12, option 2), and it runs `main`'s `scripts/mutation-runner.mjs` from the primary checkout (`TSL_REPO`), so the change takes effect at the merge.

## Read first

- `scripts/mutation-runner.mjs`: the header (one run; "no fetch, no network"), `runOnce`, `DEFAULT_STAGES`, `main` (exit codes), `postHeartbeat` / `commitToLedger`
- `tests/mutation-runner.test.ts` (the end-to-end ledger tests with a temporary repository and injected stages)
- `.github/workflows/nightly.yml` (the `mutation-liveness` job: what it fetches) and `.reports/tsl/nightly/README.md` (Preconditions)
- DECISIONS-NEEDED H-10 (push delegated to the orchestrator, 2026-12-03) and H-16 (runner on this machine, 2026-12-12)

## Deliverables

- `scripts/mutation-runner.mjs`: a `push` stage (`DEFAULT_STAGES.push`, injectable like the others) that runs at the end of every run that took the runner lock (whether its packages were attested, skipped with a heartbeat, or failed), after the package loop and before the worktree is removed or the lock released: `git push <remote> refs/heads/mutation-ledger:refs/heads/mutation-ledger` from `repo` (the primary checkout's repository), never with `--force` or a `+` refspec, never any other ref. `<remote>` is `$TSL_LEDGER_REMOTE`, default `origin`; `TSL_LEDGER_PUSH=0` disables the stage (logged as `ledger push: disabled`), for an operator who pushes by hand. The result is logged (`ledger push: <old>..<new>`, `ledger push: up to date`, or `ledger push failed: <first line>`) and returned in `runOnce`'s outcome (`push`, `pushError`). A failed push makes `run` exit 1 (as a failed heartbeat does) and is retried by the next run, because every run pushes. A busy run (another run holds the lock) pushes nothing.
- The header: the run steps gain the push step; "no fetch, no network" becomes "no fetch; the only network operation is the ledger push of step N"; the install notes say the user service needs push access to `origin` without a prompt (an SSH key the service can use, e.g. `GIT_SSH_COMMAND` or `SSH_AUTH_SOCK` in `~/.config/tsl-mutation-runner.env`), and how to check it (`journalctl --user -u tsl-mutation-runner | grep 'ledger push'`).
- `tests/mutation-runner.test.ts`: against a bare repository as the remote (local file path, no network): a run that posts a heartbeat leaves the remote's `mutation-ledger` equal to the local one; a run that attests does the same; a second run with nothing new logs `up to date`; the remote has no `main` (or any other ref) pushed by the runner; a remote `mutation-ledger` that diverged (a commit the local one lacks) is not overwritten, the run exits 1 with `ledger push failed`, and the remote ref is unchanged; `TSL_LEDGER_PUSH=0` pushes nothing; a busy run pushes nothing; a failed package still pushes what the run wrote (a filing request).

## Instructions

1. Add the stage and its call in `runOnce` (in the `try`, after the loop, so the `finally` still removes the worktree and releases the lock when the push throws). Keep `pinnedMain` local (no fetch).
2. Thread the result into `main`'s exit status and the log line format.
3. Write the tests first (fake stages for Stryker as the existing end-to-end tests do; a real `git init --bare` remote).
4. Update the header.
5. After the merge, the orchestrator (H-10) checks the next timer run's journal for `ledger push:` and pushes by hand once if the service lacks credentials; record the result in T-P4-19's handoff.

## Acceptance criteria

- [ ] push tests: `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts` → exit 0, including the bare-remote tests listed in Deliverables
- [ ] implementer mutations (§7): drop the push call; push with `--force`; push on a busy run; ignore a push failure in the exit status: each killed by a named test
- [ ] `pnpm check` exits 0 (reviewer §9 step 5; the diff touches `scripts/**`: §7 exception (a), solo)

## Pitfalls

- Never force-push and never push `main` or any ref but `refs/heads/mutation-ledger` (§11 rule 6 forbids agents to push; this is the runner, a committed process whose push the H-10 delegation covers, and it pushes only the evidence branch it alone writes).
- No network in tests (§11 rule 5): the remote is a local bare repository.
- The systemd user service may have no SSH agent: a push that waits for a passphrase would hang the oneshot unit (`TimeoutStartSec=infinity`). Run the push with `GIT_TERMINAL_PROMPT=0` and `ssh -o BatchMode=yes` semantics (e.g. `GIT_SSH_COMMAND` defaulting to `ssh -o BatchMode=yes` when unset) so it fails fast instead.
- The tests spawn `git`: `tests/mutation-runner.test.ts` is already in `SPAWNING_TESTS`; keep it there.

## Out of scope

- The liveness logic and the heartbeat (T-P4-16); recording nights (T-P4-19); pushing `main` (the orchestrator's, H-10); the staleness bound (T-P2-108).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf55-impl-T-P4-19 · created
- Filed (PROTOCOL §6 step 5) from the orchestrator's finding on T-P4-19 (T-P4-16 reviewer note: heartbeats reach CI only if `mutation-ledger` is pushed after each heartbeat, not only after each new attestation). The fix needs `scripts/mutation-runner.mjs`, outside T-P4-19's touches, so it is filed here; T-P4-19 depends_on += T-P4-20 (on T-P4-19's branch).
