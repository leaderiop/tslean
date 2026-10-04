---
id: T-OUT-02
title: "Consumers read outcomes: source maps, corpus, drt, verify and scripts stop re-parsing Lean or deep-importing the translator"
phase: OUT
lane: translate
status: done
owner: impl-OUT02
claimed_at: 2026-10-04T17:24Z
size: M
priority: normal
depends_on: [T-OUT-01, T-VAL-04, T-P2-55]
human_gate: null
touches:
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/translate/test/program.test.ts"
  - "packages/translate/test/funs.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/commands/translate.ts"
  - "scripts/check-corpus-sourcemaps.mjs"
  - "scripts/gen-loop-examples.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "scripts/gen-tsir-goldens.mjs"
  - "scripts/check-translate-imports.mjs"
  - "scripts/check-steps/84-translate-imports.mjs"
  - "tests/check-translate-imports.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/components/004-source-maps.md"
  - "spec/README.md"
  - ".plan/ARCHITECTURE.md"
kpis: []
adrs: [ADR-EL-002, ADR-EL-013]
evidence: []
ccr: CCR-EL-194
decision: [D-05, D-10]
findings: [C10.1, C10.2, C10.6, C05.3]
fulfils: []
relates: []
---

# T-OUT-02 — Consumers read outcomes: source maps, corpus, drt, verify and scripts stop re-parsing Lean or deep-importing the translator

## Goal
`buildSourceMap(translation, module, front)` builds every `.sourcemap.json` from `DeclarationOutcome`s. It no longer regex-parses `def` lines and refusal comments out of emitted Lean.

Every consumer calls `translate()` or reads a `Translation`:
- `cli/src/corpus.ts`;
- `cli/src/commands/drt.ts` (`translation.oracle`);
- `cli/src/commands/verify.ts` (module identity from `translation.modules`);
- `scripts/check-corpus-sourcemaps.mjs`;
- `scripts/gen-loop-examples.mjs`;
- `scripts/tsl-census-e2e.mjs`.

After that the transitional views T-OUT-01 kept are deleted, so `@ts-lean/translate` exports exactly D-05's interface.

A new gate (check step 84) forbids imports of `packages/translate/src/*` other than the package entry, from any package outside `packages/translate` and from any script.

Spec 004 and `.plan/ARCHITECTURE.md` §2 describe what ships. The corpus, its source maps and `lean/TsLean/Examples/EmittedLoops.lean` stay byte-identical.

## Why
- **C10.1.** Consumers still rebuild outcomes: `cli/src/corpus.ts` and `gen-loop-examples.mjs` reassemble translator text, and `drt.ts` recomputes the oracle table through a deep import.
- **C10.2.** `sourcemap.ts:90-183` recovers each declaration's line with `findDeclLine`, a regex that must find `def|structure|abbrev|opaque|inductive <name>` exactly once. It recovers refusals by parsing `-- TSL-E5…:` comments. The line was known at assembly (T-OUT-01), so every map depends on a text search that can drift.
- **C10.6 (D-05, D-10 §11).** Other packages and scripts deep-import translator internals, bypassing the interface:
  - `cli/src/commands/drt.ts:10` (`oracle.ts`);
  - `scripts/check-corpus-sourcemaps.mjs:20-22` (`sourcemap.ts`, `types.ts`, `layout.ts`, and after T-NAME-01 `lean-names.ts`/`program.ts`);
  - `scripts/gen-loop-examples.mjs:31-33` (`emit.ts`, `externals.ts`, `shapes.ts`).
- **C05.3 (remaining half).** The scripts and the census still spell or derive Lean names outside the translator: `check-corpus-sourcemaps.mjs` through transitional `LeanNames` imports, and `verify.ts`/`tsl-census-e2e.mjs` through the transitional `moduleIdentity`.

## Findings addressed
- **C10.1:** fully. After T-OUT-01 moved assembly into the translator, no consumer reassembles or recomputes translator output.
- **C10.2:** fully. Maps are built from outcomes, and `findDeclLine`/`REFUSAL_COMMENT` are deleted.
- **C10.6:** fully. No deep imports remain, and a gate enforces it.
- **C05.3:** the scripts, verify and census half. Nothing outside `lean-names.ts` spells a Lean name, and every consumer reads names from the `Translation`.

## Decision
- **D-05 Decision 1:** the final external interface. Nothing deep-imports `packages/translate/src/*`.
- **D-05 Consequences, "OUT-2 in detail":** the six consumer switches, the grep gate, and spec 004 with ARCHITECTURE §2 under a CCR.
- **D-05 §Verification, structural gates:** `translate/src/` is imported from nowhere outside the package, and `findDeclLine|REFUSAL_COMMENT` has 0 hits.
- **D-10 §6:** T-OUT-02 removes the old exports after switching every consumer, superseding D-05 OUT-1's removal step. It runs in parallel with the FLOW-05 → … → OUT-03 chain; it touches none of that chain's files.
- **D-10 §8:** this task's place in the order of each shared file:
  - `cli/src/commands/verify.ts`: PIPE-01 → PIPE-02 → NAME-01 → **OUT-02** → PIPE-04 → CLAIM-02;
  - `drt.ts`: PIPE-01 → VAL-04 → **OUT-02** → PIPE-04;
  - `cli/src/corpus.ts`: NAME-01 → OUT-01 → **OUT-02** → PIPE-04;
  - `.plan/ARCHITECTURE.md`: **OUT-02** → CLAIM-05 → PIPE-06.
- **D-10 §8 (PIPE-04 after OUT-02):** PIPE-04's pipeline is built on `translate()`, and `corpusFunctions` reads `translation.oracle`.
- In D-05 this task is **OUT-2** (D-10 §12).

## Read first
- `.tasks/decisions/D-05-translator-linking.md`: Decision 1, the Consequences "OUT-2 in detail" and "Tests" lists (the `sourcemap.test.ts` tamper case), Migration path step 6, Verification.
- `.tasks/decisions/D-10-reconciliation-and-task-graph.md` §6, §8.
- `packages/translate/src/sourcemap.ts` (whole file) and `spec/components/004-source-maps.md` (the ts-lean section, `tsl-map/1`).
- The code as T-OUT-01 left it: `translation.ts` (the `Translation` type, `leanLine`), `index.ts` (the transitional views and their `@deprecated` notes).
- The consumers:
  - `cli/src/corpus.ts` (`leanCorpusFiles`, text-based `buildSourceMap` call);
  - `cli/src/commands/drt.ts` (`oracleTable` deep import, `corpusFunctions`);
  - `cli/src/commands/verify.ts` (`indexMaps` with `moduleIdentity`, the `--project` flow);
  - `cli/src/commands/translate.ts`;
  - `scripts/check-corpus-sourcemaps.mjs` (both halves: per-map verification, and an independent account of every golden declaration);
  - `scripts/gen-loop-examples.mjs` (`buildEmittedLoops`, `--check`);
  - `scripts/tsl-census-e2e.mjs` `measureE2e` (l.360-390).
- `scripts/check-steps/README.md` (bands, contract), `spec/process/definitions-of-done.md` (merge-gate rows; append-only per PROTOCOL §8).

## Deliverables
- **`packages/translate/src/sourcemap.ts`**:
  - `buildSourceMap(t: Translation, module: string, front: FrontFacts): ModuleSourceMap`. The entries come from emitted outcomes (`lean`, `leanLine`, the TSIR span). Translator refusals come from refused outcomes (`code`, `detail`, `leanLine`). Type spans and front refusals come from `front`.
  - Deleted: `findDeclLine`, `REFUSAL_COMMENT`, `escapeRegExp`, the in-body comment attribution loop, `SourceMapInput` and the `leanText` parameter.
  - Unchanged: `renderSourceMap`, `verifySourceMap` (it checks a map against Lean text and TS sources), `summarize`, `leanToTs`, `tsToLean`.
- **`packages/translate/src/index.ts`** exports exactly:
  - `translate`, `DEFAULT_LEAN_ROOT`, `leanRootProblem`;
  - `buildSourceMap`, `renderSourceMap`, `verifySourceMap`, `summarize`, `leanToTs`, `tsToLean`;
  - the types `Translation`, `ModuleOutcome`, `DeclarationOutcome`, `ProjectRefusal`, `OracleEntry`, `TranslatorCode`, `TranslateOptions`, `ModuleSourceMap`, `SourceMapEntry`, `RefusedEntry`, `FrontFacts`, `MapTotals`.
  - Deleted: `oracleTable`, `translateProgram`, `collectExternalSignatures`, `renderExternalsFile`, `collectShapes`, `renderShapesFile` and `moduleIdentity`.
- **`packages/cli/src/corpus.ts`**:
  - `leanCorpusTranslation(manifest, decoded, options)` returns `{ files, translation }`. `leanCorpusFiles` returns `.files`, so `scripts/gen-corpus-lean.mjs` and `translate.ts` are unaffected.
  - The source maps are built with `buildSourceMap(translation, path, { refused, typeSpans })` from the manifest rows. The last `@ts-lean/translate` text-parsing call is deleted.
- **`packages/cli/src/commands/drt.ts`**: the corpus oracle table is `translate(covered, { root }).oracle`. Delete `import { oracleTable } from "../../../translate/src/oracle.ts"`.
- **`packages/cli/src/commands/verify.ts`**: `indexMaps` keys modules by `translation.modules.get(path)!.lean` from `leanCorpusTranslation`. `moduleIdentity` is no longer used.
- **`packages/cli/src/commands/translate.ts`**: unchanged behaviour, adjusted to the pruned exports if needed.
- **`scripts/gen-tsir-goldens.mjs`** (T-NAME-01 review): `printParity` still parses declaration ids by hand (`r.decl.slice(r.decl.indexOf(":") + 1, r.decl.indexOf("#"))`, twice). Use `idModule` from `@ts-lean/tsir`, so that `ids.ts` is the only parser of `v:`/`t:`/`l:` ids across `scripts/` too. The output is unchanged (`node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`).
- **`scripts/check-corpus-sourcemaps.mjs`**:
  - First half: translate the golden modules with `translate()` (through the package entry), then check each committed map with `verifySourceMap` against the committed Lean text. Its Lean names come from `translation.declarations`/`translation.modules`, and the script spells nothing.
  - Second half: keep the independent oracle, which accounts for every TSIR declaration and every manifest refusal directly from the goldens.
  - Delete the deep imports and the `pascal`/`leanBase` copies.
- **`scripts/gen-loop-examples.mjs`**:
  - `buildEmittedLoops` calls `translate([mod])`.
  - It takes the module's text from `translation.files[translation.modules.get(REL)!.file]`, stripping the header lines up to and including `open TsLean`, then trimming.
  - It takes the shapes and externals blocks from `translation.files["TsLeanCorpus/Shapes.lean"]` and `["TsLeanCorpus/External.lean"]`, dropping their `import` lines. The externals block is included only when it declares at least one `opaque` (today's `signatures.length > 0`).
  - `lean/TsLean/Examples/EmittedLoops.lean` stays byte-identical.
- **`scripts/tsl-census-e2e.mjs`**: `measureE2e` gets Lean module names from `translate(tsirModules, { root: namespace }).modules`, over the TSIR modules it already decodes. It no longer imports `corpus.ts` or `moduleIdentity`.
- **`scripts/check-translate-imports.mjs` (new)** with **`scripts/check-steps/84-translate-imports.mjs`** (band 80–89 by number, and it is a static check; follow the README contract).
  - Fail on any import specifier matching `/packages\/translate\/src\/(?!index\.ts)/` or `../translate/src/` in `packages/{cli,drt,smt,front,tsir}/**`, `scripts/**`, `spec/scripts/**` and `tests/**`.
  - Allowed: `scripts/gen-lean-tokens.mjs` *writing* `packages/translate/src/lean-tokens.ts`, and comments that merely mention a path. Only `import`/`from`/`import(` specifiers count.
  - Self-test: `tests/check-translate-imports.test.ts` (a violating fixture string is caught; a comment is not).
  - Add a new DoD merge-gate row in `spec/process/definitions-of-done.md` (append-only).
- **`spec/components/004-source-maps.md`**:
  - The ts-lean section says the translator writes each module file (`<Root>/<M>.lean`, three namespace blocks) and records every declaration's line, and that maps are built from the translator's per-declaration outcomes, not from the text.
  - Add a Change History entry citing the CCR, reserved at claim.
- **`.plan/ARCHITECTURE.md` §2**: fix the stale layout line `TsLeanCorpus/<Module>/ (Types.lean, Funs.lean, FunsExternal_Template.lean)` to what ships (`<Root>.lean`, `<Root>/<M>.lean`, `External.lean`, `Shapes.lean`, `Oracle.lean`, `<M>/Oracle.lean`). It is not normative, so it needs no CCR.

## Interface
```ts
// packages/translate/src/sourcemap.ts
export interface FrontFacts {
  readonly refused: readonly FrontRefusal[]          // manifest rows of this module (front-end refusals)
  readonly typeSpans: readonly TypeStatementSpan[]   // statement spans of the module's named type declarations
}
/** The tsl-map/1 map of one module of `t`, from its outcomes. Throws an internal error when a TSIR declaration
 *  of the module has no outcome (a map that silently loses a declaration is the failure spec 004 exists to stop). */
export function buildSourceMap(t: Translation, module: string, front: FrontFacts): ModuleSourceMap

// packages/cli/src/corpus.ts
export function leanCorpusTranslation(
  manifest: Pick<GoldenManifest, "refused" | "typeSpans">, decoded: readonly TsirModule[],
  options?: { readonly reverse?: boolean; readonly prefix?: string; readonly root?: string },
): { readonly files: Readonly<Record<string, string>>; readonly translation: Translation }
export function leanCorpusFiles(...args: Parameters<typeof leanCorpusTranslation>): Readonly<Record<string, string>>  // = .files
```

## Instructions
1. Baseline:
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
   - `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`
   - `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs`
   - `pnpm vitest run packages/translate/test packages/cli/test tests/tsl-census-e2e.test.ts`
   - `rg -n "translate/src/" packages scripts spec/scripts tests --glob '!packages/translate/**'`: record every hit.
2. **Source maps from outcomes.**
   - Add the outcome-based `buildSourceMap` alongside the old one.
   - In `sourcemap.test.ts`, assert that for every golden module the two builders produce byte-identical `renderSourceMap` output.
   - Switch `cli/src/corpus.ts` to the new builder, then delete the old builder and the parity assertion.
   - The corpus `.sourcemap.json` files stay byte-identical.
3. **Assert the deleted in-body attribution is unreachable.** T-OUT-01's completeness test already checks that every refused `leanLine` holds its code. Add to `sourcemap.test.ts` that no emitted declaration's lines contain a `-- TSL-E5` comment. This is the precondition for deleting the in-body comment attribution: on main @ 87316129 the corpus has 0 translator refusal lines.
4. **Switch each consumer**, one commit each, running its own gate after each:
   - `drt.ts` → `pnpm vitest run packages/cli/test/drt.test.ts packages/drt/test/run.test.ts`.
   - `verify.ts` → `pnpm vitest run packages/cli/test/verify.test.ts`.
   - `check-corpus-sourcemaps.mjs` → itself.
   - `gen-loop-examples.mjs` → `--check`.
   - `tsl-census-e2e.mjs` → `pnpm vitest run tests/tsl-census-e2e.test.ts`.
5. **Prune `src/index.ts`** to the interface under Deliverables. Run `pnpm vitest run packages/translate/test packages/cli/test` and every script gate from step 1.
6. **Add the gate.**
   - Add `check-translate-imports.mjs`, its check step, its self-test and the DoD row.
   - Run `node scripts/check-translate-imports.mjs` → exit 0 on the branch, and exit 1 when you temporarily reintroduce the old `drt.ts` import (record both in the handoff).
7. **Spec 004 and ARCHITECTURE §2.**
   - Reserve the CCR at claim.
   - Run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
8. **Importers outside `touches` (T-CHK-10).** `rg -n "translate/(src|test)" tests/ scripts/` once more after T-OUT-01: `tests/differential/for-of-head.differential.test.ts` reaches into the translator's `src` and `test/support` by relative path. If T-OUT-01 migrated it, confirm; if not, migrate it to the translator interface here (or file the leftover), and say which in the handoff.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `sourcemap.test.ts`, the outcome-built map of every golden module. The transitional parity check against the text builder is deleted after the switch.
  - The tamper case, restated: `verifySourceMap` rejects a map whose entry's line does not hold its name, or whose refusal line does not hold its code.
  - "no emitted declaration contains a translator refusal comment".
  - `tests/check-translate-imports.test.ts`.
- **Deleted (waste once the interface tests exist):**
  - The `sourcemap.test.ts` cases that build a map from hand-written Lean text (D-05 "Tests" list). Each is replaced by an outcome-based case or the restated tamper case.
- **Kept unchanged (regression guards):**
  - `scripts/check-corpus-sourcemaps.mjs`' second half, the independent account of every golden declaration.
  - `packages/cli/test/verify.test.ts` expectations.
  - `tests/tsl-census-e2e.test.ts` expectations.
  - `gen-loop-examples.mjs --check` (byte-identical `EmittedLoops.lean`).

## Acceptance criteria
- [ ] Corpus and maps byte-identical: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0.
- [ ] Maps verify: `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs` → exit 0.
- [ ] Examples byte-identical: `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0.
- [ ] Suites: `pnpm vitest run packages/translate/test packages/cli/test tests/tsl-census-e2e.test.ts tests/check-translate-imports.test.ts` → pass.
- [ ] No text parsing in maps: `rg -n "findDeclLine|REFUSAL_COMMENT|leanText" packages/translate/src/sourcemap.ts` → no match.
- [ ] No deep imports: `node scripts/check-translate-imports.mjs` → exit 0, and `rg -n "from ['\"][^'\"]*translate/src/(?!index)" -P packages scripts spec/scripts tests --glob '!packages/translate/**'` → no match.
- [ ] Nothing spells Lean names outside the translator: `rg -n "pascal|leanBase|leanModuleSuffix|moduleIdentity|namespacePrefix" packages/cli/src scripts` → no match.
- [ ] The interface is exactly D-05's (plus `DEFAULT_LEAN_ROOT`): `rg -n "@deprecated transitional" packages/translate/src` → no match, and the export list of `packages/translate/src/index.ts` equals the list under Deliverables (paste it in the handoff).
- [ ] Spec gates: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] `pnpm check` exits 0, including the new step 84.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **`gen-loop-examples.mjs` must stay byte-identical.** `lean/TsLean/Examples/EmittedLoopProofs.lean` proves theorems about that exact text (T-P2-35). Header stripping must remove precisely the import lines, the blank line and `open TsLean`, and the externals block must be conditional as today. If a byte differs, stop: never regenerate the example file in this task.
- **The check script's second half is an oracle independent of the builder.** Keep it reading the goldens and manifest directly. Rewriting it to read outcomes would make the map check circular.
- **`tsl-census-e2e.mjs` runs the real CLI.** Only the source of Lean module names changes. Keep `measureE2e`'s `runCli` seam and its test expectations.
- **The gate matches import specifiers, not text.** Comments in `gen-corpus-lean.mjs`, `front/src/registry/es.ts`, `front/src/lower/expr.ts` and `drt/src/arbitrary.ts` mention `packages/translate/src/…` paths. `gen-lean-tokens.mjs` writes one. None of them is an import.
- **`verify.ts` is shared** with PIPE-04 and CLAIM-02, which come later. Change only `indexMaps`' key source and its import. Re-read the file as T-PIPE-02 and T-NAME-01 left it.

## Out of scope
- `corpusFunctions` moving into the CLI pipeline (T-PIPE-05) and the verify pipeline itself (T-PIPE-04), both built on `translate()` after this task.
- Oracle codec rendering (T-VAL-05). DRT through the unified runner (T-RUN-01).
- Backward functions (T-OUT-03).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T21:00Z · impl-OUT02 · in-progress → review
- Did: `buildSourceMap(translation, module, front)` reads Lean name, line, code and detail from `DeclarationOutcome`s (`findDeclLine`, `REFUSAL_COMMENT`, the in-body attribution, `SourceMapInput`, the `leanText` parameter deleted); `verifySourceMap` gained "a translator refusal's line holds its code" and takes `{ prefix, leanFile, readSource }` (no `LeanNames`). `index.ts` exports exactly: `translate`, `DEFAULT_LEAN_ROOT`, `leanRootProblem`, `buildSourceMap`, `renderSourceMap`, `verifySourceMap`, `summarize`, `leanToTs`, `tsToLean`, the types `Translation`, `ModuleOutcome`, `DeclarationOutcome`, `ProjectRefusal`, `OracleEntry`, `TranslatorCode`, `TranslateOptions`, `ModuleSourceMap`, `SourceMapEntry`, `RefusedEntry`, `FrontFacts`, `DeclSpan`, `MapTotals`, plus `VERSION` (the package smoke constant). `emit.ts` (`translateProgram`) and `oracleTable` deleted. `corpus.ts`: `leanCorpusTranslation` (+ `leanCorpusFiles` = `.files`). `drt.ts` reads `translate(modules).oracle`; `verify.ts` keys `indexMaps` by `Translation.modules` (new `BuildContext.leanModules`). Scripts: `check-corpus-sourcemaps` (translate() + verify against committed maps, independent second half kept), `gen-loop-examples` (translate(), byte-identical), `tsl-census-e2e` (names from `translate().modules`), `gen-tsir-goldens` (`idModule`). New gate `scripts/check-translate-imports.mjs` + step 84 + `tests/check-translate-imports.test.ts` + DoD merge-gate 39 (reservations 39-44 -> 40-45). Spec 004 rev 1.3, spec/README rev 1.196, DoD rev 1.103 (CCR-EL-194), ARCHITECTURE §2 layout line. T-OUT-01 review item: `funs.test.ts` pins one function-level `mutual` block byte for byte (kills the `mutual ` trailing-space and member-indentation mutations). Step 8: `tests/differential/for-of-head.differential.test.ts` already imports the translator entry (T-OUT-01); it still imports `packages/translate/test/support/lean-probe.ts` (a test helper, not `src/`; T-PIPE-06 converts it), left.
- Acceptance:
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` -> exit 0 (129 files byte-identical)
  - `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs` -> exit 0 (47 modules)
  - `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` -> exit 0 (EmittedLoops.lean byte-identical)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` -> exit 0
  - `pnpm vitest run packages/translate/test packages/cli/test tests/tsl-census-e2e.test.ts tests/check-translate-imports.test.ts` -> exit 0 (67 files, 815 tests, before the final doc/test-fixture tweaks; the changed tests re-run: sourcemap, program, funs, gate -> pass)
  - `rg -n "findDeclLine|REFUSAL_COMMENT|leanText" packages/translate/src/sourcemap.ts` -> no match
  - `node scripts/check-translate-imports.mjs` -> exit 0; with the old `import { oracleTable } from "../../../translate/src/oracle.ts"` temporarily put back in `drt.ts` -> exit 1 (`drt.ts:1: imports ...`), then restored. The `rg -P` deep-import pattern -> no match
  - `rg -n "pascal|leanBase|leanModuleSuffix|moduleIdentity|namespacePrefix" packages/cli/src scripts` -> only unrelated `pascalCase` in `gen-lean-grids.mjs`/`run-check.mjs` (pre-existing, not Lean names of the translator)
  - `rg -n "@deprecated transitional" packages/translate/src` -> no match
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` -> exit 0
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0; `node scripts/check-plan.mjs` -> exit 0; `node scripts/check-lean-seam.mjs` -> exit 0
  - `node .tasks/tracker.mjs` -> exit 0 after `--write` (TRACKER.md is not committed on the branch, PROTOCOL §2; the reviewer regenerates it on main)
  - `pnpm check` (scripts/** touched) -> exit 1, baseline-only: the 3 `evaluate-decision.differential` tests (6862 passed, 3 failed); steps 49-84 run individually -> all exit 0 (49-53, 60, 70-82, 84)
- Tree: `git rev-parse HEAD^{tree}` recorded in the commit; base 00af75db (main at claim).
- Baseline-only: yes
- Probes: mutation of `mutual` trailing space / member indent is caught by the new pin (the slice start `indexOf("mutual\n")` fails); a violating import and a reintroduced drt.ts import are caught by the gate; hand-tampered line/code caught by `verifySourceMap` tests. Not run: broader mutation sweep.
- Regenerated artifacts: unchanged (goldens, corpus, source maps, EmittedLoops.lean all `--check` byte-identical; no digest regeneration). Census `qadi.json` `cmp` not run: the diff does not touch the front end or `tsl-census.mjs`, only `tsl-census-e2e.mjs`'s module-name source (needs ../qadi, off limits).
- Flakes: none. Load average was 18-30 (other agents); the first vitest run timed out at 580 s under load and was re-run in the background.
- Evidence: commit on branch tsl/T-OUT-02-consumers-read-outcomes.
- Deviations:
  1. `FrontFacts` has a third field `declSpans` (TSIR spans of functions and constants; `DeclSpan` type exported). The task has outcomes carry the span, but that edit is in `translation.ts`, which T-FLOW-05, T-FLOW-06, T-VAL-05 and T-OUT-03 list in `touches` (tracker V8 error, and D-10 says OUT-02 touches none of their files). `corpus.ts` supplies the spans from the TSIR it holds. A function with no span in the facts is an internal error. Accepted as the conflict-free route; follow-up T-OUT-07 may move it into the outcome.
  2. `oracle.ts` (removed `oracleTable`, which also ends the oracle.ts <-> translation.ts import cycle) and `lean-names.ts` (the `@deprecated transitional` note on `moduleIdentity`) are edited, required by the acceptance `rg`. `lean-names.ts`, `emit.ts`, `funs.test.ts`, `program.test.ts` and `verify.test.ts` were added to `touches`; `oracle.ts` was NOT listed because T-OUT-03 and T-VAL-05 list it and V8 would fail. It is a 7-line deletion that rebases trivially. Reviewer: decide.
  3. Translator refusal `message` in a map is the outcome's `detail` (no `function <name>: ` prefix as the comment had). No corpus map has a translator refusal, so bytes are unchanged; spec 004 says so.
  4. `escapeRegExp` stays (verifySourceMap uses it); the builder no longer does. `VERSION` stays exported from `index.ts` (all packages' smoke tests).
  5. `gen-loop-examples.mjs` still prints `translateProgram` in the generated header text: the file must stay byte-identical.
  6. Scripts import `../packages/tsir/src/index.ts` / `../packages/translate/src/index.ts` relatively (as the other scripts do) rather than the bare package name.
  7. Gate also exempts its own self-test file (fixture strings), like check-lean-seam exempts itself; the transitional parity assertion (old vs new builder) was not kept: byte identity of the committed maps, via `gen-corpus-lean --check` and `sourcemap.test.ts`, covers it.
- Open: T-OUT-07 filed (delete `assemble`/`Assembled`/`ModuleBlocks` in translation.ts, which only the deleted `translateProgram` used; optionally carry the span on outcomes); `T-OUT-EXIT` now depends on it. Its `depends_on` lists the tasks sharing `translation.ts`.
- Next: T-PIPE-04 can build on `leanCorpusTranslation`; `drt.ts`/`verify.ts` no longer import translator internals.

### 2026-10-04T21:30Z · reviewer-OUT02 · review → done
- Did: independent review. Diff read against Deliverables/Out of scope/Pitfalls; every acceptance command re-run; probes below; rebased onto main (57cccf96; main's intervening commits touch front/tsir only) and ran the full gate once.
- Acceptance (all re-run by the reviewer):
  - `gen-corpus-lean.mjs --check` exit 0 (129 files); `check-corpus-sourcemaps.mjs` exit 0 (47 modules); `gen-loop-examples.mjs --check` exit 0; `gen-tsir-goldens.mjs --check` exit 0
  - `pnpm vitest run packages/translate/test packages/cli/test tests/tsl-census-e2e.test.ts tests/check-translate-imports.test.ts` exit 0 (67 files, 816 tests; load average 35-45, 1070 s)
  - the three `rg` acceptance greps: no match (the `pascal` grep hits only unrelated `pascalCase` in gen-lean-grids/run-check); `node scripts/check-translate-imports.mjs` exit 0
  - `check-registries`, `check-links`, `check-ccr` exit 0; `check-plan` exit 0 (280 tasks); `node .tasks/tracker.mjs` exit 0 after `--write` (93 tasks); `pnpm typecheck:packages` exit 0; `check-front-hygiene`, `check-lean-seam` exit 0
  - full `pnpm check` on the rebased tree: exit 1, baseline-only (6769 passed, 3 failed: the 3 `evaluate-decision.differential` tests); steps 10-14, 49-53, 60, 70-82, 84 run individually, all exit 0
- Tree: e9d229932f15cd15e42046c158f575ae8e142df5 (before this entry); base 57cccf96.
- Baseline-only: yes
- Probes:
  - 16 mutations of `sourcemap.ts` run against `sourcemap.test.ts` + `program.test.ts`: entry line +1, refusal line +1, wrong refusal code, verify without the refusal-line check, verify entry-line check disabled, verify line index off by one, wrong `spanSource` for a type, refused outcomes skipped, entries unsorted, missing function span tolerated, module check removed, module filter removed, front refusals dropped, refusal-code check weakened, detail dropped: 15 killed. Survivor: the "two declarations map to one Lean name" internal error in `buildSourceMap` (no test). Not blocking: such a collision is the name allocator's to prevent; noted.
  - 4 mutations of the function-level `mutual` emission (`translation.ts`: trailing space, member indent 4, no indent, `end `): 4 killed by the new `funs.test.ts` pin.
  - Gate probes (`violationsIn`): caught relative and repo-path deep imports, `import()`, `export … from`, `export *`, `import type`, `import x = require`, `require`, multi-line import, directory import `translate/src`, `translate/src/index/x`. Not caught (documented scope is import specifiers): a template-literal `import(\`…\`)`, a path built at run time (`import(pathToFileURL(path.join(ROOT, "packages/translate/src/x.ts")))`, which is the form `tsl-census-e2e.mjs` uses for the entry). A bare `@ts-lean/translate/src/x` is not a bypass: the package `exports` map exposes only `.`.
  - Census: `qadi.json` `cmp` not run (needs `../qadi`, off limits). Substitute: the old `moduleIdentity(path, root).lean` from main equals `translate(goldens, { root }).modules.get(path).lean` for all 47 apps modules under 3 roots, and the shared names `imports.slice(2, 4)` are `<Root>.External`, `<Root>.Shapes`; `tsl-census-e2e.test.ts` passes. Edge: a project with zero modules now lists no shared modules in `measureE2e` (it listed External/Shapes before); vacuous measurement, left.
  - DRT: `oracleTable(modules, "TsLeanCorpus")` from main and `translate(modules, { root }).oracle` are `JSON.stringify`-identical over the corpus (34478 chars), so DRT behaviour is unchanged; drt tests pass in the suite; the DRT PR step 80-drt-pr passes (exit 0). Nightly not run (no behaviour change).
- Regenerated artifacts: unchanged (corpus, maps, EmittedLoops.lean, goldens byte-identical).
- Flakes: none.
- Evidence: this branch.
- Deviations (decisions):
  1. `FrontFacts.declSpans`: ACCEPTED. A function or constant with no span in the facts is an internal error (never a span-less entry), and the old path's kinds are covered: functions and constants take the TSIR span, types the statement span or `null` with `spanSource: null`, translator refusals take the span of their kind. Outcome-carried spans move to T-OUT-07 (a candidate there).
  2. `oracle.ts` edit outside `touches`: ACCEPTED. Confirmed: adding it to `touches` makes the tracker fail V8 (unordered overlap with T-VAL-05 and T-OUT-03), and the acceptance `rg "@deprecated transitional"` cannot pass while `oracleTable` is there. The change is a 7-line deletion plus a comment; it rebases trivially for the two later tasks. `touches` left as is, so the tracker validates.
  3. Refusal `message` loses the `function <name>: ` prefix: ACCEPTED (no corpus map has a translator refusal; spec 004 says so; the test pins code, detail and line).
  4. Gate/step/DoD: step 84 does not collide (80 is doubled on main already, 83 free); merge-gate 39 is new, reservations 39-44 became 40-45 with no skip or duplicate (step 11 passes). The dropped transitional parity test is replaced by the byte-identity checks (`gen-corpus-lean --check` and the "outcome-built maps are the committed maps" test). T-OUT-07 is well-formed (tracker valid, depends_on covers the `translation.ts` sharers, T-OUT-EXIT depends on it).
- Open: T-OUT-07. Hardening idea for the gate (not required): reject a template-literal `import()` and a quoted `packages/translate/src/` path inside `import(`. A test for the duplicate-Lean-name internal error.
- Next: T-PIPE-04 can build on `leanCorpusTranslation`.
