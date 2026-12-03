---
id: T-P2-96
title: "Mutation ledger, same-commit seeded re-run primitive and attestation verifier (orphan branch mutation-ledger, D-15)"
phase: P2
lane: process
status: done
owner: wf39-impl-T-P2-96
claimed_at: "2026-12-03T06:44Z"
size: L
priority: normal
depends_on: [T-P2-94, T-P2-95]
human_gate: null
touches:
  - "scripts/mutation-ledger.mjs"
  - "scripts/check-steps/66-mutation-attestation.mjs"
  - "tests/mutation-ledger.test.ts"
  - "tests/fixtures/mutation-ledger/**"
  - "stryker.config.gate.mjs"
  - ".gitignore"
  - ".plan/PROTOCOL.md"
  - ".tasks/decisions/D-15-mutation-ledger.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-281
---

# T-P2-96 — Mutation ledger, seeded primitive and verifier

> **Status:** `todo` · **Size:** L · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 2 to 6. **§7 exception (a):** the diff touches `scripts/**` and the PROTOCOL, so this is a solo merge with the implementer's one full check. Reserve a CCR in the claim commit (DoD row 45).

## Goal

An attestation of a package at commit C can be produced from evidence runs, stored on the orphan branch `mutation-ledger`, and verified from `main` by a check step; the verifier refuses any evidence that is not a complete, same-commit, full-scope measurement.

## Why

D-15: a file or package mutation claim comes only from one measurement at one pinned commit. The adversarial review showed that a narrowed seeded run carries stale statuses over (`incremental-differ.js:130-155`) at diff-shifted current locations that pass byte-equality, that line-range slices drop cut-spanning mutants, and that handoff-only equivalents inflate a score. This task builds the store and the checks that close those holes; every later attestation task (T-P2-98..101, T-P2-108, T-P2-69) needs it.

## Read first

- D-15 in full; the panel's `challenge` defects 1, 2, 9, 10 (summarised in D-15 Findings).
- Stryker 10.1.1: `@stryker-mutator/core/dist/src/mutants/incremental-differ.js` (`collectReusableTestInfo`, `closeLocations`, lines 130-155), `mutant-test-planner.js` (`mutantCanBeReused`).
- `scripts/mutation-enumerate.mjs` (T-P2-94), `fullDenominatorScore` (T-P2-95), `scripts/check-steps/65-mutation.mjs`.
- PROTOCOL §5, §8 (the EV row), §11.9; `tests/check-plan.test.ts` (parses §8).

## Deliverables

- `scripts/mutation-ledger.mjs`:
  - (a) **merge-by-key** of reports (key = file, mutator, location, replacement), and the **same-commit seeded re-run primitive**: at commit C, full mutate scope, an incremental run seeded with the merged report minus the target set R. The guarantee is "a superset of R" (Stryker also re-runs mutants whose per-test coverage changed in the new dry run).
  - (b) `verify(evidence, C)`, refusing unless all hold: every `report.files` source and every `testFiles` entry is byte-equal to `git show C:<path>`; every seeded run had full scope, or the manifest records each shard's exact mutate scope and every mutant outside it is dropped before the merge; the merged key set equals the T-P2-94 enumeration at C; every mutant of R was executed in its seeded run, and every non-R mutant is byte-identical to the seed or recorded as re-executed; the dry run was green; `profile = audit` (until T-P2-100 lands, the verifier records the profile and refuses to call an `iterate` report an attestation); the input hash matches (package `src`, workspace-dependency `src`, tests, test support, fixtures, vitest `setupFiles`/`globalSetup`/config, stryker configs, skip list, equivalence register, lockfile, Stryker and Node versions); equivalents come only from the committed register (T-P2-109; if it has not landed, no equivalent adjusts the score); the recomputed full-denominator score (T-P2-95) is reported and must be ≥ 80 for a green attestation.
  - (c) `publish`: writes a gzipped full report plus a manifest (commit, input hash, versions, concurrency, sampled load, per-shard mutate scope, provenance chain, status counts, timeout split, the report's sha256) as a commit on the orphan branch `mutation-ledger`, never on `main`. A local cache under `.reports/tsl/mutation/` (added to `.gitignore`) is regenerable and never the authority.
- `scripts/check-steps/66-mutation-attestation.mjs`: reads attestations from the `mutation-ledger` branch by commit and input hash (`git show mutation-ledger:<path>`), re-runs `verify`, and reports the latest attestation per package. Nothing is committed to `main` by it. With no ledger branch present it reports "no attestation" without failing (enforcement is T-P2-108).
- `.plan/PROTOCOL.md` §8 **Evidence** row amended to register the ledger branch as an EV store and `.reports/tsl/mutation/` as its cache, citing D-15; D-15's header note updated to say the amendment landed. This lands as a §5-locked plan commit on `main` (it is a PROTOCOL edit), with `npx vitest run tests/check-plan.test.ts` run before it.
- A CCR changing DoD row 45 (`spec/process/definitions-of-done.md`) to "≥ 80 attested at `<sha>` (`<date>`); PRs since gated diff-scoped (early warning)", with the `spec/README.md` Change History entry.

## Instructions

1. Build the merge and the seeded primitive first; test the primitive at one commit on a small fixture package.
2. Build `verify` clause by clause, each with a refusing test.
3. Create the orphan branch only from code (`git commit-tree` against an empty tree; never switch the primary checkout). The runner (T-P2-101) is the only routine writer; this task's tests use a temporary repository.
4. Add the check step; run `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation`.
5. PROTOCOL §8 amendment and DoD CCR last.

## Acceptance criteria

- [x] the verifier rejects a carried-over stale Killed mutant from a narrowed seeded run (scope check) — test
- [x] the verifier rejects a report missing a cut-spanning mutant (key set ≠ enumeration) — test
- [x] the verifier rejects a handoff-only equivalent (not in the committed register) — test
- [x] a test shows the seeded primitive executes all of R, may execute more, and leaves every other result byte-identical or recorded as re-executed
- [x] `publish` writes only to `mutation-ledger` (test: `main`'s ref and tree are unchanged)
- [x] check-step 66 verifies a fixture attestation from the ledger branch — `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation`
- [x] PROTOCOL §8 EV row names the ledger and the cache; `npx vitest run tests/check-plan.test.ts` green
- [x] DoD row 45 reads "attested at `<sha>`" with a CCR; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Pitfalls

- Byte-equality of sources does **not** catch carry-over: carried-over mutants carry current locations and sources. Only full scope (or an enforced recorded shard scope) does.
- Never assert that the seeded run re-tests exactly R.
- Gitignored `.reports/tmp/` files are never evidence.

## Out of scope

- The exactness wrapper (T-P2-97), timeout re-confirmation (T-P2-98), the audit profile (T-P2-100), the runner (T-P2-101), enforcement policy (T-P2-108), the register file (T-P2-109).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-96"; record D-15 was written in the filing commit, and the §8 EV row amendment is assigned here, not done there.

### 2026-12-03T08:05Z · wf39-impl-T-P2-96 · in-progress → review
- Claim: plan commit 8142c892 (reserves CCR-EL-281; T-TRK-10 and T-TRK-20, which touch `.plan/PROTOCOL.md`, got `depends_on: T-P2-96` in the same commit, as check-plan V10 demanded, precedent 71cf695e).
- Did:
  - `scripts/mutation-ledger.mjs`: merge-by-key (`mergeReports`, test ids rewritten to Stryker's test keys so reports of different runs merge; ids = keys, so the result is also a valid incremental file), `withoutTargets`; the same-commit seeded re-run primitive `seededRerun(seed, R)` (Stryker in a worker, full scope: the worker env drops `TSL_STRYKER_MUTATE`, incremental on, seed = merged report minus R; a reporter plugin records the dry-run status, the plan and the report; `executed` = planned `Run` plus early results the seed did not hold) and `coldRun`; `verify(evidence, C)` with 11 clauses (`VERIFY_CLAUSES`: format, source, scope, kind, dry-run, superset, enumeration, profile, versions, input-hash, equivalents) returning refused / red / green with the recomputed strict full-denominator score (T-P2-95) and the committed register (T-P2-109) read from git at C; `inputHash` (git ls-tree blob ids of package src, workspace-dependency src, package test dir = tests/support/fixtures, package.json, vitest config + stryker vitest config + setup file, stryker configs, skip list, register, lockfile, plus Stryker and Node versions); `publish` (verifies first, refuses refused evidence and an existing path; writes `attestations/<pkg>/<commit>/<inputHash>/{manifest.json,report.json.gz,evidence.json.gz}` with a private GIT_INDEX_FILE, `commit-tree` and a compare-and-swap `update-ref`; the ledger is created from an empty-tree root commit; cache under `.reports/tsl/mutation/`); `latestAttestations`, `readAttestation` (integrity + re-verify from evidence, never the manifest's verdict); CLI `verify|publish|latest`.
  - The verifier never trusts what the report can contradict: real scope = `report.config.mutate`, incrementality = `report.config.incremental`, `ignoreStatic` = `report.config.ignoreStatic`, Stryker version = `report.framework.version`.
  - `scripts/check-steps/66-mutation-attestation.mjs`: latest attestation per package from the ledger, re-verified; "no attestation" passes without a ledger; refused/red reported, not failed (T-P2-108); fails only on a broken ledger entry (missing/unparsable file, sha256 mismatch, evidence identity ≠ manifest, stored report ≠ merge of its evidence).
  - `stryker.config.gate.mjs`: `fullMutateScope(pkg)` (the verifier's definition of full scope; a test pins `stryker.config.mjs` to it).
  - `.gitignore`: `.reports/tsl/mutation/`. `vitest.config.ts`: SPAWNING_TESTS membership only (`tests/mutation-ledger.test.ts`, §8 SPAWNING_TESTS rule).
  - Tests: `tests/mutation-ledger.test.ts` (32 tests) on real Stryker evidence: `tests/fixtures/mutation-ledger/repo` (package `demo`, one file, `*.spec.ts` so the repo's vitest does not collect them) is copied into a throwaway git repo; beforeAll runs cold, seeded, two line-range shards cut at line 4/5, a narrowed incremental run seeded with a stale baseline, and C3 with fewer tests (≈2 s per run).
  - PROTOCOL §8 Evidence row + D-15 header note: §5-locked plan commit on `main` 104ef2ff (as the task says), after `npx vitest run tests/check-plan.test.ts` → 189 passed on the amended text (run in this worktree with main's PROTOCOL + the amendment copied in, then restored). These two files are therefore not in the branch diff.
  - CCR-EL-281: DoD row 45 claim form "≥ 80 attested at `<sha>` (`<date>`); PRs since gated diff-scoped (early warning)" + check-step 66 named in row 45 (check-dod-table requires every step module in a row) + planned-gates row; EL-PROC-02 rev 1.114; spec/README.md rev 1.281 Change History.
- Acceptance:
  - stale carried-over Killed from a narrowed seeded run → test "scope: rejects a carried-over stale Killed mutant from a narrowed seeded run" (real narrowed incremental run carries the stale result at current location/source; recorded "full" → `scope:` refusal; recorded exact shard → dropped → `enumeration:` missing) → pass
  - report missing a cut-spanning mutant → test "enumeration: rejects a report missing a cut-spanning mutant" (two real shards 2-4/5-10 miss `calc.ts:2:73-6:2 BlockStatement`) → pass
  - handoff-only equivalent → test "equivalents: rejects a handoff-only equivalent" → pass
  - seeded primitive superset → test "executes all of R, may execute more, and leaves every other result byte-identical to the seed or recorded as executed" → pass
  - publish writes only to mutation-ledger → test "writes only to mutation-ledger: main's ref and tree, HEAD, the index and the working tree are unchanged" → pass
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation` → exit 0, "mutation attestation: no attestation (no mutation-ledger branch, or it holds none)"; fixture attestation verified from the ledger branch by test "check-step 66 verifies a fixture attestation from the ledger branch" → pass
  - PROTOCOL §8: plan commit 104ef2ff; `npx vitest run tests/check-plan.test.ts` → 189 passed
  - DoD row 45: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 262 links OK; 277 registered, 277 cited)
  - `pnpm check` exits 0 → NOT RUN by the implementer, see Deviation 1; left unticked for the reviewer's solo run.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 642 tasks valid (2 warnings: stale tracker on branch, append-only spec/README.md overlap with T-P6-33); `node spec/scripts/check-dod-table.mjs` → 45 rows / 33 step modules agree; `node scripts/mutation-equivalents.mjs --check` → 0 entries, valid; no generator output changes.
- Pre-review gate: no `packages/**` touched. Check-steps with changed input: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 66-mutation-attestation` → both ok. Affected vitest: `npx vitest run tests/mutation-ledger.test.ts tests/mutation-gate.test.ts tests/mutation-enumerate.test.ts tests/mutation-equivalents.test.ts tests/vitest-projects.test.ts tests/check-dod-table.test.ts tests/run-check-known-failures.test.ts tests/check-plan.test.ts` → all passed after the DoD row (check-dod-table first failed with "check-step 66-mutation-attestation.mjs has no DoD merge-gate row", fixed by naming step 66 in row 45).
- Implementer mutations (43, each applied alone, `tests/mutation-ledger.test.ts` run; mutation → killing test):
  - M1 report-file byte-equality removed → source test; M2 test-file byte-equality removed → source test; M3 anonymous test file accepted → source test
  - M4 full-scope claim unchecked → scope test; M5 shard mutants not dropped → scope test; M6 shard scope ≠ real mutate accepted → scope test; M7 globs accepted as exact → parseScope test; M8 config without mutate accepted → SURVIVED first, test added (4a1cb2d8) → scope test
  - M9 incremental cold accepted → kind test; M10 seedFrom not required earlier → kind test; M11 dry run unchecked → dry-run test
  - M12 R not required executed, M13 drift accepted, M14 unknown executed accepted, M15 R outside scope accepted → superset test
  - M16 enumeration missing accepted → scope test; M17 extra accepted → enumeration test
  - M18 iterate profile accepted, M19 ignoreStatic run accepted → profile test; M20 framework version unchecked → versions test; M21 input hash unchecked, M43 versions not hashed → input-hash test
  - M22 handoff-only equivalent accepted → equivalents test; M23 invalid register accepted → register test; M24 threshold ignored → "is red, not refused, below 80"; M25 commit mismatch accepted → format test
  - M26 executedOf drops fresh early results → executedOf test; M27 duplicate key accepted, M28 earlier report wins → merge test; M29 workerEnv keeps TSL_STRYKER_MUTATE → worker env test; M42 seeded run not incremental → seeded primitive test
  - M30 refused evidence published, M31 existing attestation overwritten, M41 oldest attestation wins → publish refusal test; M32 CAS expected value dropped → CAS test
  - M33..M37 integrity checks removed (report sha, evidence sha, identity, stored report ≠ merge, manifest format), M38 broken ledger passes, M39 manifest disagreement hidden → broken-ledger test; M40 no ledger fails → step-66 fixture test
- Deviations:
  1. §7 exception (a) applies (scripts/**), but the implementer full `pnpm check` was NOT run: the §14 load guard held the whole time. 1-minute load sampled every minute 07:34–08:04Z: 79, 78, 74, 70, 72, 71, 72, 77, 70, 63, 59, 61, 62, 67, 66, 61, 58, 53, 54, 55, 70, 78, 95, 102, 83, 82, 75, then 87 at 08:04 (30 min cap reached, never ≤ 24). The reviewer's solo full run (§9 step 5, exception (a)) is the full gate; the diff touches no package, and every check-step its input reaches (65, 66, 10, 11) and every affected vitest file was run green above.
  2. The PROTOCOL §8 and D-15 header edits landed on `main` (104ef2ff) as the task's Deliverables say, so they are outside `git diff main...HEAD`; the reviewer reads them there.
  3. Check-step 66 also had to appear in a DoD row (check-dod-table direction B); it is named in row 45 under CCR-EL-281 rather than in a new row, since it is gate 45's attestation reader.
  4. `confirmedTimeouts` is always empty in `verify` (time-based Timeouts count undetected until T-P2-98 supplies confirmations), and the audit profile is approximated as "profile audit and no ignoreStatic run" until T-P2-100.
- `git diff --stat main...HEAD`: 15 files, all inside touches (+ vitest.config.ts SPAWNING_TESTS membership, §8 rule); no tracker edits.
- Open: none. Next: T-P2-101 (runner) calls `coldRun`/`seededRerun` and `publish`; T-P2-108 turns step 66's report into enforcement; T-P2-98 feeds confirmed timeouts into `verify`.

### 2026-12-03T09:10Z · wf39-rev-T-P2-96 · review → in-progress (changes requested)
- Reviewed: `git diff main...0377f892` (15 files, inside touches + the SPAWNING_TESTS membership hunk); PROTOCOL §8 EV row and D-15 header note read on `main` (104ef2ff); tracker diff on the branch: empty.
- Re-run (reviewer, this worktree): `node scripts/check-plan.mjs` → exit 0, 642 tasks valid (2 warnings: stale trackers on the branch); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (277 registered, 277 cited); `node spec/scripts/check-dod-table.mjs` → 45 rows / 33 step modules agree; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation` → ok ("no attestation"); `node scripts/check-front-hygiene.mjs` → ok.
- NOT run: `npx vitest run tests/mutation-ledger.test.ts` and the reviewer mutation probes of the implementation (every one starts 7 Stryker worker runs). PROTOCOL §14 forbids starting a Stryker run while 3 or more run or the 1-minute load is above 24. Over about 15 minutes of checks there were 8 to 11 `exec stryker run` processes and the load was 75 to 94. The next review runs them. The full gate was not run either, because the outcome is a change request.
- Finding (blocking, step 1 vs Deliverables (b) "the input hash matches (… tests, test support, fixtures …)" and D-15 decision 2):
  - [ ] **`inputHash` leaves out inputs the package's tests read, so an attestation keeps a matching hash after its test outcomes may have changed.** `inputPaths` hashes `packages/<pkg>/src`, the src of `workspace:` dependencies in package.json, `packages/<pkg>/test` and a fixed list of root configs. The tests also read:
    - (a) `packages/front/src`: 83 files under `packages/translate/test` import `../../front/src/…` (for example `extractTypeValid`), but translate's package.json lists only `@ts-lean/tsir`;
    - (b) the root `fixtures/golden/tsir/**`, read by tsir tests (`flows.test.ts`, `version.test.ts`, `rest-migration.test.ts`, `builtins-ref.test.ts`, `form-migration.test.ts`), front tests (`externals-*.test.ts`) and translate tests (`translation.test.ts`, `program.test.ts`, `oracle.test.ts`, …);
    - (c) other repo paths reached by package tests: `fixtures/apps`, `fixtures/type-baseline.json`, `packages/{cli,drt,smt}/src`, `scripts/check-assumptions.mjs`, `scripts/grids`, `spec/components`, `lean/TsLean`.
  - Reproduction: probe script `inputHash(root, C, "translate", v)` at `4fd0090b~1` and at `4fd0090b`. That commit changes only `packages/front/src/types.ts`, and the hash is **SAME** for translate (and for tsir). With this hash, T-P2-108 and the exit rule "input hash equals the exit commit's" (D-15 decision 12) would accept a stale translate attestation after any front/src or golden-fixture change.
  - Fix: cover every repo path the package's tests can reach. Over-coverage costs a re-attestation; under-coverage is unsound. One way is the static import and read closure of `packages/<pkg>/test/**` (relative `../../<x>/src` imports, `new URL("../../../fixtures/…")`, `REPO`-joined paths). Another is a conservative superset: every `packages/*/src`, `fixtures/**`, and the root scripts and spec files the tests import. Add tests showing that a change to `packages/front/src` changes translate's hash and a change to `fixtures/golden/tsir` changes tsir's (the fixture repo can gain a second package imported by a relative path, plus a root fixture read by its test).
- Recommendations (non-blocking, decide in the fix):
  - [ ] `normalizeReport` maps a `killedBy`/`coveredBy` id that names no test to the string `unknown test id <id>` and `verify` accepts it. A report with `testFiles` removed therefore passes the source clause without comparing any test byte. Consider refusing (`source:` or `format:`) when a run has killed or covered mutants but no `testFiles`, or when a test id does not resolve.
- Deviations: 1 (no implementer full run under the load guard) is accepted for this round, and the reviewer's solo full run under §7 exception (a) stays required. 2, 3 and 5 checked and accepted (104ef2ff is on `main`; check-dod-table requires step 66 in a row; V10 needs the depends_on edges). 4 is accepted as interim (T-P2-98, T-P2-100).
- baseline-only: n/a (no full run). Verdict: changes requested.

### 2026-12-03T10:50Z · wf39-impl-T-P2-96 · in-progress → review
- Did (fix commit ddb0fc6f, both review findings):
  - **Blocking (input hash).** `inputPaths`/`workspaceDependencies` are gone. `inputHash(root, C, pkg, versions)` now hashes every tracked entry at C (path, mode, object id from `git ls-tree -r -z --full-tree C`) that `isInputPath` covers, plus the package name and the Stryker and Node versions. `isInputPath` is a conservative superset: everything except `NON_INPUT_PATHS` (`.agents/ .github/ .harness/ .plan/ .research/ .tasks/ Contracts/ docs/ features/` and the root docs `AI-VISION.md LICENSE PRD.md QA.html QA.md THIRD_PARTY_NOTICES.md VISION.md arkit.svg goal.txt`), with two exceptions that stay inputs: the equivalence register `.plan/mutation-equivalents.json` (`INPUT_EXCEPTIONS`) and every source file (`SOURCE_FILE` = `.ts .mts .cts .tsx .mjs .js .cjs`) anywhere, because `packages/cli/test/lean-toolchain.test.ts` runs `scripts/check-lean-seam.mjs` over every tracked source file (`git ls-files`, root `tests/` and `.tasks/tracker.mjs` included). I chose the superset over an import/read closure because the package tests reach paths through computed joins (`join(REPO, REL)`, `new URL(name, GOLDEN_DIR)`), which a static closure cannot follow soundly. Hashing too much costs a re-attestation, and the plan and tracker files, which change on every plan commit, stay outside the hash. A first draft also excluded root `tests/`. The new guard test caught it (check-lean-seam and check-extract-callers read `tests/`), so `tests/` is an input.
  - **Recommendation (taken).** `verify`'s `source:` clause now refuses (i) any `killedBy`/`coveredBy` id that names no test of the run's `testFiles`, and (ii) a run that has Killed mutants but carries no tests. A report with `testFiles` removed therefore no longer passes without comparing a test byte.
- New tests (`tests/mutation-ledger.test.ts`, 32 → 36):
  - "input-hash: covers every tracked path a package test can reach…": fixture commits made with plumbing and a private index (working tree, index and refs untouched). The checks: an undeclared package `packages/lib/src` change, a `fixtures/golden/tsir` add and change, `scripts/check-assumptions.mjs`, `spec/components/…`, `lean/TsLean/…`, `lean-toolchain`, `fixtures/type-baseline.json`, a mode change, the register under `.plan/`, and `tests/`, `.tasks/tracker.mjs` and `docs/x.js` source files each change the hash. `.plan/TRACKER.md`, `.tasks/TRACKER.md`, `docs/cli.md` and `PRD.md` leave it unchanged.
  - "input-hash: in this repository…": the reviewer's reproduction as a regression. translate's hash differs between `4fd0090b~1` and `4fd0090b` (front/src/types.ts only), and tsir's differs between `125604ba~1` and `125604ba` (fixtures/golden/tsir only).
  - "input-hash: no package test, package source, or root script a package test names reads a NON_INPUT_PATHS entry": a scan with comments stripped over all `packages/*/{src,test}` code and the 14 root scripts the package tests name.
  - "source: refuses a test id that names no test of the report, and Killed mutants without any test".
- Acceptance: unchanged from the 08:05Z entry and still green. `npx vitest run tests/mutation-ledger.test.ts` → exit 0, 36 passed (09:56Z, started with 1 Stryker run on the machine and load 14.5). It covers every acceptance test named there.
- Cheap gates: `node scripts/check-plan.mjs` → exit 0, 642 tasks valid (2 warnings: stale trackers on the branch). `node scripts/check-front-hygiene.mjs` → ok. `pnpm typecheck:packages` → exit 0. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation` → ok. No generator output changes. Only `scripts/mutation-ledger.mjs` and its test changed in this round; step 66 is its only other importer.
- Implementer mutations (this round; each applied alone, `tests/mutation-ledger.test.ts` run, every one started only with < 3 Stryker runs on the machine and load ≤ 24; mutation → killing test):
  - N1 source files under non-input dirs not hashed → "covers every tracked path"
  - N2 register exception dropped → "refuses a hash … any covered input" + "covers every tracked path"
  - N3 directory entry matched without its slash (`docs-extra/`) → "covers every tracked path"
  - N4 file entry matched as a prefix (`PRD.md.bak`) → "covers every tracked path"
  - N5 mode not hashed → "covers every tracked path"
  - N6a other packages' files not hashed → "covers every tracked path" + "in this repository"
  - N6b root fixtures not hashed → "covers every tracked path" + "in this repository"
  - N6c root scripts/spec/lean not hashed → "covers every tracked path"
  - N7 no exclusion at all → "covers every tracked path" (plan/doc files would change the hash)
  - N8 unresolved test id accepted → "source: refuses a test id…"
  - N9 Killed without tests accepted → "source: refuses a test id…"
  - N10 coveredBy ids not resolved → "source: refuses a test id…"
  - N11 `tests/` declared non-input → "no package test … reads a NON_INPUT_PATHS entry"
  - 13 of 13 killed. The 43 mutations of the first round still apply. M21 and M43 (input hash and versions) target code that was rewritten, and N1–N7 cover it again.
- Full gate, §7 exception (a), the implementer's one run: `pnpm check` (started 10:03Z at 1-minute load 20.6, below the guard; the load rose to 40–89 during the run) → exit 1. vitest: 430 files, 14683 tests, 6 failed. 3 are the KNOWN-FAILURE `evaluate-decision.differential` baseline. 3 are timing tests that failed under load:
  - `packages/front/test/scale-sweep.test.ts`: "20,000 interfaces … within 20 s" took 21076 ms; "10,000 interfaces … within 20 s" took 35405 ms.
  - `packages/cli/test/analyze-type-valid.test.ts`: "analyzes a project whose tsconfig is not named tsconfig.json" timed out at 30000 ms.
  - §11.10: re-run alone, all pass. `npx vitest run packages/front/test/scale-sweep.test.ts -t "interfaces"` → 2 passed (load 28.6). `npx vitest run packages/cli/test/analyze-type-valid.test.ts` → 4 passed (load 25.9).
  - Every check-step module passed. The run-check table ends "ok" for all 94 steps, including 10-plan-lint, 11-dod-table, 65-mutation and 66-mutation-attestation. baseline-only: yes, once the load flakes re-run green alone. The acceptance line stays unticked for the reviewer's run.
- `git diff --stat main...HEAD`: the same 15 paths as the previous round, all inside touches (plus the SPAWNING_TESTS membership hunk). No tracker edits.
- Open: none. A note for T-P2-108: the hash now changes on any commit that touches code, fixtures, spec, scripts, lean or config, by design. Only planning and documentation commits leave an attestation current.

### 2026-12-03T11:45Z · wf39-rev-T-P2-96 · review → done (approved, train: solo)
- Solo exception: the diff touches `scripts/**` (§7 exception (a)), so the merge train does not apply; the reviewer ran the full gate once and merges alone.
- Reviewed (§9 step 1): `git diff main...HEAD`, 15 paths, all inside touches plus the SPAWNING_TESTS membership hunk; tracker diff on the branch empty. Fix commit ddb0fc6f read against the previous finding: `inputHash` now hashes every tracked entry at C (path, mode, object id) except `NON_INPUT_PATHS` (planning, docs, CI), keeping the register and every source file. Independent check of the exclusion list: grep over `packages/*/{src,test}` for reads of the excluded paths finds only comments (`catalogue.ts`, `oracle-build.ts`, `valita-instance-id` files), and none of the 19 root scripts the package tests name reads one. The previous recommendation (unresolved test ids, Killed without tests) is implemented in the `source:` clause. Deviation "hash changes on every code/fixture/spec/scripts/lean/config commit" accepted: over-coverage only costs a re-attestation (D-15 decision 2).
- Acceptance re-run (reviewer, this worktree): `npx vitest run tests/mutation-ledger.test.ts` → 36 passed (load 18, 2 Stryker runs on the machine before start); `node scripts/check-plan.mjs` → exit 0, 643 tasks valid (3 warnings: stale trackers on the branch, spec/README.md append-only overlap with T-P6-33); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (277 registered, 277 cited); `node spec/scripts/check-dod-table.mjs` → 45 rows / 33 step modules agree; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 11-dod-table 65-mutation 66-mutation-attestation` → all ok; `npx vitest run tests/check-plan.test.ts` → 189 passed.
- Reviewer mutation probes (independent of N1–N13 and M1–M43; each alone, `tests/mutation-ledger.test.ts`, started with < 3 Stryker runs and load ≤ 24):
  - R1 `spec/` added to NON_INPUT_PATHS → killed ("covers every tracked path", "no package test … reads")
  - R2 `fixtures/` added to NON_INPUT_PATHS → killed (3 input-hash tests incl. the real-repo regression)
  - R4 unresolved-id refusal only when the report has tests → killed ("source: refuses a test id…")
  - R6 Node version not hashed → killed ("input-hash: refuses a hash…")
  - R8 object id not hashed → killed (3 input-hash tests)
  - R3 `killed > 0` → `killed > 1` in the "Killed without tests" refusal → SURVIVED (boundary: no test has exactly one Killed mutant with tests and killedBy/coveredBy stripped). Non-blocking: the unresolved-id refusal catches any stripped report that keeps a killedBy/coveredBy id.
  - R7 `ts` dropped from `SOURCE_FILE` → SURVIVED (the test pins `.mjs`/`.js` under excluded dirs, and `tests/other.test.ts` is an input anyway). Reachable: 17 tracked `.ts` files sit under excluded dirs today. Non-blocking (the regex is visibly the union of check-lean-seam's and check-extract-callers' SOURCE), but a follow-up should add a `.ts` file under an excluded dir to the "covers every tracked path" test.
  - R5 package name not hashed → SURVIVED, equivalent: verify recomputes the hash for the evidence's own package and the ledger path is keyed by package, and evidence for another package fails the scope/enumeration clauses first.
- Cheap gates (rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; `node scripts/mutation-equivalents.mjs --check` → 0 entries, valid. Affected vitest: `npx vitest run tests/mutation-ledger.test.ts tests/mutation-gate.test.ts tests/mutation-enumerate.test.ts tests/mutation-equivalents.test.ts tests/vitest-projects.test.ts tests/check-dod-table.test.ts tests/run-check-known-failures.test.ts tests/check-plan.test.ts` → 8 files, 364 passed.
- R4 (regenerated artifacts): none listed in touches; nothing to regenerate.
- Full gate (§9 step 5, solo): rebased onto main (then onto 3e3ebdb2), `pnpm check` started detached at 1-minute load 16.5 → exit 0. vitest 431 files, 14687 tests, 3 failed = the KNOWN-FAILURE `evaluate-decision.differential` baseline; ratchet "0 unexpected failure(s), 3 known failure(s)"; STEP-SUMMARY 94 steps, "run-check: all steps passed". baseline-only: yes.
- Main moved after the run by 3e3ebdb2 only (a plan filing: `.plan/TRACKER.md` and a new T-P6-42 task file; no input of this diff). Rebased again; re-ran `node scripts/check-plan.mjs` → 643 valid and `npx vitest run tests/check-plan.test.ts` → 189 passed.
- Verdict: approved; status done; merged by the reviewer from the primary checkout (§9 step 3 snippet).
