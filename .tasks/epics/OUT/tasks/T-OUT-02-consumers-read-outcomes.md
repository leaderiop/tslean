---
id: T-OUT-02
title: "Consumers read outcomes: source maps, corpus, drt, verify and scripts stop re-parsing Lean or deep-importing the translator"
phase: OUT
lane: translate
status: in-progress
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
