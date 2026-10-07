---
id: T-CHK-12
title: "A project that includes or imports a file outside the repository root is refused with a located loader code instead of throwing an internal error; sweep the project and span loading throws"
phase: CHK
lane: front
status: done
owner: impl-T-CHK-12
claimed_at: 2026-10-07T17:48Z
size: S
priority: normal
depends_on: [T-CHK-07, T-FLOW-05, T-OUT-03, T-VAL-05, T-BLT-08, T-CHK-06]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/span.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/index.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/test/project-outside-root.test.ts"
  - "packages/front/test/front-hygiene.test.ts"
  - "packages/front/test/project-outside-root.test.ts"
  - "packages/front/test/fixtures/project-outside-root/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-199
decision: [D-09]
findings: [C09.10]
fulfils: []
relates: [T-CHK-01, T-CHK-07, T-FLOW-15, T-OUT-08, T-PIPE-07]
---

# T-CHK-12 — A project outside the repository root is a located refusal, not a throw

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-15 reviewer's report (`[claude-filer10]`). Same crash class as T-FLOW-15 (front) and T-OUT-08 (translator): valid input must produce a located refusal, never a stack trace (spec decision 006 / ADR-EL-006). Project loading belongs to the CHK epic (D-09: `project.ts` is where the checker adapter opens the program; T-CHK-01 built it, T-CHK-07 closes it), so this is a CHK task; ordered after T-CHK-07 (V8: `project.ts`) and after the open tasks that edit `spec/components/008-tsl-diagnostics.md` / `spec/README.md`.

## Goal
`extractProgram` (and `withProject`, `extractTypeValid`) on a tsconfig that `include`s, `files`, or imports a source file outside the `repoRoot` it was given returns a located loader refusal (a registered `TSL-E00x`), with the offending path in the message, and never throws. No `ts-lean internal error:` is reachable from project or span loading on a type-valid project. The CLI reports the refusal with the standard exit code for loader refusals.

## Why
- Reproduced by the T-FLOW-15 reviewer with `include: ["../shared/*.ts"]` and `repoRoot` = the project directory: `extractProgram` throws one of
  - `packages/front/src/span.ts:33` `ts-lean internal error: source file is outside repository root: <file>` (`relativeFile`, every span construction),
  - `packages/front/src/project.ts:78` `ts-lean internal error: project path is outside repository root: <path>` (`repoRelative`),
  - `packages/front/src/project.ts:201` `ts-lean internal error: TypeScript did not open project <tsconfig>` (`withProject`, when the snapshot has no project).
  The three are siblings; `span.ts:23` (`source file is not repository-relative`) is the fourth.
- The CLI sets `repoRoot` to the tsconfig's directory (`cli/src/commands/extract.ts:80`, `analyze.ts:534`, `projectLayout`), so any monorepo project that shares sources through `../shared/*.ts` (or a path-mapped import) hits it from the command line, losing the whole run with a stack trace instead of a diagnostic.
- Spec 008 already has loader refusals `TSL-E001`–`TSL-E004` and reserves `TSL-E005`–`TSL-E009` ("Reserved. Do not emit."). `TSL-E004` is "A requested file is outside the selected TypeScript project", the opposite direction (a file the user asked for is not in the project), so it is not reused; `TSL-E003` ("tsconfig missing or invalid") does not describe a valid tsconfig whose graph leaves the root.
- No open task owns it: `rg -n "outside repository root|span.ts|project.ts" .tasks/epics/*/tasks` open: only T-CHK-07 (`project.ts` seam closing, unrelated behaviour) and T-PIPE-07 (`extractProgram` callers).

## Findings addressed
- **C09.10** (new, `.tasks/FINDINGS.md`): closed in full by Deliverables 1 to 4.

## Decision
- **Refuse, do not widen the root silently.** The root is the unit of path identity for spans, source maps and declaration ids (repository-relative); widening it per project would change ids. A project whose graph leaves the root is refused at load with a located code. The documented caller precondition ("`repoRoot` must contain every file of the project") is enforced by that refusal at the boundary where it is first observable (`withProject`, before any span is built), not by documentation alone.
- Code: register **`TSL-E005`** in the loader block (it is reserved today; this task changes it from "Reserved" to registered) under **CCR-EL-199**, reserved at filing (PROTOCOL §8). If the implementer finds an existing row whose sentence already covers the case, reuse it and drop the CCR (record the quoted sentence); do not stretch `TSL-E004`.

## Read first
- `packages/front/src/project.ts`: `withProject`, `repoRelative`, `LoadedProject`, the `TSL-E001`/`E002`/`E003` diagnostic construction (`:23`, `:114`, `:163`), `partitionDiagnostics`.
- `packages/front/src/span.ts`: `relativeFile`, every caller (`rg -n "relativeFile|spanOf|ctxSpan" packages/front/src`), and what a lib `.d.ts` or `node_modules` file does (those are not project sources and must keep being filtered, not refused).
- `packages/front/src/diagnostics.ts` (the code table: `TSL-E001`–`TSL-E004`), `spec/components/008-tsl-diagnostics.md` loader block and revision history, `spec/decisions/006-type-valid-input-only.md`.
- `packages/front/src/extract.ts` (`extractProgram`, `extractTypeValid`) and `packages/cli/src/commands/extract.ts` / `analyze.ts` for how a loader refusal reaches the exit code.
- `packages/front/test/` existing loader tests (`rg -ln "TSL-E003|TSL-E002" packages/front/test`) as the pattern.

## Deliverables
1. **`project.ts`:** after `updateSnapshot`, compute the project's source files (the program's root and imported non-lib, non-`node_modules` files) and, if any lies outside `repoRoot`, return the refusal `TSL-E005` located at the tsconfig (the `include`/`files`/import is named in the message together with the offending path relative to the root's parent) as the same shape the other loader refusals use; `repoRelative` and `withProject`'s "did not open project" become refusals where reachable from valid input (an unopened project with a valid tsconfig is `TSL-E003`) and stay `ts-lean internal error:` only where a test proves the front cannot reach them.
2. **`span.ts`:** `relativeFile` keeps its internal-error throws only as invariants the new refusal makes unreachable; a unit test constructs the violating input directly and asserts the exact message (so the guard is real), and the loader-level test shows the program never gets that far.
3. **Sweep (table in the handoff):** every `throw new Error(` in `packages/front/src/{project,span,extract,diagnostics}.ts` and the loader path of `packages/cli/src/{project,commands/extract,commands/analyze}.ts`: reachable from a valid project (the project that reaches it, the fix) or provably unreachable (the test). Reachable sites in files owned by another open task are filed as new tasks under §6.5 and cited.
4. **Spec 008:** the `TSL-E005` row (loader block), the block's reserved list adjusted (`TSL-E006`–`TSL-E009` stay reserved), revision history entry citing CCR-EL-199; `diagnostics.ts` table gains the code; `spec/README.md` CCR entry.
5. **Tests (`packages/front/test/project-outside-root.test.ts` + fixtures):** (a) `include: ["../shared/*.ts"]` with the sibling directory present; (b) a relative import `../shared/x.ts` from an included file; (c) a `paths`-mapped import to a file outside the root; (d) `files: ["../shared/a.ts"]`; (e) control: the same project with `repoRoot` widened to the common parent extracts fine (the refusal is about the precondition, not the code); (f) control: a normal project with a `node_modules` dependency and lib `.d.ts` files is unaffected. Each refusal row asserts the code, the located span (the tsconfig), the message naming the file, and that nothing throws. A CLI row (`ts-lean extract` on the same project) asserts the loader-refusal exit code and that no stack trace is printed.

## Interface
```ts
// packages/front: extractProgram / withProject / extractTypeValid
// A project whose source graph leaves repoRoot  =>  refusal TSL-E005 (loader block), located at the tsconfig; never a throw.
// span.ts#relativeFile throws only on input the loader has already refused (internal-error invariant, unit-tested).
```

## Instructions
1. Rebase on `main` after the dependencies are `done`; `CCR-EL-199` is reserved at filing (renumber on a Change History conflict).
2. Reproduce the three throws with the fixtures (red first); decide the source-file enumeration (the checker adapter's accessor; stay inside `tsapi.ts`/`project.ts`, no direct checker calls elsewhere: the T-CHK-07 hygiene rules).
3. Implement 1, 2, 4; run `pnpm exec vitest run packages/front/test/project-outside-root.test.ts packages/front`, `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
4. Do the sweep (3). Goldens and corpus `--check` (expected identical), census `cmp` identical, `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `project-outside-root.test.ts` and fixtures.
- **Deleted:** none. A test that pins one of the three messages (`rg -n "outside repository root|did not open project" packages tests`) is rewritten to the refusal and listed.
- **Kept unchanged (regression guards):** `front-hygiene.test.ts`, the existing loader tests (`TSL-E001`/`E002`/`E003`/`E004`), source-map and span tests.

## Acceptance criteria
- [x] The four fixture shapes return `TSL-E005` located at the tsconfig and the CLI exits with the loader-refusal code: `pnpm exec vitest run packages/front/test/project-outside-root.test.ts` passes; on `main` each throws (messages recorded).
- [x] Controls (e) and (f) pass unchanged.
- [x] Mutation proof, recorded KILLED/SURVIVED: (M1) delete the new refusal check -> KILLED (rows throw again); (M2) refuse lib/`node_modules` files too -> KILLED by control (f); (M3) refuse only `include` entries, not imports -> KILLED by rows (b), (c); (M4) report the code but drop the offending path from the message -> KILLED by the message assertion.
- [x] Sweep table (Deliverable 3) in the handoff; `rg -n "outside repository root" packages/front/src` matches only invariants with a named unit test.
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
- [x] `gen-tsir-goldens --check` and `gen-corpus-lean --check` byte-identical.
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **Do not widen the root.** Ids and spans are repository-relative; a silent root widening changes every declaration id.
- **Lib and `node_modules` files are outside the root by construction** and must keep being skipped; the refusal concerns project sources only.
- **Symlinks and case-insensitive roots.** `relativeFile` lower-cases for Windows-style paths; compare real paths the same way `repoRelative` does, and add a symlinked-shared-directory row if the platform supports it.
- **Shared spec files.** `008-tsl-diagnostics.md` and `spec/README.md` are edited by T-BLT-08, T-CHK-06, T-FLOW-05, T-OUT-03, T-VAL-05; this task is ordered after them, so re-read the revision history at claim time and renumber.

## Out of scope
- Multi-root or composite-project support (a project with project references across roots).
- The translator's and the flow walk's throws (T-OUT-08, T-FLOW-15/17).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T20:35Z · impl-T-CHK-12 · claimed -> review
- Did: `TSL-E005` (loader block, was reserved) refuses a project whose source graph leaves `repoRoot`. `project.ts`: `withProject` computes the project's own source files (the existing non-lib, non-external-library filter, so `node_modules` and default-lib `.d.ts` stay skipped) and, for those outside the root, puts one `TSL-E005` in `errors` (same shape as E001/E002), located at the tsconfig (0:0, line 1 col 1), message `Project source outside the repository root: shared/a.ts (named by the tsconfig include or files); ...` (path relative to the root's parent; `project.rootFiles` tells include/files from import; sorted; five named, then `; and N more`). A tsconfig itself outside the root, and a tsconfig TypeScript did not open, throw the typed `ProjectRefusal` (E005 / E003, never `internal error`). `positionSpan` locates a diagnostic about an outside file at the tsconfig (it used to throw `project path is outside repository root`) and its message gains ` (in <path>, outside the repository root)`. `span.ts`: new exported `relativeToRoot` (the one inside test, lexical, case-insensitive for drive letters); `relativeFile`'s two throws stay as documented invariants. `lower/module.ts#extractProgram`: after `onLoaded`, a project with E005 returns a program with no modules and the located diagnostic (never reaches a span); `ProjectRefusal` becomes the same result. `extract.ts#loaderRefusals(result)` (exported from the index) reads them back; `cli/src/pipeline/extract.ts#extractTypeValid` throws `ProjectRefused` for them, so every command exits 2 with `file:line:col: TSL-E005 ...` and no stack. `diagnostics.ts` table gains the code. Spec: EL-COMP-008 revision 1.37 (row, paragraph, history), spec/README revision 1.219, CCR-EL-199.
- Reproduced on main (before the change, same fixtures): `extractProgram` threw `ts-lean internal error: source file is outside repository root: <fixtures>/shared/a.ts` (include glob, files entry) and `.../shared/x.ts` (relative import, paths import) from `span.ts:33`; `withProject` returned `errors: []` for all four.
- Tests: `packages/front/test/project-outside-root.test.ts` (24 rows) with fixtures `packages/front/test/fixtures/project-outside-root/{include-glob,relative-import,paths-import,files-entry,shared}`: (a)-(d) each assert withProject E005 (code, span = tsconfig, exact message, hint), extractProgram resolves with no modules, one diagnostic, no `internal error`; (e) control with root widened to the common parent extracts (`include-glob/input.ts`, `shared/*`), no refusal; (f) control in a temp dir: `node_modules` dependency inside the root, a hoisted one above it, default-lib `.d.ts`: no refusal, `sourceFiles` is only `input.ts`; five-name cap and count; sorted order whatever the tsconfig order; path from the root's parent for a file in another branch (`../other/deep/x.ts`); ill-typed outside file (E005 + E001 located at the tsconfig, not thrown); tsconfig outside the root (E005, typed refusal, extractProgram returns it); missing tsconfig (E003); a directory symlinked into the root keeps its lexical in-root name (extracts; the root is not widened); `spanOf` unit rows pin the exact invariant messages (outside root, sibling `proj2`, `../x` relative, empty) and `relativeToRoot` rows. `packages/cli/test/project-outside-root.test.ts` (13 rows): per shape `extractTypeValid` rejects `ProjectRefused` with E005, `ts-lean extract` exits 2 with `tsconfig.json:1:1: TSL-E005 ...` and `extract: project refused: 1 error diagnostic(s); nothing written`, no `internal error`, no stack line, no `tsir/` written, `--json` carries `projectErrors`; missing tsconfig is E003, exit 2.
- Sweep (every `throw new Error(` in project/span/extract/diagnostics and the CLI loader path):
  | site | verdict |
  | `span.ts:36` source file is not repository-relative | unreachable from a project: `sf.fileName` is absolute; unit-tested (`../shared/a.ts`, empty) |
  | `span.ts:45` source file is outside repository root | unreachable after E005: every project source is inside the root; unit-tested exact message (outside, sibling-prefix) |
  | `project.ts` `repoRelative` "project path is outside repository root" | WAS reachable (a diagnostic about an outside file; a tsconfig outside the root): deleted, replaced by located fallback and the E005 refusal; tests above |
  | `project.ts` "TypeScript did not open project" | WAS reachable (missing tsconfig): now `ProjectRefusal` E003 (test: missing.json, CLI exit 2) |
  | `extract.ts`, `diagnostics.ts` | no `throw new Error(` in either |
  | `lower/module.ts:136` `options.repoRoot is required` | API misuse by a caller, not a project: stays |
  | `lower/module.ts:48,55` no checker type; `:1440` extCall not found | lowering internals, not project/span loading (T-FLOW-15/17, T-OUT-08 own that class): untouched |
  | `cli/pipeline/layout.ts`, `commands/extract.ts` | no throw; `analyze.ts:777` wraps only non-`ProjectRefused` errors, loader refusals are `ProjectRefused` now and escape unchanged; `corpus.ts` throws are `ProjectRefused` or layout writes (unrelated to the root) |
  | `specs.ts:582,615` synthetic spec project | the spec dir is created under the root, so E005 is unreachable there; throws are post-load invariants, untouched |
- Acceptance:
  - `pnpm exec vitest run packages/front/test/project-outside-root.test.ts packages/cli/test/project-outside-root.test.ts` -> exit 0, 2 files, 37 passed (front 24, cli 13)
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` -> exit 0, 0, 0 (5 registries; 176 links; 215 registered/215 cited at the time)
  - `rg -n "outside repository root" packages/front/src` -> one match, `span.ts:45` (the invariant, unit-tested by `project-outside-root.test.ts` "spanOf throws the internal-error invariant for a file outside the root"); the new E005 text reads "Project source outside the repository root", which does not match
  - `gen-tsir-goldens --check` exit 0 (48 byte-identical); `gen-corpus-lean --check` exit 0 (129 byte-identical); `gen-loop-examples --check` 0; `gen-lean-grids --check` 0; `gen-lean-tokens --check` 0
  - `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (the tracker-stale warning is the branch's, by design)
  - `pnpm vitest run packages/front` (before the CLI-rows move) 69 files, 4644 tests, 3 failures: the `front-hygiene` planted-file rows (see Deviations 2), fixed, rerun alone 41 passed; `packages/cli/test/{extract,pipeline,analyze-type-valid}.test.ts` + `tests/vitest-projects.test.ts` 80 passed
  - census: mine, then a clean `main` worktree @c172a974 back-to-back, both exit 0: `cmp .reports/tsl/census/qadi.json` IDENTICAL. Writes under `../qadi`: only `node_modules/.cache/tsl-census/*` tsconfig files (two runs; T-TRK-16); the clean worktree was removed.
  - `pnpm check` on ae0b286c (this tree minus the handoff): exit 0, "run-check: all steps passed", exactly 3 KNOWN-FAILURE lines (evaluate-decision differential), started at 1-min load 44 (others' runs raised it to 95-317 during the run), no flake, no rerun. A first full check on d099a5b7 failed only step 82-lean-seam (the CLI rows lived in the front test: rule (c), L5); rows moved, `node scripts/check-lean-seam.mjs` 0.
- Tree: HEAD ae0b286c, tree 30ceda14; base c172a974 (+ plan edge commit 5f70d867 below).
- Baseline-only: no (the 3 known failures are the only failing tests).
- Probes (mutations, front+cli project-outside-root tests): M1 delete the refusal (`outsideError = []`): KILLED (19 rows; the rows throw `ts-lean internal error: source file is outside repository root`). M2 enumerate unfiltered `getSourceFileNames` (lib and `node_modules` refused too): KILLED (24; control (f) among them). M3 refuse only `include`/`files` entries, not imports: KILLED (9; rows (b), (c) and the controls of them). M4 drop the offending path from the message: KILLED (18). M5 prefix test without the trailing slash (`proj2` sibling inside): KILLED (spanOf and relativeToRoot unit rows). M6 no outside note on a diagnostic about an outside file: KILLED (ill-typed row). M7 `ProjectRefusal` rethrown as an internal error: KILLED (tsconfig-outside and E003 rows). M8 `extractTypeValid` ignores `loaderRefusals`: KILLED by the CLI E003 row only (the E005 rows still refuse through the existing `onLoaded` gate on `project.errors`; `loaderRefusals` is needed for the unopened/tsconfig-outside paths, which have no loaded project). M9 unsorted offenders: SURVIVED the first suite (program order was already sorted), KILLED after adding the sorted-order row with a shuffled `files` list.
- Regenerated artifacts: unchanged (goldens 48, corpus 129 byte-identical; the digest was not regenerated, the diff does not move any extraction output; DRT reports can not move, so `drt` pr/nightly were not run).
- Flakes: none in this task's runs (the 3 front-hygiene failures were a real regression of that test, not a flake).
- Evidence: commits d099a5b7 (code, spec, tests), ae0b286c (CLI rows moved, touches amended).
- Deviations: (1) `touches` amended (PROTOCOL 6.3) to the files the change needs: `packages/front/src/{extract,index,lower/module}.ts`, `packages/cli/src/pipeline/extract.ts`, `packages/cli/test/project-outside-root.test.ts`, `packages/front/test/front-hygiene.test.ts`. V8 then required an order against T-PIPE-07 (same three source files): plan commit 5f70d867 on main under the lock adds `T-CHK-12` to T-PIPE-07's `depends_on` (T-PIPE-07 is todo; T-CHK-12 gained no dependency; both trackers regenerated, `--check-trackers` exit 0). (2) `front-hygiene.test.ts` (listed as kept unchanged): its `compileErrors` helper plants a file in a temp root that imports the real `tsapi.ts` from outside that root, which is now (correctly) E005; the helper filters that one code (3 rows failed otherwise; comment in the test). (3) The CLI rows of Deliverable 5 live in `packages/cli/test/project-outside-root.test.ts`, not the front test: a test outside `packages/cli` may not import `packages/cli/src` (lean-seam rule (c), step 82 failed once on it); the fixtures stay in the front package. (4) The front's `extractProgram` returns the refusal as a program with no modules plus the diagnostic (it has no errors field); the CLI gate reads it with `loaderRefusals`. (5) A tsconfig outside the root cannot be located by a repository-relative span: the refusal is located at the tsconfig's basename and the message carries its path from the root's parent. (6) CLI `--help` exit-code text still lists only E001/E002 as refusal examples (not touched; examples, not a contract).
- Open: none that needs a task. Gaps noticed, not filed: the symlink row pins current native behaviour (lexical name); a symlinked project directory whose real path is elsewhere would only matter if tsgo started resolving links, then E005 would refuse it (documented in the test).
- Next: T-PIPE-07 now follows this task; it edits the same `extract.ts`/`index.ts`/`cli/pipeline/extract.ts` and must keep `loaderRefusals` in `extractTypeValid`.

### 2026-10-08T00:25Z · reviewer-T-CHK-12 · review → done
- Did: independent review of 03d1bd5c against Deliverables, Out of scope and Pitfalls; one fix committed on the branch (73c7ea08): `span.ts#relativeToRoot` with the filesystem root `/` as `repoRoot` never matched (the prefix was `//`), so a valid project at `/tsconfig.json` was refused with a false `TSL-E005 ... the tsconfig ... is not under the root` (on main the same input threw `internal error: source file is outside repository root`). The prefix is now the root with one trailing separator, and the root itself is not inside itself; rows added to `project-outside-root.test.ts` (relativeToRoot with `/` and `C:/`, spanOf under `/`, withProject with `repoRoot: "/"`), both killed by reverting the fix. Nothing else changed; no tracker on the branch (`git diff --name-only main...<branch> -- .plan/TRACKER.md .tasks/TRACKER.md` empty). Main did not move (5f70d867), so no rebase was needed and CCR-EL-199 / README revision 1.219 had no clash: CCR-EL-199 was reserved to this task at filing (its `ccr:` field, claim 1203ab3b), `grep -rn CCR-EL-199 .tasks spec` shows only this task, its epic README and the T-TRK-17/T18 prose; T-TRK-31 (claimed, `ccr: CCR-EL-219`, touches `spec/README.md`) has not merged: whichever merges second renumbers the README revision and keeps both Change History rows. `TSL-E005` is registered once in spec 008 (loader row) and once in `diagnostics.ts`; it was "Reserved. Do not emit." before and appears nowhere else.
- Acceptance (final tree, branch HEAD before this entry 73c7ea08):
  - `pnpm exec vitest run packages/front packages/cli` -> exit 0, 92 files, 5362 passed (includes both project-outside-root files, 26 front + 13 cli)
  - `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` -> exit 0, 0, 0
  - the five `gen-*.mjs --check` (corpus-lean, tsir-goldens, loop-examples, lean-grids, lean-tokens) -> exit 0 each; `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-lean-seam.mjs` 0; `node scripts/check-plan.mjs` 0 (tracker-stale warnings are the branch's, by design)
  - census: `node scripts/tsl-census.mjs` on the branch (exit 0) then on a clean detached worktree of main 5f70d867 (exit 0): `cmp` of `.reports/tsl/census/qadi.json` IDENTICAL; qadi.json not committed (the worktree copy was restored). Writes under `../qadi`: only `node_modules/.cache/tsl-census/*.ts.json` (two runs; known T-TRK-16). Clean worktree removed.
  - `pnpm check` on the final tree (73c7ea08 code; started at 1-minute load 49, ran at 80-240 from other agents' runs): exit 0, "run-check: all steps passed", exactly 3 KNOWN-FAILURE lines (evaluate-decision differential), no flake, no rerun.
- Tree: code tree = 73c7ea08 (this entry and `status: done` are docs only; `check-plan` rerun after); base 5f70d867.
- Baseline-only: no.
- Probes (scratch projects, `extractProgram` and the real CLI, `node --experimental-strip-types packages/cli/src/main.ts`): controls identical to main (fully inside; `extends` a config outside the root: fine, the config is not a source file; project reference to an outside composite project: fine; a symlinked directory and a symlinked file inside the root pointing outside: lexical name, extracts, 0/0 as on main; `node_modules` dependency inside; a workspace package symlinked under `node_modules`: external library, filtered, as on main). Refused with E005 at `tsconfig.json:1:1`, exit 2, no stack frame, no "internal error", nothing written: `include ../outside.ts`, `files`, relative import `../outside.ts`, `paths` alias to `../shared/*`, an absolute-path include, a Windows-style `..\\outside.ts` include, twelve offenders (five named, `; and 7 more`), an ill-typed outside file (E005 then E001 with `(in badout.ts, outside the repository root)`, located at the tsconfig), strict missing plus outside (E005, E002, E001). `analyze --project` (exit 2, "no report written"), `verify --project` and `verify --gate --project` (exit 2, extract fail, translate/build skipped), `extract --json` (`projectErrors` with E005, exit 2). A missing tsconfig: E003, exit 2. `translate`/`drt`/`report` take no project (TSIR or report files): they exit 2 with their own ENOENT messages, no stack. A tsconfig that is invalid JSON is E002/E001 as before. Edges: root `/` was the one false refusal (fixed, above); a root spelled with a different case than the real directory on a case-insensitive filesystem is refused as "tsconfig not under the root" (lexical comparison; before the change an internal error; accepted, not filed).
- Mutations (20, front+cli project-outside-root files; all KILLED, 0 survivors): M1 filter inverted; M2 cap 5 to 6; M3 count off by one; M4 `via` always "import"; M5 no early return for E005 in `extractProgram`; M6 `ProjectRefusal` rethrown; M7 CLI gate ignores `loaderRefusals`; M8 tsconfig-outside check removed; M9 unopened project coded E001; M10 `relativeToRoot` always case-insensitive; M11 outside note never added; M12 `fromRootParent` relative to the root; M13 `refusedExtraction` drops the hint; M14 `loaderRefusals` matches another block; M15 no sort; M16 E005 located at line 2; M17 `relativeFile` invariant throw removed; M18 root prefix without separator; M19 default-library files counted; M20 external-library files counted. Plus the two new rows killed by reverting the `/` fix.
- Regenerated artifacts: unchanged (all five generators byte-identical).
- Flakes: none.
- Evidence: commits d099a5b7, ae0b286c (implementer), 73c7ea08 (review fix).
- Deviations judged: (1) `touches` amended + T-PIPE-07 edge 5f70d867: accepted (V8: same three source files; T-PIPE-07 is todo). (2) `front-hygiene.test.ts` edited though "kept unchanged": accepted, the helper imports the real `tsapi.ts` from outside its temp root, E005 is correct there and the filter is one code with a comment. (3) CLI rows in `packages/cli/test` (lean-seam rule (c)): accepted. (4) `extractProgram` returns the refusal as a program with no modules (callers outside the CLI: scripts and tests get an empty program plus the diagnostic instead of a throw; the CLI gate reads `loaderRefusals`): accepted, it is the task's Goal. (5) tsconfig outside the root located at its basename: accepted. (6) CLI `--help` exit-code text lists E001/E002 as examples only: accepted (examples, not a contract).
- Open: none that needs a task. Notes: `scripts/{check-assumptions,check-determinism,gen-loop-examples,tsl-census}.mjs` call `extractProgram` directly with an in-root project, so the new "returns a refusal" shape is unreachable for them today; a future script that passes an outside project must read `loaderRefusals` (T-PIPE-07 keeps it in `extractTypeValid`).
- Next: T-PIPE-07 follows this task (same files).

### 2026-10-08T00:40Z · reviewer-T-CHK-12 · done (rebase note)
- Main moved to 785737b2 (T-TRK-31 merged: README revision 1.219, CCR-EL-219; T-TRK-34 claim). Rebased the branch; the only conflict was `spec/README.md`: this task's Change History row is renumbered 1.220 (CCR-EL-199 stays), the revision row reads 1.220, both rows kept. The implementer's entry above says 1.219: read 1.220. The new main commits touch no `packages/**`, so per §9 the affected checks were re-run (below), not the full gate.
- Re-run on the rebased tree: `check-registries`, `check-links`, `check-ccr`, `spec/scripts/check-dod-table.mjs`, five `gen-*.mjs --check`, `pnpm typecheck:packages`, `check-front-hygiene`, `check-lean-seam`, `check-plan`, vitest `packages/front/test/{project-outside-root,front-hygiene}` and `packages/cli/test/project-outside-root`, `tests/check-dod-table.test.ts`, `tests/vitest-projects.test.ts`.
