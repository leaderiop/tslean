---
id: T-PIPE-07
title: "Type-valid extraction is the only extraction outside the front: scripts and package tests leave the untyped extractProgram, and a gate fails on a new caller"
phase: PIPE
lane: evidence
status: review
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
- [x] `rg -n 'extractProgram' scripts packages tests --glob '!packages/front/**'` → matches only `packages/cli/src/pipeline/extract.ts` (its call of the front's door is by the new name) and the allowlisted files, each named in `ALLOWLIST` with a reason; the output is pasted in the handoff.
- [x] `node scripts/check-extract-callers.mjs` → exit 0; on `main` before the change it exits 1 listing the callers of the table.
- [x] Each mutation M1-M6 recorded, none surviving; the scratch files deleted.
- [x] `pnpm vitest run tests/check-extract-callers.test.ts packages/front/test/extract-type-valid.test.ts packages/cli/test/analyze-type-valid.test.ts packages/cli/test/pipeline.test.ts tests/vitest-projects.test.ts` → exit 0.
- [x] `pnpm vitest run packages/translate/test packages/cli/test tests/differential/for-of-head.differential.test.ts tests/tsl-census-e2e.test.ts` → exit 0, test counts equal to before (recorded).
- [x] Census: `qadi.json` (and any census output the generator writes) byte-identical (`cmp` against a clean `main` worktree), or regenerated by `scripts/tsl-census.mjs` with the diff justified.
- [x] `node --experimental-strip-types scripts/gen-loop-examples.mjs --check && node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check && node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0; `git diff --stat` shows nothing under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/`.
- [x] `node scripts/check-determinism.mjs` and `node scripts/check-assumptions.mjs` → exit 0.
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [x] `pnpm check` exits 0 (including step 85); `node .tasks/tracker.mjs` exits 0.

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

### 2026-10-11T06:15Z · impl-PIPE-07 · in-progress → review
- Did: `@ts-lean/front` exports `extractTypeValid` / `ProjectErrors` / `assertTypeValid` (the `onLoaded` check plus the loader refusals TSL-E003/E005 as a thrown `ProjectErrors`); `pipeline/extract.ts#extractTypeValid` wraps it and maps to `ProjectRefused` (signature, messages, exit codes unchanged); `scripts/check-extract-callers.mjs` (check-step 85, `tests/check-extract-callers.test.ts`, DoD row 48, CCR-EL-236, SPAWNING_TESTS); 3 scripts (gen-loop-examples, check-assumptions; check-determinism and tsl-census allowlisted, below) and 50 package tests migrated.
- Decision recorded (Decision section, option 1): the door for package tests lives in the front, no `packages/translate/test/support/extract.ts` needed; no circular dependency.
- Gate on `main` before the change (`findViolations(<primary checkout>, git ls-files, [])`): 60 violations in 58 files: `pipeline/extract.ts` + 3 other cli files (cast-assumption-report, scale-bound, smt-differential), 4 scripts, for-of-head, 49 translate tests. The task table listed 23 translate tests; 49 exist (26 added after filing): §6.3 amendment of `touches` (32 test files + 6 fixture/test files), ordered by a plan commit on main (`ff84afbd`: T-FLOW-23, T-BLT-31, T-OUT-20 now depend on T-PIPE-07; T-FLOW-24 and T-OUT-19 are ordered through them). After: `node scripts/check-extract-callers.mjs` exit 0 (859 source files outside the front, 8 allowlisted).
- Probes (Instruction 3), each caller run through the type-valid door:
  - type-valid, migrated: gen-loop-examples (TSCONFIG loops fixture), check-assumptions (`fixtures/`, 47 modules, 309 assumptions, 0 undeclared as before), for-of-head, smt-differential, cast-assumption-report, 45 of the translate tests, scale-bound (its front-level bound probes now read the bound's `TSL-E006` from `ProjectErrors`; the same codes asserted).
  - ill-typed, **allowlisted** (owner decision (2), located reproductions in `ALLOWLIST` reasons; every one narrowed to the ill-typed fixtures only, the rest of the file extracts type-valid, and a test per file pins the list against the type-valid door):
    - `scripts/tsl-census.mjs`: with the census tsconfig (`types: []`) 8 of the 70 qadi core modules are refused TSL-E001 (TS2304 `Cannot find name 'crypto'`, packages/core/src/EvaluationId.ts:27 through the import closure); a refusal would change `.reports/tsl/census/qadi.json`. `../qadi` read-only (only its existing `node_modules/.cache/tsl-census` tsconfigs read, probe script in the scratchpad).
    - `scripts/check-determinism.mjs` (`--tsir`): its corpus `packages/front/test/fixtures/types` holds an unresolved import on purpose (TS2307 `./gone-module.ts`, input.ts:2:27). I migrated it, `pnpm check` step 71 failed on exactly that, and I reverted it to the original (byte-identical to main).
    - `constant-calls-function.test.ts`: 8 fixtures (dead-array/-chain/-declarators/-direct/-ok/-operand/-record/-self) read a constant before its declaration (TS2448/TS2454), which JavaScript fails to load: the test's subject. `constant-initialiser-17.test.ts`: `grid` (154 x TS2367/TS2845 literal comparisons) and `forms` (TS2872). `facade.test.ts` + `name-capture.test.ts`: `string-literal-receiver` `s.split()` (TS2554). `literal-node-text` and `gen-type-arguments`: need the lowering's internal door for its TEST-ONLY effect-computation option (pinned out of the public door by adapter-effect.test.ts); they pass `assertTypeValid` as `onLoaded`.
  - ill-typed, **fixed**: `collection-constructors` (refusals.ts is a front refusal fixture, TS2769: tsconfig.json now lists input.ts, new `tsconfig.refusals.json` for the front test), `library-callback-flows` (callback typed `extra?: readonly number[]`, still TSL-E512; its expected detail string re-pinned to the new type), `record-fn-field-error-type` (tsconfig listed a `refused.ts` that never existed, TS6053).
- Test-side edits beyond migration: `pipeline.test.ts` structural test (kept unchanged in the task text) cannot hold as written once the check moved into the front; it now asserts no cli/src file imports `extractProgram` and only `pipeline/extract.ts` imports the front's `extractTypeValid` (stricter, not looser). New tests: `extract-type-valid.test.ts` (9), `check-extract-callers.test.ts` (9), plus 4 untyped-list pins (constant-calls 8 params, constant-initialiser 2, facade 1, name-capture 1).
- Acceptance:
  - `rg -n extractProgram scripts packages tests --glob '!packages/front/**'` -> code matches only: `scripts/tsl-census.mjs`, `facade`, `constant-initialiser-17`, `constant-calls-function`, `name-capture` (untyped door, allowlisted), `literal-node-text` and `gen-type-arguments` (lowering door), `check-determinism.mjs` (child script text) all in `ALLOWLIST`; the rest are comments/regexes in the gate, its test/step, `pipeline.test.ts`, `pipeline/extract.ts` and a comment in `tsir/src/flows.ts`.
  - `node scripts/check-extract-callers.mjs` -> exit 0; on main before: exit 1, 60 violations (above).
  - Mutations (killed unless stated; 20, harness `.tmp/mut.py` in the worktree): M1 gen-loop-examples back to untyped (gate names it); M2 scratch translate test relative import; M3a scratch via `@ts-lean/front`; M3b scratch dynamic `import()` in a `.mjs`; M4 `assertTypeValid` skips the check (extract-type-valid + analyze-type-valid fail); M5 stale allowlist entry; M6 gate stops blanking comments (self-test fails); M7 front door drops the loader refusal: **SURVIVED first** (the E005 case arrives through `project.errors`, only E003 uses the fallback), fixed by a new TSL-E003 test, then killed; M8 `onLoaded` before the check; M9 pipeline does not map `ProjectErrors`; M10 gate drops `${}` holes; M11 gate drops the stale check; M12 gate stops exempting `packages/front`; M13 namespace import not counted; M14 non-destructured dynamic import not counted; M15 a cli command imports `extractProgram` (pipeline.test fails); M16 front door loses the options spread (onlyModule); M17/M18 an untyped-list pin naming a type-valid fixture (constant-calls, name-capture); M19 allowlist not honoured; M20 loader refusal passed through as a result (killed after the E003 test). No survivor left; scratch files deleted, worktree clean after each.
  - Control (fails without the change): on the pre-migration test files the same fixtures reach the translator ill-typed; `extract-type-valid.test.ts` has the untyped `extractProgram` control on the same ill-typed project (lowers it), and the gate on main lists the 58 files.
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 513 tasks valid (tracker stale warnings only: branch flips status); spec: `check-registries`, `check-links`, `check-ccr` (231/231), `check-dod-table` exit 0.
  - Test counts equal (`vitest list` of `packages/translate/test packages/cli/test packages/front/test tests/differential/for-of-head... tests/tsl-census-e2e...`): main 2502, branch 2514; the diff is exactly the 12 new listed tests (extract-type-valid x8 at that time, now 9, and the 4 pins) plus one renamed pipeline structural test; every other test name is identical. Full runs of those sets on the branch: all pass (7137 tests, 3 failures were this task's own fixes above, since fixed).
  - Census: `scripts/tsl-census.mjs` and `.reports/tsl/census/qadi.json` unchanged (allowlisted, not edited); `tests/tsl-census-e2e.test.ts` passes. `gen-loop-examples --check`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-lean-grids --check`, `gen-lean-tokens --check` -> exit 0 (before and after the rebase); `git diff --stat main...HEAD` shows nothing under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/`: D-11 order not needed (byte-identical, nothing regenerated). `check-determinism.mjs` (both modes) and `check-assumptions.mjs` exit 0.
  - `pnpm check` (worktree, on base `ff84afbd`, before the rebase onto `7c5cb7e5`) -> exit 0, "all steps passed", step 85 ok; exactly 3 `KNOWN-FAILURE` lines (evaluate-decision.differential), 10042 passed / 3 failed (the 3 known). `baseline-only: yes`. Load was 50-140 (other agents' checks), no load-only timeout occurred in this run. A first full run failed at step 71 (check-determinism corpus, above), fixed before the green run. After the rebase (T-P3-13 landed: schema/specs/goldens) I did NOT repeat the 30-minute full check; I re-ran what the new commits can affect: typecheck, the five generators' `--check`, the spec gates, check-plan, and 22 vitest files (442 tests: front extract-type-valid/collection-constructors/adapter-effect, the gate test, vitest-projects, cli pipeline/analyze-type-valid/scale-bound/cast-assumption-report/verify (digest)/smt-differential, for-of-head, census-e2e, and the touched translate tests): all pass. The reviewer's §9 full run is the final one.
  - `node .tasks/tracker.mjs` reports the trackers stale on this branch by design (status flip, PROTOCOL 5); it is regenerated by the merge snippet.
- Evidence: allowlist reasons in `scripts/check-extract-callers.mjs`; probe over the 70 qadi census configs: 11 of 73 cached configs refused (8 `crypto` TS2304 modules, 3 stale cache entries for deleted files TS6053, an artefact of old `../qadi` cache files, not read by the census).
- Open: (1) the allowlist pins in the six allowlisted test files are enforced per file by their own pin tests, not by the gate (a gate-level check that an allowlisted file still passes `assertTypeValid`/type-valid for the rest would need a call-site rule); not filed, low value. (2) Consequence worth knowing, not a defect: the translator's TSL-E502 refusal of a DIRECT read of a later constant (dead-direct and siblings) and the grid/forms folding rows are unreachable through the pipeline (TypeScript refuses them first, TSL-E001); only the through-function/lambda/module dead zones can reach the translator from the CLI. (3) `vitest.config.ts`: only `tests/check-extract-callers.test.ts` added to SPAWNING_TESTS, kept sorted. Next: T-TRK-14, T-TRK-16, T-TRK-29, T-BLT-21 can claim `vitest.config.ts`; T-FLOW-23/T-BLT-31/T-OUT-20 now rebase on the migrated translate tests.

### 2026-10-11T06:45Z · reviewer (independent) · review → done
- Verdict: approved and merged. Branch was already on `main` (7c5cb7e5): no rebase needed, no regenerated artifact changed (five `gen-*.mjs --check` exit 0, nothing under fixtures/golden, lean/TsLeanCorpus, packages/cli/test/golden).
- Defects found and fixed in-task (gate bypasses, my probes at `violationsIn`): (1) comment blanking was a regex, so a string `"/*"` ... `"*/"` around an import hid it: `withoutComments` is now a scanner that skips strings, templates (with `${}` holes) and regex literals; (2) `export * from` / `export * as ns from` the front laundered the untyped door unflagged: now counted; (3) `require("...")` of a front entry (destructured or used through the module object) was unseen: now counted; (4) the `packages/front/src` directory specifier: now an entry; (5) `import(pathToFileURL(join(root, "packages/front/src/extract.ts")).href)` (computed argument beside a front path and the name) was unseen: now counted. Each has a self-test row. Known remaining blind spots, documented in the gate header: a `createRequire` handle called as a bare function, a path assembled from pieces (no literal), a computed property name.
- `extractTypeValid` probes (own scratch projects): non-strict -> TSL-E002; type error -> TSL-E001 located; missing tsconfig -> TSL-E003; tsconfig outside root -> TSL-E005; the caller's `onLoaded` runs 0 times on a refusal. Allowlist re-verified for the front `types` fixture (TS2307 `./gone-module.ts`) and the constant-calls fixtures; the census claim rests on read-only `../qadi` data and the implementer's probe (not re-run).
- Mutations: 21 own (R1-R21), 18 killed outright, R18 (type modifier) survived first and was killed by a new self-test row, R6 (pipeline maps a non-ProjectErrors error: still throws, as a TypeError) survived as near-equivalent, R21 (check-step 85 wrapper returns 0) survived (trivial wrapper, same as step 84; the gate's own exit code is mutation-killed by R19). Control: the branch's gate over the `main` checkout lists 52 violations.
- Full `pnpm check` on the final tree: exit 0, "all steps passed", step 85 ok, exactly 3 KNOWN-FAILURE lines (evaluate-decision.differential), 10051 passed / 3 failed (the known). A first run stopped at the heavy-phase disk guard (1.1 GiB free, TSL_MIN_FREE_GB=5, exit 5, machine-wide disk exhaustion); the guard was not changed, the run was repeated once space returned. No load-only timeout occurred.
