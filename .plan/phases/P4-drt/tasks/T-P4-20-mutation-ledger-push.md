---
id: T-P4-20
title: "Mutation runner pushes mutation-ledger to origin after every run, so heartbeats and attestations reach the nightly liveness check"
phase: P4
lane: drt
status: done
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

> **Status:** `done` · **Size:** S · **Lane:** drt · **Priority:** normal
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

- [x] push tests: `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts` → exit 0, including the bare-remote tests listed in Deliverables
- [x] implementer mutations (§7): drop the push call; push with `--force`; push on a busy run; ignore a push failure in the exit status: each killed by a named test
- [x] `pnpm check` exits 0 (reviewer §9 step 5; the diff touches `scripts/**`: §7 exception (a), solo)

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

### 2026-12-12T17:10Z · wf56-impl-T-P4-20 · in-progress → review
- Claimed fresh (plan commit dc73fb832 on `main`, under the §5 lock; `--check-trackers` exit 0); branch `tsl/T-P4-20-mutation-ledger-push`, worktree `../tsl-T-P4-20`.
- Did: `scripts/mutation-runner.mjs`: `pushLedger(repo, remote, env)` (`git push --porcelain <remote> refs/heads/mutation-ledger:refs/heads/mutation-ledger`, the exported `LEDGER_PUSH_REFSPEC`, no `--force`, no `+`; `GIT_TERMINAL_PROMPT=0`; `GIT_SSH_COMMAND` defaults to `ssh -o BatchMode=yes` when the environment sets neither `GIT_SSH_COMMAND` nor `GIT_SSH`; returns `<old>..<new>`, `(none)..<new>` for a new remote branch, `up to date`, or null when the repository has no ledger; throws with the rejected ref's summary or git's first error line); `DEFAULT_STAGES.push`; `runOnce` calls it in the `try` after the package loop (so the `finally` still removes the worktree and releases the lock), reads `TSL_LEDGER_PUSH` / `TSL_LEDGER_REMOTE` (default `origin`) from `options.env` (default `process.env`), logs `ledger push: …` / `ledger push: disabled` / `ledger push failed: …` / `ledger push: no mutation-ledger branch to push`, and returns `push` or `pushError`; a busy run returns before the push; `main` exits 1 on `pushError`. Header: the run gains step 5 (the push), step 2 says "no fetch; the only network operation is the ledger push of step 5", and the install notes cover push access (`GIT_SSH_COMMAND` or `SSH_AUTH_SOCK` in `~/.config/tsl-mutation-runner.env`) and the check (`journalctl --user -u tsl-mutation-runner | grep 'ledger push'`).
- Tests (`tests/mutation-runner.test.ts`, still in `SPAWNING_TESTS`, no vitest.config change): every fixture repository gets a local bare repository as `origin` (no network), and runs get an environment without `TSL_LEDGER_*`. New describe "the ledger push (T-P4-20)": attesting run → remote ledger equals local (new branch); heartbeat run → equal; a second run with nothing new → `up to date`; a failed package (stale filing request) → pushed, request readable on the remote; the remote holds only `refs/heads/mutation-ledger` after every end-to-end run; a diverged remote ledger → `ledger push failed`, `pushError`, CLI exit 1, remote ref unchanged; `TSL_LEDGER_PUSH=0` → `disabled`, nothing pushed; `TSL_LEDGER_REMOTE` names the remote, an unreachable one throws; no prompting (a fake `ssh` on PATH records `GIT_TERMINAL_PROMPT=0` and `-o BatchMode=yes`, and a caller's own `GIT_SSH_COMMAND` is kept); the push stage runs once after the package loop and a throwing stage becomes `pushError` with the worktree removed and the lock released. Changed: the busy test also asserts nothing was pushed to a real bare remote and no `ledger push` line; the pin test asserts `push: null` with no ledger; the CLI exit test covers `pushError` → 1. `untouchable` now also ignores `refs/remotes/origin/mutation-ledger`, which the push updates (the only other ref the runner changes).
- Acceptance:
  - `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts` → exit 0, 2 files, 78 passed
  - implementer mutations (§7), each applied alone to `scripts/mutation-runner.mjs`, `npx vitest run tests/mutation-runner.test.ts`, all 16 killed:
    - drop the push call → "a run that attests leaves the remote's mutation-ledger equal…", "a run that posts a heartbeat…", "a second run with nothing new logs up to date", "a failed package still pushes…", "the remote never receives main…", "a remote mutation-ledger that diverged…", "TSL_LEDGER_REMOTE names the remote…", "the push stage is called once…"
    - push with `--force` → "a remote mutation-ledger that diverged is not overwritten…"
    - push with a `+` refspec → "a remote mutation-ledger that diverged is not overwritten…"
    - push on a busy run → "a busy lock makes a run do nothing: no worktree, no ledger push"
    - ignore a push failure in the exit status → "run exits 1 when a package failed, the ledger push failed or the run threw…"
    - ignore `TSL_LEDGER_PUSH=0` → "TSL_LEDGER_PUSH=0 pushes nothing (logged as disabled)"
    - ignore `TSL_LEDGER_REMOTE` → "TSL_LEDGER_REMOTE names the remote…", "a remote mutation-ledger that diverged…", "the push stage is called once…"
    - drop the no-ledger guard → "pins refs/heads/main while HEAD is on another branch…"
    - drop `GIT_TERMINAL_PROMPT=0`; drop the BatchMode default; BatchMode overriding the caller's ssh → "the push never prompts…"
    - drop the up-to-date branch → "a second run with nothing new logs up to date", "a failed package still pushes…"
    - drop the new-branch branch → "a run that attests…", "TSL_LEDGER_REMOTE names the remote…"
    - drop the fast-forward branch → "a run that attests…", "a run that posts a heartbeat…", "a failed package still pushes…"
    - drop the rejected-ref reason → "a remote mutation-ledger that diverged…"
    - push failure escapes runOnce → "a remote mutation-ledger that diverged…", "the push stage is called once…"
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer, solo). Implementer's single §7 exception (a) run (the diff touches `scripts/**`): `pnpm check` in the worktree → exit 0, "run-check: all steps passed"; vitest 3 failed | 15777 passed, the 3 failures are the known `evaluate-decision.differential` baseline; baseline-only: yes (load 8-12 during the run).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (679 tasks valid; stale-tracker warning expected on a branch); `npx vitest run tests/mutation-gate.test.ts` (imports `requestDir` from the runner) → exit 0, 100 passed. No package under `packages/` and no check-step input changed (no check-step reads `scripts/mutation-runner.mjs`), so no package suite or check-step module applies to the pre-review gate. `git diff --stat main...HEAD`: only the two touches and this task file.
- Open: none. Next (Instructions 5, the orchestrator, H-10): after the merge, check the next timer run's journal for `ledger push:`; if the user service lacks SSH access, add `GIT_SSH_COMMAND`/`SSH_AUTH_SOCK` to `~/.config/tsl-mutation-runner.env` or push by hand once, and record it in T-P4-19's handoff. The live runner was neither stopped nor touched; tests never used the real state directory or the real remote.

### 2026-12-12T18:55Z · wf56-rev-T-P4-20 · review → done
- Verdict: **approved** (solo: the diff touches `scripts/**`, §7 exception (a); `train: solo`). Reviewed independently; the implementer's log was not trusted.
- Step 1: diff vs Deliverables / Out of scope / Pitfalls: the push stage (`DEFAULT_STAGES.push`, injectable), called in `runOnce`'s `try` after the package loop (the `finally` still removes the worktree and releases the lock), refspec `refs/heads/mutation-ledger:refs/heads/mutation-ledger` with no `--force` and no `+`, `GIT_TERMINAL_PROMPT=0`, `GIT_SSH_COMMAND` defaulting to `ssh -o BatchMode=yes`, `TSL_LEDGER_REMOTE` / `TSL_LEDGER_PUSH=0`, log lines and `push` / `pushError` as specified, a busy run returns before the push, `main` exits 1 on `pushError`; header updated (step 5, "no fetch; the only network operation is the ledger push of step 5", push access, journalctl check). Tests use local bare remotes only (no network). `git diff --name-only main...HEAD` = the two touches + this task file; tracker diff empty. Deviations accepted: the fresh claim (dc73fb832 is on `main`, no prior branch existed); the implementer's single full run is allowed by §7 exception (a); `push: null` with no local ledger is a sensible addition and tested. Primary checkout has no `core.sshCommand`, no hooks; origin is SSH.
- Step 2 (acceptance, clean branch): `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts` → exit 0, 2 files, 78 passed.
- Step 3 (independent mutations of `scripts/mutation-runner.mjs`, each alone, `npx vitest run tests/mutation-runner.test.ts`): 17 run, 15 killed: fast-forward summary replaced; `GIT_TERMINAL_PROMPT=1`; `TSL_LEDGER_PUSH` key changed; busy CLI exit 1; push error rethrown; rejected-ref parse dropped; no-ledger guard dropped; refspec onto `refs/heads/main`; error not cut to first line; `--force` added; up-to-date text changed; `TSL_LEDGER_REMOTE` ignored; push on a busy run; `pushError` ignored in the exit status; `options.env` ignored. Survivors (2): (a) dropping `&& env.GIT_SSH === undefined` (a caller's legacy `GIT_SSH` would be overridden by the BatchMode default; the push then fails fast and loudly, exit 1, not silently): untested, non-blocking, follow-up note below; (b) an unknown porcelain flag returned instead of thrown: equivalent on reachable inputs (without `--force` / `+` git emits only ` `, `*`, `=`, or `!` with a non-zero exit).
- Step 4 (cheap gates, rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (679 tasks valid; stale-tracker warning expected on a branch); `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts tests/mutation-gate.test.ts tests/vitest-projects.test.ts` → exit 0, 4 files, 185 passed. No `packages/` and no check-step input changed, so no package suite / check-step module applies.
- Step 5: rebased onto `main` 990f78472 (clean); R4: no regenerated artifact listed, nothing to regenerate. Full gate once, detached, in the worktree (1-min load 16.8 at start): `pnpm check` → exit 0, "run-check: all steps passed"; vitest 3 failed | 15786 passed, the 3 failures are the known `evaluate-decision.differential` KNOWN-FAILURE baseline. baseline-only: yes.
- Non-blocking notes for a later task: the `GIT_SSH` half of the BatchMode default has no test (survivor (a)); setting `GIT_SSH_COMMAND` also overrides a `core.sshCommand` git config, so an operator must use the env file as the header says; the push has no timeout (BatchMode stops prompts, but a stalled connection could hold the oneshot unit and the runner lock), consider `-o ConnectTimeout`/`ServerAliveInterval` or an `execFileSync` timeout.
- Next (Instructions 5, orchestrator, H-10): check the next timer run's journal for `ledger push:`; record in T-P4-19's handoff.
