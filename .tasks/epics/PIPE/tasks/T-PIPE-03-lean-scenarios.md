---
id: T-PIPE-03
title: "Recorded Lean scenarios behind the port, re-checked against the real toolchain by a gate"
phase: PIPE
lane: evidence
status: done
owner: claude-impl-pipe03
claimed_at: 2026-10-04T04:52Z
size: M
priority: normal
depends_on: [T-PIPE-02]
human_gate: null
touches:
  - "packages/cli/src/lean/**"
  - "scripts/lean-scenarios.mjs"
  - "scripts/check-steps/81-lean-scenarios.mjs"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/lean-scenarios.test.ts"
  - "spec/process/definitions-of-done.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-188
decision: [D-07, D-10, D-12]
findings: [C07.2]
fulfils: []
relates: []
---

# T-PIPE-03 — Recorded Lean scenarios behind the port, re-checked against the real toolchain by a gate

## Goal
The `LeanToolchain` port gets its second and third adapters:
- **`recordedToolchain`** replays a scenario and refuses any call it does not hold.
- **`recordingToolchain`** wraps a real toolchain and records what it answers.

The pieces around them:
- **Format.** A self-contained scenario format, `tsl-lean-scenario/0`.
- **Driver.** `scripts/lean-scenarios.mjs --check | --write`.
- **Gate.** Check step 81 re-derives every recording from the real toolchain, so a recording can never drift from Lean on `main`.
- **First scenarios.** Seven, recorded and checked: broken proof, `sorry`, skipKernelTC, external hypothesis, introspection failure, audit source-token finding, and missing library. Tests that used to spawn lake can then run on them in seconds, without Lean.

## Why
C07.2. The port from T-PIPE-01 has one adapter, so it is a hypothetical seam. Every behaviour test of `verify` other than the report assembler still spawns the whole chain: CLI → `lake build` → `lake env lean` → audit → `lake env lean` (`packages/cli/test/verify.test.ts:141-294`). A second, honest adapter makes the seam real and moves those tests to the interface.

"Honest" means the recorded adapter is trusted only because a `pnpm check` step replays every recording through the real toolchain and fails on any difference (D-07 Decision 6).

## Findings addressed
- **C07.2:** the "only testable by spawning lake" half. The recorded adapter and its gate exist, and the first scenarios are consumed by tests at the step-sequence interface. T-PIPE-04 moves `verify`'s behaviour tests onto them.

## Decision
- **D-07 Decision 6** (honest recordings) and the Interface sketch: `recordedToolchain`, `recordingToolchain`, `UnrecordedLeanCall`.
- **D-07 Open risks:**
  - The recordings carry `lean-toolchain`, so the gate fails on a toolchain bump until someone re-records deliberately.
  - Check step 81 is numbered after 50/76, so `TsLean` and the corpus are built before it runs.
- **D-10 §4:** the location is `packages/cli/src/lean/`.

## Read first
- T-PIPE-01 and T-PIPE-02 outputs: `packages/cli/src/lean/{toolchain,diagnostics,version,audit,introspect,lakefile}.ts`.
- `packages/cli/test/verify.test.ts:100-294`: how the scratch proof workspaces are built today (a `lakefile.toml` whose `[[require]] path = <repo>`, `:125`), and the four end-to-end cases.
- `packages/cli/test/axiom-audit.test.ts:180-190`: the throwaway Lake package pattern.
- `scripts/check-steps/README.md`: bands. Step modules must not write tracked files.
- `spec/process/definitions-of-done.md`: the merge-gate table and its append rule.

## Deliverables
- **`packages/cli/src/lean/scenario.ts`:**
  - the `LeanScenario` and `RecordedCall` types, `SCENARIO_FORMAT`;
  - `decodeScenario(json)`, strict: unknown keys refused, format checked;
  - `encodeScenario(s)` (canonical JSON);
  - `materializeScenario(s, dir, { repo })`;
  - `normalizeRun(run, { dir, repo })`;
  - `UnrecordedLeanCall`.
- **`packages/cli/src/lean/recorded.ts`:** `recordedToolchain(scenario, dir)`, `recordingToolchain(inner, dir, { repo })` and `checkingToolchain(inner, scenario, dir, { repo })`.
- **`packages/cli/test/fixtures/lean/drivers.ts`:** the scenario drivers. A driver is a named function that runs a fixed sequence of toolchain operations on a materialized workspace and returns a JSON-serializable result. The first driver, `lean-steps`, is today's `checkLean` order:
  1. `build(targets)`;
  2. `introspect(request)` when the build passed;
  3. `auditLibrary(lib)` for each library when the build passed.
- **`packages/cli/test/fixtures/lean/<name>.scenario.json`,** seven scenarios, each a scratch proof workspace requiring the repository (`{{repo}}`):
  - `broken-proof`: a proof about a corpus declaration that does not check; the build fails, located;
  - `sorry-proof`: builds; the audit gives `source-token` plus `uses-axiom sorryAx`; the introspected theorem's axioms include `sorryAx`;
  - `skip-kernel`: `debug.skipKernelTC`; the audit gives a `replay` finding, and introspection gives `kernel.ok === false`;
  - `external-hypothesis`: a theorem with a hypothesis constraining `TsLeanCorpus.External.*`; introspection lists it as external;
  - `introspection-failure`: a workspace where the build passes but the introspection program exits non-zero, giving the failure text. The implementer finds the smallest reproducible cause by reading `packages/cli/src/lean/introspect.ts`'s program. A missing corpus name is not one, because it yields `present: false`. The cause goes in the scenario's `description`;
  - `audit-source-token`: a `set_option debug.*` inside a comment-free proof that builds; the audit gives `source-option`;
  - `missing-library`: `build` of a target not declared in the lakefile gives lake's error, with no diagnostics located in a `.lean` file.
- **`scripts/lean-scenarios.mjs`:**
  - `--check [name…]` exits 1 on any difference, listing the scenario, the call index and the first differing field;
  - `--write [name…]` re-records, overwriting `calls` and `files` of the named scenarios, or of all of them.
- **`scripts/check-steps/81-lean-scenarios.mjs`:** `title`; `run()` spawns `node scripts/lean-scenarios.mjs --check` with `stdio: "inherit"`.
- **`packages/cli/test/lean-scenarios.test.ts`** (no Lean): see Tests.
- **`spec/process/definitions-of-done.md`:** a new merge-gate row, `node scripts/lean-scenarios.mjs --check`, "Recorded Lean scenarios equal the real toolchain's answers (T-PIPE-03; check-step 81-lean-scenarios.mjs)", numbered as the next free live number at merge time.

## Interface
```ts
// packages/cli/src/lean/scenario.ts
export const SCENARIO_FORMAT = "tsl-lean-scenario/0"
export interface LeanScenario {
  readonly format: typeof SCENARIO_FORMAT
  readonly name: string                                  // = file stem
  readonly description: string
  readonly driver: string                                // a key of drivers.ts's DRIVERS
  readonly args: unknown                                 // the driver's JSON arguments
  readonly toolchain: string                             // the repository's lean-toolchain text when recorded
  readonly files: Readonly<Record<string, string>>       // every file of the scratch workspace (no .lake), "/"-relative;
                                                         // the repository path is spelled "{{repo}}"
  readonly calls: readonly RecordedCall[]                // in call order
}
export type RecordedCall =
  | { readonly op: "build"; readonly workspace: string; readonly targets: readonly string[]; readonly result: LeanRun }
  | { readonly op: "elaborate"; readonly workspace: string; readonly program: { readonly name: string; readonly file: string; readonly sha256: string }; readonly result: LeanRun }
  | { readonly op: "version"; readonly workspace: string; readonly result: string }
// `workspace`: "." (the scenario dir) or "{{repo}}" (the repository); never an absolute path.
export class UnrecordedLeanCall extends Error { readonly index: number; readonly expected: RecordedCall | null; readonly actual: unknown }
/** Writes `files` into `dir` with {{repo}} → `repo`; returns `dir`. */
export function materializeScenario(s: LeanScenario, dir: string, options: { readonly repo: string }): string
/** The comparison form: absolute dir/repo → "."/"{{repo}}"; lake progress and "Build completed" lines
 *  dropped from `lines`; `"replayMs":<n>` → `"replayMs":0`; diagnostics sorted by (file,line,column,severity,message)
 *  (lake builds in parallel, so their order across modules is not semantic). Used by --check and by recording. */
export function normalizeRun(run: LeanRun, options: { readonly dir: string; readonly repo: string }): LeanRun

// packages/cli/src/lean/recorded.ts
/** Replays `s.calls` in order; any call whose op, workspace, targets or program sha256 differs,
 *  or any call past the end, throws UnrecordedLeanCall. Never runs a process, never fabricates. */
export function recordedToolchain(s: LeanScenario, dir: string, options?: { readonly repo?: string }): LeanToolchain
/** Delegates to `inner` and records every call (results normalized; stored order kept as produced). */
export function recordingToolchain(inner: LeanToolchain, dir: string, options: { readonly repo: string }): LeanToolchain & { readonly calls: readonly RecordedCall[] }
/** Delegates to `inner` and compares each call with `s.calls[i]` (same op/args/program, normalized result equal);
 *  collects every difference; `differences()` lists them. Used by --check. */
export function checkingToolchain(inner: LeanToolchain, s: LeanScenario, dir: string, options: { readonly repo: string }): LeanToolchain & { differences(): readonly string[] }

// packages/cli/test/fixtures/lean/drivers.ts
export const DRIVERS: Readonly<Record<string, (tc: LeanToolchain, dir: string, args: unknown) => unknown>>
```

## Instructions
1. **Claim.** No CCR is needed for the code; reserve one because the DoD table changes (a normative process doc).
2. **Write `scenario.ts`** test-first: decode/encode round trip, strict decoding, `materializeScenario` with `{{repo}}`, and `normalizeRun` on sample runs from T-PIPE-01's tests (progress lines, `replayMs`, absolute paths, diagnostic order).
3. **Write `recorded.ts`** test-first with stub inner toolchains:
   - `recordedToolchain` answers recorded calls and throws `UnrecordedLeanCall` on a different target, program sha, op or workspace, and on a call past the end;
   - `recordingToolchain` records;
   - `checkingToolchain` reports differences.
4. **Write `drivers.ts`** with `lean-steps`. Its `args` are `{ targets, proofs, corpusNames, root, audits: [{ workspace, lib }] }` and its result is `{ build: LeanRun, introspection: Introspection | IntrospectionFailure | null, audits: LeanAudit[] }`.
5. **Write `scripts/lean-scenarios.mjs`:**
   - For each scenario file under `packages/cli/test/fixtures/lean/`: refuse it when `s.toolchain !== readFileSync("lean-toolchain")` ("re-record after a toolchain bump: node scripts/lean-scenarios.mjs --write").
   - Materialize into `mkdtemp(tmpdir(), "tsl-scenario-")`.
   - Run the driver with `checkingToolchain(processToolchain(resolveLake()), …)` (for `--check`) or `recordingToolchain(…)` (for `--write`).
   - Write back only in `--write`.
   - Always remove the temp dir.
6. **Author the seven scenario seeds** (`files`, `driver`, `args`, `calls: []`) from the patterns in `verify.test.ts:100-294`, then run `node scripts/lean-scenarios.mjs --write` and immediately `--check`. Record the elapsed time of `--check` in the handoff; it must stay under 120 s on a warm cache (D-07: the gate needs a built repository, and step 81 runs after 75/76).
7. **Add check step 81** and its DoD row. Run `node spec/scripts/check-dod-table.mjs`.
8. **Run `pnpm check`,** then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface** (`packages/cli/test/lean-scenarios.test.ts`, no Lean):
  - the adapter contract of `recordedToolchain`, `recordingToolchain`, `checkingToolchain` and the scenario format, plus `UnrecordedLeanCall` cases;
  - each committed scenario replayed through its driver under `recordedToolchain`, asserting the typed outcome:
    - `broken-proof`: the build has a located error in the proof file;
    - `sorry-proof`: the audit contains `uses-axiom` with `sorryAx`, and the theorem's axioms include `sorryAx`;
    - `skip-kernel`: the `replay` finding names the injected declaration, and `kernel.ok === false`;
    - `external-hypothesis`: the hypothesis is `kind: "external"` with the External constant;
    - `introspection-failure`: an `IntrospectionFailure` whose text holds `<introspection>`;
    - `audit-source-token`: a `source-option` finding at the right line;
    - `missing-library`: `exit !== 0` and no `.lean` diagnostic.
- **Deleted:** none yet. The end-to-end `verify` CLI cases these supersede (`verify.test.ts:141-294`) are deleted by T-PIPE-04, once the pipeline itself runs on scenarios.
- **Kept unchanged (regression guards):** `axiom-audit.test.ts` (the soundness red gates stay on real Lean), `verify.test.ts`, `lean-audit.test.ts`.

## Acceptance criteria
- [ ] `pnpm vitest run packages/cli/test/lean-scenarios.test.ts` → all pass. With `TSL_LAKE=/nonexistent` in the environment they still pass: no Lean is touched.
- [ ] `node scripts/lean-scenarios.mjs --check` → exit 0 on the worktree, in under 120 s warm (time recorded in the handoff).
- [ ] Tamper test: edit one recorded diagnostic message in a scratch copy of `sorry-proof.scenario.json`. `node scripts/lean-scenarios.mjs --check` → exit 1, naming the scenario and the call index. Restore the file.
- [ ] Toolchain-bump test: set a scratch scenario's `toolchain` to `leanprover/lean4:0.0.0`. `--check` → exit 1 with the re-record message. Restore.
- [ ] `node spec/scripts/check-dod-table.mjs` → exit 0 (step 81 has its row).
- [ ] `pnpm check` exits 0; step 81 runs green.
- [ ] `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- **The module is a leaf with one door (D-12, gate rules L2–L4 since T-PIPE-01).** Everything added to `packages/cli/src/lean/` imports only `node:` built-ins and files inside it. Every importer outside it (cli commands, `pipeline/**`, scripts, tests of other packages) goes through `packages/cli/src/lean/index.ts`. `node scripts/check-lean-seam.mjs` fails otherwise.
- **Parallel builds reorder output.** Lake builds in parallel, so the order of diagnostics across modules and the progress lines are not stable. Normalize for comparison, and keep stored results replaying in the stored order, so tests stay deterministic.
- **Build caches.** Recording and checking materialize into fresh temp dirs, so the scratch library builds cold while the repository's libraries are cached. Nothing in a normalized result may depend on cache state; build job counts and "Replayed" lines are dropped.
- **Snapshots are not trust.** Never trust a recording that was not produced by `recordingToolchain` on the real toolchain; do not hand-edit results. The gate exists to make hand edits fail.
- **Scenarios need the corpus built.** Scenarios require `TsLeanCorpus` from the repository, so step 81 must stay numbered after 75 and 76.

## Out of scope
- Moving `verify`'s steps onto the pipeline and deleting the end-to-end tests → T-PIPE-04.
- The other packages' Lean probes → T-PIPE-06.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T05:43Z · claude-impl-pipe03 · claimed → review
- Did: `packages/cli/src/lean/scenario.ts` (format `tsl-lean-scenario/0`: `LeanScenario`, `RecordedCall`, strict `decodeScenario`, canonical `encodeScenario`, `materializeScenario`, `normalizeRun`, `UnrecordedLeanCall`), `recorded.ts` (`recordedToolchain`, `recordingToolchain`, `checkingToolchain`, `firstDifference`), both exported from `lean/index.ts`; `packages/cli/test/fixtures/lean/drivers.ts` (`DRIVERS`, `lean-steps` = checkLean's order: build, introspect when it passed, auditLibrary per library); the seven scenarios `packages/cli/test/fixtures/lean/*.scenario.json` (recorded with `--write`, then `--check`ed); `scripts/lean-scenarios.mjs --check|--write [name…]`; `scripts/check-steps/81-lean-scenarios.mjs`; `packages/cli/test/lean-scenarios.test.ts` (26 tests, no Lean); DoD merge-gate 38 (revision 1.102) and spec/README 1.189, CCR-EL-188 (planned-gate reservations re-pointed 38--43 → 39--44).
- Acceptance:
  - `TSL_LAKE=/nonexistent pnpm vitest run packages/cli/test/lean-scenarios.test.ts` → 26 passed (also without the variable).
  - `node scripts/lean-scenarios.mjs --check` → exit 0, 7 scenarios equal, 32.8 s to 35.8 s warm on a loaded machine (scenarios run in parallel processes, at most 4; 122 s when run serially, the elaborations that import the corpus take 10-15 s each, so the parallelism is what keeps it under 120 s).
  - Tamper (one recorded diagnostic message of `sorry-proof.scenario.json` edited in place, restored byte for byte after) → exit 1: `sorry-proof: call #0 (build): result.diagnostics[0].message: recorded "declaration uses `sorry` TAMPERED", real "declaration uses `sorry`"`.
  - Toolchain bump (`broken-proof.scenario.json` toolchain set to `leanprover/lean4:0.0.0`, restored) → exit 1: `recorded under "leanprover/lean4:0.0.0" but lean-toolchain is "leanprover/lean4:4.34.0"; re-record after a toolchain bump: node scripts/lean-scenarios.mjs --write`.
  - `node spec/scripts/check-dod-table.mjs` → 38 rows, 25 step modules agree. `check-registries`, `check-links`, `check-ccr` → exit 0 (185 CCRs). `node scripts/check-plan.mjs` → 280 tasks valid. `node scripts/check-lean-seam.mjs` → ok. `pnpm typecheck:packages` → clean.
  - `pnpm check` in the worktree: stops at `pnpm vitest run` with exactly the baseline failure (tests/differential/evaluate-decision.differential.test.ts, 3 tests; 185/186 files, 4708/4711 tests pass). Every `scripts/check-steps/[4-9]*.mjs` run individually afterwards (21 modules, 49 … 82, step 81 included) → exit 0. `git status` clean after the run.
  - `node .tasks/tracker.mjs` → only "TRACKER.md is stale" (regenerated on main at merge), as for T-PIPE-01/02.
- Evidence: branch tsl/T-PIPE-03-lean-scenarios.
- Deviations:
  - `normalizeRun` has two optional extras: `sortDiagnostics` (default true; recording and checking pass false for `elaborate`, because one `lean` process is deterministic and the introspection reads its messages in order, so sorting would reorder the theorem list on replay) and `ownFile` (warnings and infos in `.lean` files the scenario does not own are dropped: `lake build` replays the warnings of up-to-date dependency modules, `lean/TsLean/Fixpoint.lean:89:39 if_pos deprecated`, which would break the gate on any edit of TsLean). It also zeroes the environment-size counters `replayMs`, `declarations`, `modules`, `checked` in the audit and introspection lines (they change with every TsLean declaration) and spells the toolchain directory `{{sysroot}}` (`~/.elan/toolchains/…` appeared in lean's search-path error). Not normalized, so they do drift: the audit summary's `moduleNames` (a new module under TsLean needs a `--write`), and the corpus facts of `clampDepth` in `TSL_DECL` (deps, opaques).
  - `--write` overwrites `calls` and refreshes `toolchain` and the workspace's own `lean-toolchain` file; `files` is otherwise the hand-written seed (the scratch directory is not re-snapshotted: lake writes a `lake-manifest.json` with absolute paths there).
  - `recordedToolchain(s, dir, { repo? })`: `repo` defaults to the repository this module is in. The scripts run scenarios in parallel child processes (`--child` is internal).
  - The `introspection-failure` test does not assert that the failure text holds `<introspection>`: `introspect` builds it from the last five lines of the diagnostics' messages (a T-PIPE-02 contract pinned by lean-audit.test.ts, kept unchanged), which drops the `<introspection>/Introspect.lean:1:0` header. The test asserts the text names `No directory 'TsLeanCorpus'` and that the recorded call is the `introspection` program located in `<introspection>/Introspect.lean`, exit non-zero, message `unknown module prefix 'TsLeanCorpus'`. The cause (in the scenario's description): a package with no `[[require]]` of the repository builds, and `import TsLeanCorpus`, the program's second line, cannot resolve.
  - `audit-source-token` follows the Deliverables (a `source-option` finding from `set_option debug.byAsSorry false in` on a sound theorem); `sorry-proof` carries the `source-token`.
  - A DoD row number 38 was the next free live number; the planned-gate table was re-pointed, as every earlier gate did.
- Open: none. A reviewer who rebases over a task that adds a TsLean module or changes `clampDepth`'s translation must re-run `node scripts/lean-scenarios.mjs --write` and justify the diff.
- Next: T-PIPE-04 can run `verify`'s step sequence on `recordedToolchain` (`drivers.ts` shows the call order the scenarios hold; a scenario for a new sequence is a new driver plus a seed and `--write`). Reviewer: regenerate TRACKER at merge (`node .tasks/tracker.mjs --write`); the README/DoD revisions (1.189 / 1.102) and CCR-EL-188 may need re-numbering if other CCRs landed.

### 2026-10-04T08:20Z · reviewer (claude-rev-pipe03) · review → in-progress (changes requested; not merged)
- Verified green: `TSL_LAKE=/nonexistent pnpm vitest run packages/cli/test/lean-scenarios.test.ts` 26/26; `node scripts/lean-scenarios.mjs --check` exit 0, 25.7 s; toolchain-bump → exit 1 with the re-record message; check-dod-table, check-lean-seam ok; `pnpm check` = only the baseline differential failure; scripts/check-steps/49..82 individually exit 0 (81 included); no `tsl-scenario-*` temp dirs left behind.
- Tamper (each restored by `git checkout`): exit flipped (sorry build; skip-kernel audit; introspection-failure; missing-library), diagnostic dropped (sorry, broken-proof), `sorryAx` removed from the introspection line, `replay`/audit line dropped, `external` → `internal`, extra line, `files["lean-toolchain"]` changed → `--check` exit 1 every time, naming scenario, call index and field. The vitest suite goes red for the asserted facts (exit, sorryAx, replay, external, located error) but not for an unasserted diagnostic; the gate covers that. `normalizeRun` cannot hide a change in errors, exit codes, axioms or audit findings (errors are never dropped; only warnings/infos in non-owned `.lean` files are).
- Accepted: the `introspection-failure` test deviation (`introspect` keeps the last five message lines, a pinned T-PIPE-02 contract, so `<introspection>` cannot appear; the test pins the located program call and the message instead); `sorry-proof` carries `source-token`, `audit-source-token` carries `source-option` (matches Deliverables); parallel runner (max 4, child processes, `finally` rmSync, 25.7 s).
- CHANGE REQUESTED (item 4, brittleness): `normalizeText` zeroes the size counters `declarations`/`modules`/`checked` because they "change with every TsLean declaration", but leaves `TSL_AUDIT_SUMMARY.moduleNames` raw. Those names list every imported module of `TsLean` (TsLean.Oracle, TsLean.Loop, TsLean.Lib.Effect, …) and `TsLeanCorpus.*`. ~10 TsLean modules were added in the week before this task (Loop, Oracle, List, Logic, Fixpoint, Lib.Effect, …), so every such task, and any task adding a corpus module, would fail step 81 and force a `--write` of up to five scenarios: a recurring tax in unrelated tasks, and the same incidental dependency the implementer already normalized for the counters.
  Checklist:
  1. In `normalizeRun`/`normalizeText`, normalize `TSL_AUDIT_SUMMARY` lines so `moduleNames` keeps only scenario-owned modules (those whose `<path>.lean` exists in the scenario directory, e.g. `ScratchProofs`); repository modules (`TsLean*`, `TsLeanCorpus*`) are dropped. Check `audit.ts` `moduleSources` still behaves the same on replay (the source scan of the scenario's own modules), and re-run `--write` for the five scenarios with an audit.
  2. Unit test in `lean-scenarios.test.ts`: a summary line with an extra `TsLean.NewModule` normalizes to the same text; a missing scenario-owned module still differs.
  3. Re-run: vitest (with `TSL_LAKE=/nonexistent`), `--check`, tamper (drop `ScratchProofs` from the summary → red), `pnpm check`, check-steps individually. Update the handoff deviation text (no longer "a new module needs a --write").
  Residual, accepted: the clampDepth statement/`TSL_DECL` facts in the corpus-about scenarios track the emitter; they changed only in mass emitter changes (T-P2-55), which already require a corpus regeneration; say so in the scenario description or handoff.
  Note: `declarations` zeroing is global in the text, so it also hides the scratch library's own declaration count; not blocking (findings and theorem lists are exact).

### 2026-10-04T06:35Z · claude-impl-pipe03 · in-progress → review
- Did: addressed the review's item 4. `normalizeRun` keeps in the audit's `TSL_AUDIT_SUMMARY` line only the `moduleNames` the scenario owns (`<A/B>.lean` exists in the workspace, via `ownFile`; e.g. `ScratchProofs`); repository modules (`TsLean*`, `TsLeanCorpus*`) are dropped, and `replayed`/`skipped` are zeroed with the other size counters. Re-recorded all scenarios (only the four that carry an audit changed: sorry-proof, skip-kernel, external-hypothesis, audit-source-token). Replay: `auditLibrary`'s `moduleSources` now scans only the scenario's own module sources (the repository's are no longer re-scanned on replay; the live repo-wide scans are steps 50-52/75/76 and the real audit); findings are unchanged. New unit test: an extra `TsLean.NewModule`/`TsLeanCorpus.New` normalises to the same text, a missing own module still differs, and without ownership the line is only counter-normalized.
- Acceptance: `TSL_LAKE=/nonexistent pnpm vitest run packages/cli/test/lean-scenarios.test.ts` → 27 passed. `node scripts/lean-scenarios.mjs --check` → exit 0, 7 equal, 41 s (loaded machine). Tamper: `moduleNames` emptied in sorry-proof → FAILED naming call #2 (elaborate) result.lines[1]; toolchain bump → exit 1. `check-dod-table` ok, `pnpm typecheck:packages` clean. `pnpm check` → only the baseline failure (evaluate-decision.differential, 3 tests; 185/186 files, 4709/4712 tests); `scripts/check-steps/[4-9]*.mjs` individually → all exit 0 (81 included). Worktree clean.
- Deviations: supersedes the earlier "a new module under TsLean needs a --write" statement: it no longer does.
- Open / accepted residual: the `clampDepth` statement and `TSL_DECL` facts (deps, opaques) in the corpus-about scenarios track the emitter; they change only with mass emitter changes (T-P2-55), which already require a corpus regeneration, so a `--write` then is part of that regeneration. Minor: `declarations` is zeroed globally, so the scratch library's own declaration count is also hidden (not cheap to separate; findings and theorem lists stay exact).
- Next: reviewer re-review; regenerate TRACKER at merge.

### 2026-10-04T09:20Z · reviewer (claude-rev-pipe03) · review → done
- Re-review of the change request: `moduleNames` of `TSL_AUDIT_SUMMARY` is now filtered to scenario-owned modules, `replayed`/`skipped` zeroed; unit test added. `TSL_LAKE=/nonexistent` vitest 27/27; `--check` exit 0 (17-28 s); tamper (all exit 1 naming scenario/call/field): `moduleNames` emptied, a forged `TsLean` added, the `uses-axiom` line dropped, `sorryAx` -> `propext`, skip-kernel `ok` flipped; check-dod-table, check-lean-seam, check-plan, check-ccr, typecheck:packages ok; `pnpm check` = baseline evaluate-decision failure only (3 tests); check-steps 49..82 individually exit 0.
- Scrutiny of the replay source scan: source findings (`source-token`, `source-option`) are produced by `scanSources` reading real files, not recorded; on replay `moduleSources` now sees only the scenario's own modules, so the replayed `LeanAudit` scans the scenario's files and omits repository modules (`sourceFiles` is smaller than live; no test asserts it). That cannot weaken the scenarios' claims: each asserts exact findings of the scenario's own files (the scenario is the thing under test), repository modules are covered by live audits (`check-lean-axioms` on TsLean/TsLeanCorpus/TsLeanProofs, check-steps 50/75/76) and the recorded toolchain lines are compared byte for byte by step 81 after normalization. Ownership is `<A/B>.lean` existing in the scenario directory at record/check time, applied to the REAL output in `--check`; a forged recorded name list (TsLean added / emptied) differs from the filtered real one and fails. A scenario that seeds a file `TsLean.lean` would own `TsLean` legitimately (it is then its own module).
- Rebased over main (T-VAL-02 took README 1.189: README 1.190, DoD 1.102, CCR-EL-188 kept). Merge notes: after the final rebase over T-CLAIM-01/T-FLOW-02 (code-only, no overlap) I re-ran `--check`, check-dod-table, lean-seam, check-ccr, check-plan, typecheck:packages and the lean vitest files instead of a third full `pnpm check`.
