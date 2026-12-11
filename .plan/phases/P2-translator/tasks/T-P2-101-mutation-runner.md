---
id: T-P2-101
title: "Dedicated mutation runner: committed script and systemd --user unit that attests main package by package into the mutation-ledger branch"
phase: P2
lane: process
status: done
owner: wf46-impl-T-P2-101
claimed_at: 2026-12-11T18:57:36Z
size: L
priority: normal
depends_on: [T-P2-96, T-P2-97, T-P2-98]
human_gate: null
touches:
  - "scripts/mutation-runner.mjs"
  - "scripts/mutation-runner/**"
  - "tests/mutation-runner.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-101 — Dedicated mutation runner

> **Status:** `todo` · **Size:** L · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 2, 6 and 11. **§7 exception (a):** the diff touches `scripts/**` and the PROTOCOL, so this is a solo merge with the implementer's one full check. Hardware question: owner gate **H-16** (Open); until it is answered the runner runs on the shared machine under §14.

## Goal

A committed runner checks out a clean worktree at a pinned `main` commit and attests the packages one after another under the audit profile, at full scope via the seeded primitive, writing **only** to the `mutation-ledger` branch.

## Why

D-15: attestations are made by a committed runner in a clean dedicated worktree, never in an agent session (T-P2-72 showed a run of tens of hours cannot be waited on in one session). A runner that committed summaries to `main` or filed tasks itself would conflict with §5, §11.9 and the closed D-11 class, so it writes only to the ledger, and a red result becomes a filing request the orchestrator acts on under §5.

## Read first

- D-15 Decision 2, 6, 11, 12; PROTOCOL §5, §11.8, §11.9, §14; `scripts/mutation-ledger.mjs` (T-P2-96), `scripts/mutation-incremental.mjs` (T-P2-97), the timeout stage (T-P2-98).

## Deliverables

- `scripts/mutation-runner.mjs`: `git worktree add --detach` at the pinned commit in a runner-owned directory outside the primary checkout; `pnpm install --offline --frozen-lockfile`; for each package (tsir, front, translate) an audit-profile attestation (cold, or exactness-rule incremental from the previous attestation per T-P2-97), the timeout stage, `verify`, `publish` to `mutation-ledger`; worktree removed afterwards.
- `scripts/mutation-runner/tsl-mutation-runner.service` (and a `.timer` if continuous mode is timer-driven): a `systemd --user` unit with `Nice=` and `IOSchedulingClass=idle`; load-aware concurrency (backs off when the 1-minute load exceeds 24); install instructions in the script header.
- Filing requests: a red attestation (< 80) or a stale one appends a request (package, commit, score, survivors file) to the ledger; the runner never edits `main`, task files or trackers.
- `.plan/PROTOCOL.md` §14: the runner counts as one of the 8 agent slots while it runs. Run `npx vitest run tests/check-plan.test.ts` before that plan commit.

## Instructions

1. Build the runner around T-P2-96's API; it holds no `.git/tsl-main.lock` and never switches the primary checkout.
2. Make an end-to-end tsir attestation (tsir already measures fully), then verify it from `main` with check-step 66.
3. Document start, stop, status and log location in the script header.

## Acceptance criteria

- [x] one end-to-end tsir attestation lands on the `mutation-ledger` branch, and the T-P2-96 check step verifies it from `main` — `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation`
- [x] the runner writes only to `mutation-ledger` (test: `main`'s ref, task files and trackers unchanged after a run)
- [x] a red fixture result appends a filing request to the ledger — test
- [x] load back-off and `nice`/`ionice` settings are present and tested (unit file parsed, back-off function tested)
- [x] PROTOCOL §14 names the runner's slot; `npx vitest run tests/check-plan.test.ts` green
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- Enforcement on merges and exits (T-P2-108); dedicated hardware (H-16, human); the nightly CI job (T-P4-08, now a liveness check only).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-101"; record D-15.

### 2026-12-11T20:25Z · wf46-impl-T-P2-101 · in-progress → review
- Did: `scripts/mutation-runner.mjs` (run / status CLI; header documents install, start, stop, status, logs): runner lock
  `<state>/runner.lock` (dead-pid lock replaced), pins `refs/heads/main` (no fetch), `git worktree add --detach` under
  `<state>/worktrees/<C>` (state = `$TSL_MUTATION_RUNNER_STATE` / `$XDG_STATE_HOME` / `~/.local/state/tsl-mutation-runner`,
  outside the primary checkout), `pnpm install --offline --frozen-lockfile`, then per package (tsir, front, translate):
  T-P2-96 input hash → skip if the ledger already holds that hash → skip an `ignoreStatic` package (translate until T-P2-100)
  → load back-off (`waitForSlot`: 1-min load ≤ 24 and < 3 Stryker runs, no time limit) → T-P2-94 enumeration → cold
  full-scope run at load-aware concurrency (`concurrencyFor`) → T-P2-98/T-P2-96 `attest` (re-confirmation through the seeded
  primitive, verify, publish). Red attestation → filing request (`filing-requests/<pkg>/red/<C>/<hash>/{request,survivors}.json`)
  appended to the ledger with plumbing + CAS; a failed run whose latest attestation is > 7 days old → one stale request per
  stale attestation. Worktree removed in `finally`; leftovers of a killed run removed at the next start. Never takes
  `.git/tsl-main.lock`, never writes `main`, task files or trackers. `strykerRunning` counts runs from `/proc` (a run and its
  worker once, wrapper shells not at all). `scripts/mutation-runner/tsl-mutation-runner.{service,timer}`: oneshot service,
  `Nice=19`, `IOSchedulingClass=idle`, `CPUSchedulingPolicy=batch`, `TimeoutStartSec=infinity`; timer `OnUnitInactiveSec=1h`.
  `tests/mutation-runner.test.ts` (24 tests; added to `SPAWNING_TESTS`, a membership-only change, §8). PROTOCOL §14: new
  bullet naming the runner's agent slot and how its workers are counted.
- Acceptance:
  - e2e tsir attestation: `nice -n 19 ionice -c3 node scripts/mutation-runner.mjs run --packages tsir` (from this worktree,
    started at load 6.6, 1 other Stryker run on the machine) → exit 0; pinned main `da5c014bbfb42d58141e8bba7f5807d9bdfee72a`;
    enumeration 13 s, cold run 37 min (concurrency 4), re-confirmation of 3 time-based Timeouts (all re-timed-out, load 11.91)
    → `mutation-ledger` 48a83d60 "attest tsir at da5c014bbfb4: green, strict 85.49 %", dir
    `attestations/tsir/da5c014bbfb42d58141e8bba7f5807d9bdfee72a/fd8184a1dc0c602505de6b2b02d5ebca03fbf7261d563f3fc9b2f00af2fa7d6d`;
    manifest: profile audit, standard 87.29, strict 85.49 (7001/8189: Killed 6974, Survived 703, NoCoverage 316,
    RuntimeError 169, Timeout 27 = 24 Hit-limit + 3 time-based confirmed), provenance cold + reconfirm-timeouts, Stryker
    10.1.1, Node v26.13.0, reportSha256 76bae466…dbfc5. Runner worktree removed (`git worktree list` has none), lock released.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation` → "all steps passed"; the step module run in
    the PRIMARY checkout on `main` (read-only) → `mutation attestation: tsir: >= 80 attested at da5c014bbfb4 (2026-12-11),
    strict full-denominator 85.49 % (7001/8189), input hash fd8184a1dc0c`, exit 0; `git status` there unchanged.
  - writes only to the ledger: `npx vitest run tests/mutation-runner.test.ts` → 24 passed ("leaves main's ref, HEAD, the
    working tree, the task file and both trackers unchanged; the worktree is removed", "adds commits only to the ledger branch").
  - red filing request: same file, "a red attestation appends a filing request with its survivors file to the ledger" passed.
  - back-off and nice/ionice: same file, "load back-off (PROTOCOL §14)" (4 tests) and "the systemd --user units" (3 tests,
    unit files parsed) passed; `systemd-analyze --user verify` of both units → exit 0, no output.
  - PROTOCOL §14: `npx vitest run tests/check-plan.test.ts` → 189 passed.
  - `pnpm check` (§7 exception (a), the implementer's one run, detached, started at load 10.8) → exit 0, "run-check: all steps
    passed"; vitest 3 failed | 15476 passed, the 3 being the KNOWN-FAILURE `evaluate-decision.differential` tests. The reviewer's
    run ticks the box.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node
  scripts/check-plan.mjs` → 0 (647 valid; stale-tracker warnings, by design on a branch); `npx vitest run
  tests/vitest-projects.test.ts tests/mutation-runner.test.ts` → 28 passed. Generators: none can change (no TSIR, corpus,
  digest or census input).
- Pre-review gate: no `packages/<pkg>/` in the diff. Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs
  --step <name>`): `10-plan-lint`, `65-mutation`, `66-mutation-attestation`, `82-lean-seam`, `85-extract-callers` → each "all
  steps passed".
- Tree: base `da5c014b`. Baseline-only: yes.
- Probes (implementer mutations, each applied alone to `scripts/mutation-runner.mjs`, `npx vitest run tests/mutation-runner.test.ts`):
  skip-already-attested inverted → "skips a package already attested"; ignoreStatic skip removed → "skips an ignoreStatic
  package"; red branch → green → "a red attestation appends a filing request"; stale bound `age <= 7` → `age < 0` → "files
  nothing while the latest attestation is fresh"; never-attested → fake request → "a package that was never attested files no
  stale request"; request dedupe removed → "one stale request per stale attestation"; slot `running < cap` → `<=` → "waits
  while … 3 Stryker runs"; `load <= limit` → `<` → "admits a run at exactly the limit"; concurrency floor and NaN guard removed
  → "lowers the cold run's concurrency"; live-lock refusal removed → "one run at a time" + "a busy lock makes a run do nothing";
  dead-lock replacement removed → "one run at a time"; `if (!nested)` removed, `--worker` check, `exec stryker run` prefix and
  `stryker … run` subcommand checks → "counts Stryker runs, not the shells…"; worktree removal in `finally` and stale-worktree
  removal → "leaves main's ref … the worktree is removed" + "removes a worktree a killed run left behind"; busy branch →
  "a busy lock makes a run do nothing"; flaky-only kill, confirmed timeout, Hit-limit branches of `undetectedOf` → "ages and
  undetected mutants"; unit-file refusal → "parseUnit … refuses"; CLI command / status-packages / package-name refusals →
  "parses run and status and refuses the rest"; state-dir env → "the state directory is outside the checkout". 27 mutants,
  27 killed (2 first survived: tests added in 870fd328).
- Regenerated artifacts: unchanged. Flakes: none.
- Evidence: `mutation-ledger` 48a83d60 (the attestation above); runner log `~/.local/state/tsl-mutation-runner/runner.log`.
- Deviations:
  1. Incremental reuse is limited to "already attested at an identical input hash: skip". A Stryker seed from an earlier
     attestation's commit is not a run of the evidence at C, so T-P2-96's verifier refuses it (`kind`: seedFrom must name
     earlier runs of the same evidence); every other change runs cold. Keeps D-15 decision 7's goal (no unsound reuse).
  2. The runner skips a package whose Stryker config sets `ignoreStatic` (translate) before any Stryker work: the verifier
     refuses the iterate profile until T-P2-100's audit profile exists, so a ~150 machine-hour run would be refused anyway.
  3. Stryker cap counting: `pgrep -fc 'exec stryker run'` printed 3–4 for the single T-P2-99 run (its two wrapper `bash -c`
     shells and the calling shell match the text). The runner counts runs from `/proc` instead (`strykerRunning`, tested); the
     e2e run was started with 1 real Stryker run on the machine (T-P2-99's) although the literal pgrep count was 3. PROTOCOL §14
     now tells agents to also count the runner's workers (`pgrep -fc 'mutation-(ledger|enumerate)\.mjs --worker'`).
  4. Claim commit (18e0f2d4) added T-P2-101 to `depends_on` of T-TRK-10 and T-TRK-20, which touch `.plan/PROTOCOL.md` (V10
     made `--write` refuse the claim otherwise; same pattern as e348671b).
  5. Stale requests: "stale" = the run could not attest and the package's latest attestation is older than STALE_DAYS = 7
     (D-15 decision 12's target; T-P2-108 binds the bound); a package never attested files none (absence is T-P2-108's).
- Open: the systemd units were verified (`systemd-analyze`) but not installed on this machine (installing is the owner's
  choice; H-16 hardware still open). front has no attestation yet (its full run is far longer; T-P2-102: ~6,000 machine-h).
- Next: reviewer re-runs the acceptance; the e2e attestation is on `mutation-ledger` at 48a83d60 (re-running the runner at the
  same main skips tsir as already attested; a fresh e2e needs `--state-dir` anywhere and a main whose tsir input hash differs).

### 2026-12-11T21:40Z · wf46-rev-T-P2-101 · review → in-progress (changes requested)
- Verdict: **changes requested**. The implementation and the e2e attestation hold up. The bounce is for test gaps only:
  five guards or wirings the runner adds survive removal (§7 implementer mutations, §9 step 3).
- §9.1 diff: 7 files. Six are inside `touches`; the seventh is the `vitest.config.ts` hunk, which only adds
  `tests/mutation-runner.test.ts` to `SPAWNING_TESTS` and counts as inside (§8 SPAWNING_TESTS rule).
  `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. This is a solo exception
  (§7 (a): scripts/**). Deviations 1–6 are judged acceptable:
  1. `verify` line 532 (`kind`: seedFrom must name earlier runs) refuses a cross-commit seed, so the runner runs cold.
     The deliverable allows "cold, or …".
  2. The translate config sets `ignoreStatic`. The real `ignoresStatic` stage returns tsir false, front false,
     translate true.
  3. `processTable` ppid parsing matched `process.ppid` on this machine.
  4. No comment.
  5. No comment.
  6. No comment.
- §9.2 acceptance, re-run:
  - `mutation-ledger` 48a83d60 = "attest tsir at da5c014bbfb4: green, strict 85.49 %"; da5c014b is an ancestor of
    main.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation` → "all steps passed".
  - The step module (re-verifies the stored evidence) → "tsir: >= 80 attested at da5c014bbfb4 (2026-12-11), strict
    full-denominator 85.49 % (7001/8189)", exit 0.
  - `npx vitest run tests/mutation-runner.test.ts tests/check-plan.test.ts tests/vitest-projects.test.ts` → 3 files,
    220 passed. Load was 11, with 0 real Stryker runs.
- §9.3 reviewer probes, each applied alone to `scripts/mutation-runner.mjs` and run with
  `npx vitest run tests/mutation-runner.test.ts`. 12 probes: 3 killed, 9 survived.
  - Killed:
    - red branch on `=== "green"` → "a red attestation appends a filing request…";
    - `removeStaleWorktrees` scans nothing → "removes a worktree a killed run left behind";
    - `undetectedOf` lists every mutant → "a red attestation…" + "ages and undetected mutants".
  - Survived:
    - (S1) `pinnedMain` default ref `refs/heads/main` → `HEAD`;
    - (S2) the `await waitForSlot(…)` before the enumeration removed;
    - (S3) the `waitForSlot` before the cold run replaced by `[{ load: 0 }]`;
    - (S4) `TSL_STRYKER_CONCURRENCY` dropped from the cold run's env;
    - (S5) `main`'s run exit code inverted (`=== "failed"`);
    - (S6) stale bound `age <= STALE_DAYS` → `age < STALE_DAYS`;
    - (S7) `processTable` ppid field `[1]` → `[0]`;
    - equivalent: `appendRequest`'s no-ledger throw removed (`read-tree null` throws anyway, and the caller never
      reaches it without a ledger);
    - not a defect: `process.env.TMPDIR = tmp` removed (hygiene only).
- §9.4 cheap gates:
  - `pnpm typecheck:packages` → 0;
  - `node scripts/check-front-hygiene.mjs` → "front hygiene: ok";
  - `node scripts/check-plan.mjs` → 0.
- §9.5 not run (the outcome is not approve). No rebase, no full gate, no merge.
- Findings (fix, then record each `mutation → killing test`):
  - [ ] F1 (S2, S3: §14 back-off wiring). No test shows that `attestPackage` waits before each Stryker stage. Every
        test uses the `quiet` slot, which always admits. Add an `attestPackage` test with a slot whose samples start
        above 24, or with 3 runs. Record the stage order, for example `sleep` calls happen before `enumerate` and again
        before `cold`. The acceptance line "load back-off … tested" must cover the runner, not only `waitForSlot` alone.
  - [ ] F2 (S4: load-aware concurrency). No test checks that the cold run (and `attest`) receive
        `TSL_STRYKER_CONCURRENCY = concurrencyFor(<admitting load>)`. Assert it, for example: admitting load 15 → "3"
        in the env passed to the `cold` stage.
  - [ ] F3 (S1: pinning). The fixture's HEAD is always `main`, so pinning `HEAD` is indistinguishable. Add a run made
        while the repository's HEAD is on another branch at a different commit. Assert that `outcome.commit` is
        `refs/heads/main`'s sha, and that HEAD and the other branch are unchanged.
  - [ ] F4 (S5: CLI exit status). systemd and the operator read `run`'s exit status (1 when a package failed, 0 when
        busy or all attested or skipped), and nothing tests it. Make `main` testable (for example, pass the
        `runOnce` options or stages through an injectable parameter) and test both statuses.
  - [ ] F5 (S6: boundary). Add `staleRequest` / run cases at exactly `STALE_DAYS` (no request) and `STALE_DAYS + 1`
        (request). Only 44 days and 3 days are covered now.
  - [ ] F6 (S7, minor). `processTable()` on the real `/proc` is untested. Assert that the entry for `process.pid`
        has `ppid === process.ppid` and the argv of the running process.
- Notes, not blocking:
  - The `takeLock` stale-lock path can, in a narrow race, remove a live lock whose `owner` is not yet written:
    `mkdir` then `writeFileSync`, and a concurrent taker reads an empty owner as dead. The oneshot unit makes it
    unlikely; consider treating an owner-less lock younger than a few seconds as live.
  - The timer-driven runner would start front's cold full-scope run (T-P2-102 estimate: thousands of machine-hours)
    on this shared machine. Keep the units uninstalled until H-16 is decided; the handoff already says so.
- baseline-only: n/a (no full gate run).


### 2026-12-11T20:28Z · wf46-impl-T-P2-101 · in-progress → review
- Did: fixed F1–F6 of the review above. Code: `main(argv, io, run = runOnce)`, the one-run function injectable, the exit
  status documented (2 bad command line; for `run` 1 when a package failed or the run threw, 0 when busy or every package
  was attested or skipped). Tests (`tests/mutation-runner.test.ts`, 24 → 29):
  - F1, F2: "attestPackage waits for a slot before the enumeration and again before the cold run, and runs cold and attest at
    the admitting load's concurrency": slot samples 30 → 21 with 3 runs → 21 (admit), then 26 → 15 (admit); the recorded
    order is `sleep, sleep, enumerate, sleep, cold never 3, attest 1 3` (concurrencyFor(15) = 3, not the first wait's 1).
  - F3: "pins refs/heads/main while HEAD is on another branch at another commit, and moves neither": a fresh fixture repo
    with HEAD on `other` one commit ahead; `outcome.commit` and the worktree's HEAD are main's sha; HEAD, `other`, `main` and
    the working tree unchanged.
  - F4: "run exits 1 when a package failed or the run threw, 0 when busy or every package was attested or skipped":
    attested+failed → 1, failed → 1, attested+skipped → 0, busy → 0, throw → 1 with the message; the options passed
    through (`repo`, `stateDir`, `packages`); `process.env.TMPDIR` restored.
  - F5: "an attestation exactly STALE_DAYS old is not stale; one day older is" (`staleRequest` at age 7 → null, at 8 → the
    request keyed by the latest attestation, reason "is 8 days old").
  - F6: "processTable reads the real /proc: this process, its parent and its argv" (`ppid === process.ppid`, argv equals
    /proc/self/cmdline, the parent is in the table).
- Mutations (each applied alone to `scripts/mutation-runner.mjs`, `npx vitest run tests/mutation-runner.test.ts`, the file
  restored after; 12 mutants, 12 killed):
  - S1 `pinnedMain` default ref → `HEAD` → "pins refs/heads/main while HEAD is on another branch…";
  - S2 `waitForSlot` before the enumeration removed → "attestPackage waits for a slot…";
  - S3 `waitForSlot` before the cold run → `[{ load: 0 }]` → "attestPackage waits for a slot…";
  - S4 `TSL_STRYKER_CONCURRENCY` dropped from the cold env → "attestPackage waits for a slot…";
  - S4b dropped from attest's env → same test; S4c concurrency from the first sample instead of the admitting one → same test;
  - S5 `main`'s exit inverted (`=== "failed"`) → "run exits 1 when a package failed…"; S5b busy → 1 → same test; S5c `main`
    ignores the injected `run` → same test;
  - S6 `age <= STALE_DAYS` → `<` → "an attestation exactly STALE_DAYS old…"; S6b → `<= STALE_DAYS + 1` → same test;
  - S7 `processTable` ppid field `[1]` → `[0]` → "processTable reads the real /proc…".
- Acceptance (unchanged boxes; the new tests strengthen "load back-off … tested" to cover the runner's wiring):
  - `npx vitest run tests/mutation-runner.test.ts` → 29 passed (load 7.9).
  - `pnpm check`: deferred to §9 step 5 (the implementer's one §7 (a) run is in the entry above; this fix found no failure of
    that run to confirm, so no second run).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node
  scripts/check-plan.mjs` → 0 (647 valid, 2 stale-tracker warnings, by design on a branch); `npx vitest run
  tests/vitest-projects.test.ts tests/mutation-runner.test.ts tests/check-plan.test.ts` → 3 files, 225 passed.
- Pre-review gate: no `packages/<pkg>/` in the diff. Check-steps, one module per command (`node --input-type=module -e '…'
  ./scripts/check-steps/<NN>.mjs`): `10-plan-lint` → 0; `65-mutation` → 0 ("consistent for tsir, front, translate");
  `66-mutation-attestation` → 0; `68-test-time-budget` → 0 ("12512 tests judged, 0 over budget").
- Tree: branch base still `da5c014b` (main is now `c147c561`; not rebased, the reviewer rebases per §9). Touches unchanged
  (`scripts/mutation-runner.mjs`, `tests/mutation-runner.test.ts`). Flakes: none. Baseline-only: n/a (no full run).
- Not changed (reviewer's non-blocking notes): the `takeLock` owner-less-lock race and keeping the units uninstalled until
  H-16 (already in Open above).

### 2026-12-11T22:10Z · wf46-rev-T-P2-101 · review → done (approved, solo)
- Verdict: **approved**. `train: solo`: §7 exception (a) (the diff touches `scripts/**` and `.plan/PROTOCOL.md`), so the
  reviewer ran the full gate once and merges alone (§9 step 5).
- §9.1 diff (second review): c3d1d8cf changes `main` only by making the one-run function injectable
  (`main(argv, io, run = runOnce)`) and documenting the exit status; the rest is 5 new tests. The 7 files are as in
  the first review (six in `touches`, plus the `SPAWNING_TESTS`-only hunk of `vitest.config.ts`, §8).
  `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. Deviations: the
  un-rebased base is resolved by this rebase. Keeping the two non-blocking notes open is accepted. The
  handoff-timestamp remark is accepted: this entry uses true UTC.
- Findings F1–F6 of the first review: each is closed by the new tests below. I re-ran them; they pass.
  - [x] F1/F2: "attestPackage waits for a slot before the enumeration and again before the cold run…"
  - [x] F3: "pins refs/heads/main while HEAD is on another branch…"
  - [x] F4: "run exits 1 when a package failed or the run threw, 0 when busy…"
  - [x] F5: "an attestation exactly STALE_DAYS old is not stale; one day older is"
  - [x] F6: "processTable reads the real /proc…"
- §9.2 acceptance, re-run:
  - `npx vitest run tests/mutation-runner.test.ts tests/check-plan.test.ts tests/vitest-projects.test.ts` → 3 files,
    225 passed (before and after the rebase).
  - `66-mutation-attestation`, run on the rebased tree → "tsir: >= 80 attested at da5c014bbfb4 (2026-12-11), strict
    full-denominator 85.49 % (7001/8189), input hash fd8184a1dc0c", exit 0.
  - The other acceptance lines are covered by the same test file and by `tests/check-plan.test.ts`.
- §9.3 reviewer probes: 12, independent of the implementer's list. Each was applied alone and checked with
  `npx vitest run tests/mutation-runner.test.ts`. Result: 11 killed, 1 survived (equivalent on reachable input).
  - Killed, mutations of `scripts/mutation-runner.mjs`:
    - R1: cold run moved before the second `waitForSlot` → "attestPackage waits for a slot…";
    - R2: `countRunning` sampled even above the load limit → "attestPackage waits for a slot…";
    - R3: `main` drops the `busy` case → "run exits 1 …";
    - R4: `main` exits 0 when some package attested → "run exits 1 …";
    - R5: `addWorktree` at `HEAD` instead of the pinned commit → "pins refs/heads/main …";
    - R7: ppid from field `[2]` → "processTable reads the real /proc…";
    - R8: `ageInDays` uses `Math.ceil` → the stale tests and "ages and undetected mutants";
    - R9: stale bound skewed at `STALE_DAYS` → "an attestation exactly STALE_DAYS old…";
    - R10: `main` returns 0 after a throw → "run exits 1 …".
  - Killed, mutations of the new tests:
    - T1: the slot stub always admits → the back-off test fails;
    - T2: HEAD left on main in the pin test → the pin test fails.
  - Survived:
    - R6: `stat.lastIndexOf(")")` → `indexOf`. It is equivalent unless a process's `comm` contains ")". It is not a
      defect in the code. Non-blocking note: a fixture `/proc` passed to `processTable(proc)` with a comm such as
      `a) b` would pin it.
- §9.4 cheap gates, on the rebased tree:
  - `pnpm typecheck:packages` → 0;
  - `node scripts/check-front-hygiene.mjs` → "front hygiene: ok";
  - `node scripts/check-plan.mjs` → 0.
- Pre-review gate, on the rebased tree, one module at a time:
  - `10-plan-lint` → 0 (647 valid);
  - `65-mutation` → 0;
  - `66-mutation-attestation` → 0;
  - `68-test-time-budget` → 0 (12512 tests judged, 0 over budget).
- §9.5: rebased onto `main` c147c561. R4 does not apply: the task lists no regenerated artifact.
  - Full gate: `pnpm check`, started detached at load 8.65 with 1 Stryker run on the machine → exit 0, "run-check: all
    steps passed".
  - vitest: 3 failed | 15481 passed. The 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests.
  - **baseline-only: yes.**
- Main moved during the gate, to d7ee9426, a plan-only filing commit (three P0 task files and `.plan/TRACKER.md`).
  Following §9 step 3, I rebased onto it and re-ran only what it can affect: `node scripts/check-plan.mjs` and
  `npx vitest run tests/check-plan.test.ts`.
- Flakes: none.
