---
id: T-PIPE-01
title: "The Lean toolchain module in packages/cli/src/lean: one lake discovery, the LeanToolchain port and the toolchain version check"
phase: PIPE
lane: evidence
status: done
owner: claude-impl-pipe01
claimed_at: 2026-10-04T01:22Z
size: M
priority: critical-path
depends_on: [T-P4-07]
human_gate: null
touches:
  - "packages/cli/src/lean/**"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/check-steps/50-lake-tslean.mjs"
  - "scripts/check-steps/51-lake-tslean-tests.mjs"
  - "scripts/check-steps/52-lake-tslean-examples.mjs"
  - "scripts/check-steps/75-lake-corpus.mjs"
  - "scripts/check-steps/76-lake-proofs.mjs"
  - "scripts/check-steps/80-lake-oracle.mjs"
  - "scripts/dpg1-pack.mjs"
  - "scripts/gen-lean-tokens.mjs"
  - "scripts/run-check.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "scripts/drt-mutation.mjs"
  - "spec/scripts/extraction-dashboard.ts"
  - "scripts/check-lean-seam.mjs"
  - "scripts/check-steps/82-lean-seam.mjs"
  - "spec/process/definitions-of-done.md"
  - "spec/components/013-tsl-report.md"
  - "docs/cli.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-184
decision: [D-07, D-10, D-12]
findings: [C07.2, C07.10]
fulfils: []
relates: []
---

# T-PIPE-01 — The Lean toolchain module in packages/cli/src/lean: one lake discovery, the LeanToolchain port and the toolchain version check

## Goal
`packages/cli/src/lean/` (D-10 §4, D-07 Option A′) contains:
- `resolveLake`, which searches `TSL_LAKE`, then `$ELAN_HOME`, then `~/.elan`, then `PATH`;
- the `LeanToolchain` port, with `processToolchain`, `parseLeanDiagnostics` and `checkToolchainVersion`.

After this task:
- every cli and script spelling of `.elan/bin/lake` or `.elan/bin/lean` goes through it;
- a `lean --version` that differs from `lean-toolchain` is refused;
- a missing toolchain makes `verify` and `drt` exit 2, naming every place tried;
- check step 82 forbids new spellings outside the test files that T-PIPE-05 and T-PIPE-06 convert.

## Why
- **C07.2.** 22 hard-coded `$HOME/.elan/bin/lake` spellings in 21 files, and three private toolchain adapters:
  - `verify.ts:208-213` (`LAKE` and `runTool`);
  - `scripts/check-lean-axioms.mjs:599-607` (`runLean`);
  - `packages/translate/test/support/lean-probe.ts:14-31`.

  There is no seam, so `verify` can only be tested by spawning lake.
- **C07.10.** Nothing checks that the `lean` that runs is the pinned one. The kernel audit's trusted base is "the running `lean`'s `lib/lean`" (`packages/cli/src/kernel-audit.ts:1-12`). A non-elan `lake` on `PATH` ignores `lean-toolchain` and would audit against another toolchain silently.

## Findings addressed
- **C07.2**, the discovery and port half:
  - every cli and script spelling is converted here;
  - the recorded adapter is T-PIPE-03;
  - the translate, front and drt test helpers are T-PIPE-05 and T-PIPE-06.
- **C07.10**, fully: `checkToolchainVersion` runs before every Lean step of `verify` and `drt`, and in check step 50.

## Decision
- **D-07 Decision 1**, the discovery / port / version-check bullets. It is implemented at the D-10 §4 fallback location `packages/cli/src/lean/`, with the interfaces unchanged.
- **D-10 §4:**
  - It converts every cli and script spelling (`scripts/check-steps/5x/75/76/80-lake-*`, `check-lean-axioms`, `run-check`, `dpg1-pack`, `gen-lean-tokens`, `tsl-census-e2e`, `drt-mutation`, `spec/scripts/extraction-dashboard.ts`).
  - Check step 82 forbids new spellings.
- **D-12** (H-13 resolved, rejected): the module stays at `packages/cli/src/lean/` for good, and it is born a dependency-free leaf with one door. The seam gate enforces D-12's L1 (rules (a) and (b)), L2, L3 and L4 from this task on; T-PIPE-05 adds L5, and T-PIPE-06 empties the exemptions.
- **D-07 §Verification**, the seam check rules. The `extractProgram` rule lands in T-PIPE-04 as a structural test. The "tests import cli" rule lands in T-PIPE-05.

## Read first
- `.tasks/decisions/D-07-cli-pipeline-and-toolchain.md`: Decision 1, the Interface sketch (the toolchain block; its location is `packages/cli/src/lean/` per D-12), Error modes, Open risks.
- `.tasks/decisions/D-12-h13-lean-toolchain-placement.md`: rules L1–L5.
- `.tasks/decisions/D-10-reconciliation-and-task-graph.md` §4 and §8.
- `packages/cli/src/commands/verify.ts`:
  - `:206-213` `LAKE`, `runTool`;
  - `:336-354` `lakeFailures`, which parses lake text;
  - `:861-885`, the build and introspection spawns;
  - `:971-998` `runVerify`.
- `packages/cli/src/commands/drt.ts:189` `lakePath`, and `:213-222`, the `lake build tsl-oracle` spawn.
- `scripts/check-lean-axioms.mjs:599-607` `runLean`, and `:611-645` `kernelAudit`, which replaces the temp dir with `<audit>`.
- `scripts/check-steps/{50,51,52,75,76,80}-*.mjs`, `scripts/run-check.mjs:35,210`, `scripts/gen-lean-tokens.mjs:16,49-51`, `scripts/tsl-census-e2e.mjs:53,386`, `scripts/dpg1-pack.mjs:89`, `spec/scripts/extraction-dashboard.ts:30,58`, and `scripts/drt-mutation.mjs` as T-P4-07 leaves it.
- `packages/cli/test/axiom-audit.test.ts:19,180-190`: `LAKE` and the throwaway package build.
- `lean-toolchain`, which holds `leanprover/lean4:4.34.0`. `lake env lean --version` prints `Lean (version 4.34.0, <platform>, commit <sha>, Release)`.
- Spec EL-COMP-013 §1.2 (the exit-code table); `scripts/check-steps/README.md` (the step bands); `spec/process/definitions-of-done.md`, the merge-gate table and its append rule.

## Deliverables
- **`packages/cli/src/lean/discovery.ts`:** `resolveLake`, `LakeBinary`, `LeanToolchainMissing`.
- **`packages/cli/src/lean/toolchain.ts`:**
  - the port types `LeanToolchain`, `LeanProgram`, `LeanRun`, `LeanDiagnostic`;
  - `LeanToolchainError`, thrown only when the tool could not run: a spawn error, a signal, or output over the buffer limit;
  - `processToolchain(lake, { timeoutMs? })`.
- **`packages/cli/src/lean/diagnostics.ts`:** `parseLeanDiagnostics(output, workspace)`.
- **`packages/cli/src/lean/version.ts`:** `toolchainVersion(leanToolchainText)`, `checkToolchainVersion(tc, workspace)`, `LeanToolchainMismatch`.
- **`packages/cli/src/lean/index.ts`:** the module's export block (the only import path callers use).
- **`packages/cli/test/lean-toolchain.test.ts`:** the interface tests below. They need no Lean: fake `lake` executables are temp shell scripts.
- **`verify.ts`:**
  - `LAKE` is deleted.
  - Build and introspection go through `processToolchain(resolveLake())`, and the version is checked once per run.
  - `LeanToolchainMissing` and `LeanToolchainMismatch` exit 2.
  - `lakeFailures` reads `LeanRun.diagnostics` / `lines` instead of raw text, with byte-identical failure messages (see Instructions).
- **`drt.ts`:** `lakePath` is deleted; the `tsl-oracle` build goes through the port, after the version check; a missing or mismatched toolchain exits 2.
- **Scripts:** each converted to `resolveLake().path`, with its own `spawnSync(..., { stdio: "inherit" })` kept so that `pnpm check` still streams build progress:
  - check steps 50, 51, 52, 75, 76, 80;
  - `run-check.mjs:35`;
  - `gen-lean-tokens.mjs`;
  - `tsl-census-e2e.mjs`;
  - `dpg1-pack.mjs`, whose `lean --version` becomes `lake env lean --version`;
  - `spec/scripts/extraction-dashboard.ts`, whose `lean` becomes `lake env lean <file>`;
  - `drt-mutation.mjs`;
  - `check-lean-axioms.mjs` `runLean`.
- **Check step 50** first calls `checkToolchainVersion(processToolchain(resolveLake()), repoRoot)`, so `pnpm check` fails early on a mismatch.
- **`packages/cli/test/axiom-audit.test.ts`:** `LAKE` becomes `resolveLake().path`. The retargeting to typed findings is T-PIPE-02.
- **`scripts/check-lean-seam.mjs` and `scripts/check-steps/82-lean-seam.mjs`:** the seam gate (see Interface).
- **`spec/process/definitions-of-done.md`:** a new merge-gate row for step 82, numbered as the next free live number at merge time (37 on `main` @ 87316129). Re-point the reserved Planned-gate numbers following the table's rule.
- **`spec/components/013-tsl-report.md`:**
  - §1.2 exit-code table, row 2: "usage error, the project was refused before anything was checked, or the Lean toolchain is missing or not the version `lean-toolchain` pins".
  - §1.2 gets one sentence on discovery order and `TSL_LAKE`.
  - Change-history cell cites the CCR.
- **`docs/cli.md`:** a new section "`ts-lean` and the Lean toolchain" covering the discovery order, `TSL_LAKE`, the version check and exit 2.

## Interface
```ts
// packages/cli/src/lean/discovery.ts
export interface LakeBinary { readonly path: string; readonly source: "TSL_LAKE" | "ELAN_HOME" | "HOME" | "PATH" }
/** TSL_LAKE (must exist; never falls through) → $ELAN_HOME/bin/lake → $HOME/.elan/bin/lake → `lake` on PATH.
 *  `env` defaults to process.env. Throws LeanToolchainMissing listing every place tried, in order. */
export function resolveLake(env?: Readonly<Record<string, string | undefined>>): LakeBinary
export class LeanToolchainMissing extends Error { readonly tried: readonly string[] }
/** The message every command prints before exiting 2. */
export function toolchainHint(error: LeanToolchainMissing | LeanToolchainMismatch): string
// → "the Lean toolchain is missing: tried TSL_LAKE=…, $ELAN_HOME/bin/lake, …; install elan (https://github.com/leanprover/elan) or set TSL_LAKE"

// packages/cli/src/lean/toolchain.ts — the port
export interface LeanToolchain {
  readonly id: string                                          // "process:<lake path>" (T-PIPE-03 adds "recorded:<scenario>")
  /** `lake build <targets…>` in `workspace`. A failing build is data (exit ≠ 0), never an exception. */
  build(workspace: string, targets: readonly string[]): LeanRun
  /** `lake env lean <tmp>/<program.file>` in `workspace`. The tmp directory is private to the call and removed
   *  afterwards; every occurrence of it in the output is replaced by `<${program.name}>`. */
  elaborate(workspace: string, program: LeanProgram): LeanRun
  /** `lake env lean --version` in `workspace` (so under its lean-toolchain), trimmed. */
  version(workspace: string): string
}
export interface LeanProgram { readonly name: string; readonly file: string; readonly text: string }
// name: the placeholder ("audit", "introspection"); file: e.g. "KernelAudit.lean", "Introspect.lean"
export interface LeanRun {
  readonly exit: number
  readonly diagnostics: readonly LeanDiagnostic[]              // in output order
  readonly lines: readonly string[]                             // every other non-empty output line, in order (#eval / IO.println output, lake progress)
}
export interface LeanDiagnostic {
  readonly file: string          // workspace-relative, "/"-separated, no "./" prefix; `<name>/<file>` for an elaborated program
  readonly line: number
  readonly column: number
  readonly severity: "error" | "warning" | "info"
  readonly message: string       // a multi-line message kept whole ("\n"-joined)
}
export class LeanToolchainError extends Error { readonly command: readonly string[]; readonly cause?: unknown }
export function processToolchain(lake: LakeBinary, options?: { readonly timeoutMs?: number; readonly maxBuffer?: number }): LeanToolchain
// defaults: no timeout; maxBuffer 256 MiB (today's verify.ts:211 limit)

// packages/cli/src/lean/diagnostics.ts
export function parseLeanDiagnostics(output: string, workspace: string): { readonly diagnostics: LeanDiagnostic[]; readonly lines: string[] }

// packages/cli/src/lean/version.ts
/** "leanprover/lean4:4.34.0" | "leanprover/lean4:v4.34.0" | "leanprover/lean4:v4.34.0-rc1" → "4.34.0" / "4.34.0-rc1". */
export function toolchainVersion(leanToolchain: string): string
export class LeanToolchainMismatch extends Error { readonly expected: string; readonly actual: string }
/** Reads `<workspace>/lean-toolchain`, asks `tc.version(workspace)`, throws LeanToolchainMismatch unless the
 *  reported version equals toolchainVersion(file) ("Lean (version 4.34.0, …)" → "4.34.0"). */
export function checkToolchainVersion(tc: LeanToolchain, workspace: string): void
```

**Seam gate** (`scripts/check-lean-seam.mjs`, run by check step 82; exits 1 and lists each violation as `file:line: reason`). It scans `git ls-files '*.ts' '*.mts' '*.mjs' '*.js' '*.cjs'`; markdown is documentation and is not scanned:
1. **(a)** No `.elan/bin` outside `packages/cli/src/lean/`. The exemption list is written as a named constant `EXEMPT_UNTIL`, each entry giving the task that removes it:
   - legacy `src/**` (P7);
   - `packages/drt/test/run.test.ts` (T-PIPE-05);
   - `packages/translate/test/{backward,oracle,permission-provenance,recursive,shapes,spread-merge}.test.ts`, `packages/translate/test/support/lean-probe.ts` and `packages/front/test/adapter-effect.test.ts` (T-PIPE-06).
2. **(b)** No process spawned under the literal command name `lake` or `lean` (`spawn*`, `exec*` or `execFile*` whose first argument is the string `"lake"`/`"lean"`) outside `packages/cli/src/lean/`, with the same exemptions. Together, (a) and (b) are D-12's **L1**.
3. **(L2, a leaf)** Every `import`/`export … from` in `packages/cli/src/lean/**` names a `node:` built-in or a relative path that stays inside `packages/cli/src/lean/`. The module never imports another `cli` module, another workspace package, or `scripts/`.
4. **(L3, one door)** A file outside `packages/cli/src/lean/` that imports the module does so only through `packages/cli/src/lean/index.ts`. The module's own tests (`packages/cli/test/lean-*.test.ts`, `packages/cli/test/fixtures/lean/**`) count as inside.
5. **(L4, who may import)** Only `packages/cli/src/**`, `packages/*/test/**`, `scripts/**`, `spec/scripts/**` and `tests/**` may import the module. A file under another package's `src/` that imports it fails (ADR-EL-002: the translator does not invoke Lean).

## Instructions
1. **Claim.** Confirm T-P4-07 is `done` (it creates `scripts/drt-mutation.mjs`), then claim and reserve one CCR.
2. **`version.ts` and `discovery.ts`.** Write them test-first in `lean-toolchain.test.ts`:
   - The `resolveLake` table uses temp directories and `env` objects:
     - `TSL_LAKE` set and present;
     - `TSL_LAKE` set but missing, which throws and does not fall through;
     - `ELAN_HOME`;
     - `HOME`;
     - `PATH` with two entries;
     - nothing at all, where `tried` lists all four places in order.
   - `toolchainVersion` cases: `4.34.0`, `v4.34.0`, `v4.34.0-rc1`, and garbage, which throws.
3. **`diagnostics.ts`.** Capture real samples from the pinned toolchain into the test as string constants:
   - `lake build` of a package with one type error and one `sorry` warning;
   - a `lake env lean` run of a file with a `logInfo` (introspection style, `file:l:c: info:` or unlabelled — record exactly what 4.34.0 prints);
   - an `IO.println` line (audit style);
   - a multi-line error message;
   - paths printed `./`-prefixed and absolute;
   - lake progress lines (`✔ [3/7] Built …`), which go to `lines`, never to diagnostics.

   Implement `parseLeanDiagnostics` to pass them. A continuation line belongs to the preceding diagnostic until the next diagnostic header, lake progress line, or `error:`/`warning:` line without a location.
4. **`toolchain.ts` `processToolchain`.**
   - `spawnSync` with `encoding: "utf8"`, `maxBuffer` and optional `timeout`. Map `error`/`signal` to `LeanToolchainError`; a non-zero status is data.
   - `elaborate` writes `program.text` to `mkdtemp(tmpdir(), "tsl-lean-")/<program.file>`, runs `lake env lean <that path>` in `workspace`, replaces the temp directory with `<${program.name}>` in the combined stdout+stderr before parsing, and removes the directory in `finally`.
   - Test with a fake `lake` shell script (`#!/bin/sh` echoing canned output and exiting with a chosen code): exit and diagnostics mapping, the temp-path placeholder, and `LeanToolchainError` on a non-executable path.
5. **`checkToolchainVersion`.** Test with an in-memory `LeanToolchain` whose `version` returns canned strings (match, mismatch, unparseable).
6. **`verify.ts`.**
   - Build `const tc = processToolchain(resolveLake())` once in `runVerify` (`:971`), then call `checkToolchainVersion(tc, root)` before `verifyCorpus`/`verifyProject`.
   - Catch `LeanToolchainMissing`/`LeanToolchainMismatch` → `console.error(toolchainHint(e))`, return 2, write no report.
   - Pass `tc` into `checkLean` (`:856`):
     - Build: `tc.build(b.cwd, b.targets)`.
     - Failures: `lakeFailures` now takes the `LeanRun`. Each error diagnostic becomes a failure whose `message` is the **first line** of `d.message`, trimmed (today's regex at `:340` captures only the rest of the first line). `lean` is `{ file: d.file, line, column }`. Locate with the unchanged `locateLean`.
     - Fallback: when the run failed with no error diagnostic, today's fallback (`:350-352`) becomes the last 5 of `run.lines` joined with `" | "`.
     - Introspection: `tc.elaborate(c.lakeRoot, { name: "introspection", file: "Introspect.lean", text: introspectionProgram(...) })`, then `parseIntrospection([...run.diagnostics.map((d) => d.message), ...run.lines].join("\n"))`. The failure detail is the last 5 lines of the same text, so `<introspection>/Introspect.lean` appears exactly as today.
   - Delete `LAKE` (`:208`). `runTool` stays only for the `node scripts/check-lean-axioms.mjs` spawn (`:893`) until T-PIPE-02.
   - `pnpm ts-lean verify --gate --report /tmp/r.json --digest /tmp/d.json`, then `diff /tmp/d.json packages/cli/test/golden/corpus.report.digest.json` → identical.
7. **`drt.ts`.**
   - Delete `lakePath` (`:189`).
   - Before `lake build tsl-oracle`: resolve and version-check as in step 6 (exit 2 with the hint).
   - Build via `tc.build(root, ["tsl-oracle"])`. On failure, print `drt: lake build tsl-oracle failed (exit N):` followed by the diagnostics and lines, and exit 2 (today's contract, `:215-217`).
8. **Scripts.** Each gets `import { resolveLake } from "<relative>/packages/cli/src/lean/index.ts"` (Node 22.22 strips types by default; `check-lean-axioms.mjs` already imports `.ts`):
   - `const lake = resolveLake().path` replaces each `path.join(HOME, ".elan/bin/lake")`;
   - check step 76's `process.env.HOME + "/.elan/bin/lake"` also becomes `resolveLake().path`;
   - `run-check.mjs` resolves lazily inside the legacy `EffectLean` build branch (`:210`), so a machine without Lean still runs the static pre-steps.
9. **Check step 50.** Before building, call `checkToolchainVersion(processToolchain(resolveLake()), process.cwd())`. On a throw, print the hint and return 2.
10. **`axiom-audit.test.ts`.** `LAKE` becomes `resolveLake().path`. Nothing else changes; its behaviour is T-PIPE-02's.
11. **The seam gate.** Write `scripts/check-lean-seam.mjs` (rules (a), (b), L2, L3 and L4, plus the exemption constant) and `scripts/check-steps/82-lean-seam.mjs` (`title`, `run()` returning the script's status).
    - Run `rg -n '\.elan/bin' --glob '*.{ts,mts,mjs,js,cjs}' .`: every hit is in `packages/cli/src/lean/` or in `EXEMPT_UNTIL`.
    - Prove the gate red first by adding a temporary `.elan/bin/lake` string to a scratch file under `scripts/`, then removing it. Prove L2, L3 and L4 red the same way (see Acceptance).
    - Every script converted in step 8 imports `packages/cli/src/lean/index.ts`, never a file behind it (L3).
12. **Spec, DoD and docs.** Edit spec 013, add the DoD row and the `docs/cli.md` section, and add the CCR entry to `spec/README.md`. Run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` and `node spec/scripts/check-dod-table.mjs`.
13. **Finish.** Run `pnpm check` in the worktree, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/cli/test/lean-toolchain.test.ts`, which covers:
  - the `resolveLake` precedence and error table;
  - `toolchainVersion`;
  - `parseLeanDiagnostics` on real 4.34.0 samples;
  - `processToolchain` against fake `lake` executables;
  - `checkToolchainVersion` with an in-memory port;
  - two CLI probes:
    - `TSL_LAKE=/nonexistent ts-lean verify --report <tmp>` exits 2, stderr contains `/nonexistent`, and no report is written;
    - `PATH=<dir with a fake lake printing "Lean (version 9.9.9, …)">` with `HOME`/`ELAN_HOME`/`TSL_LAKE` pointing nowhere makes `ts-lean verify` exit 2 with `LeanToolchainMismatch`'s message.
- **Deleted:** none. The end-to-end verify tests are replaced by scenarios in T-PIPE-04.
- **Kept unchanged (regression guards):**
  - `packages/cli/test/verify.test.ts`, whole file, including the corpus digest golden run;
  - `packages/cli/test/axiom-audit.test.ts` (only its lake path source changes);
  - `packages/cli/test/drt.test.ts`;
  - check steps 50–80, green.

## Acceptance criteria
- [ ] `pnpm vitest run packages/cli/test/lean-toolchain.test.ts` → all pass, with no Lean needed except the two CLI probes, which need none either.
- [ ] `pnpm ts-lean verify --gate --report /tmp/tsl-r.json --digest /tmp/tsl-d.json && diff /tmp/tsl-d.json packages/cli/test/golden/corpus.report.digest.json` → exit 0, no diff.
- [ ] `TSL_LAKE=/nonexistent pnpm ts-lean verify --report /tmp/x.json; echo $?` → `2`; stderr names `/nonexistent`; `/tmp/x.json` does not exist.
- [ ] `TSL_LAKE=/nonexistent pnpm ts-lean drt --profile pr --out /tmp/drt; echo $?` → `2`, with the hint.
- [ ] `node scripts/check-lean-seam.mjs` → exit 0.
- [ ] With a scratch `scripts/tmp-seam.mjs` containing `".elan/bin/lake"`, `node scripts/check-lean-seam.mjs` → exit 1 naming it. Delete the scratch file afterwards.
- [ ] L2 red: a scratch `import "../../../tsir/src/index.ts"` in `packages/cli/src/lean/version.ts` → exit 1. L3 red: a scratch `scripts/tmp-seam.mjs` importing `../packages/cli/src/lean/discovery.ts` → exit 1. L4 red: a scratch import of the module in `packages/translate/src/index.ts` → exit 1. Revert each scratch change.
- [ ] Deletion check: `rg -n 'const LAKE|lakePath|\.elan/bin' packages/cli/src scripts spec/scripts --glob '*.{ts,mjs}' --glob '!packages/cli/src/lean/**'` → no match.
- [ ] `node spec/scripts/check-dod-table.mjs` → exit 0 (row 82 present).
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **The report must not change a byte.** The digest golden stays identical, so:
  - build failure messages stay first-line only;
  - the introspection placeholder stays `<introspection>`;
  - the audit placeholder, which T-PIPE-02 uses, stays `<audit>`.

  That is why `LeanProgram` has both `name` (the placeholder) and `file`.
- **Check steps must keep streaming.** They use `stdio: "inherit"` so `pnpm check` streams lake's progress. Do not route them through `processToolchain`, which captures output; they only need `resolveLake().path`.
- **`TSL_LAKE` never falls through.** A typo in `TSL_LAKE` must be an error, not a silent fallback to `~/.elan`.
- **`PATH` search.** Do not use a shell. Split `PATH` on `path.delimiter` and test `accessSync(X_OK)`.
- **`version` must run under the workspace.** It must be `lake env lean --version` in the workspace, not `lean --version` anywhere, or elan's per-directory toolchain selection is bypassed (the C07.10 risk).
- **The legacy `src/` stays exempt.** Lane legacy, deleted at P7 (PROTOCOL §11.3). Do not edit it.

## Out of scope
- Moving the audit, introspection and lakefile reading into the module, and `ALLOWED_AXIOMS` → T-PIPE-02.
- `recordedToolchain`, `recordingToolchain` and scenarios → T-PIPE-03.
- `prepareWorkspace` (T-P2-58) and the pipeline → T-PIPE-04.
- drt's tests, and the "tests import cli" rule → T-PIPE-05.
- translate and front test helpers (`lean-probe.ts`), and emptying `EXEMPT_UNTIL` → T-PIPE-06. There is no package promotion: H-13 was rejected (D-12).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T04:10Z · claude-impl-pipe01 · claimed → review
- Did: `packages/cli/src/lean/` (discovery.ts `resolveLake`/`LeanToolchainMissing`/`toolchainHint`; toolchain.ts port + `processToolchain` + `LeanToolchainError`; diagnostics.ts `parseLeanDiagnostics`; version.ts `toolchainVersion`/`checkToolchainVersion`/`LeanToolchainMismatch`; index.ts the one door; node-lean.d.ts ambient stubs for the repo's minimal Node typings). `verify.ts`: `LAKE` deleted, build and introspection through `processToolchain(resolveLake())`, version checked once per run (exit 2 + hint, no report), `lakeFailures` reads `LeanRun`. `drt.ts`: `lakePath` deleted, the `tsl-oracle` build via the port after the version check (exit 2). Scripts converted to `resolveLake().path` (steps 50/51/52/75/76/80, run-check, gen-lean-tokens, tsl-census-e2e, dpg1-pack, drt-mutation, check-lean-axioms `runLean`, extraction-dashboard now `lake env lean <file>`); step 50 runs `checkToolchainVersion` first (exit 2). `axiom-audit.test.ts` and `cross-module-ref.test.ts` use `resolveLake().path`. Seam gate `scripts/check-lean-seam.mjs` (L1 a/b, L2, L3, L4, `EXEMPT_UNTIL`) + step 82. Spec: CCR-EL-184 (spec/README 1.185, EL-COMP-013 1.5 §1.2, EL-PROC-02 1.101 merge-gate 37; planned reservations 37..42 → 38..43). docs/cli.md section. New `packages/cli/test/lean-toolchain.test.ts` (34 tests).
- Acceptance:
  - `pnpm vitest run packages/cli/test/lean-toolchain.test.ts` → 34 passed (no Lean needed).
  - `pnpm ts-lean verify --gate --report /tmp/tsl-r.json --digest /tmp/tsl-d.json && diff /tmp/tsl-d.json packages/cli/test/golden/corpus.report.digest.json` → exit 0, no diff (verdict pass, 586 PROVEN).
  - `TSL_LAKE=/nonexistent ts-lean verify --report /tmp/x.json` → 2, stderr names /nonexistent, file not written.
  - `TSL_LAKE=/nonexistent ts-lean drt --profile pr --out /tmp/drt` → 2 with the hint.
  - `node scripts/check-lean-seam.mjs` → exit 0 (817 files, 10 frozen exemptions).
  - Red proofs: scratch `scripts/tmp-seam.mjs` with the elan path → exit 1 naming `scripts/tmp-seam.mjs:1`; L2 (scratch tsir import in version.ts), L3 (scratch import of discovery.ts), L4 (scratch export in translate/src/index.ts) → each exit 1; all reverted. Also covered as tests (temp trees via `--root`).
  - `rg -n 'const LAKE|lakePath|\.elan/bin' packages/cli/src scripts spec/scripts --glob '*.{ts,mjs}' --glob '!packages/cli/src/lean/**'` → no match.
  - `node spec/scripts/check-dod-table.mjs` → ok (37 merge-gate rows); check-registries, check-links, check-ccr → exit 0.
  - `pnpm check`: the fixed chain stops at `pnpm vitest run` with exactly the baseline failure (tests/differential/evaluate-decision.differential.test.ts, 3 tests, `fiber.succeedWith is not a function`, ../qadi effect@4.0.0 vs repo rc.117; 180/181 files, 4619/4622 tests pass; nothing else fails). Because the chain aborts there, every check-step module (10-14, 49-53, 60, 70-82) was then run in order in this worktree via a runner importing each module's `run()`: all 24 returned 0, including 50 (version check), 75, 76, 80-lake-oracle, 80-drt-pr, 82-lean-seam.
  - `node scripts/check-plan.mjs` → 280 tasks valid. `node .tasks/tracker.mjs` → stale only because TRACKER.md is regenerated on main (claim/merge commit), never on the branch; run `--write` at merge.
- Evidence: branch tsl/T-PIPE-01-lean-toolchain-module; diagnostics samples in the test are captured from Lean 4.34.0.
- Deviations:
  - CCR number is 184: the max over README and task `ccr:` fields was 182, the coordinator said 183 is reserved by T-VAL-01 (its file still showed `ccr: null`), so 184 avoids a collision.
  - `packages/cli/test/cross-module-ref.test.ts` spelled the elan lake path and is in no exemption, so it is converted and added to `touches`.
  - The gate treats the module's own tests (`packages/cli/test/lean-*.test.ts`, `fixtures/lean/**`) as inside for L1 too (they build fake elan layouts), and scans untracked-not-ignored files as well as tracked ones so scratch proofs work.
  - `parseLeanDiagnostics`: plain output (`#eval`/`IO.println`) printed straight after a diagnostic is indistinguishable from its continuation and joins its message (documented; verify reads messages plus lines, digest unchanged). Lean 4.34.0 prints info messages with no header at all, so they land in `lines`.
  - Drt resolves/checks the toolchain only when it builds the oracle (not with `--oracle`).
  - `packages/cli/src/lean/node-lean.d.ts` added (the workspace types Node via tiny stubs).
- Open: none. The `tests/differential` failure is the environment baseline, untouched.
- Next: reviewer re-runs the acceptance list; at merge regenerate TRACKER (`node .tasks/tracker.mjs --write`), rebase the CCR/revision numbers if T-VAL-01 or others landed (spec/README 1.185, EL-COMP-013 1.5, EL-PROC-02 1.101, DoD row 37 and the planned-gate re-pointing). T-PIPE-02 builds on `processToolchain.elaborate` (program name `audit`, file `KernelAudit.lean`).

### 2026-10-04T05:00Z · claude-review-pipe01 · review → done
- Verdict: approved. Deviations judged: `cross-module-ref.test.ts` in touches (it spelled the elan path, correct); gate treats module tests as inside for L1 and scans untracked files (consistent with the task text, needed for scratch proofs); diagnostics joining `#eval` output after a diagnostic (documented, verify consumes messages + lines, digest identical); drt checks the toolchain only when building the oracle (matches the task: "before lake build tsl-oracle"; `--oracle` needs no Lean). Note: the introspection failure detail is composed of diagnostic messages + lines exactly as the task prescribes, so the `<introspection>/Introspect.lean:l:c: error:` header is no longer in that detail (only on a failing introspection; digest unaffected).
- C07.10: `checkToolchainVersion` uses `lake env lean --version` in the workspace, runs once per verify run, before the drt oracle build, and first in step 50; mismatch exits 2. No `.elan/bin` spelling or `const LAKE`/`lakePath` outside the module and the frozen `EXEMPT_UNTIL` (legacy src/, T-PIPE-05/06 test files).
- Commands (worktree): lean-toolchain.test.ts 34 passed; verify --gate digest diff empty; TSL_LAKE=/nonexistent verify → 2, names path, no report; drt → 2 with hint; seam gate 0; red proofs scratch elan spelling / L2 / L3 / L4 each exit 1 (reverted); rg deletion check no match; check-dod-table, registries, links, ccr, check-plan 0. `pnpm check`: only the baseline tests/differential/evaluate-decision failure (3 tests; 180/181 files, 4619/4622 tests); all 24 check-step modules (10-82) run after it returned 0.
- Rebase: spec/README.md conflict with CCR-EL-185 (T-BUG-06); kept both, this entry is 1.187 CCR-EL-184. After rebase re-ran dod-table, registries, links, ccr, seam, check-plan, lean-toolchain tests, step 60: green.
