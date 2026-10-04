---
id: T-PIPE-05
title: "DRT through the pipeline: corpusFunctions and buildOracle move to pipeline/drt-corpus.ts, and drt tests stop importing cli"
phase: PIPE
lane: evidence
status: done
owner: impl-T-PIPE-05
claimed_at: 2026-10-04T22:20Z
size: S
priority: normal
depends_on: [T-PIPE-04, T-RUN-01]
human_gate: null
touches:
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/drt/test/run.test.ts"
  - "scripts/check-lean-seam.mjs"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "vitest.config.ts"
  - "packages/translate/test/support/goldens.ts"
  - "packages/translate/test/translation.test.ts"
  - "packages/translate/test/program.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/translate/test/support/node-oracle.d.ts"
kpis: []
adrs: [ADR-EL-002]
evidence: []
ccr: null
decision: [D-07, D-10, D-12]
findings: [C07.7]
fulfils: []
relates: [T-RUN-03]
---

# T-PIPE-05 — DRT through the pipeline: corpusFunctions and buildOracle move to pipeline/drt-corpus.ts, and drt tests stop importing cli

## Goal
- **Moved code.** `corpusFunctions` and a new `buildOracle(tc, root)` live in `packages/cli/src/pipeline/drt-corpus.ts`. `commands/drt.ts` uses them and the toolchain port.
- **Moved tests.** The sections of `packages/drt/test/run.test.ts` that need the corpus and the real `tsl-oracle` move to `packages/cli/test/drt-gate.test.ts`. That covers the real oracle behind a mutating proxy, the sentinel strings, and determinism. `drt`'s own tests stop importing `packages/cli`.
- **Unchanged output.** The DRT reports for the default seed are byte-identical.
- **New seam rule.** Check step 82 gains the rule that no `packages/*/test` file outside `packages/cli` imports `packages/cli/src`. `packages/drt/test/run.test.ts` leaves the `.elan/bin` exemption list.

## Why
C07.7. `drt/test/run.test.ts:7-8` imports `corpusFunctions` from `packages/cli/src/commands/drt.ts` and `readTsirGoldens` from `packages/cli/src/corpus.ts`, so knowledge DRT tests depend on lives in a CLI command. That is a reverse edge against ADR-EL-002's package rules.

`corpusFunctions` cannot move into `drt`: it needs the translator's oracle table, and ADR-EL-002 forbids `drt → translate`. So it moves to the CLI pipeline, and the test that needs it moves with it (D-07 Decision 3, `drt-corpus.ts`).

## Findings addressed
- **C07.7:** fully.
  - `corpusFunctions` lives in the pipeline.
  - No test outside `packages/cli` imports `packages/cli/src`, and the seam gate enforces it.
  - `buildOracle` is the one way to build the oracle; T-RUN-03 and T-RUN-04 use it.

## Decision
- **D-07 Decision 3** (`drt-corpus.ts`) and D-07's task row PIPE-06 (now T-PIPE-05, per D-10 §12).
- **D-07 §Verification**, seam rule "any `packages/*/test` file imports from `packages/cli/src/commands/`". It is enforced here, broadened to all of `packages/cli/src`.
- **D-10 §8:**
  - `drt.ts` order: … PIPE-04 → PIPE-05 → CLAIM-04.
  - T-PIPE-05 precedes T-RUN-03 on `drt/test/run.test.ts`.
  - RUN-03 calls `buildOracle` on the toolchain port.

## Read first
- `packages/cli/src/commands/drt.ts` as T-OUT-02 and T-PIPE-04 leave it. On `main` @ 87316129:
  - `corpusFunctions` `:141-178` (after T-OUT-02 it reads `translate(…).oracle` instead of `oracleTable`);
  - `profileCases` `:180`;
  - the oracle build `:209-219` (after T-PIPE-01, through the port);
  - `runShards` `:295`.
- `packages/drt/test/run.test.ts`, whole file:
  - the corpus and oracle setup `:29-137` (`LAKE`, `ORACLE`, `corpus`, `proxied`, `baseOptions`, the `beforeAll` build at `:115`);
  - sections `:141-230` (mutating proxy), `:231-277` (T-P4-12 sentinel strings) and `:278-315` (determinism);
  - `:316-…` (the fake oracle, which stays in drt).
- `packages/cli/test/drt.test.ts`: the `corpusFunctions` and `profileCases` tests.
- T-PIPE-01's `scripts/check-lean-seam.mjs` (the `EXEMPT_UNTIL` list).

## Deliverables
- **`packages/cli/src/pipeline/drt-corpus.ts`:**
  - `corpusFunctions(modules, sourceRoot)`, moved;
  - `profileCases`, moved with it because it is corpus policy;
  - `buildOracle(tc, root)`.
- **`packages/cli/src/commands/drt.ts`:** argument parsing, sharding and printing only. It imports from `pipeline/drt-corpus.ts` and builds the oracle through `buildOracle`.
- **`packages/cli/test/drt-gate.test.ts`:**
  - the three moved sections, verbatim apart from imports;
  - the corpus from `CORPUS` + `readTsirGoldens` + `corpusFunctions`;
  - the oracle from `buildOracle(processToolchain(resolveLake()), REPO)` in `beforeAll`, which replaces the raw `spawnSync(LAKE, …)`.
- **`packages/drt/test/run.test.ts`:** keeps only what needs no corpus or real oracle, i.e. the fake-oracle section and its helpers. The `../../cli/src/**` imports, `LAKE` and `ORACLE` are gone.
- **`packages/cli/test/drt.test.ts`:** imports from `pipeline/drt-corpus.ts`.
- **`scripts/check-lean-seam.mjs`:**
  - rule (c): no file under `packages/*/test/**` outside `packages/cli/` imports a path containing `packages/cli/src` or `cli/src/`, with exactly one exemption: `packages/cli/src/lean/index.ts` (D-12 **L5**; L2 guarantees that import pulls in nothing of the `cli` composition);
  - `packages/drt/test/run.test.ts` is removed from `EXEMPT_UNTIL`.

## Interface
```ts
// packages/cli/src/pipeline/drt-corpus.ts
/** The corpus as a DRT run sees it (moved verbatim from commands/drt.ts). */
export function corpusFunctions(modules: readonly TsirModule[], sourceRoot: string): { readonly functions: DrtFunction[]; readonly ctx: ValueTypeContext | TypeTable; readonly literals: Map<string, LiteralPools> }
// (the `ctx` type is whatever T-VAL-04 left: the codec/type table replaces ValueTypeContext there)
export function profileCases(profile: "pr" | "nightly", cases: number | null, corpus: readonly DrtFunction[]): number
/** `lake build tsl-oracle` in `root` through the port (after checkToolchainVersion); the executable's OracleCommand,
 *  or a failed StepOutcome carrying the build's diagnostics (never throws for a failing build). */
export function buildOracle(tc: LeanToolchain, root: string): OracleCommand | StepOutcome<never>
```

## Instructions
1. **Claim.** No CCR.
2. **Create `pipeline/drt-corpus.ts`** by moving `corpusFunctions` and `profileCases` out of `commands/drt.ts`. Add `buildOracle`, which is today's build block without the exits: the command maps a failed outcome to its message and exit 2.
3. **Point `commands/drt.ts`** at them. Run `pnpm ts-lean drt --profile pr --out /tmp/pr-after` and compare `pr.json`/`divergences.json` with a run captured on `main` (`/tmp/pr-before`) → byte-identical.
4. **Create `packages/cli/test/drt-gate.test.ts`** with the three sections moved from `packages/drt/test/run.test.ts`: `describe` names, `it` names and assertions unchanged. The shared helpers (`PROXY`, `proxied`, `pick`, `baseOptions`, the target constants) move with them.
5. **Strip `packages/drt/test/run.test.ts`** to the fake-oracle section and its helpers.
6. **Point `packages/cli/test/drt.test.ts`** at `pipeline/drt-corpus.ts`.
7. **Extend `scripts/check-lean-seam.mjs`** with rule (c) and its single L5 exemption, and drop the `run.test.ts` exemption. Prove the rule red with a scratch import of another `cli/src` file, prove the L5 exemption green with a scratch import of only `cli/src/lean/index.ts`, then remove the scratch file.
8. **Run the gates.** `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **Moved (not duplicated):** these three sections go from `packages/drt/test/run.test.ts` to `packages/cli/test/drt-gate.test.ts`:
  - "the real oracle behind a mutating proxy (T-P4-05)";
  - "strings spelled like number sentinels (T-P4-12)";
  - "determinism".
- **New at the interface:** `buildOracle` with an in-memory `LeanToolchain`:
  - build passes → `OracleCommand` pointing at `.lake/build/bin/tsl-oracle`;
  - build fails → a failed outcome carrying the diagnostics, with no throw.
- **Kept unchanged (regression guards):**
  - `packages/drt/test/run.test.ts`'s fake-oracle section;
  - `packages/cli/test/drt.test.ts`'s assertions (only its import path changes);
  - check step 80-drt-pr (merge-gate 36).

## Acceptance criteria
- [ ] `rg -n "cli/src" packages/drt packages/front packages/translate packages/smt packages/tsir --glob '*.ts' | rg -v "cli/src/lean/index\.ts"` → no match (the one allowed import is L5's).
- [ ] `node scripts/check-lean-seam.mjs` → exit 0. A scratch `packages/drt/test/tmp.test.ts` importing `../../cli/src/pipeline/drt-corpus.ts` → exit 1 naming it. The same scratch file importing only `../../cli/src/lean/index.ts` → exit 0 (L5). Delete the scratch file afterwards.
- [ ] `pnpm vitest run packages/cli/test/drt-gate.test.ts packages/cli/test/drt.test.ts packages/drt/test/run.test.ts` → all pass, with the same test count as before the move (record both counts).
- [ ] `diff -r /tmp/pr-before /tmp/pr-after` → no difference (DRT reports byte-identical for the default seed).
- [ ] Deletion check: `rg -n "export function corpusFunctions|lake build tsl-oracle" packages/cli/src/commands` → no match.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- **Sharding.** `runShards` spawns `main.ts drt --shard i/n` children that rebuild nothing (`--no-build`) and receive the oracle path. Keep that contract: `buildOracle` runs once, in the parent.
- **Keep the gate honest.** The moved tests build the real oracle, so they stay slow. Keep the `beforeAll` budget (900 s) and do not replace them with recordings: they are the DRT gate's own soundness tests.

## Out of scope
- Replay through the Lean oracle, which uses `buildOracle` → T-RUN-03 / T-RUN-04.
- Module hashes in DRT reports → T-CLAIM-04.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T00:50Z · impl-T-PIPE-05 · in-progress → review
- Did: `packages/cli/src/pipeline/drt-corpus.ts` (new): `corpusFunctions`, `profileCases` (+ `PR_CASES`, `NIGHTLY_MIN_TOTAL`) moved out of `commands/drt.ts`; `buildOracle(tc, root)` (`checkToolchainVersion`, `tc.build(root, ["tsl-oracle"])`; returns the `OracleCommand`, or a failed `build` `StepOutcome` whose detail is the exact message the command printed before; a missing/mismatched/unusable toolchain is also a failed outcome, any other error propagates); helpers `isOracleCommand`, `toolchainProblem`. `commands/drt.ts` is args, sharding and printing: it builds the oracle once in the parent through `buildOracle` (children keep `--no-build --oracle`) and maps a failed outcome to `drt: <detail>`, exit 2. The three moved sections ("the real oracle behind a mutating proxy (T-P4-05)", "strings spelled like number sentinels (T-P4-12)", "determinism") with their helpers are now `packages/cli/test/drt-gate.test.ts`, verbatim apart from imports (`@ts-lean/drt`, `CORPUS`, `readTsirGoldens`) and `beforeAll` building through `buildOracle(processToolchain(resolveLake()), REPO)` (900 s budget kept); `packages/drt/test/run.test.ts` keeps the fake-oracle and `captureNode` sections and imports nothing from `packages/cli`. `drt.test.ts` imports from `pipeline/drt-corpus.ts` and gains 4 `buildOracle` tests (in-memory `LeanToolchain`). `scripts/check-lean-seam.mjs`: rule (c) with the single L5 exemption (`packages/cli/src/lean/index.ts`), `run.test.ts` removed from `EXEMPT_UNTIL`; 2 new tests in `lean-toolchain.test.ts` (rule (c) red on a relative and a bare specifier, L5 green, L3 still red behind the door, cli tests and own-package imports green). `vitest.config.ts`: `drt-gate.test.ts` added to `SPAWNING_TESTS` (rule (d)). Three translate tests (`translation`, `program`, `sourcemap`) imported `../../cli/src/corpus.ts`: they now use the new `packages/translate/test/support/goldens.ts` (a reader of the manifest rows they use plus strict `decodeTsirModule`), so the acceptance `rg` and rule (c) hold for the whole repo.
- Acceptance:
  - `rg -n "cli/src" packages/drt packages/front packages/translate packages/smt packages/tsir --glob '*.ts' | rg -v "cli/src/lean/index\.ts"` -> no match (rg exit 1)
  - `node scripts/check-lean-seam.mjs` -> exit 0 (899 files, 9 frozen exemptions). Scratch `packages/drt/test/tmp.test.ts` importing `../../cli/src/pipeline/drt-corpus.ts` -> exit 1 naming `packages/drt/test/tmp.test.ts:1` (rule (c), L5); importing only `../../cli/src/lean/index.ts` -> exit 0; importing `../../cli/src/lean/discovery.ts` -> exit 1 (L3); scratch deleted (the same cases are pinned in `lean-toolchain.test.ts`)
  - `pnpm vitest run packages/cli/test/drt-gate.test.ts packages/cli/test/drt.test.ts packages/drt/test/run.test.ts` -> exit 0, 42 passed. Before the move: `drt.test.ts` + `run.test.ts` = 38 (5 + 33); after: drt-gate 15 + drt 9 + run 18 = 42 = 38 moved/kept + 4 new `buildOracle` tests. The three sections moved, none duplicated
  - `diff -r` of `pnpm ts-lean drt --profile pr --out` before (this branch's base) and after -> no difference; also with `--jobs 2` -> no difference; stdout (apart from the pnpm banner path and timings) and stderr identical
  - `rg -n "export function corpusFunctions|lake build tsl-oracle" packages/cli/src/commands` -> no match (the `--oracle` help line now says "build the tsl-oracle target"; the failure message lives in `pipeline/drt-corpus.ts`)
  - `TSL_LAKE=/nonexistent ts-lean drt` -> `drt: the Lean toolchain is missing: …`, exit 2
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0; `node scripts/check-plan.mjs` -> exit 0; `node .tasks/tracker.mjs` -> exit 1 on this branch only because TRACKER is stale after the status change (the branch does not edit it), exit 0 after `--write` (not committed)
  - `pnpm check` -> exit 0 ("run-check: all steps passed"), exactly 3 KNOWN-FAILURE lines (evaluate-decision.differential); required because `vitest.config.ts` changed. Baseline-only: yes
  - LAST: `pnpm ts-lean drt --profile pr` -> exit 0, then `--profile nightly --jobs 4` -> exit 0 (1000070 cases); `git status .reports` clean: the committed `pr.json`, `nightly.json`, `divergences.json` are byte-identical
- Tree: see the final commit (`git rev-parse HEAD^{tree}`); base main `6bfff31b` (claim commit)
- Baseline-only: yes
- Probes: 8 mutations, all killed: `buildOracle` ignoring the build exit, skipping `checkToolchainVersion`, rethrow replaced by an outcome (swallowing defects), wrong executable path (all by `drt.test.ts`); seam rule (c) disabled, restricted to non-`cli` tests removed (a cli test would be flagged), (c) limited to resolved paths (a bare `@ts-lean/cli/src/…` specifier; first a survivor, a test was added, then killed). The moved gate tests are unchanged and exercise the mutating proxy as before.
- Regenerated artifacts: unchanged (DRT reports pr/nightly/divergences cmp-identical; no goldens, corpus or digest touched)
- Flakes: none
- Evidence: commits on `tsl/T-PIPE-05-drt-corpus`
- Deviations:
  1. Touches added (PROTOCOL 6.3; none overlaps an open task's file except the translate tests below): `packages/cli/test/lean-toolchain.test.ts` (seam tests), `vitest.config.ts` (SPAWNING_TESTS, rule (d)), `packages/translate/test/{translation,program,sourcemap}.test.ts`, `packages/translate/test/support/goldens.ts` (new), `packages/translate/test/support/node-oracle.d.ts` (a comment spelled `cli/src/`, which the acceptance `rg` matches). Needed because three translate tests imported `cli/src/corpus.ts`, which rule (c) and the acceptance `rg` forbid. Accepted by the implementer, reviewer to rule.
  2. `DEFAULT_SEED` stays in `commands/drt.ts` (argument policy); `PR_CASES`/`NIGHTLY_MIN_TOTAL` live in `drt-corpus.ts` (`profileCases` needs them) and `drt.ts` imports them. `corpusFunctions` keeps returning `codec` (the T-VAL-04 state), not `ctx`.
  3. `buildOracle` also maps toolchain errors (missing, mismatch, could not run) to a failed outcome rather than throwing, so the command has one failure path; the printed messages are unchanged.
  4. `goldens.ts` is a reduced reader (manifest rows `refused`/`typeSpans`, strict module decode, no orphan/manifest-schema check); the strict `readTsirGoldens` still guards the goldens in `gen-tsir-goldens.mjs --check` and the cli.
- Open: GAPS needing filing on main (not filed by me): (a) open tasks whose text tells their translate tests to read goldens via `packages/cli/src/corpus.ts` (T-OUT-01 `:188`, T-OUT-02, T-REF-01 `:189`, T-NAME-01, and any later translate/front/smt test) will now fail check step 82 rule (c); they should use `packages/translate/test/support/goldens.ts` (or a shared reader if one is wanted, e.g. promoting a fs-free manifest/golden reader into `@ts-lean/tsir`). (b) T-RUN-03/T-RUN-04 call `buildOracle`; their read-first for `drt/test/run.test.ts` is stale (the real-oracle sections are in `cli/test/drt-gate.test.ts`).
- Next: reviewer: re-run the acceptance commands, `diff` DRT pr/nightly against a clean main worktree, rule (d) check (remove `drt-gate.test.ts` from SPAWNING_TESTS -> `tests/vitest-projects.test.ts` fails), regenerate both TRACKERs at merge.

### 2026-10-05T02:10Z · reviewer-T-PIPE-05 · review → done
- Verdict: approved. Merged ff-only after rebase onto main 632a33ff (main moved by plan commits only).
- Diff vs Deliverables/Out of scope/Pitfalls: in line. Moved sections diffed against 6bfff31b `drt/test/run.test.ts`: identical except imports, `beforeAll` (buildOracle replaces spawnSync; the `expect(build.status)` becomes a throw on a failed outcome), CORPUS constants for the goldens path, and one dynamic `await import("../src/compare.ts")` turned into the static `classify` import. 38 -> 42 (33 old run + 5 drt -> run 18 + gate 15 + drt 9); `it(` lines 30 -> 30, assertions 104 -> 103 (the build.status one); the fake-oracle and captureNode sections are byte-identical.
- Deviations ruled: (1) touches additions accepted (translate tests had to leave `cli/src/corpus.ts` for rule (c) and the acceptance rg); (2) `DEFAULT_SEED` in drt.ts, PR_CASES/NIGHTLY_MIN_TOTAL in drt-corpus.ts: accepted; (3) buildOracle mapping toolchain errors to a failed outcome: accepted, messages byte-identical to main (checked with fake lakes: build failure, wrong version, TSL_LAKE=/nonexistent, all exit 2); (4) `translate/test/support/goldens.ts`: accepted. It drops the orphan check, the strict manifest decoder and the goldenVersion check, but the three tests only read `modules` (strictly decoded), `refused` and `typeSpans`; the orphan check and strict manifest decode still run in `gen-tsir-goldens --check`, `gen-corpus-lean --check` and `ts-lean drt` (step 80). Direction is right (translate tests -> tsir only). Residual: `goldenFileName` is duplicated (drift fails loudly, file not found); a shared fs-free reader in `@ts-lean/tsir` would remove it.
- Acceptance re-run (rebased tree b8f19e7f): cli/src rg over packages -> exit 1 (no match); deletion rg -> exit 1; check-lean-seam -> exit 0; 17 scratch cases (relative, bare `packages/cli/src`, `@ts-lean/cli/src`, dynamic import, `export *`, named re-export, type-only, require, side-effect, multi-line, cli/src/commands, via ../../../packages) all exit 1 naming file:line; L5 door (value and type import) exit 0; `lean/` dir and `index.js` exit 1 (L3); vitest 3 files -> exit 0, 42 passed; `drt --profile pr` and `--jobs 2` `diff -r` vs a clean main worktree -> no difference, stdout (modulo pnpm banner and timings) and stderr (empty) identical; `TSL_LAKE=/nonexistent ts-lean drt` -> exit 2, message identical to main; cheap gate: typecheck:packages 0, front-hygiene 0, check-plan 0, gen-tsir-goldens --check 0, gen-corpus-lean --check 0; `node .tasks/tracker.mjs` exits 1 only while T-TRK-06 (claimed) and T-PIPE-05 both list vitest.config.ts (V8), which ends when this task is done (hunks do not overlap: SPAWNING_TESTS vs TIMEOUTS).
- Full `pnpm check` once on the rebased tree: exit 0, "run-check: all steps passed", exactly 3 KNOWN-FAILURE lines (evaluate-decision.differential); no load timeouts. Baseline-only: yes. LAST: `drt --profile pr` exit 0, `--profile nightly --jobs 4` exit 0 (1000070 cases); `git status .reports` clean.
- Mutations (all in worktree, reverted): buildOracle ignore exit, skip version check, swallow defects, wrong exe path, wrong target, empty target, args, cwd, toolchain error rethrown, diagnostics dropped, status ok: all killed by drt.test.ts (11/11). profileCases: PR_CASES 201 and cases override killed; NIGHTLY_MIN_TOTAL 999_999, dropping `- nullary`, dropping the mutatesParams filter survive the unit test (pre-existing weak assertions, tautological on the constant; the nightly report byte-comparison covers the real values). Seam rule (c): rule off, cli tests flagged, spec match off, test-dir pattern, door not exempt all killed by lean-toolchain.test.ts; resolved-path branch off survives (redundant with the `cli/src/` text match; a non-normalised `cli/./src` spelling would be the only difference), re-adding run.test.ts to EXEMPT_UNTIL survives (run.test.ts imports nothing now). drt-gate removed from SPAWNING_TESTS: killed by tests/vitest-projects.test.ts. Sharding: wrong child oracle fails (exit 2); wrong shard count yields differing reports (caught by the byte-comparison, not by a unit test). Command-level mapping `return 2` -> `return 0` on a failed build outcome SURVIVES every automated test (no test runs runDrtCommand against a failing toolchain); a manual fake-lake probe exits 2 on the clean tree.
- Gaps reported to the orchestrator (not filed here): see the final report.
