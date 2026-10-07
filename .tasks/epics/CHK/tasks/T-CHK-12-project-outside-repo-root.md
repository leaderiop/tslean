---
id: T-CHK-12
title: "A project that includes or imports a file outside the repository root is refused with a located loader code instead of throwing an internal error; sweep the project and span loading throws"
phase: CHK
lane: front
status: claimed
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
- [ ] The four fixture shapes return `TSL-E005` located at the tsconfig and the CLI exits with the loader-refusal code: `pnpm exec vitest run packages/front/test/project-outside-root.test.ts` passes; on `main` each throws (messages recorded).
- [ ] Controls (e) and (f) pass unchanged.
- [ ] Mutation proof, recorded KILLED/SURVIVED: (M1) delete the new refusal check -> KILLED (rows throw again); (M2) refuse lib/`node_modules` files too -> KILLED by control (f); (M3) refuse only `include` entries, not imports -> KILLED by rows (b), (c); (M4) report the code but drop the offending path from the message -> KILLED by the message assertion.
- [ ] Sweep table (Deliverable 3) in the handoff; `rg -n "outside repository root" packages/front/src` matches only invariants with a named unit test.
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
- [ ] `gen-tsir-goldens --check` and `gen-corpus-lean --check` byte-identical.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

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
