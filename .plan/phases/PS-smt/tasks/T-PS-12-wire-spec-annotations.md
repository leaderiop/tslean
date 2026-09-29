---
id: T-PS-12
title: "Wire `//@ requires` / `//@ ensures` into extraction so `ts-lean analyze` checks them"
phase: PS
lane: front
status: done
owner: omp-smt
claimed_at: 2026-09-29T19:55:00Z
size: M
priority: critical-path
depends_on: [T-PS-02, T-PS-03]
human_gate: null
touches:
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/test/**"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C6, TSL-E5]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-157
---

# T-PS-12 — Wire `//@ requires` / `//@ ensures` into extraction so `ts-lean analyze` checks them

> **Status:** `done` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-PS-02](T-PS-02-spec-annotations.md), [T-PS-03](T-PS-03-smt-planner.md)
> **Unblocks:** [T-PS-07](T-PS-07-claim-levels.md), [T-PS-EXIT](T-PS-EXIT-ps-exit.md)

## Goal

`extractProgram` populates `TsirFunction.specs` from the `//@` annotations above each function, so `pnpm ts-lean analyze --project <tsconfig>` plans and solves the `spec` query for user code, not only for the hand-built bench TSIR.

## Why

T-PS-02 is `done` and its pieces work in isolation (`collectSpecAnnotations`, `materializeSpecFile`, `lowerSpecExpression`, 4 tests), but nothing calls them in the pipeline: `packages/front/src/lower/module.ts` builds every function with `specs: null`. The T-PS-02 handoff says so ("the TsirFunction.specs population is the second-pass consumer's step (T-PS-03's planner loads the specs alongside the module JSON)"), and T-PS-03 did not pick it up. Measured 2026-09-29:

```ts
//@ ensures __result > 0
export function score(a: number, b: number): number {
  if (a === 6546435456) return -1
  return 1
}
```

`pnpm ts-lean analyze --project <that tsconfig>` → `2 functions — 0 REFUTED, 2 BOUNDED`, and the report lists only `query: "no-fail"`. The `ensures` is never planned. Today the user-facing promise of the analyzer ("write the property, get a counterexample") does not work end to end.

## Read first

- `.plan/phases/PS-smt/tasks/T-PS-02-spec-annotations.md`, the whole handoff log (route (a), the async two-pass structure)
- `packages/front/src/specs.ts`, `packages/front/test/specs.test.ts` (the working second-pass flow to lift into the pipeline)
- `packages/front/src/extract.ts` (`extractProgram`), `packages/front/src/lower/module.ts` (`specs: null`)
- `packages/cli/src/commands/analyze.ts` (`runAnalyze`), `packages/smt/src/plan.ts` (`spec` query only when `specs.ensures.length > 0`)
- spec 005 §2 (TsirSpecs, reserved `__result`), revision 1.1 note

## Deliverables

- `extractProgram`: after the main lowering pass, for every function with at least one `//@` annotation, materialize the synthetic spec file (in a scratch location inside the project's include scope, never inside the user's source tree), run the second `withProject` pass, lower each wrapper with `lowerSpecExpression`, and set `specs: { requires, ensures }` on the function. Functions without annotations keep `specs: null`.
- Clean-up of every synthetic file and any tsconfig change, including on failure (try/finally), with the TSIR still byte-deterministic (TSL-S6).
- Spec refusals (for example a call inside a spec, E214) surface as diagnostics on the function, not as a crash.
- Golden TSIR regenerated if any corpus fixture carries `//@` lines (`node scripts/gen-tsir-goldens.mjs`); otherwise unchanged.
- A CLI test: the `score` file above (with `if … { return -1 } else { return 1 }` until T-PS-10 lands) through `runAnalyze` → a `spec` query entry.

## Acceptance criteria

- [x] the T-PS-02 fixture `pos` function (`requires n > 0`, `ensures __result > 0`) extracts with non-null `specs` holding one requires and one ensures — `pnpm vitest run packages/front/test/`
- [x] `pnpm ts-lean analyze --project <fixture with the score function>` reports a `spec` query for `score`; after T-PS-10 and T-PS-11 it is `REFUTED` with input `a = 6546435456`
- [x] a function whose spec calls another function is extracted with a diagnostic and `specs: null`, and the run does not crash
- [x] no synthetic `__specs_*.ts` file and no modified tsconfig remain after extraction (success and failure paths) — test asserts the directory listing
- [x] `node scripts/check-determinism.mjs --tsir` passes
- [x] `pnpm check` exits 0

## Pitfalls

- The T-PS-02 test rewrites the fixture's `tsconfig.json` to add the synthetic file. Doing that to a user's tsconfig is not acceptable; use a generated tsconfig that `extends` theirs.
- The second pass re-opens the project: keep it to one extra pass per program, not one per function (TSL-P1 is already a waived miss).
- `__result` is a reserved binding; a user parameter named `__result` must be refused, not shadowed.

## Out of scope

- The early-return encoding defect (T-PS-10) and replay decoding (T-PS-11); this task only makes the annotations reach the planner.
- Claim levels in the report (T-PS-07).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · Claude (owner session) · created
- Found while recording a real analyzer run for `docs/tslean-intro.html`. The page currently shows a run where the ensures was attached by hand (`fn.specs = { requires, ensures }` on the extracted TSIR, then `solveQueries` + `replayCounterexample`), and says so on the page. Once this task lands, that run can be reproduced with the plain CLI.

### 2026-09-29T20:45Z · omp-smt · claimed → review
- Stacked on `tsl/T-PS-10-early-return-encoding` (review): merge T-PS-10 first (T-PS-12's harness change edits T-PS-10's `packages/cli/test/smt-differential.test.ts`).
- Did: `attachSpecAnnotations` (`packages/front/src/specs.ts`), called at the end of `extractProgram`. Scans each module's source for `//@` lines; a block attaches to the extracted function named on the next code line. ONE extra project pass per program, only when some module has a `//@` line: a synthetic file of Boolean wrappers (`__result: <result>` then the parameters, types rendered from TSIR; unrenderable → `unknown`, which then fails type-checking loudly if the spec uses it) in `mkdtemp(<root>/.ts-lean-specs-*)` — a dot-directory, which TypeScript include globs skip — with a generated `tsconfig.json` that `extends` the user's (absolute path) and lists only `specs.ts` (`noUnusedParameters/Locals: false`, `rootDir: "."`); removed in `finally`. The user's tsconfig and tree are never written. Lowered expressions are re-located onto the annotation text; spec assumptions (`!`) go to the module as `a:spec.<fn>.<kind><i>.<id>`; a determinism guard refuses any expression that still names the synthetic file.
- Diagnostics (EL-COMP-008 1.16, CCR-EL-157): TSL-E260 malformed (unknown keyword, empty, TS syntactic error), TSL-E261 not above an extracted function (inside a body, EOF, refused declaration), TSL-E262 does not type-check / lowering refused (a call) / project error, TSL-E263 parameter named `__result`. All-or-nothing per function (`specs: null` on any failure). `ts-lean analyze` writes them to `report.specDiagnostics` and prints `spec annotation: file:line:col CODE message`.
- The differential harness now takes every spec from `//@` lines through the real extraction (27 annotated functions, 28 tests); it asserts no spec diagnostic.
- Acceptance: `pnpm vitest run packages/front/test/specs-wiring.test.ts` → 7 passed (pos 1 requires/1 ensures with located span; specWithCall → `specs: null` + TSL-E262 `input.ts:11:14`; `Date.now() > n` → TSL-E262 "is refused … TSL-E214"; the seven-annotation error file → E260×3/E261×2/E262/E263 located, directory listing `["index.ts","tsconfig.json"]` after the failure paths; specs byte-identical across extractions; spec assumption id; no-annotation program unchanged) · `pnpm vitest run packages/cli/test/analyze.test.ts` → 7 passed (score → a `spec` row, currently `unconfirmed` until T-PS-11 defaults the unused `b`; the typo annotation listed as TSL-E260 index.ts:6:1; directory clean) · `pnpm vitest run packages/cli/test/smt-differential.test.ts` → 28 passed · spec gates → OK (151 CCRs) · `pnpm tsc -p packages/tsconfig.json` → 0 · `pnpm check` → exit 0 (includes step 71 TSIR two-process determinism and step 72 goldens; no corpus fixture carries `//@`, goldens unchanged).
- Overlap for the reviewer: `packages/front/src/extract.ts` was also in T-P3-08's touches; T-P3-08 has since merged and this stack is rebased onto main (8015aee): the diff there is the `attachSpecAnnotations` import plus the final `return` wrapped in `attachSpecAnnotations(…)` (keeps `exactnessFindings`). `packages/front/src/lower/module.ts` (T-P5-02) was NOT touched. `packages/front/src/diagnostics.ts` (T-P5-02) was not touched either: the E26x diagnostics are built directly, and registered in spec 008.
- Deviations: the "REFUTED with a = 6546435456" half of criterion 2 needs T-PS-11 (stacked on this branch; verified there: the CLI test pins `REFUTED`). `materializeSpecFile` (T-PS-02) is left as is but unused by the pipeline (it types `__result` with the first parameter's type — wrong for a mixed signature; the new pass types it from the result).
- Residual: specs cannot name module-level constants or record-typed parameters' fields (the wrappers see only the parameters; a use fails type-checking with a located TSL-E262, never silently).

### 2026-09-30T00:25Z · omp-reviewer · review → done (approved with a reviewer fix)
- Rebased onto main 2ac4fa9 (after T-PS-10): EL-COMP-008 revision renumbered 1.16 → **1.17** (T-P5-02 holds 1.16), spec/README 1.157 → **1.159**; CCR-EL-157 unique.
- **Fixed (reviewer commit 4283bd0): misattachment.** A block matched any extracted function with the name on the next line: `//@ ensures __result > 100` above a nested `const g = (z) => z` inside `h` was attached to the top-level `export function g` (the analyzer would then judge `g` against a spec its author never wrote for it). Now the function must be declared on the line after the block (or the next one after a trailing `=`); otherwise `TSL-E261` names the line. Regression test in `packages/front/test/specs-wiring.test.ts` (fails before, passes after).
- Probes (never silently ignored): malformed keyword/expression → E260; unbalanced parens → E260 (TS1005); type error → E262; above a refused function (overloads E230, switch fall-through) → E261; inside a class → E261 "no declaration follows"; inside a block comment → E261; multi-line `export const f =` arrow → attached.
- Temp directory: none left on success or failure paths (tests + probes). **SIGINT and SIGTERM mid-pass leave `<root>/.ts-lean-specs-XXXXXX/{specs.ts,tsconfig.json}`** (measured on a 400-function annotated project; `finally` does not run under the default signal handlers). A leftover does not change later extractions (dot-directory; outputs identical with and without it). Follow-up T-PS-13.
- User files never written (tsconfig and directory listing asserted). Determinism: two runs with E260/E262 diagnostics byte-identical (messages never contain the random path); a program without annotations is returned unchanged, and modules without annotations are the same objects when others are annotated; `gen-tsir-goldens --check` byte-identical.
- Gates on 4283bd0 (load 4.7 → 11.4): `pnpm check` → 0 (132 files / 3790 tests, 291 s; TSIR determinism step 71 OK); `pnpm tsc -p packages/tsconfig.json` → 0; goldens ×2 (48) and corpus ×2 (128) byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → OK; axioms clean (4 libs); `check-registries`/`check-links`/`check-ccr` (155/155)/`check-dod-table` → OK; `check-plan` → OK.
