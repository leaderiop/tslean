---
id: T-BUG-02
title: "`ts-lean analyze` extracts type-valid input only (ADR-EL-006) and derives the project root like every other command"
phase: BUG
lane: evidence
status: done
owner: claude-impl-bug02
claimed_at: 2026-10-01T03:10:00Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/analyze-type-valid.test.ts"
  - "packages/cli/test/fixtures/analyze-ill-typed/**"
  - "packages/cli/test/fixtures/analyze-tsconfig-name/**"
kpis: []
adrs: [ADR-EL-006]
evidence: []
ccr: null
decision: [D-01, D-07, D-10]
findings: [B2, C07.9]
fulfils: []
relates: []
---

# T-BUG-02 — `ts-lean analyze` extracts type-valid input only (ADR-EL-006) and derives the project root like every other command

## Goal
`analyze` goes through `extractTypeValid`. A project with an ill-typed sibling declaration exits 2 with the located TSL-E001 and writes no report, exactly like `extract`. A project whose tsconfig is not named `tsconfig.json` is analysed from the right root.

## Why
- **B2 (reproduced by the review walk).** `analyze.ts:3` imports `extractProgram` from `@ts-lean/front`, and `runAnalyze` calls it directly (`:537`).
  - It bypasses `extractTypeValid` (`packages/cli/src/corpus.ts:78-87`), the extraction that refuses an error-category TypeScript diagnostic (TSL-E001) or a missing `strict` (TSL-E002) *before* lowering (ADR-EL-006, INV-EL-010).
  - On a project with `export function g(): string { return 42 }` beside a sound `f`, `extract` exits 2 but `analyze` exits 0 and reports `f`. Evidence about ill-typed input is published as if it were meaningful.
- **C07.9.** `analyze.ts:531` derives the root with `project.replace(/[/\\]tsconfig\.json$/, "")`. A tsconfig named `tsconfig.src.json` leaves the regex unmatched, and the tsconfig *file* becomes the "root".
  - `extract` (`packages/cli/src/commands/extract.ts:81-85`) instead uses `dirname(resolve(project))`, with the tsconfig path relative to it.
- **Order.** D-07 made this its first task (PIPE-01), independent of the rest. D-10 §3 renamed it T-BUG-02. T-PIPE-04 later makes `extractTypeValid` the *only* extraction, structurally (`projectLayout`, and a check that forbids another `extractProgram` import). This task keeps the tests that PIPE-04 must pass unchanged.

## Findings addressed
- **B2, fully:** `analyze` refuses ill-typed input with exit 2 and the located diagnostic, and writes no report.
- **C07.9, fully:** the root comes from `dirname` of the resolved tsconfig, for any tsconfig name.

## Decision
- **D-07 "Consequences", PIPE-01 row and "Regression test for the analyze bug"** (binding):
  - `analyze` goes through `extractTypeValid`.
  - A refused project prints its located diagnostics like `extract` does, exits 2, and writes no report.
  - Tests: the ill-typed sibling project, the same fixture through `extract`, and a `tsconfig.src.json` project.
- **D-10 §3, row B2:** D-07's PIPE-01, unchanged, plus C07.9.
  - `projectLayout` is D-07's future pipeline function and does not exist yet (T-PIPE-04 creates it). This task inlines the same `dirname` rule `extract.ts` uses, and T-PIPE-04 replaces it.

## Read first
- `packages/cli/src/commands/analyze.ts:1-10` (imports), `:522-560` (`runAnalyze`: root, tsconfig, the `try` that rewraps every error as `analyze: project refused: …`), `:618-640` (the report's `source` field) and `:664-686` (`run`, exit codes).
- `packages/cli/src/corpus.ts:52-87`: `formatDiagnostic`, `ProjectRefused`, `extractTypeValid`.
- `packages/cli/src/commands/extract.ts:66-100`: how `extract` derives the root and prints a `ProjectRefused` (diagnostic lines on **stdout**, the summary on **stderr**, exit 2).
- `packages/cli/test/extract.test.ts:96-123`: the TSL-E001/TSL-E002 assertions to mirror.
- ADR-EL-006.

## Deliverables
- **`packages/cli/src/commands/analyze.ts`:**
  - Import `extractTypeValid`, `ProjectRefused` and `formatDiagnostic` from `../corpus.ts`, and delete the `extractProgram` import.
  - Root derivation: `repoRoot = dirname(resolve(project))`, with the tsconfig passed relative to that root (as `extract` does). Keep the default corpus branch: `resolve("fixtures")` and `"tsconfig.json"`.
  - `runAnalyze` lets a `ProjectRefused` escape unchanged. It no longer wraps it into `Error("analyze: project refused: …")`.
  - `run`:
    - prints each diagnostic with `formatDiagnostic` to stdout;
    - prints `analyze: project refused: <n> error diagnostic(s); no report written` to stderr;
    - returns 2 without writing the report or the timings file.
  - The report's `source` field keeps its current value (`args.project ?? "tsconfig.json"`), so reports stay byte-identical for existing invocations.
  - The help text's exit-code line reads `2  usage error, or project refused (ill-typed: TSL-E001; strict missing: TSL-E002), with the located diagnostics; nothing written`.
- **`packages/cli/test/fixtures/analyze-ill-typed/`:**
  - `tsconfig.json` (strict), and `index.ts`:
    ```ts
    export function f(x: number): number { return x + 1 }
    export function g(): string { return 42 }
    ```
  - `packages/tsconfig.json` excludes `*/test/fixtures/**`, so the ill-typed file does not break `typecheck:packages`.
- **`packages/cli/test/fixtures/analyze-tsconfig-name/`:** `tsconfig.src.json` (strict, `include: ["./**/*.ts"]`), and `index.ts` holding `export function twicex(x: number): number { return x + x }`.
- **`packages/cli/test/analyze-type-valid.test.ts`:** the regression tests below.

## Interface
```ts
// packages/cli/src/commands/analyze.ts — observable contract (no new export)
// ts-lean analyze --project <tsconfig> [--out f]
//   exit 0: report written (unchanged)
//   exit 2: usage error, or ProjectRefused: stdout = one `file:line:col: TSL-E00x …` line per diagnostic
//           (formatDiagnostic), stderr = "analyze: project refused: …"; NO report file, NO timings file
// runAnalyze(args) throws ProjectRefused unchanged (callers may catch it by class)
```

## Instructions
1. **Red.** Create both fixtures and write `analyze-type-valid.test.ts` (its own `runCli` helper, copied from `analyze.test.ts:40-50`). Each run passes `cwd` so the fixture paths are relative, as in `extract.test.ts`. The cases:
   1. `analyze --project packages/cli/test/fixtures/analyze-ill-typed/tsconfig.json --out <tmp>/a.json`:
      - exit 2;
      - `stdout` matches `/^index\.ts:2:\d+: TSL-E001 Ill-typed file: TS2322: /m`;
      - `stderr` contains `project refused`;
      - neither `<tmp>/a.json` nor its timings file exists.
   2. The same fixture through `extract --project … --out <tmp>/x`: exit 2 and the same `TSL-E001` line, so the two commands agree.
   3. `analyze --project packages/cli/test/fixtures/analyze-tsconfig-name/tsconfig.src.json --out <tmp>/b.json`:
      - exit 0;
      - the report has one row group for `twicex`;
      - `report.source` ends with `tsconfig.src.json`.
   4. A strict-less copy of the ill-typed fixture's tsconfig, written into a temp dir: exit 2 with `TSL-E002` located at `tsconfig.json:1:1`.

   Run them on `main` and record the red results: case 1 exits 0 with a report, and case 3 fails to open the project.
2. **Green.** Make the `analyze.ts` changes listed under Deliverables. Keep `SPEC_CODES` handling: the `//@` diagnostics still come from `program.diagnostics` after a successful extraction.
3. **Regression.** Run `pnpm vitest run packages/cli/test/analyze.test.ts`: every existing case must pass unchanged. That includes "exits 2 for a project that cannot be opened" and the byte-identical-reports test.
4. Run `pnpm check` in the worktree.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/cli/test/analyze-type-valid.test.ts` (4 cases). These are the tests T-PIPE-04 must keep passing unchanged when it replaces the inline root rule with `projectLayout`.
- **Deleted:** none.
- **Kept unchanged (regression guards):**
  - `packages/cli/test/analyze.test.ts`, all cases;
  - `packages/cli/test/extract.test.ts:96-123`.

## Acceptance criteria
- [ ] `pnpm vitest run packages/cli/test/analyze-type-valid.test.ts` → 4 passed. Cases 1 and 3 fail on `main`, and the handoff records both runs.
- [ ] `pnpm vitest run packages/cli/test/analyze.test.ts packages/cli/test/extract.test.ts` → all passed.
- [ ] Deletion check: `rg -n 'extractProgram' packages/cli/src/commands/analyze.ts` → no match.
- [ ] Deletion check: `rg -n 'tsconfig\\.json\$/' packages/cli/src/commands/analyze.ts` → no match (the root regex is gone).
- [ ] By hand: `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-ill-typed/tsconfig.json --out /tmp/b2.json; echo $?` → prints the `TSL-E001` line and `2`, and `/tmp/b2.json` does not exist.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **The catch-all in `runAnalyze`** (`catch (error) { throw new Error(\`analyze: project refused: …\`) }`) would swallow the class. Let `ProjectRefused` through (`if (error instanceof ProjectRefused) throw error`) before the generic rewrap.
- **`extractProgram`'s `repoRoot` option and the tsconfig argument are relative to each other.**
  - `extract.ts:83-85` strips the root prefix so the front stores a relative `project.tsconfig`. Do the same, or the TSIR `source` and span files change.
  - The corpus default (`fixtures`, `tsconfig.json`) must keep producing byte-identical rows.
- **Do not change the report's `source` value**, and do not add a field. Report shapes belong to CLAIM and RUN (smt-analyze/3 is T-RUN-03's).
- **Ill-typed fixtures must stay out of every typecheck.**
  - `packages/tsconfig.json` excludes `*/test/fixtures/**` (`typecheck:packages`, check step 60).
  - `scripts/check-fixture-types.mjs` (check step 12) type-checks only the root `fixtures/` corpus against its baseline.
  - Both ignore `packages/cli/test/fixtures/`, as they already ignore `packages/front/test/fixtures/`. Do not put the fixture anywhere else.

## Out of scope
- `projectLayout`, the `pipeline/` module, and the check forbidding other `extractProgram` imports: T-PIPE-04.
- Sentinel-string output in the analyze report: T-BUG-03.
- Any report schema or verdict change: T-RUN-03 and T-CLAIM-03.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-01T03:45Z · claude-impl-bug02 (solo implementer+reviewer) · claimed → done
- Did: `analyze.ts` now imports `extractTypeValid`, `ProjectRefused`, `formatDiagnostic` from
  `../corpus.ts` instead of calling `extractProgram` from `@ts-lean/front` directly. Root
  derivation changed from `project.replace(/[/\\]tsconfig\.json$/, "")` to `dirname(resolve
  (project))` with the tsconfig path stripped of that prefix (mirroring `extract.ts:81-85`
  exactly), so a tsconfig not named `tsconfig.json` is no longer absorbed into the "root".
  `runAnalyze` lets a `ProjectRefused` escape unchanged (checked by class before the generic
  rewrap); `run()` catches it, prints each diagnostic with `formatDiagnostic` to stdout, a
  `project refused: <n> error diagnostic(s); no report written` summary to stderr, and
  returns 2 without writing the report or timings file. Help text's exit-code line updated.
- Acceptance:
  - `pnpm vitest run packages/cli/test/analyze-type-valid.test.ts`: 4 passed on this branch.
    Pre-fix (same command against `main`'s `analyze.ts`): case 1 (ill-typed project) exited 0
    with a report written instead of refusing; case 3 (tsconfig.src.json) failed with
    `ts-lean internal error: TypeScript did not open project …/analyze-tsconfig-name/
    tsconfig.src.json/packages/cli/test/fixtures/analyze-tsconfig-name/tsconfig.src.json`
    (the root-doubling bug, same shape as the one I separately found and logged against
    T-BUG-02 while finishing T-BUG-01) — both reproduce B2/C07.9 exactly as described.
  - `pnpm vitest run packages/cli/test/analyze.test.ts packages/cli/test/extract.test.ts`:
    38 passed, all unchanged.
  - `pnpm tsc -p packages/tsconfig.json`: exit 0.
  - Deletion checks: `rg -n 'extractProgram' packages/cli/src/commands/analyze.ts` → no
    match; `rg -n 'tsconfig\.json\$/' packages/cli/src/commands/analyze.ts` → no match.
  - By hand: `node --experimental-strip-types packages/cli/src/main.ts analyze --project
    packages/cli/test/fixtures/analyze-ill-typed/tsconfig.json --out /tmp/b2.json` → prints
    `index.ts:2:31: TSL-E001 Ill-typed file: TS2322: Type 'number' is not assignable to type
    'string'.` and `analyze: project refused: 1 error diagnostic(s); no report written`,
    exit 2, `/tmp/b2.json` does not exist.
  - `pnpm check` in the worktree: exit 0, 4420 + 7 tests passed, Lean build/kernel-audit
    clean (this run was not contended by unrelated load, unlike T-BUG-01's).
  - `node .tasks/tracker.mjs`: clean (0 errors) once `TRACKER.md` is regenerated at merge.
- Approved (solo implementer+reviewer; re-ran every acceptance command from the branch tip).
  Fast-forward merged onto `main`. `TRACKER.md` hand-edited for the affected rows only (same
  reasoning and method as T-BUG-01's merge note: another agent's uncommitted, unrelated
  `.tasks`/`.plan` edits were present in the working tree at merge time, so the full
  generator was not run against them).
- Open: none.
- Next: T-PIPE-04 replaces this task's inlined `dirname` root rule with `projectLayout`,
  keeping these tests passing unchanged. T-BUG-03 depends on this task (sentinel strings in
  the analyze report).
