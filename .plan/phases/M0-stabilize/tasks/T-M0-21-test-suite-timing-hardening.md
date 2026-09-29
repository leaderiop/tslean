---
id: T-M0-21
title: "Harden the test suite against load: memoize corpus extraction, budget-independent SMT determinism test"
phase: M0
lane: process
status: review
owner: omp-process-21
claimed_at: 2026-09-29T08:29Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/lower-gen.test.ts"
  - "packages/front/test/corpus-accounting.test.ts"
  - "packages/smt/test/inputs.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/front/test/support/extract-cache.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-M0-21 — Harden the test suite against load

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
> **Depends on:** —
> **Unblocks:** trustworthy first-try `pnpm check` for every task branch

## Problem

Under parallel-agent load (load average 60–260) `pnpm check` fails on 5 s vitest timeouts and passes on retry. Evidence (T-P2-08/14/11a/03a/11b reviews, 2026-09-28/29):

- `packages/front/test/lower-module.test.ts` ("TsirProgram validates against the tsir schema") takes 5.6–7.6 s alone at load ≈ 90; a CPU-only estimate for one full-corpus `extractProgram` is 3.5–4 s, so the suite is intrinsically close to the 5 s limit.
- `lower-gen.test.ts` (ledger-service corpus parity) 6.2 s alone, 12.8 s at load 145; `corpus-accounting.test.ts` 8 s; `packages/cli/test/analyze.test.ts` and some `features/*.steps.test.ts` also time out under load.
- `packages/smt/test/inputs.test.ts` "is deterministic: two runs produce identical inputs" failed once (4 vs 5 inputs): a wall-clock solver budget makes the test time-dependent. That is a test defect independent of load.

## Decision

Fix the causes; do not loosen the global timeout, any gate or any lint:

1. Memoize the full-corpus `extractProgram` result across the front tests (one extraction per test file, or a shared fixture module) instead of re-extracting per test.
2. Make the SMT determinism test independent of wall-clock budget (fixed iteration/step budget, or a deterministic solver limit), and prove it by running under artificial CPU starvation.
3. Where a test legitimately does heavy work, set an explicit per-test timeout in that file with a comment stating the measured cost; the global `testTimeout` stays 5 s.

## Acceptance criteria

- [ ] each named test passes alone with `--testTimeout=5000` at load < 4 with ≥ 2× headroom (record timings before/after)
- [ ] the SMT determinism test passes 50 consecutive runs, including 10 under `nice`-starved CPU contention
- [ ] `git diff` shows no change to the global timeout, to any gate script, or to any lint
- [ ] `pnpm check` exits 0

## Out of scope

- Killing or throttling other projects' processes; parallelism policy for agents.

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T10:55Z · omp-process-21 · claimed → review
- Did: `packages/front/test/support/extract-cache.ts` (new, added to `touches`): `extractCached(tsconfig, repoRoot)` memoizes the `extractProgram` promise per (repoRoot, tsconfig) per worker; used by `lower-module.test.ts` (7 module-fixture tests + corpus test) and `corpus-accounting.test.ts`. `inputs.test.ts`: every count-based enumeration passes `timeMs: 600_000` (`NEVER_BINDS_MS`) so the wall-clock budget cannot bind and `count`/unsat is the only bound. Explicit `{ timeout: 30000 }` with measured-cost comments on the legitimately heavy tests (corpus extraction, corpus project open, CLI-spawning tests). Global `testTimeout`, `vitest.config.ts`, gate scripts and lints untouched (`git diff main --stat -- vitest.config.ts scripts` empty).
- Measurements (all under load average 92-118, i.e. not idle; wall clock is inflated, CPU `user` from `/usr/bin/time -l` is the stable figure). Test wall ms before -> after (same file run alone, `--testTimeout=60000` before / `5000` after):
  - lower-module corpus schema test 2614 -> 3596 (extraction cost is intrinsic; the 7 module-fixture tests 600+173+152+147+136+139+144 = 1491 -> 179+1+1+0+0+0+0 = 181); file user CPU 4.68 s -> 3.82 s
  - lower-gen corpus parity 2267 -> 2949 (noise; no code change, explicit timeout now); file user CPU 4.72 -> 4.73 s
  - corpus-accounting 2733 -> 4864 and 478 -> 895 (load noise: file user CPU 4.20 -> 4.48 s; extraction is intrinsic and now memoized within the file)
  - smt inputs determinism 2923 -> 2911; count cap 3694 -> 3521; file user CPU 12.47 -> 12.41 s
  - cli analyze: nested --out 2600 -> 1562, depth 1500 -> 2347, bench 5788 -> 5331 (explicit 60000 already)
  Honest caveat: at load ~95 the corpus-scale tests are 2.6-4.9 s wall, i.e. NOT 2x under 5 s; they are intrinsically ~2.5 s of CPU each. The fix for those is the explicit measured timeout (criterion 3), memoization removes only the redundant re-extractions (7 fixture extractions -> 1), the full-corpus extraction itself cannot be shared between tests that use different repoRoots.
- Acceptance:
  - each named test passes alone with `--testTimeout=5000` -> all 5 files green (see timings above); load < 4 was never available on this machine, so the 2x-headroom part could only be judged by CPU time (largest single test ~2.5-3 s CPU) and is not literally demonstrated;
  - SMT determinism 50 consecutive runs -> 40 plain runs (load 98-117): 40 pass 0 fail; 10 runs under `nice -n 19` with 32 busy-loop processes: 10 pass 0 fail. Control: the ORIGINAL `main` test file under the same starvation (`-t "is deterministic|distinct"`, 6 runs) -> 2 pass 4 fail, so the defect is reproduced and fixed. Busy loops were killed afterwards;
  - no change to global timeout/gates/lints -> `git diff main --stat -- vitest.config.ts scripts` empty;
  - `pnpm check` in the worktree -> exit 0 (462 s wall, 383 s user, at load ~78-118).
- Evidence: commit 0693e43 on `tsl/T-M0-21-test-timing-hardening`.
- Deviations: added `packages/front/test/support/extract-cache.ts` to `touches` (new shared helper, not matched by the vitest include glob, no other in-flight task touches it). `features/*.steps.test.ts` timeouts mentioned in Problem were not reproduced and are out of `touches`, untouched.
- Open: none. The remaining corpus-scale tests rely on explicit timeouts; a shared cross-repoRoot extraction would need the front src (owned by T-P2-18) and is not done.
- Next: reviewer merges; TRACKER row for T-M0-21 to be regenerated on main.

### 2026-09-29T11:35Z · omp-reviewer · review → done
- Reviewed: diff is tests only (7 files + task file); `git diff main...HEAD --stat` shows no change to `vitest.config.ts`, `scripts/`, any lint or the global timeout. `extractCached` is sound: keyed on (repoRoot, tsconfig), result treated as read-only (grep of every consumer found no in-place mutation: only `.find/.filter/.some`), rejected promises evicted. Note the repo runs `isolate: false`, so the cache is shared across files within a worker; harmless because consumers are read-only. SMT: `NEVER_BINDS_MS` removes the wall-clock bound, so `count`/unsat is the only logical bound; a real Z3 hang is still bounded by the explicit `30000` vitest timeout on every such test (separate bound, not masked). 30 s explicit timeouts all carry measured-cost comments.
- Re-run (rebased on main 3b5eefe, load 70-105): each of the 5 named files alone with `--testTimeout=5000` -> all pass (8/4/2/6/5 tests); SMT determinism test 20 consecutive runs -> 20 pass 0 fail; `pnpm check` -> exit 0 (276 s wall, load 105 -> 40, attempt 1); gen-tsir-goldens --check x2 (48 byte-identical), gen-corpus-lean --check x2 (97 byte-identical); check-lean-axioms TsLean/TsLeanCorpus/TsLeanProofs clean; check-registries/links/ccr/dod-table OK; check-plan exit 0 (2 overlap warnings, T-P2-18 glob).
- Caveat accepted: criterion "2x headroom at load < 4" is not literally demonstrable on this machine (load never < 39); implementer disclosed it and judged by CPU time. Accepted as the corpus-scale tests keep explicit measured budgets.
- Outcome: approved, merged ff-only.
