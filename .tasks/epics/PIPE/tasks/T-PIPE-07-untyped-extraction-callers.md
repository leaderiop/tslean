---
id: T-PIPE-07
title: "Type-valid extraction is the only extraction outside the front: scripts and package tests leave the untyped extractProgram, and a gate fails on a new caller"
phase: PIPE
lane: evidence
status: in-progress
owner: impl-PIPE-07
claimed_at: 2026-10-11T02:23Z
size: L
priority: normal
depends_on: [T-OUT-11, T-OUT-13, T-CHK-12, T-CHK-27, T-PIPE-04, T-PIPE-06, T-TRK-03, T-TRK-06, T-OUT-05, T-FLOW-19, T-RUN-06, T-RUN-11, T-CHK-22, T-CHK-32, T-CHK-33, T-FLOW-18, T-OUT-15, T-CHK-14, T-CHK-16, T-OUT-17]
human_gate: null
touches:
  - "packages/front/src/extract.ts"
  - "packages/front/src/index.ts"
  - "packages/front/test/extract-type-valid.test.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/test/smt-differential.test.ts"
  - "scripts/tsl-census.mjs"
  - "scripts/check-determinism.mjs"
  - "scripts/check-assumptions.mjs"
  - "scripts/gen-loop-examples.mjs"
  - "scripts/check-extract-callers.mjs"
  - "scripts/check-steps/85-extract-callers.mjs"
  - "tests/check-extract-callers.test.ts"
  - "tests/differential/for-of-head.differential.test.ts"
  - "vitest.config.ts"
  - "spec/process/definitions-of-done.md"
  - "packages/translate/test/array-index-callbacks.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/block-lambda.test.ts"
  - "packages/translate/test/callback-recursion.test.ts"
  - "packages/translate/test/capture-read.test.ts"
  - "packages/translate/test/checker-string-fidelity.test.ts"
  - "packages/translate/test/cross-module-ref.test.ts"
  - "packages/translate/test/frac-search.test.ts"
  - "packages/translate/test/lean-reserved-names.test.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/translate/test/local-types-scope.test.ts"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/test/module-statements.test.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/translate/test/null-undef.test.ts"
  - "packages/translate/test/option-eq.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/set-has.test.ts"
  - "packages/translate/test/shadowing.test.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/zero-arg-call.test.ts"
  - "packages/translate/test/fixtures/record-fn-field-error-type/tsconfig.json"
  - "packages/translate/test/fixtures/library-callback-flows/input.ts"
  - "packages/translate/test/fixtures/collection-constructors/tsconfig.refusals.json"
  - "packages/translate/test/fixtures/collection-constructors/tsconfig.json"
  - "packages/front/test/collection-constructors.test.ts"
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/scale-bound.test.ts"
  - "packages/translate/test/at-call.test.ts"
  - "packages/translate/test/call-callee-guard.test.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/collection-constructors.test.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/constant-line-sites.test.ts"
  - "packages/translate/test/constant-names-function.test.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/fresh-shapes.test.ts"
  - "packages/translate/test/gen-type-arguments.test.ts"
  - "packages/translate/test/index-eval-order.test.ts"
  - "packages/translate/test/index-semantics.test.ts"
  - "packages/translate/test/library-callback-flows.test.ts"
  - "packages/translate/test/mono-defaults.test.ts"
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/optional-length.test.ts"
  - "packages/translate/test/record-fn-field-error-type.test.ts"
  - "packages/translate/test/record-identity.test.ts"
  - "packages/translate/test/spread-merge-optional.test.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/translate/test/switch-scrutinee-once.test.ts"
  - "packages/translate/test/tuples.test.ts"
kpis: []
adrs: [ADR-EL-002, ADR-EL-006]
evidence: []
ccr: CCR-EL-236
decision: [D-07, D-10, D-12]
findings: [C07.11]
fulfils: []
relates: [T-PIPE-04, T-BUG-02, T-OUT-02, T-PIPE-05, T-PIPE-08]
---

# T-PIPE-07 — Type-valid extraction is the only extraction outside the front

> **Filed 2026-10-04 under PROTOCOL §6.5** from the T-PIPE-04 reviewer's residual R1 (merged at `bc1fc88c`, "observation, not blocking, outside this task's touches"). The programme invariant is PIPE's goal: "type-valid extraction is the only extraction". T-PIPE-04 made it true for `packages/cli/src` and `gen-tsir-goldens.mjs`; it did not touch the other callers, and no open task covers them (checked: T-PIPE-05 and T-PIPE-06 move `corpusFunctions`/`buildOracle` and Lean spawns, never an extraction call; T-TRK-03 only edits `gen-loop-examples.mjs` and `oracle.test.ts` for check-time waste; T-CLAIM-02 consumes `VerifyEvidence`; the exit gate's "single extraction" bullet covers `packages/cli/src` only).

## Goal
Every caller of the front's `extractProgram` outside `packages/front` extracts through a type-valid door, or is listed in a short allowlist with a recorded owner decision and reason. A gate (the sibling of T-OUT-02's `check-translate-imports`, with a self-test) fails when a new caller appears.

## Why
`extractProgram` runs the lowering whatever the project's diagnostics are; type validity is the caller's job (`onLoaded` throws on `project.errors`, the `TSL-E001`/`TSL-E002` of ADR-EL-006, INV-EL-010). B2 (T-BUG-02) was `analyze` skipping that check; T-PIPE-04 closed C07.1 by making `pipeline/extract.ts#extractTypeValid` the one CLI door. The reviewer's `rg extractProgram scripts packages tests` (re-run when filing, main @ `bc1fc88c`) still finds these callers with no type validation:

| Caller | Form | Corpus it extracts |
|---|---|---|
| `scripts/tsl-census.mjs:49-52` | dynamic import of `packages/front/src/extract.ts`, worker mode, `onlyModule` | a census root (`qadi.json` is its output) |
| `scripts/check-determinism.mjs:18-21` | child script importing `packages/front/src/lower/module.ts` (the internal) | `packages/front/test/fixtures/types` |
| `scripts/check-assumptions.mjs:17,133` | `packages/front/src/index.ts` | `fixtures/` (the corpus) |
| `scripts/gen-loop-examples.mjs:30,56` | `packages/front/src/extract.ts` | `TSCONFIG` of the loop examples |
| `tests/differential/for-of-head.differential.test.ts:5,48` | `packages/front/src/extract.ts` | a for-of-head fixture |
| `packages/cli/test/smt-differential.test.ts:31` | `@ts-lean/front` | smt differential fixtures |
| `packages/translate/test/*.test.ts` (23 files; see touches) | `../../front/src/extract.ts` (`literal-node-text` also `../../front/src/lower/module.ts`) | per-test fixtures; `oracle.test.ts` and others feed the translator |
| `packages/front/test/**` (28 files), `packages/front/src/lower/module.ts`, `packages/front/src/extract.ts`, `packages/front/src/index.ts` | the front's own tests and source | the front's fixtures |

A script that extracts ill-typed code and then emits Lean, goldens or a determinism verdict from it contradicts the invariant. A package test that translates ill-typed source proves a property of a program the pipeline would have refused.

## Findings addressed
- **C07.11** (new, `.tasks/FINDINGS.md`): fully. Each caller outside the front is migrated or allowlisted with a reason, and the gate keeps it so.

## Decision
- **D-07 / D-10 (C07.1, one extraction):** `pipeline/extract.ts#extractTypeValid` stays the one CLI door and keeps its signature and `ProjectRefused` error.
- **Where the door for package tests lives (decided here, within D-07/D-12, not a new D-NN).** `packages/*/test` outside `packages/cli` may not import `packages/cli/src` (T-PIPE-05 rule (c), D-12 L4/L5; ADR-EL-002 `translate` does not depend on `cli`). So translate's tests cannot call the pipeline's `extractTypeValid`. The type-valid check itself is the front's own concept (`project.errors` is the front loader's output), so the front exports a type-valid entry and the pipeline wraps it:
  - `@ts-lean/front` exports `extractTypeValid(tsconfig, options)`: `extractProgram` with the same `onLoaded` check, throwing a front-owned `ProjectErrors` (carrying the located `{ code, message, span }` list `ProjectRefused` carries today);
  - `pipeline/extract.ts#extractTypeValid(tsconfig, projectDir)` calls it and maps `ProjectErrors` to `ProjectRefused`. Behaviour, messages and exit codes of every command are unchanged; it is still the only CLI importer of the front's extraction.
  If the implementer finds this wrong (for example a circular dependency), the alternative is a `packages/translate/test/support/extract.ts` helper that repeats the `onLoaded` check; record the choice in the handoff with the reason. Do not leave package tests untyped for convenience.
- **What may stay untyped (owner decision, to be recorded in the gate's allowlist, one line each):** (1) `packages/front/**`, whose unit tests exercise `extractProgram` itself (its project-error refusals, `onlyModule`/`onLoaded` pass-through, specs wiring); (2) any individual caller for which the implementer shows, with a located reproduction, that the corpus is intentionally ill-typed or that the type-valid check changes a committed output. `scripts/tsl-census.mjs` is the likely candidate for (2): the census measures how much of a foreign corpus extracts, and if that corpus has project errors a refusal changes `qadi.json`. Decide by probing, not by assumption (Instructions 3).

## Read first
- `.tasks/epics/PIPE/tasks/T-PIPE-04-verify-pipeline.md`: Goal, the structural test in "Tests replaced", and the reviewer's handoff entry (the R1 observation).
- `packages/cli/src/pipeline/extract.ts`; `packages/front/src/extract.ts` (`extractProgram`, `onLoaded`); `packages/cli/test/analyze-type-valid.test.ts` (T-BUG-02's fixture and exit 2).
- `scripts/check-translate-imports.mjs`, `scripts/check-steps/84-translate-imports.mjs`, `tests/check-translate-imports.test.ts` (the gate pattern to copy: `specifiers()`, comment blanking, `--root`, exported pure functions, self-test with fixture strings), and `vitest.config.ts` `SPAWNING_TESTS` (T-TRK-05 added that test there).
- The nine files in the table above, at the cited lines; `scripts/check-steps/README.md` (bands: the new step is `85`, in the 80s band; 83 is also free).
- `scripts/tsl-census.mjs` and `tests/tsl-census-e2e.test.ts` (what is byte-compared).

## Deliverables
- **`packages/front/src/extract.ts`, `index.ts`:** `extractTypeValid` and `ProjectErrors`, as in Decision. `packages/front/test/extract-type-valid.test.ts`: an ill-typed fixture throws `ProjectErrors` with the located codes before any declaration is lowered; a non-`strict` project gives `TSL-E002`; a well-typed project returns what `extractProgram` returns (deep-equal).
- **`packages/cli/src/pipeline/extract.ts`:** wraps the front's door; no behaviour change.
- **Migrated callers:** the four scripts, `for-of-head.differential.test.ts`, `smt-differential.test.ts`, and the 23 translate tests call a type-valid door:
  - scripts: `extractTypeValid` from `packages/cli/src/pipeline/extract.ts` (as `gen-tsir-goldens.mjs` does); a corpus that does not type-check prints the located diagnostics and exits 1, as `gen-tsir-goldens.mjs` does since T-PIPE-04;
  - tests under `packages/translate`, `packages/cli/test` and `tests/`: the front's door where they may not reach the pipeline (L4/L5), the pipeline's where they may (`packages/cli/test`, `tests/`);
  - a fixture that turns out ill-typed is fixed to type-check (preferred) or, when the test is about the refusal, asserts the refusal explicitly. No assertion of any test is loosened.
- **`scripts/check-extract-callers.mjs`** (exports pure `violationsIn(file, text)`, `findViolations(root, files)`, `ALLOWLIST`): fails with `file:line: reason` for any import or dynamic import of the front's untyped `extractProgram` (a specifier resolving to `packages/front/src/extract.ts`, `.../lower/module.ts`, `.../index.ts` or `@ts-lean/front`, naming `extractProgram`) outside `packages/front/**` and the allowlist. The allowlist is a frozen table `{ file, reason }`; each entry carries the owner decision from Decision. Comments and strings that merely mention the name are not imports (copy check-translate-imports' comment blanking). A stale allowlist entry (a file that no longer calls it) is itself a violation.
- **`scripts/check-steps/85-extract-callers.mjs`**, **`tests/check-extract-callers.test.ts`** (the self-test: every violation form below is caught on fixture strings, allowed forms pass, `--root` on a scratch tree exits 1/0), **`vitest.config.ts`** (`SPAWNING_TESTS`, kept sorted, if the test spawns the gate).
- **`spec/process/definitions-of-done.md`:** a merge-gate row for the gate (append-only; reserve a CCR in the claim commit, PROTOCOL §8).
- **Census and generated outputs:** `qadi.json` and every file a migrated generator writes stay byte-identical, or are regenerated by their own generator in the D-11 order with a justification (Acceptance).

## Interface
```ts
// packages/front/src/index.ts
export class ProjectErrors extends Error { readonly errors: readonly { code: string; message: string; span: Span }[] }
/** extractProgram that refuses an ill-typed project (TSL-E001/E002) before lowering anything. */
export function extractTypeValid(tsconfig: string, options: ExtractOptions): Promise<ExtractResult>
// packages/cli/src/pipeline/extract.ts: unchanged signature, throws ProjectRefused
// scripts/check-extract-callers.mjs
export function violationsIn(file: string, text: string): string[]
export const ALLOWLIST: readonly { readonly file: string; readonly reason: string }[]
```

## Instructions
1. **Claim** with a CCR (the DoD row). Capture before: `node scripts/tsl-census.mjs` outputs for the committed census, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `scripts/check-determinism.mjs`, `scripts/check-assumptions.mjs` exit codes.
2. Write `scripts/check-extract-callers.mjs` and its self-test first; run it on `main`: it must list exactly the callers in the table (record the count). Keep it red until step 4 migrates them.
3. **Probe each caller.** For every row, run it through the type-valid door on its corpus and record in the handoff: type-valid (migrate), or ill-typed with the located diagnostics (fix the fixture, or allowlist with the reason). For `tsl-census.mjs`, read the committed `qadi.json` only (the census corpus lives in `../qadi`, which this task never touches or edits); if running the census on it is needed, run the generator and compare, never edit by hand.
4. Add the front's door, wrap it in the pipeline, migrate the callers one commit per group (scripts; translate tests; others). Each keeps `pnpm check`'s relevant step green.
5. Turn the gate green; register the step; add the DoD row; classify the test in `vitest.config.ts`.
6. **Mutation proof (record each KILLED or SURVIVED):**
   - (M1) revert one migrated script to the untyped call: the gate fails naming it;
   - (M2) add a scratch `packages/translate/test/tmp.test.ts` importing `extractProgram` from `../../front/src/extract.ts`: gate exit 1; delete it;
   - (M3) same through `@ts-lean/front` and through a dynamic `import()` in a `.mjs`: exit 1;
   - (M4) make `extractTypeValid` skip the `onLoaded` check: `extract-type-valid.test.ts` and `analyze-type-valid.test.ts` fail;
   - (M5) leave a stale allowlist entry: the gate fails;
   - (M6) the gate ignoring comments only: a comment mentioning `extractProgram` stays green.
7. `pnpm check`, then the tracker and `check-plan`.

## Tests replaced (deleted / moved)
- **New at the interface:** `extract-type-valid.test.ts` (the front's door), `tests/check-extract-callers.test.ts` (the gate and its allowlist).
- **Deleted:** none expected. The structural test in `pipeline.test.ts` ("only `pipeline/extract.ts` imports `extractProgram`") stays: it still holds, and it pins the CLI half independently of the gate.
- **Kept unchanged (regression guards):** `analyze-type-valid.test.ts`, `pipeline.test.ts`, every migrated test's assertions, the `tsl-census-e2e` test, `gen-tsir-goldens --check`.

## Acceptance criteria
- [ ] `rg -n 'extractProgram' scripts packages tests --glob '!packages/front/**'` → matches only `packages/cli/src/pipeline/extract.ts` (its call of the front's door is by the new name) and the allowlisted files, each named in `ALLOWLIST` with a reason; the output is pasted in the handoff.
- [ ] `node scripts/check-extract-callers.mjs` → exit 0; on `main` before the change it exits 1 listing the callers of the table.
- [ ] Each mutation M1-M6 recorded, none surviving; the scratch files deleted.
- [ ] `pnpm vitest run tests/check-extract-callers.test.ts packages/front/test/extract-type-valid.test.ts packages/cli/test/analyze-type-valid.test.ts packages/cli/test/pipeline.test.ts tests/vitest-projects.test.ts` → exit 0.
- [ ] `pnpm vitest run packages/translate/test packages/cli/test tests/differential/for-of-head.differential.test.ts tests/tsl-census-e2e.test.ts` → exit 0, test counts equal to before (recorded).
- [ ] Census: `qadi.json` (and any census output the generator writes) byte-identical (`cmp` against a clean `main` worktree), or regenerated by `scripts/tsl-census.mjs` with the diff justified.
- [ ] `node --experimental-strip-types scripts/gen-loop-examples.mjs --check && node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check && node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0; `git diff --stat` shows nothing under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/`.
- [ ] `node scripts/check-determinism.mjs` and `node scripts/check-assumptions.mjs` → exit 0.
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] `pnpm check` exits 0 (including step 85); `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- **Do not import `packages/cli/src` from `packages/translate/test`.** Rule (c) of the seam gate (T-PIPE-05) forbids it; that is why the front exports the door.
- **Untyped is sometimes the point.** The front's own tests assert project-error refusals and `onLoaded` pass-through; migrating them would hide what they test. They stay (allowlist, rule 1); do not widen the allowlist beyond a recorded reason.
- **Fixtures may be ill-typed today.** Many translate fixtures were written to exercise the translator, never checked for `TSL-E001`. A fixture fix must keep the test's intent (record the before/after in the handoff); do not weaken the test to dodge a type error.
- **Census root.** `../qadi` is a separate repository: read, never write, never run a command there that writes.
- **Gate scans both `import` and `import()`.** Three of the four scripts load the front dynamically or inside a generated child script (`check-determinism.mjs` writes a runner into a temp directory); the child script's text must go through the door too, and the gate must see the string in the script source.

## Out of scope
- The front's internal use of `extractProgram` and its tests.
- A type-valid extraction mode for `lower/module.ts`'s internal `extractProgram` (the pipeline's door is the front's public one).
- Changing what `ProjectRefused` reports, or any exit code.
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
