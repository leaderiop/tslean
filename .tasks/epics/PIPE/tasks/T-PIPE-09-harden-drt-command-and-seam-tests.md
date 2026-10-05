---
id: T-PIPE-09
title: "Harden the tests T-PIPE-05 left with surviving mutations: the drt command's oracle-build exit code, the profile arithmetic, and seam rule (c); refresh two stale comments"
phase: PIPE
lane: evidence
status: done
owner: impl-T-PIPE-09
claimed_at: 2026-10-05T00:17Z
size: S
priority: normal
depends_on: [T-PIPE-05]
human_gate: null
touches:
  - "packages/cli/test/drt.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "scripts/check-lean-seam.mjs"
  - "scripts/run-check.mjs"
kpis: []
adrs: [ADR-EL-002, ADR-EL-013]
evidence: []
ccr: null
decision: [D-07, D-12]
findings: [C07.13]
fulfils: []
relates: [T-PIPE-05, T-PIPE-06, T-CLAIM-04, T-RUN-03]
---

# T-PIPE-09 — Harden the tests T-PIPE-05 left with surviving mutations

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-PIPE-05 reviewer's mutation run (merged b8f19e7f). T-PIPE-05 moved `corpusFunctions` / `buildOracle` into `pipeline/drt-corpus.ts` and added rule (c) to the seam gate; the code is right, but several mutations of it survive every automated test. Scope check: no open task owns these files for this purpose. T-CLAIM-04 and T-P4-13 (todo) touch `commands/drt.ts` and T-CLAIM-04 touches `drt-gate.test.ts`; this task changes **neither** (the new command test goes in `drt.test.ts`, which no open task touches). T-PIPE-06 touches `scripts/check-lean-seam.mjs` (it empties `EXEMPT_UNTIL`), so it depends on this task (V8): the seam tests below must therefore not pin the exact content of the exemption list.

## Goal
Every surviving mutation the reviewer reported is killed by a test, or its code is removed as dead with a written justification, and two comments that name the wrong test file say the right one.

## Why
These are the gates the DRT corpus and the seam rely on; a survivor means a regression there passes `pnpm check`.
1. **`runDrtCommand` exit code on a failed oracle build** (`packages/cli/src/commands/drt.ts`, the `!isOracleCommand(built)` branch, `return 2`). Changing it to `return 0` survives all tests: nothing runs `runDrtCommand` against a failing or wrong-version `TSL_LAKE`. A DRT gate that exits 0 when the oracle did not build is a silent pass of the whole differential gate (check step 80). The sibling branch (`toolchainProblem` → message → `return 2`) is untested too.
2. **Tautological assertions in `drt.test.ts`** survive: `NIGHTLY_MIN_TOTAL` changed to `999_999` (the test computes its expectation from the constant itself), dropping `- nullary` in `profileCases` (the test mirrors the formula, so a corpus with no nullary declaration hides it), dropping the `mutatesParams` filter in `profileCases` and in `corpusFunctions`/the command's `runnable` (the corpus has no declared-mutated function today, so the filter is never exercised).
3. **Rule (c) of `scripts/check-lean-seam.mjs`** (`:111-115`): the resolved-path branch (`resolved.startsWith("packages/cli/src/")`) survives being switched off, because it is redundant with the text match `CLI_SOURCE` for every spelling the tests use; only a non-normalised spelling such as `../../cli/./src/x.ts` or `../../cli/test/../src/x.ts` differs. And re-adding `packages/drt/test/run.test.ts` to `EXEMPT_UNTIL` survives: the frozen list is honoured by a `src/legacy.ts` test only, so a test file can be exempted from (c) silently. Both are gate-weakening paths.
4. **Stale comments** (found by the same reviewer): `scripts/run-check.mjs:36` says `drt/run.test.ts` runs `lake build tsl-oracle` (it is `packages/cli/test/drt-gate.test.ts` since T-PIPE-05); `packages/cli/test/drt.test.ts:11-12` says the gate is exercised by `packages/drt/test/run.test.ts` (also `drt-gate.test.ts` now).

## Findings addressed
- **C07.13** (new, `.tasks/FINDINGS.md`): fully. No production behaviour changes.

## Decision
- **D-07 / D-12 (seam rules a, b, c, L1-L5)** stand. Rule (c) keeps its meaning. The only source change allowed is **removing** the resolved-path branch of rule (c) if no spelling that the text match misses can be shown to matter (see Deliverable 3), with the justification in the handoff; otherwise a test pins it and the code stays.
- If a test exposes a real defect in `drt.ts` or `drt-corpus.ts`, stop and file it under PROTOCOL §6.5; do not fix it here.

## Read first
- `packages/cli/src/commands/drt.ts` (`runDrtCommand`: the `--no-build` / `--oracle` / build branches, `toolchainProblem`, `isOracleCommand`), `packages/cli/src/pipeline/drt-corpus.ts` (`NIGHTLY_MIN_TOTAL`, `profileCases`, `corpusFunctions`, `buildOracle`, `toolchainProblem`).
- `packages/cli/test/drt.test.ts` (the existing `buildOracle` describe shows how an in-memory `LeanToolchain` and a temp root with a `lean-toolchain` file are built), `packages/cli/test/lean-toolchain.test.ts` (`describe("the seam gate …")`: `tree`, `gate`; the CLI tests above it show how `TSL_LAKE=/nonexistent` is run).
- `scripts/check-lean-seam.mjs` (rule (c), `EXEMPT_UNTIL`, `isExempt`), `scripts/check-steps/82-lean-seam.mjs`.
- The T-PIPE-05 reviewer's mutation list in its handoff.

## Deliverables
Tests in `packages/cli/test/drt.test.ts` and `packages/cli/test/lean-toolchain.test.ts`, the two comment fixes, and (only if justified) the removal of one dead branch.

1. **The command-level oracle-build failure** (`drt.test.ts`): `runDrtCommand` is run in-process (stdout/stderr captured) with `--root` a temp tree holding the repository's `fixtures/golden/tsir` goldens (or `--root REPO` with `--out` a temp dir) and no `--oracle`/`--no-build`, against
   - `TSL_LAKE=/nonexistent` (the toolchain is missing): exit `2`, stderr names the missing toolchain, nothing written under `--out`;
   - a stub `lake` executable (a temp shell script, `TSL_LAKE=<stub>`) whose `--version`/`lean --version` disagrees with the root's `lean-toolchain`: exit `2`, stderr is `drt: ` + the version-mismatch problem;
   - a stub `lake` that reports the right version but whose `build tsl-oracle` fails: exit `2`, stderr carries the build's first error (`built.detail`);
   - `--no-build` with a missing `.lake/build/bin/tsl-oracle` is **not** this path and is left as is.
   Restore `process.env.TSL_LAKE` in `afterEach`. The test needs no real Lean.
2. **Non-tautological profile arithmetic** (`drt.test.ts`): expectations are literals, not recomputations.
   - `NIGHTLY_MIN_TOTAL` equals `1_000_000` (a literal, with a comment that the value is the nightly floor of ADR-EL-014's gate); `PR_CASES` already is.
   - `profileCases("nightly", null, corpus)` over a **synthetic corpus** built in the test (hand-made `DrtFunction`s; no goldens): e.g. 3 runnable functions with parameters + 2 runnable nullary + 1 refused + 1 not exported + 1 with `mutatesParams: [0]` → exactly `ceil((1_000_000 - 2) / 3)`; a corpus with no parameterised function does not divide by zero (`Math.max(1, …)`); `cases` given wins; `pr` gives `PR_CASES`.
   - `corpusFunctions` over a small TSIR module that declares a mutated parameter: that function has `mutatesParams: [i]` with the right index, and a non-mutating one has `[]` (the existing test only checks one function with `[]`). Use a module from `packages/cli/test/fixtures/**` or the translate test fixtures that already exist; if none has a mutated parameter, build a minimal TSIR document in the test (`decodeTsirModule` of a hand-written module, the way other cli tests do).
3. **Rule (c)** (`lean-toolchain.test.ts`, the seam-gate describe): through `gate(tree(...))`:
   - a test outside `packages/cli` that spells the path non-normalised: `import "../../cli/./src/pipeline/drt-corpus.ts"` and `import "../../cli/test/../src/corpus.ts"` fails with `rule (c)` (this is what the resolved-path branch is for; if both are already caught by the text match, state which spelling is not, or remove the branch: see Instructions 3);
   - `packages/drt/test/run.test.ts` importing `../../cli/src/corpus.ts` **fails** in a tree that has no exemption for it (a general statement that a test file is not exempt from (c) by name; do not pin the exact content of `EXEMPT_UNTIL`, which T-PIPE-06 empties); and, to kill "re-adding it to `EXEMPT_UNTIL`", a unit assertion on the exported map: `EXEMPT_UNTIL` has no key that is a `packages/*/test/**` file importing the cli (import the map from the script and assert that no entry's file, when present in the repository, contains a `CLI_SOURCE` import, or more simply that `[...EXEMPT_UNTIL.keys()]` contains no `drt/test/` entry). State the chosen form in the handoff.
4. **Stale comments:** `scripts/run-check.mjs:36` names `packages/cli/test/drt-gate.test.ts` (and `oracle.test.ts`); `packages/cli/test/drt.test.ts:11-12` names `packages/cli/test/drt-gate.test.ts` and check-step 80-drt-pr. Comment text only. (Folded here because this task already touches both files and no other open task does; checked with `rg -F '"scripts/run-check.mjs"' .tasks/epics/*/tasks` on 2026-10-05: only done tasks.)

## Interface
No change. Tests call `runDrtCommand(argv): Promise<number>`, `profileCases`, `corpusFunctions`, `NIGHTLY_MIN_TOTAL` and the seam script as a process.

## Instructions
1. Write the tests; run them green on `main`.
2. **Mutation proof, each recorded KILLED or SURVIVED with the failing test name** (revert after each):
   - (M1) `return 2` → `return 0` in the `!isOracleCommand(built)` branch of `commands/drt.ts` (the reviewer's survivor);
   - (M2) the `toolchainProblem` branch `return 2` → `return 0`; (M3) that branch rethrows nothing / swallows;
   - (M4) `NIGHTLY_MIN_TOTAL = 999_999`; (M5) drop `- nullary`; (M6) drop `Math.max(1, withParams)`; (M7) drop the `mutatesParams.length === 0` filter in `profileCases`; (M8) drop it in `commands/drt.ts`'s `runnable`; (M9) `mutatesParams` always `[]` in `corpusFunctions`;
   - (M10) rule (c): the resolved-path disjunct `(resolved !== null && …)` replaced by `false`; (M11) `packages/drt/test/run.test.ts` added to `EXEMPT_UNTIL`; (M12) `isForeignTest` matches `cli` too.
3. **M10 decision.** If after the non-normalised spellings are tested M10 still survives, the branch is dead: delete it (and the `resolved` computation) in `scripts/check-lean-seam.mjs`, keep the tests, and justify in the handoff (what spellings were tried, why none reaches the branch). Otherwise the tests kill M10 and the code stays.
4. `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/lean-toolchain.test.ts`, also with `TSL_LAKE=/nonexistent`; `node scripts/check-lean-seam.mjs`; `pnpm check`; the tracker.

## Tests replaced (deleted / moved)
- **New at the interface:** the command-level exit-code tests, the synthetic-corpus `profileCases` tests and the mutated-parameter `corpusFunctions` test in `drt.test.ts`; the non-normalised-spelling and not-exempt tests in `lean-toolchain.test.ts`.
- **Deleted:** the recomputing assertion `expect(nightly).toBe(Math.ceil((NIGHTLY_MIN_TOTAL - …)/withParams))` in "cases per function come from the profile over the WHOLE corpus" is replaced by literal expectations (its `--only` invariance and `toBeLessThan(NIGHTLY_MIN_TOTAL / 10)` parts stay).
- **Kept unchanged:** every other existing test of both files; the DRT reports and gates.

## Acceptance criteria
- [x] `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/lean-toolchain.test.ts` → exit 0, also with `TSL_LAKE=/nonexistent` (counts before and after recorded).
- [x] M1-M12 each recorded; M1, M4, M5, M7, M10 (or its removal) and M11 are KILLED or justified; no unexplained survivor.
- [x] `git diff --stat main` shows only the four `touches` files (the script changes are comments, plus at most the removed branch).
- [x] `node scripts/check-lean-seam.mjs` → exit 0; `pnpm check` → exit 0; `node .tasks/tracker.mjs` → exit 0.

## Pitfalls
- **A stub `lake` must not leak.** Put it in a temp dir, restore `TSL_LAKE`, never write to the repository's `.lake`.
- **Do not reword production text** that the BDD steps or the report read; the new tests assert prefixes (`drt: `) and the problem text through the same helpers the command uses.
- **Pin what the code does** for the seam script: a path-segment redesign of rule (c) is out of scope.

## Out of scope
- Any change to `commands/drt.ts`, `drt-corpus.ts`, the report format or the DRT gate (T-CLAIM-04, T-P4-13).
- Emptying `EXEMPT_UNTIL` (T-PIPE-06).
- The golden reader (T-PIPE-10).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T02:30Z · impl-T-PIPE-09 · claimed → review
- Did: `packages/cli/test/drt.test.ts` (+14 tests: command-level exit 2 for TSL_LAKE=/nonexistent, a wrong-version stub lake (asserts no build call, only `env lean --version`), a right-version stub whose `build` fails (stderr = `drt: ` + `built.detail`), nothing written under `--out`; `--no-build` path left as is; literal profile arithmetic over a synthetic corpus (3 with params + 2 nullary + refused + unexported + mutating => 333_333, no-division-by-zero, `cases` wins, `pr`), `NIGHTLY_MIN_TOTAL === 1_000_000`; `corpusFunctions` over the real `apps/field-path-shape.ts` TSIR with two functions' effect summaries patched (`samePath` `[l:b]` => `[1]`, `isStrictPrefix` `[l:longer,l:shorter]` => `[0,1]`, others `[]`); a doMock test that the command's own `runnable` filter drops a mutating function; the recomputing assertion deleted, its `--only` and `< NIGHTLY_MIN_TOTAL/10` parts kept; stale header comment fixed). `packages/cli/test/lean-toolchain.test.ts` (+3 tests: non-normalised `cli/./src/` and `cli/test/../src/` imports fail with `rule (c)` (door and `cli/./test/` spellings pass); `packages/drt/test/run.test.ts` importing a cli source fails in a tree with no exemption; EXEMPT_UNTIL guard, chosen form: import the exported map and assert that no key starts with `packages/drt/test/` and that no key naming an existing `packages/<not cli>/test/**` file contains a cli-source import other than the module door). `scripts/run-check.mjs:36` comment names `packages/translate/test/oracle.test.ts` and `packages/cli/test/drt-gate.test.ts`. No production code changed.
- Acceptance:
  - `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/lean-toolchain.test.ts` -> exit 0; 44 passed before, 58 passed after (drt 9 -> 20, lean-toolchain 35 -> 38)
  - same with `TSL_LAKE=/nonexistent` -> 58 passed
  - `node scripts/check-lean-seam.mjs` -> exit 0 (909 files, 9 frozen exemptions)
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0; `node .tasks/tracker.mjs` -> exit 0; `node scripts/check-plan.mjs` -> exit 0
  - `pnpm check` (scripts/** touched; comment only) on tree 4ed3f16a, HEAD 5ffb4976 -> exit 0, "all steps passed", the 3 known evaluate-decision.differential KNOWN-FAILURE lines, no flake
  - `git diff --stat main...HEAD`: the three touches files only (`lean-toolchain.test.ts`, `drt.test.ts`, `run-check.mjs`); `check-lean-seam.mjs` unchanged (M10 killed, branch stays)
- Tree: 4ed3f16a3366ffd5883c4a4dbd60ccdeb4ce1d4c (code commit 5ffb4976; the handoff commit changes only this task file); base 836581ef
- Baseline-only: yes
- Probes (each mutation applied, both files run, reverted): M1 KILLED (drt.test.ts: wrong-version and failing-build command tests); M2 KILLED (missing-toolchain command test, and the existing CLI `drt with TSL_LAKE=/nonexistent` test); M3 (swallow, no message) KILLED (same two); M4 KILLED ("floor and PR count" literal, no-divide); M5 KILLED (synthetic nightly 333_333, no-divide); M6 KILLED (no-division-by-zero); M7 KILLED (mutating-function profile tests, synthetic nightly); M8 KILLED, only by the doMock test: the translator refuses a mutating function (`funs.ts:83`), so with the real pipeline `refused` hides the command's `mutatesParams` filter (equivalent in practice, a guard if the translator stops refusing); M9 KILLED (corpusFunctions mutatesParams test); M10 KILLED (`cli/./src/` test); M11 KILLED (EXEMPT_UNTIL guard); M12 KILLED (existing (c) test and "the repository passes"). Survivors: none.
- Regenerated artifacts: unchanged
- Flakes: none (load 21 at start of the full run)
- Evidence: commit 5ffb4976
- Deviations: (1) the `stub lake` tests set `TSL_LAKE` through `globalThis.process.env` (the cli test tsconfig has no node `process` typing), restored in `afterEach`. (2) M10 decision: no removal. `../../cli/./src/x.ts` and `../../cli/test/../src/x.ts` resolve into `packages/cli/src/` but contain neither `packages/cli/src` nor `cli/src/`, so the resolved-path branch is live; tests pin it. (3) Stale comment in `drt.test.ts` named `check-step 80-drt-pr` as the other place the gate runs, kept.
- Open: gap, no filing needed: `runnable` in `commands/drt.ts` is only exercised through a mocked corpus because the translator refuses mutating functions; if that guard is ever the only one, nothing else tests it end to end. Not a defect.
- Next: T-PIPE-06 may empty `EXEMPT_UNTIL`; the new guard does not pin its content.

### 2026-10-05T03:00Z · rev-T-PIPE-09 · review → done
- Verdict: APPROVED. Diff matches Deliverables 1-4; out of scope untouched (no production code, `check-lean-seam.mjs` unchanged, only the 3 touches files plus this task file). Tests assert exact exit code 2, exact message prefixes and the problem text, literal numbers (333_333, 500_000, 999_999, 1_000_000); the stub-lake tests also pin that a wrong version attempts no build; the doMock test replaces only the corpus's `refused`/`mutatesParams` and `runDrt`, leaving the command's own `runnable` filter and header under test. `TSL_LAKE` restored in `afterEach`, scratch dirs removed, doMocks undone in `finally`.
- Acceptance (re-run, real exit codes): vitest on the two files -> exit 0, 58 passed; with `TSL_LAKE=/nonexistent` -> exit 0, 58 passed; `node scripts/check-lean-seam.mjs` -> 0; `pnpm typecheck:packages` -> 0; `node scripts/check-front-hygiene.mjs` -> 0; `node scripts/check-plan.mjs` -> 0; `node .tasks/tracker.mjs` -> 1 on the branch only because the status changed (TRACKER regenerated on main at merge; 0 on main before).
- Mutations: M1-M12 all KILLED. Own: ceil->floor, withParams+1, `cases` override ignored, exit 2->1 (both branches), rule (c) skipping `/./` spellings, `packages/drt/test/` added to EXEMPT_UNTIL: all KILLED. Survivor: dropping `Math.max(0, ...)` in `profileCases` (equivalent below 10^6 nullary declarations; unreachable, not a defect).
- Full gate: main == base 836581ef (rebase a no-op); `pnpm check` -> exit 0, "all steps passed", exactly 3 KNOWN-FAILURE lines (evaluate-decision.differential); load 38-50 during the run; the tsrunner property test passed (124 s). baseline-only: yes.
