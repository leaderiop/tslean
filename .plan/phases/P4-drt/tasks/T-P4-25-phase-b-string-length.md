---
id: T-P4-25
title: "The runner's Phase B dies on 'Invalid string length' after a 27 h translate Phase A: stream the seed, keep Phase A's result, log the stack"
phase: P4
lane: drt
status: done
owner: wf72-impl-T-P4-25
claimed_at: 2026-12-13T16:21:02Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/mutation-ledger.mjs"
  - "scripts/mutation-runner.mjs"
  - "tests/mutation-ledger.test.ts"
  - "tests/mutation-runner.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-25 — The runner's Phase B dies on "Invalid string length" after a 27 h translate Phase A

## Goal
A full-package attestation whose Phase A report is large (translate at main 1281d1f4) gets through Phase B and attests, and a failure after Phase A no longer throws away Phase A's hours of work.

## Why
The systemd runner (`tsl-mutation-runner.service`) ran translate at 1281d1f48f73:
- Phase A, cold full-scope at concurrency 3: 2026-12-12T13:10:58Z → 2026-12-13T16:18:47Z ("Done in 1,627 minutes", final score 92.84, break threshold 80).
- `2026-12-13T16:18:49.080Z mutation-runner: translate: phase-B: seeded full-scope re-run of 687 mutant(s) at concurrency 4`
- `2026-12-13T16:18:50.458Z mutation-runner: translate: failed: Invalid string length` — 1.4 s later, before any Stryker output, so it is the runner/ledger (seed or report handling, probably a `JSON.stringify` or a string concatenation of the whole Phase A report with its per-test coverage), not Stryker.
- The unit then exited 1 and removed its worktree, so the Phase A report is gone: 4 days 1 h of CPU lost. The log has no stack trace, only the message.
Without a fix, translate can never attest on this host, and every retry costs another ~27 h.

## Read first
- `scripts/mutation-ledger.mjs`: the seeded primitive (`seededRerun`, the seed builder near "A report without the mutants whose keys are in `targets`"), the profile phases A/B/C, every place a whole report is stringified, read or written.
- `scripts/mutation-runner.mjs`: `stages.seeded`, how a phase failure is reported, the worktree cleanup in `finally`.
- `journalctl --user -u tsl-mutation-runner --since "2026-12-13 17:00"` (read only).
- `.reports/tsl/mutation-cost/README.md` and `coverage-copy-fix.md` (T-P2-141 met the same V8 limit in Stryker's dry-run coverage; the fix spilled to a file).

## Deliverables
1. Find the exact site: reproduce the error with a synthetic report the size of translate's (mutants × tests × coverage arrays: build it in the test, never run Stryker), and name the call in the handoff.
2. Fix it without changing what is attested: stream or chunk the large JSON (write per-mutant, or drop fields the seed does not need, such as per-test coverage the seeded primitive never reads; prove which fields are unused), so no single JS string exceeds V8's limit (~512 MiB / 2^29−24 chars).
3. Keep Phase A's result: before Phase B starts, the runner saves the Phase A report (and its run record) under the runner's state directory outside the worktree, keyed by package and commit; a later run of the same package at the same commit resumes at Phase B from that saved report instead of re-running Phase A, under the same ledger validation (incremental, seedFrom, dry-run green). Clean the saved report once that package attests or the commit is no longer main's.
4. A failure prints the error's stack, not only its message.
5. Tests: the synthetic oversize report goes through the seed and the ledger without the error (fails before the fix); the resume-from-saved-Phase-A path; the stack is logged.

## Instructions
1. Never stop, restart or edit the live `tsl-mutation-runner` unit or `~/.local/state/tsl-mutation-runner`; tests use temporary state directories.
2. Never run Stryker (no `TSL_MUTATION`, no mutant runs) in tests: build reports in memory. §14 Stryker cap applies to anything else.
3. Keep every ledger rule (merge-by-key, seeded byte-identity, profile phases) unchanged; the saved Phase A is evidence of the same run, not a new kind.

## Acceptance criteria
- [x] The synthetic translate-size report reproduces "Invalid string length" before the fix and passes after — `npx vitest run tests/mutation-ledger.test.ts tests/mutation-runner.test.ts` → passes
- [x] A run at the same package and commit after a Phase B failure resumes from the saved Phase A (test) and the saved report is removed after attestation (test)
- [x] A phase failure logs the stack (test)
- [x] `pnpm check` exits 0 (reviewer §9 step 5; solo merge, `scripts/**`)

## Pitfalls
- The fix must hold for front too (its report is larger: 26k static mutants on main, 574 after T-P2-121).
- Streaming JSON must stay byte-identical to what `JSON.stringify` would produce where the ledger compares bytes (seeded byte-identity).

## Out of scope
- Reinstalling or re-patching Stryker (T-P2-141, done). Mutation testing on CI (owner decision 2026-12-13: none).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 orchestrator: filed
- Filed from the runner journal of 2026-12-13 (translate Phase A done at 92.84 after 27 h, Phase B failed in 1.4 s with "Invalid string length", worktree removed).

### 2026-12-13T17:40Z · wf72-impl-T-P4-25 · in-progress → review
- Did:
  - **The exact site (deliverable 1).** `seededRerun` in `scripts/mutation-ledger.mjs`: `writeFileSync(seedFile, JSON.stringify(seeded))` with `seeded = withoutTargets(seed, targets)`. That runs right after the runner logs `phase-B: seeded full-scope re-run` and before the worker starts, which matches the 1.4 s in the journal. The cause: `mergeReports` gives every test its test key (`<file>@<line>:<col>\n<name>`, about 150 to 300 chars) as its id, and every mutant's `coveredBy` repeats those keys. tsir's real attestation: 476k coverage entries and an 89.6 MB merged report. Translate has 15,211 mutants and 2,572 tests, so its key-id seed passes V8's 536,870,888-char string cap, while Phase A's raw report (numeric ids), handed over as one compact string, still fit. The same blow-up was waiting further on: `publish` (`gzipSync(canonicalJson(result.merged))` and `canonicalJson(evidence)`) and `readAttestation` (`canonicalJson(merged) !== gunzip(...).toString()`, `JSON.parse` of the evidence).
  - **Fix without changing what is attested (deliverable 2).** (a) The seed file is `compactTestIds(seed)`: short base-36 test ids in tests, `killedBy` and `coveredBy`. Equal ids stay equal, and an unknown id keeps its spelling (no short id takes it). So `normalizeReport` of the compact seed equals that of the seed. Stryker never compares old test ids with new ones: `incremental-differ.js` `collectReusableTestInfo` re-keys each old test by `testToIdentifyingKey` (file, location, name) and maps `killedBy`/`coveredBy` through its own `byId` table, so the seeded run is unchanged. The real fixture seeded runs in `tests/mutation-ledger.test.ts` (superset clause, byte-identical reuse) pass on the compact seed. `writeSeedFile` streams it to disk and refuses, before Stryker starts, a seed whose text would still exceed what Stryker's single `JSON.parse` (`project-reader.js` `readIncrementalReport`) can read. (b) `emitJson`/`jsonBuffer`/`writeJsonFile` write `JSON.stringify` or `canonicalJson` text in chunks of about 1 MiB, byte-identical to both (sorted keys, V8's array-index-first key order, omitted members, `toJSON`, final newline). `publish` gzips `jsonBuffer(..., { canonical: true })`, the same bytes as before. `readAttestation` compares with `sameJsonText` (chunk by chunk) and parses the evidence with `parseJson`: `JSON.parse` below the cap, else `parseLargeJson`, a Buffer parser that never builds one whole string, interns strings of 4,096 chars or fewer, and keeps an own `__proto__`. The worker hand-off (`out.json`) uses `writeJsonFile`/`readJsonFile`, and the reporter copies with `structuredClone` instead of a JSON round trip. (c) Stryker writes its own pretty `JSON.stringify(report, null, 2)` to the seed file after a seeded run (`mutation-test-report-helper.js` `reportAll`, after `onMutationTestReportReady`). For front-size reports that can overflow after hours, so `runStryker` treats only that failure as a warning: mode seeded, report and plans already recorded, `RangeError` "Invalid string length". The file is the run's temporary and is removed unread. No ledger rule changed: merge by key, seeded byte-identity, profile phases, manifest and stored formats are as before. Check-step 66 re-verified the real tsir attestation `1281d1f48f73` through the new `readAttestation` (green, 83.98 %, integrity clean), so the chunked canonical text equals the stored 89.6 MB report byte for byte.
  - **Saved Phase A (deliverable 3), `scripts/mutation-runner.mjs`.** `auditRuns` takes `phaseA` (resume: no cold run, checked by `isResumablePhaseA`: run `phase-A`, phase A, cold, full scope, dry run green, not incremental) and `onPhaseA` (called with a new Phase A before Phase B). `attestPackage({ stateDir })` saves Phase A to `<state>/phase-a/<pkg>/<commit>/phase-a.json` (format `tsl-mutation-saved-phase-a/1` with package, commit, input hash and versions; written in chunks through a renamed `.partial`). Saving is best effort: a save failure is logged and Phase B goes on. The next run of the same package at the same commit loads it (`loadPhaseA`: format, package, commit, input hash, Stryker and Node versions, `isResumablePhaseA`), logs `resumed from the saved Phase A`, and starts at Phase B with `seedFrom: ["phase-A"]`. A non-matching saved run is logged, removed, and Phase A runs again. Removal happens when the package is attested or skipped as already attested, and `runOnce` prunes saved runs of every commit other than the pinned main. The evidence is verified exactly as before (same `verify`).
  - **Stack (deliverable 4).** `attestPackage` logs `<pkg>: error: <message>` followed by the stack frames (`stackFrames`). The runner and ledger CLIs print the message line, then the frames. The ledger CLI keeps the message first because `tests/mutation-timeouts.test.ts` (outside touches) matches `^mutation-ledger: <message>`. The `attestPackage` result shape is unchanged.
  - Tests (in memory, no Stryker launched by any new test; the existing fixture Stryker runs of both files are unchanged): `tests/mutation-ledger.test.ts`, describe "reports larger than one JS string (T-P4-25)", 13 tests. They cover a synthetic translate-size report (1,500 mutants x 1,500 tests, about 300-char test keys): `JSON.stringify(seed)` throws "Invalid string length" (the pre-fix site), and `seededRerun` with a worker that reads the seed as Stryker does gets the same normalized report. `canonicalJson(merged)` throws, while `jsonBuffer` gives more than 536,870,888 bytes, `sameJsonText` accepts it and rejects a flip, a truncation or an extra byte, and `parseJson` parses it back to the same report. Further tests: emitJson byte-identity (edge keys, omitted members, toJSON, chunking), parser equality and refusals, compactTestIds identity and foreign ids, the seed limit, `runStryker`/`isSeedWriteOverflow`, `auditRuns` resume/onPhaseA order/refusal, `isResumablePhaseA`, CLI stack. `tests/mutation-runner.test.ts`, describe "the saved Phase A (T-P4-25)", 7 tests with fake stages: a Phase B RangeError keeps Phase A on disk and logs the stack (frame `failingB`). The next attempt resumes (cold count unchanged, Phase B seeded from `phase-A`, evidence carries the saved run) and the saved run is removed after attestation. Also: refusals (input hash, versions, phase, unparsable, format, package) and re-run, prune keeping main's, removal on skip, save failure goes on. The runner CLI test now expects the frames after the message.
- Acceptance:
  - `npx vitest run tests/mutation-ledger.test.ts tests/mutation-runner.test.ts tests/mutation-timeouts.test.ts tests/mutation-gate.test.ts tests/mutation-incremental.test.ts tests/nightly-workflow.test.ts` → exit 0, 6 files, 286 passed (every test file that imports the two scripts; load 9.99, 1 Stryker run on the machine)
  - criterion 1 (synthetic report reproduces before the fix, passes after): the ledger tests "reproduces the Phase B failure", "seededRerun takes the translate-size seed…" and "writeSeedFile writes it…", plus "publish's and readAttestation's canonical text…" for the next failure → pass. Mutations L05 and L07 (seed not compacted, or the old `JSON.stringify` seed site restored) make them fail.
  - criterion 2 (resume after a Phase B failure; removed after attestation): runner tests "the next run … resumes from it" and "the saved Phase A is removed once the package is attested" → pass
  - criterion 3 (a phase failure logs the stack): runner test "a Phase B failure keeps Phase A on disk, and the failure is logged with its stack" plus the two CLI tests → pass
  - criterion 4 (`pnpm check` exits 0): deferred to §9 step 5 (reviewer, solo merge). Because of §7 exception (a) (`scripts/**`), the implementer's single full run is `pnpm check` → exit 0 (1,568 s vitest, 96 steps, `run-check: all steps passed`). Its only failures were the 3 KNOWN-FAILURE `evaluate-decision.differential` tests.
  - cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (690 tasks valid; 1 warning: `.plan/TRACKER.md` stale, by design on a branch, §2)
  - check-steps whose input the diff changes, one each: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` → exit 0; `--step 66-mutation-attestation` → exit 0 (tsir green 83.98 % re-verified through the new readAttestation; front, translate: no attestation); `--step 67-mutation-policy` → exit 0
  - pre-review gate: the diff touches no `packages/<pkg>/`, so no package suite applies; the affected root tests are listed above
- Tree: `3c417645f2b6ced63d78938e528339bd97b921fa` (code commit 3a1d7f011); base 10f3d8917 (main at claim)
- Baseline-only: yes (the implementer's full run: only the 3 known evaluate-decision.differential failures)
- Probes (implementer mutations, §7): 57 run, 57 killed, 0 survivors. The harness applied each mutation alone, ran the named file with `-t`, and restored from HEAD. It waited for load ≤ 24 and fewer than 3 Stryker runs before each run.
  - Ledger: L01 compact without the foreign-spelling skip, L02 foreign ids shortened, L03 no memo, L04 testFiles always written → compactTestIds test. L05 seed not compacted → seededRerun/writeSeedFile translate-size tests. L06 no seed limit → writeSeedFile refuses test. L07 old `JSON.stringify` seed site → seededRerun translate-size test. L08–L12 each condition of isSeedWriteOverflow dropped, L13 runStryker swallows all → tolerance test. L14 index keys not first, L16 toJSON ignored, L17 no final newline, L18 `{}` closed as full, L19 never flushes, L20 index keys unsorted → emitJson test. L15 omitted members written → the file's beforeAll (the fixture worker hand-off writes undefined as null) and the emitJson test. L21 length unchecked, L22 always JSON.parse → publish/readAttestation translate-size test. L23 `__proto__` assigned, L24 trailing text, L25 control characters, L26 escapes undecoded → parser test. L27–L31 each isResumablePhaseA check → isResumablePhaseA/auditRuns tests. L32 refusal not thrown, L33 onPhaseA not called, L34 saved Phase A ignored → auditRuns test. L35 publish non-canonical report, L36 readAttestation comparison inverted → "check-step 66 fails on a broken ledger entry…". L37 CLI without stack, L38 stackFrames keeps the message line → CLI stack test. L39 seededRerun ignores its worker → seededRerun test.
  - Runner: R01 skip keeps it → skip test. R02 attested keeps it → removed-after-attestation test. R03–R08 each loadPhaseA check, R09 unparsable throws, R10 refusal unhandled → refusal test. R11 save failure fails the package → cannot-be-saved test. R12 prune removes main's, R13 no prune → prune test. R14 no stack logged → stack test. R15 no existence guard → saved-Phase-A tests. R16 CLI without stack → "run exits 1 …". R17 phaseA not passed, R18 onPhaseA not passed → resume/saved tests.
  - Two branches I wrote first were removed as redundant before the mutation pass: an explicit `null` for omitted array items (`write` already spells them null) and a bounds check in `sameJsonText` (`subarray().equals` already fails).
- Regenerated artifacts: unchanged (none listed; no generator input touched)
- Flakes: none. Note: one run of the two test files (both pass) started at load 26.1, above the guard. Every later Stryker-spawning run, the mutation harness and the full check started at load ≤ 24.
- Evidence: the commits on this branch; the mutation log was a scratch file (not evidence, §8)
- Deviations:
  1. `runStryker`/`isSeedWriteOverflow` (Stryker's own pretty write of the temporary seed file) goes slightly beyond the named failure. It was added because front's Phase B would otherwise die at the end of a run of hours (task pitfall "must hold for front too"). Accepted by me; the reviewer may judge it.
  2. `seededRerun` gained an injectable `worker` option (default: the Stryker worker) so the oversized seed can go through `seededRerun` itself in a test without Stryker.
  3. No touches amendment: every change is inside the four listed files plus this task file.
- Open / risks:
  - Memory and disk on the runner host: `publish` holds the canonical merged report as one Buffer before gzip, and `readAttestation` holds the gunzipped bytes. For translate that is probably 1 to 3 GB (key-id coverage, pretty-printed), external to the V8 heap; the unit's previous peak was 7.1 GB. The saved Phase A of translate is roughly Phase A's compact report (hundreds of MB) under `~/.local/state/tsl-mutation-runner/phase-a/`, on a disk now at about 7.5 GiB free (it was 5.7 GiB earlier today).
  - The saved Phase A is removed only on attestation, skip or a commit change (the spec). A deterministic failure after Phase A (for example a verify refusal at attest) is retried from the saved run at every run while main stays at that commit. That is the intent (no 27 h re-run), but it means the same failure repeats until main moves.
  - The live runner runs the primary checkout's scripts, so it gets this fix only after the merge. The 1281d1f4 Phase A is already lost (its worktree was removed before this change), so translate's first run after the merge re-runs Phase A once (about 27 h).
- Next: the reviewer runs §9 solo (exception (a), `scripts/**`): the full gate once, which ticks criterion 4, then the merge. Independent probe ideas: emitJson against `canonicalJson` on a real ledger report (`git show mutation-ledger:<dir>/report.json.gz`), and the compact seed against a real fixture seeded run.

### 2026-12-13T20:35Z · wf72-rev-T-P4-25 · review → review (blocked: environment, §14 disk floor)
- Verdict: **blocked** at §9 step 5. Steps 1 to 4 found nothing that blocks approval; the full gate could not finish.
- Step 1 (diff): the diff stays inside touches (4 files plus this task file). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. Solo exception (§7 (a), `scripts/**`). Deviations: 1 (`runStryker`/`isSeedWriteOverflow`) accepted. It tolerates only a seeded-mode `RangeError` "Invalid string length" after the report and plans are recorded, the "must hold for front too" pitfall needs it, and P8/L08–L13 guard it. 2 (the injectable `worker`) accepted as a test seam. 3 and 4 accepted.
- Step 2 (acceptance): `npx vitest run tests/mutation-ledger.test.ts tests/mutation-runner.test.ts tests/mutation-timeouts.test.ts tests/mutation-gate.test.ts tests/mutation-incremental.test.ts tests/nightly-workflow.test.ts` → exit 0, 6 files, 286 passed (load 22.7). Criteria 1 to 3 hold.
- Step 3 (independent probes):
  - Real-data probe on the tsir attestation `1281d1f48f73` (`mutation-ledger` branch). `parseLargeJson` equals `JSON.parse` on report and evidence. `jsonBuffer(merged, {canonical})` is byte-identical to the stored `report.json.gz` content and to `canonicalJson`, and so is the evidence. Plain `jsonBuffer` equals `JSON.stringify`. `sameJsonText` is true. `compactTestIds` keeps `normalizeReport` equal on every evidence run and on the merged report (80.6 M → 8.2 M chars).
  - Mutations, 17 run, 14 killed:
    - Killed (P-series, ledger): P1 toJSON applied in canonical mode, P2 `sameJsonText` drops its length check, P4 killedBy not compacted, P8 overflow warning dropped, P17 index keys sorted as strings, P7r old `JSON.stringify` seed site.
    - Killed (P-series, runner): P11 the saved Phase A removed before attest, P16 the Node version check dropped.
    - Killed (Q-series): Q1 escape byte not skipped, Q3 prune keeps nothing, Q4 no seed limit, Q5 canonical `": "` → `":"`, Q6 auditRuns ignores the refusal.
    - Survived, equivalent: P10 (`loadPhaseA` without its commit check). The file path holds the commit, and the input hash is computed from the commit, so the input-hash check refuses it.
    - Survived, minor test gap (non-blocking): Q2 (a refused saved Phase A not deleted). A re-run Phase A overwrites the same path through `onPhaseA`, and an unsaved one is refused again on the next run. Only the log's "removed" goes unasserted.
    - Survived, uninformative (test mutations): T1 and T2 each remove the only assertion of their behaviour (sameJsonText truncation, the "resumed from" log line).
  - Non-blocking observation: `writeJsonFile` leaves `<file>.partial` behind when `emitJson` throws mid-write, for example on ENOSPC. For `savePhaseA` that file stays under `<state>/phase-a/<pkg>/<commit>/` until attestation or the next prune. Suggested follow-up: `rmSync(partial, {force: true})` in a catch.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (690 tasks valid, 1 warning: `.plan/TRACKER.md` stale, by design on a branch).
- Step 5: rebased onto main 71e9741d4 (clean, 4 commits; R4: no regenerated artifacts listed). Full `pnpm check` started at load 22.7. It reached the vitest phase, then the machine went to load 345 from other workflows' Stryker runs and unrelated I/O. `/home` fell to 3.9 GiB free, below the §14 5 GiB floor, and btrfs space reservation (`handle_reserve_ticket`) stalled processes in D state; no log output for 30 min. I stopped my own check (§14: stop and report below 5 GiB), so it has no exit status. Criterion 4 stays unticked.
- Next: once `/home` has at least 5 GiB free and the load is below 24, a reviewer re-runs §9 step 5 solo on this branch: the full gate once, then the merge. Steps 1 to 4 above need not be repeated unless main moves into these files.

### 2026-12-14T03:40Z · wf74-impl-T-P4-25 (acting as owner wf72-impl-T-P4-25) · in-progress → review
- Did: continuation, no re-claim (owner and claimed_at kept). The wf72 review approved §9 steps 1 to 4 and stopped at step 5 for the environment only (disk 3.9 GiB, load ~345); `/home` now has ~500 GiB free. Fixed its optional finding in scope: `writeJsonFile` (`scripts/mutation-ledger.mjs`) now removes `<file>.partial` when the write fails (for example ENOSPC or a throwing `toJSON`) and rethrows, so `savePhaseA` and the worker hand-off leave no temporary behind. Test: the `writeJsonFile and readJsonFile round-trip` case in `tests/mutation-ledger.test.ts` writes a 2 MiB value whose `toJSON` throws after the first chunk is flushed and asserts the error, no `.partial` and no target file.
- Acceptance:
  - `npx vitest run tests/mutation-ledger.test.ts tests/mutation-runner.test.ts tests/mutation-timeouts.test.ts tests/mutation-gate.test.ts tests/mutation-incremental.test.ts tests/nightly-workflow.test.ts` → exit 0, 6 files, 286 passed (started at load 20.9, 1 Stryker run on the machine)
  - criterion 4 (`pnpm check` exits 0): deferred to §9 step 5 (reviewer, solo merge, `scripts/**`)
  - cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (693 tasks valid, 7 warnings: TRACKER stale on a branch by design, touch overlaps of other tasks)
  - check-steps: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` / `66-mutation-attestation` / `67-mutation-policy` → exit 0 each
- Probes (§7): 1 run, 1 killed. L40 the `rmSync(partial)` cleanup removed → the round-trip test fails (`expected true to be false` on the `.partial` check).
- Branch base: still main 71e9741d4; main has not touched the four files since, so no rebase was needed for this fix (the reviewer rebases at step 5).
- Flakes: none.
- Deviations: none; the change stays inside touches.
- Next: reviewer re-verifies steps 1 to 4 cheaply (the six test files above), then §9 step 5 solo (one full `pnpm check`), then the merge train.

### 2026-12-14T17:50Z · wf74-rev-T-P4-25 · review → done
- Verdict: **approved, solo** (`train: solo`): §7 exception (a) (the diff touches `scripts/**`), and a `critical-path` task. Steps 1 to 4 were re-done independently, not taken from the wf72 review.
- Step 1 (diff): `git diff --stat main...HEAD` → the 4 touches plus this task file. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables 1 to 5 are present. Nothing is out of scope, and both pitfalls are covered: front holds through the short-id seed plus `isSeedWriteOverflow`, and the byte-identity holds (probes below). Deviations: 1 (`runStryker`/`isSeedWriteOverflow`) is accepted, because it tolerates only a seeded-mode `RangeError` "Invalid string length" once the report and plans are recorded. 2 (the injectable `worker`) is accepted as a test seam. The new `writeJsonFile` cleanup (6df44304a, now a0d17e8b0) is inside touches and correct: `closeSync` runs before `rmSync`, and the error is rethrown.
- Step 2 (acceptance): `npx vitest run tests/mutation-ledger.test.ts tests/mutation-runner.test.ts tests/mutation-timeouts.test.ts tests/mutation-gate.test.ts tests/mutation-incremental.test.ts tests/nightly-workflow.test.ts` → exit 0, 6 files, 286 passed (started at load 22.95, Stryker cap respected). Criteria 1 to 3 hold.
- Step 3 (independent probes):
  - Fuzz, throwaway script, seeded LCG: 19,692 random JSON values (edge keys "0", "01", "4294967294", "4294967295", "__proto__", lone surrogate, NUL, -0, 1e21, undefined members and items). `jsonBuffer(v)` = `JSON.stringify(v)`, `jsonBuffer(v,{canonical})` = `canonicalJson(v)`, `parseLargeJson` = `JSON.parse` on both texts, and `sameJsonText` = true. 0 differences. 14 invalid texts (trailing comma, `01`, `1 2`, raw control character, `tru`, `-`, `1e`, `"\x"`, …) were rejected by both parsers alike.
  - compactTestIds, 2,000 random reports whose test ids collide with base-36 spellings and with foreign ids: `normalizeReport(compactTestIds(r))` deep-equals `normalizeReport(r)` → 0 differences.
  - Mutations (each applied alone, the file run with `-t`, then restored; the load guard and Stryker cap were checked before each): V1 `loadPhaseA` without the Stryker-version check → killed (runner "saved Phase A" refusal test). V3 `parseLargeJson` reads `false` as `true` → killed (2 tests). V2 `stackFrames` keeps every line containing "at " instead of `^\s+at ` → **survived**, a minor gap: no test error message contains " at ", and the only effect would be a message line repeated in the log. Non-blocking. V4 to V6 (number bytes, the array-index bound, `sameJsonText`'s final length) were not run as mutations: two other agents' long Stryker runs held the new cap of 2 (PROTOCOL ace99e9ac) for hours. The fuzz probe above exercises those three behaviours directly.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (693 tasks valid, 7 warnings: tracker stale on a branch by design, other tasks' touch overlaps).
- Step 5: rebased onto main f27cd7877 (clean, 6 commits; main has not changed the 4 touched files). R4: no regenerated artifact listed, so nothing to regenerate. Full `pnpm check` ran once, started at load 22.09, on tree a0d17e8b0 → exit 1. 96 steps: 95 ok, plus vitest with 16,229 tests, 4 failed. Those were the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, plus `packages/front/test/scale-sweep.test.ts` "10,000 interfaces, each with an object literal …" (growth 5.18 against bound 5; the load rose to about 56 during the run). That front test is outside this diff (no `packages/**` touched). §11.10: re-run alone, `npx vitest run packages/front/test/scale-sweep.test.ts -t "10,000 interfaces, each with an object literal"` → exit 0, 1 passed (loadavg 23.19 39.84 35.14 before, 22.47 38.88 34.90 after). It is a load flake.
- Baseline-only: yes. The baseline's 3 known failures plus 1 timing flake, outside the diff, that passed alone (recorded above).
- full gate: solo, `pnpm check` → baseline-only with 1 load flake, recorded above; it ticks criterion 4.
- train: solo
