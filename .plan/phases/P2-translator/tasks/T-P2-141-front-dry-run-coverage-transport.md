---
id: T-P2-141
title: "Front's mutation dry run hands its per-test coverage to Stryker within V8's JSON limit (T-P2-121 blocker)"
phase: P2
lane: front
status: review
owner: wf58-impl-T-P2-141
claimed_at: 2026-12-12T19:40:07Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "patches/**"
  - "package.json"
  - "pnpm-lock.yaml"
  - "tests/stryker-coverage-copy.test.ts"
  - ".reports/tsl/mutation-cost/README.md"
kpis: []
adrs: []
evidence: []
---

# T-P2-141 — Front's mutation dry run hands its per-test coverage to Stryker within V8's JSON limit

> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decision 13 (cost at the root, each change gated on identical mutant statuses at the same commit). Filed by wf57-impl-T-P2-121 (PROTOCOL §6 step 5) from T-P2-121's head enumeration (2026-12-12). T-P2-121 depends on it.

## Goal

Stryker's front dry run completes and returns its coverage when front's mutants stop being static (T-P2-121's branch), and every mutant's plan (kind, static flag, test filter) at `main` is unchanged by the fix.

## Why (measured)

T-P2-121 moves front's collection-time extractions into the tests through `memoInTests` (`packages/front/test/support/extract-cache.ts`), which records the mutants a shared extraction reached against **every** test that reads it, so a mutant run still runs every test that could kill it. On its branch (fd1b432e) `node scripts/mutation-enumerate.mjs --package front --json --timing` ran the whole dry run (7,632 passed, 46 skipped, 1,303 s and 1,379 s in two attempts) and then the test-runner child aborted twice with `FATAL ERROR: Zone Allocation failed - process out of memory`, native stack `Builtin_JsonStringify → FastJsonStringifier → OutBuffer<unsigned short>::Extend → Zone::Expand`: the JSON of the dry-run result (`child-process-proxy-worker.js` `serialize`, `JSON.stringify`) outgrew V8's buffer. Its two-byte form (some test names are not Latin-1) doubles the bytes.

A counting probe of the memo (one dry run) measured what the change adds: about **5.0 million** per-test coverage entries (test, mutant) per pass, 3.0 million of them `lower-panic.test.ts` (22,572 mutants reached by its traced runs × 131 tests that read them) and 1.06 million `extractCached`'s shared projects. The rest of the coverage (the tests that extract inside `it` on `main`) is unmeasured; since `main`'s dry run completes (T-P2-120) and the branch's does not, `main`'s own coverage JSON is close to the same limit, so front's dry run can break on any test addition that reaches many mutants.

## Read first

- T-P2-121's handoff (the probe, the crash log lines) and its `packages/front/test/support/extract-cache.ts`.
- `node_modules/@stryker-mutator/core/dist/src/child-proxy/child-process-proxy-worker.js` (`serialize`), `.../utils/string-utils.js`; the vitest runner's `readMutantCoverage` and `stryker-setup.js` (`takeMutantCoverage`); `patches/README.md` (the coverage-copy patch, T-P2-103).

## Instructions

1. Measure `main`'s front dry-run coverage: per-test entries, static entries, and the length of the dry-run result's JSON (a temporary hook in a scratch copy, never in `node_modules` shared through the pnpm store). Record it against V8's limits.
2. Pick the smallest change that keeps the result within the limit with a stated margin and cannot change any plan: for example a runner patch that moves the coverage out of the IPC message (a file the parent reads), or one that sends it in pieces. State why each option rejected was rejected.
3. Gate (Decision 13): front's whole-package mutant plan at `main` is identical before and after (plan kind, static flag, test filter), compared as T-P2-103 did; and T-P2-121's branch enumerates.

## Acceptance criteria

- [x] `main`'s dry-run coverage size and the limit, with the margin, in the handoff
- [x] the whole-package front plan at `main` identical before and after the fix (cite both enumerations and the comparison)
- [x] `node scripts/mutation-enumerate.mjs --package front --json --timing` exits 0 on T-P2-121's branch rebased on this fix
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Editing a file under `node_modules/.pnpm` edits the shared pnpm store (hard links): every worktree sees it. Patch through `pnpm.patchedDependencies` only.
- A patch on the runner is re-checked on every Stryker bump (`tests/stryker-coverage-copy.test.ts`, `patches/README.md` re-run rule).

## Out of scope

- T-P2-121's test changes; the score itself (T-P2-64 and its areas).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf57-impl-T-P2-121 · created
- Filed from T-P2-121's head enumeration: the dry run completes, then its coverage JSON aborts the runner. T-P2-121 is blocked on this task.

### 2026-12-12T23:45Z · wf58-impl-T-P2-141 · todo → claimed → in-progress → review
- Claim: `3cd05e1b` (`plan(claim)`). Branch `tsl/T-P2-141-front-dry-run-coverage-transport`: `504bba46` (the patch), `ebf66bb7` (tests), and this commit (report section, handoff).
- Did: a pnpm patch on `@stryker-mutator/core` 10.1.1 (`patches/@stryker-mutator__core@10.1.1.patch`, registered in `package.json` `pnpm.patchedDependencies`, lockfile updated by `pnpm install --offline`). In `dist/src/test-runner/`: new `dry-run-coverage-file.js` (`spillMutantCoverage`: the child writes the coverage to a temp file under `os.tmpdir()`, line 1 the static map and the test count, then one `[testId, hits]` line per test; `readSpilledMutantCoverage`: the parent rebuilds the same object, same key order, checks the count, removes the file and its directory); `child-process-test-runner-worker.js` spills a complete dry run's coverage; `child-process-test-runner-proxy.js` reads it back before anything else in the parent sees the result. Mutant runs are unchanged. Documented in `patches/README.md` (what, why, the bump rule, an upstream issue text, not filed) and `.reports/tsl/mutation-cost/README.md` ("Dry-run coverage hand-over").
- Options rejected (instruction 2): (a) **sending the coverage in several IPC messages**: changes core's generic child-proxy message protocol on both sides (every proxied class, not only the test runner), more code for the same effect; (b) **a compact encoding in the same message** (indices for test ids, arrays for hit counts): shrinks the string by a constant factor only, so the limit comes back with suite growth, and it changes the vitest runner's data shape; (c) **dropping hit counts**: they set each mutant's hit limit, a plan change; (d) **a patch in the vitest runner alone**: the runner cannot change how core's worker serialises the result. The file (the task's first suggestion) keeps the parent's object identical and bounds every string by one test's line.
- Found while testing: Node's `readline` also ends a line at U+2028/U+2029, which `JSON.stringify` leaves unescaped in a test name; the first version used it and failed the round-trip test. The reader splits on `\n` only.
- Acceptance:
  - main's coverage and the limit: temporary `process.send` hook in the child (scratch, loaded through `NODE_OPTIONS=--import`, nothing under `node_modules` edited), whole-package front enumeration at `3cd05e1b` (load 9 to 28): the result message is **114,321,656 characters, two-byte** (about 229 MB; 135,330,666 after node's IPC re-stringification); 7,850 tests, 5,706 with coverage, **10,384,961 per-test entries**, 26,328 static. V8's longest string is 536,870,888 (Node 26.13.0): `main` is at 21 % (25 % re-stringified). The branch's abort is in the stringifier's zone buffer, which V8 does not state as a number, so it binds below the string length. After the fix the longest string is one test's line: **198,716 characters on `main` (0.04 % of the limit, margin about 2,700×)**, 267,609 bytes on T-P2-121's code. [x]
  - plan at `main` before/after: scratch driver = `scripts/mutation-enumerate.mjs`'s exported `enumerationOptions`/reporter/`buildPlan`/`render` (same output as the CLI's `--json --timing`) plus a scratch reporter hashing each mutant's covering tests, test filter (sorted test ids) and hit limit. Before `3cd05e1b` (unpatched) against after `504bba46` (patched, same `src`/tests/configs), 30,532 mutants by `mutantKey`: **plan kind (all Run), static flag (26,328) and test filter (4,204 filtered runs, by test-id set): identical for all 30,532.** The enumeration JSONs (`netTime` removed) differ only in `tests` (covering-test count) of static mutants; covering tests and hit limit differ for 18,185 static mutants (one test more, 5,707 against 5,706, covers them), none for a non-static mutant. Control: a **second unpatched enumeration** at `3cd05e1b` (fresh worktree; its first attempt failed a load-timing test, `scale-sweep` "50,000-field … expected 155958 to be less than 150000" at load 125, §11.10, retried at load 16 to 20) differs from the first unpatched one in 34 covering-test sets, 49 hit limits and **1 static flag/test filter** (26,327 static). The dry run's coverage attribution is not reproducible run to run without the patch, so those fields cannot be compared exactly; the hand-over itself is shown lossless by the round-trip tests (below). Why the after run differs by one whole test is not established (each run started from a different vitest results cache, which orders the files). The plan identity T-P2-103 used (kind, static flag, test filter) holds. [x]
  - T-P2-121 on the fix: a detached scratch worktree at `504bba46` with T-P2-121's two code commits cherry-picked (`59bd5182` → `cd187c80`, `c6416de9` → `89ed9be2`; its handoff-only commits left out; its branch and worktree untouched), `node scripts/mutation-enumerate.mjs --package front --json --timing` → **exit 0** (load 8 to 27; Stryker count 1 before start): dry run 7,716 tests in 21 min 0 s; 30,532 mutants, **15,558 static** (15,472 hybrid, 86 only-static) against 26,328 on `main`; summed covering-test time 6,789 machine-h against 10,088 on `main`. Spill file (scratch `fs.rmSync` hook in the parent): 157,263,392 bytes, 6,103 lines, longest 267,609 bytes. [x]
  - `pnpm check` exits 0: §7 exception (a) applies (`package.json`, `pnpm-lock.yaml`), so I ran it once at `ebf66bb7` + this README section: **exit 0, "run-check: all steps passed"**, 15,848 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests only (**baseline-only: yes**); `tests/stryker-coverage-copy.test.ts` 13 passed; the suite's real Stryker runs went through the patched core. The tick stays the reviewer's (§9 step 5).
- Cheap gates: `pnpm typecheck:packages` → check-step 60 passed in the full run; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 681 tasks valid (stale-tracker warning only, a branch); `npx vitest run tests/stryker-coverage-copy.test.ts` → 13 passed; `npx vitest run tests/vitest-projects.test.ts` → passed (the new tests spawn nothing: no SPAWNING_TESTS change); `pnpm install --offline --frozen-lockfile` → up to date. No generator output changes (no `--check` applies). `git diff --stat main...HEAD`: only `touches` paths plus this task file.
- Implementer mutations (each applied to the repro worktree's own copy of the patched core, hard link replaced first so the pnpm store was never edited; `tests/stryker-coverage-copy.test.ts`): M1 worker spill removed → "the parent receives the coverage…", "the IPC message does not grow…"; M2 worker complete-status guard removed → "a dry run without coverage, or one that did not complete, crosses as before"; M3 worker coverage-present guard removed → same; M4 proxy read-back removed → "the parent receives…"; M6 proxy coverage-present guard removed → "a dry run without coverage…"; M7 reader pass-through guard removed → "the parent passes a coverage object that is not a spill marker through unchanged"; M8 count check removed → "a truncated coverage file fails the dry run…"; M9 missing-header check removed → same; M10 file removal removed → "the parent receives…" and "a truncated…"; M11 partial line not carried to the next chunk → "the parent receives…"; M12 last unterminated line ignored → "a coverage file whose last line lacks its newline still reads completely"; M13 chunk not reset after a flush → "the parent receives…" (the test's coverage is over 8 MB, asserted); M15 final write removed → three tests; M16 header line also taken as a test → three tests. **Equivalent, argued:** M5 (the proxy's complete-status guard removed): the worker spills only a complete run's coverage, so a non-complete result never carries a marker and the reader passes it through (M7's test); M14 (flush threshold inverted): writes each line separately, same bytes, only more `write` calls.
- **Primary checkout after merge:** yes, run `pnpm install --offline --frozen-lockfile` in the primary checkout (it worked offline with this lockfile in two worktrees here). The live mutation runner runs from the primary checkout's `node_modules`, so it keeps the unpatched core until then; do it between two runner runs (the install swaps `node_modules/@stryker-mutator/core` to the patched copy). Note: `pnpm-lock.yaml` and `package.json` are inputs of the mutation-ledger input hash, so every package's attestation goes stale at the merge commit (by design: the toolchain changed) and the runner re-attests.
- Evidence (scratch, gitignored, not committed): `.tmp/enum/` in this worktree: `before/`, `after/`, `base2/` (each `enumeration.json`, `detail.json`, `wall.txt`), `before-probe/` (the message sizes), `repro.json`/`repro.log`/`repro-probe/` (T-P2-121 on the fix), the logs; `.tmp/full-check.log`.
- Open: none for this task. Next: T-P2-121 can rebase on this and run its enumeration and area comparison.
