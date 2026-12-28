---
id: T-P6-501
title: "Every nightly run is red and its report never reaches the repository: the committed one is a month old, although each night compares a million cases"
phase: P6
lane: process
status: done
owner: obj-O1-rev-401
claimed_at: 2026-12-28T11:39Z
size: M
priority: normal
depends_on: [T-P6-500]
human_gate: null
touches:
  - ".github/workflows/nightly.yml"
  - "tests/nightly-workflow.test.ts"
  - "scripts/mutation-runner.mjs"
  - "scripts/fetch-nightly-report.mjs"
  - "tests/fetch-nightly-report.test.ts"
  - ".reports/tsl/drt/nightly.json"
  - ".reports/tsl/nightly/README.md"
  - ".plan/KPI-GATES.md"
  - "scripts/lean-canary.sh"
  - "scripts/lean-canary-known.txt"
  - "tests/lean-canary.test.ts"
  - "scripts/ts-canary.sh"
  - "scripts/ts-canary-known.txt"
  - "scripts/canary-known.mjs"
  - "tests/ts-canary.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S3]
adrs: []
evidence: []
ccr: null
---

# T-P6-501 — The nightly report comes back into the repository

> **Filed 2026-12-28T11:39Z under PROTOCOL §16** by obj-O1-rev-401, a slice of O9, on the coordinator's order. It takes instruction 4 of T-P6-313, whose assumption was wrong: the nightly does run.

## Goal
A red night means that something is wrong, and `.reports/tsl/drt/nightly.json` is the report of the newest night whose differential job was green.

## Why
`.github/workflows/nightly.yml` ran in each of the 16 nights from 2026-12-13 to 2026-12-28, and every run is red. In the six that were opened the job `drt` is green; the last: 1,000,157 cases, 0 divergences. Three other jobs make the night red: `mutation-liveness`, whose runner is stopped on purpose (D-21), and the two canaries (T-P6-500, T-P6-502). The report stays an artifact of the run, so the committed one is of 2026-11-29. A run that is red every night tells nobody anything.

## Instructions
1. `mutation-liveness` says "deferred by D-21" and is green with that notice as long as `MUTATION_DEFERRED` of `scripts/lib/check-profile.mjs` is true. When it is false, the job judges as before, without another change.
2. The report comes from the job `drt` and is judged by that job alone.
3. `scripts/fetch-nightly-report.mjs` fetches the report of the newest run whose job `drt` is green. It checks that the run belongs to this repository and this workflow, that its commit is on `main`, and the number of cases and the verdict. It is run once a day and commits only the report file, under the main lock. The sentinel only calls it; the coordinator reads the text of that call before it is used.
5. `lean-canary` has a known failure, like the ratchet for tests: `scripts/lean-canary-known.txt` names T-P6-502, the version, the modules and their errors. The job is green with a notice only while exactly that fails. Another version, module or error is red, and so is a candidate that builds, with the text "T-P6-502 can start".
4. The age is shown in KPI-GATES, and it is red only at a phase exit or a release. No daily check turns red by time alone.

## Acceptance criteria
- [x] The step of the liveness job, run as GitHub runs it: green with the notice while deferred, and with the constant at false red on the same ledger
- [x] Rows for the script, each refused with its reason: another repository, another workflow, a commit that is not on `main`, too few cases, a verdict that is not `pass`, a run whose `drt` is not green; and a run that is red for another job is taken
- [x] The script changes and commits one file, and nothing when the report is the one it has
- [x] The report of the newest green night is committed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)
- [x] The Lean canary: green for exactly the known failure; red, by a row each, for another version, one more or another module, another error, and a build that passes

## Out of scope
- What the generator draws (T-P6-313), and the canaries.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T11:56Z · obj-O1-rev-401 · plan amendment
- Instruction 5 and its three files, by the coordinator's word: the Lean canary alone would keep every night red until the upgrade.

### 2026-12-28T12:07Z · obj-O1-rev-401 · plan amendment
- One rule for the known failure of both canaries, by the coordinator's word: the TypeScript canary names T-P6-505. Stands on T-P6-500's branch; both land together.

### 2026-12-28T11:49Z · obj-O1-rev-401 · claimed → review
- Did: the step of `mutation-liveness` reads `MUTATION_DEFERRED` and is green with a notice while it is true; its findings are still printed. The row of the night says "(deferred by D-21)". New: `scripts/fetch-nightly-report.mjs`. The report of 2026-12-28 is committed. KPI-GATES asks for `--check-age` at a phase exit and a release. The two canaries have one rule for a known failure, `scripts/canary-known.mjs`; see the last entry.
- Acceptance: `tests/fetch-nightly-report.test.ts`, `tests/lean-canary.test.ts`, `tests/nightly-workflow.test.ts`, `tests/blocking-calls-guard.test.ts`, the three `tests/drt-*` that read the reports and `packages/tsir/test/value.test.ts` → green. The script against GitHub, in a local clone without a push address: one commit of one file, the bytes of the artifact; a second call commits nothing.
- Not tried: the changed workflow on GitHub. It goes out with the sentinel's push.
- Probes: none by machine (D-21). The rows of the liveness step run each ledger with the constant at true and at false.
- Assumptions: 1. The age limit is 7 days; no document gave one (the coordinator agreed). 2. When the newest night's `drt` is red, the script takes the newest green one and prints a WARNING. A report that fails a check is refused, and no older one is taken instead. 3. A night with the deferred check counts as green in the record row; whether it counts for the seven nights of T-P4-19 is not decided here.
- Open: the sentinel does not call the script yet. The coordinator puts this at the top of its loop when the task is on `main`, after the line that waits for `tsl-main.lock`; tried with stand-ins:
```
  # the report of the newest green night, after noon UTC (GitHub starts the 02:17 run as late as 10 o'clock). It commits one file or nothing.
  # 0 = taken or nothing new, 3 = the night is red: the answer for today. Anything else: again after an hour, three times a day at most.
  day=$(date -u +%F); now=$(date +%s)
  read -r last tries at < <(cat "$ST/nightly" 2>/dev/null; echo "none 0 0")
  [ "$last" = "$day" ] || { tries=0; at=0; }
  if [ "$(date -u +%-H)" -ge 12 ] && [ "$tries" -lt 3 ] && [ $((now - at)) -ge 3600 ]; then
    (cd "$ROOT" && node scripts/fetch-nightly-report.mjs) >"$ST/nightly.log" 2>&1; r=$?
    sed "s/^/$(date '+%F %T') /" "$ST/nightly.log" | tee -a "$ST/history"
    case $r in 0 | 3) tries=3 ;; *) tries=$((tries + 1)) ;; esac
    echo "$day $tries $now" >"$ST/nightly"
  fi
```

### 2026-12-28T12:00Z · obj-O1-rev-401 · review (answers to the findings on 98c71f29f)
- 1 (a kill during the commit left `main` locked): under the lock a signal is noted, the commit is finished or undone, the lock released, and the exit code is 128 and its number. Four rows, red before: SIGTERM, SIGINT, SIGHUP to the script, and SIGTERM to the whole group. SIGKILL stays open.
- 2: the format has to be `DRT_REPORT_FORMAT`, held by a test. 3: `flaky` has to be 0. 5: a night in the future is red.
- 4: the report's `tsirHash` list is compared with the goldens of the run's commit. The real report passes with all 52 modules.

### 2026-12-28T12:11Z · obj-O1-rev-401 · review (one rule for the known failure of both canaries)
- Did: `scripts/canary-known.mjs` compares all that failed with `scripts/lean-canary-known.txt` or `scripts/ts-canary-known.txt`: the candidate, how each program ended, and every error whole and as often as it is there. The first form took one line of each error, once, and let three new failures pass (review of bbf4d556f): a second error of the same kind in the file, another theorem in the place of the known one, and a crash or a full disk beside it. Each is a row now, for both canaries.
- Measured: both real canaries, after the known files were written from their own output → exit 0 with the notice, on TypeScript 7.1.2 and on Lean v4.38.0-rc2.
- Deviation, for TypeScript: where the candidate lacks a module that the front end imports, the missing modules are compared, and the errors of types that follow are only counted. There are 113, and 18 differ from the day before by our own commits alone, so an exact set would be red each day for nothing new. When no module is missing, every error is compared.
- Open: what stands behind a failure is not measured: modules that import `TsLean.String`, and everything behind the missing modules of TypeScript. Both files say so.
- `scripts/ts-canary.sh` cleans up after a signal too (review of T-P6-500), three rows. It does not run the front tests when a module is missing: no file starts.

### 2026-12-28T12:27Z · obj-O1-rev-401 · review → done
- Reviewed by obj-O1-rev-430 at 2ec3134a1: approved, with the deviation for TypeScript. After that came a7883ba80, the repair of its one remark: a missing module of another name than TypeScript's is compared, with a row that was red before.
- Acceptance: `node scripts/gate.mjs --task T-P6-500 --task T-P6-501` at 2ec3134a1 → green, 11 checks.
