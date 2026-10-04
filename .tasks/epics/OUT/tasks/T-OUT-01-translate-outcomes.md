---
id: T-OUT-01
title: "translate(): one interface returning per-declaration outcomes; DeclarationScope replaces EmitContext"
phase: OUT
lane: translate
status: done
owner: claude-impl-out01
claimed_at: 2026-10-04T15:18:07Z
size: L
priority: normal
depends_on: [T-NAME-01, T-FLOW-01, T-P2-55, T-P2-56, T-FLOW-04]
human_gate: null
touches:
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "packages/cli/src/corpus.ts"
  - "tests/differential/for-of-head.differential.test.ts"
kpis: []
adrs: [ADR-EL-002, ADR-EL-004, ADR-EL-013]
evidence: []
ccr: null
decision: [D-05, D-10]
findings: [C10.1, C10.3, C10.4, C10.5, C02.5]
fulfils: []
relates: []
---

# T-OUT-01 — translate(): one interface returning per-declaration outcomes; DeclarationScope replaces EmitContext

## Goal
`packages/translate/src/translation.ts` exports `translate(modules, { root })`, which returns a `Translation`:
- every generated file: `<Root>.lean`, `<Root>/<M>.lean`, `<Root>/External.lean`, `<Root>/Shapes.lean`, `<Root>/Oracle.lean`, `<Root>/<M>/Oracle.lean`;
- one `DeclarationOutcome` per module-level declaration: Lean name, 1-based line, error type, recursion flag, invented names, or the refusal with its cause;
- each module's Lean identity and imports;
- the project refusals (TSL-E510/E511);
- the oracle dispatch table.

How it works:
- **Assembly.** The translator assembles each module file itself: import header, `open TsLean`, the namespace blocks, and the definitions in emit order, with `mutual` blocks.
- **Emission.** Each declaration is emitted exactly once per `translate()` call.
- **Scope.** `EmitContext` becomes the internal `DeclarationScope`, and every field is required.
- **Tests.** Every translator test goes through `translate()` or the one helper `test/support/translate-one.ts`, and keeps all of its assertions.
- **Consumers.** `cli/src/corpus.ts` builds the corpus from `translate()`.

The corpus is byte-identical: `.lean`, `.sourcemap.json` and the oracle files.

The exports that only tests used are removed here. The exports with consumers outside the package stay, as transitional views over `translate()`, until T-OUT-02 switches those consumers and deletes them.

## Why
- **C10.1: `translateProgram` is close to a pass-through.** Its three-file layout (`layout.ts` `moduleFiles`: `Types.lean`/`Funs.lean`/`FunsExternal_Template.lean`) is not what ships (ADR-EL-013; `.plan/ARCHITECTURE.md` §2 is stale). `cli/src/corpus.ts:318-372` builds what ships:
  - it fakes a one-module `TsirProgram` with a hard-coded `contentHash` (`0123…cdef`, main @ 87316129 l.339-346; T-P2-55 replaced this with `translateModules`);
  - it writes the import header, including `open TsLean`, which `names.ts` `isPlainLeanIdent` silently assumes;
  - it concatenates the three blocks, renders External/Shapes, and imports the oracle.
- **C10.3 / C02.5: refusals are learned by re-emission.** After T-REF-01, `translateModules` emits once, but the public entry still offers several emitting functions that callers combine.
- **C10.4: `EmitContext` makes silent defaults easy.** It has 12–13 fields (`expr.ts:235`), all but one optional, and is built by hand in 9+ places: `emit.ts` `freshCtx`, `oracle.ts:393`, `test/support/lean-probe.ts:37`, and the tests with `fresh: (` — `expr`, `funs`, `libconst-rows`, `externals` (×3), `null-undef`, `local-callee`, `spread-merge`, `shapes` (×2), `wellformed`, `stmt`, `name-capture` (×2), `recursive` (×4), `truthiness`. Leaving out `modulePath` makes every callee local and unqualified, with no error.
- **C10.5: tests don't exercise the real interface.** They pass `{ fresh }` only and assert substrings, and about 20 test files spawn `lake`.

## Findings addressed
- **C10.1, fully.** The translator assembles what ships. `moduleFiles` and the three-file layout are deleted. The fake program and the header code leave `cli/src/corpus.ts`.
- **C10.3, fully** (with T-REF-01). No emission is re-run to learn refusals, and the oracle table is part of the `Translation`.
- **C10.4, fully.** `EmitContext` is deleted. `DeclarationScope` has only required fields, and no test builds one by hand.
- **C10.5, fully for the unit tests.** Every test goes through `translate()`/`translate-one.ts`. Tests that spawn `lake` keep their assertions and build their input through `translate()`.
- **C02.5, fully** (with T-REF-01). One emission per `translate()` call is structural: `translate()` is the only emitting entry.

## Decision
- **D-05 Decision 1:** the external interface. This task adds it and removes the test-only exports. D-10 §6 moves the final removal of exports that have outside consumers to T-OUT-02.
- **D-05 Decision 5:** outcomes and assembly, including the recorded facts and the oracle generated from the `Translation` internals.
- **D-05 Decision 6:** `EmitContext` becomes `DeclarationScope`, with every field required. `resultName` and `generated` are deleted.
- **D-05 Migration path step 5**, and the D-05 Consequences "Tests" list: which tests become waste and how they migrate.
- **D-10 §6:**
  - The translator column runs T-P2-55 → BUG-04 → REF-01 → NAME-01 → **OUT-01** → { OUT-02 ∥ FLOW-05 → VAL-05 → CHK-06 → BLT-07 → FLOW-06 → BLT-08 → OUT-03 }.
  - T-OUT-01 owns the migration of every translator test (`packages/translate/test/**`).
  - The old exports that outside consumers use stay until T-OUT-02. This supersedes D-05 OUT-1's "Remove the old exports from `index.ts`".
- D-05 calls this task **OUT-1** (D-10 §12).

## Read first
- `.tasks/decisions/D-05-translator-linking.md`:
  - Decision 1, 5, 6;
  - the Interface sketch (external interface, `DeclarationScope`);
  - Consequences ("Tests (replace, don't layer)");
  - Migration path step 5;
  - Verification;
  - Open risks ("Hidden order dependence in the per-module fresh counter", "Test migration loses coverage").
- `.tasks/decisions/D-10-reconciliation-and-task-graph.md` §6.
- The code as T-REF-01 and T-NAME-01 left it:
  - `program.ts`, `lean-names.ts`, `funs.ts`, `emit.ts` (`translateModules`, `emitTypeDecls`), `oracle.ts` (renderers), `externals.ts`, `shapes.ts`, `unions.ts`, `sourcemap.ts`;
  - `expr.ts` (`EmitContext`, `ProgramFacts`, `tyOf`, every `ctx.` read), `stmt.ts` (`scoped()`, `ctx.locals`);
  - the `layout.ts` shim and `scopeNames`.
- `cli/src/corpus.ts` `leanCorpusFiles` (the assembly this task moves) and `scripts/gen-corpus-lean.mjs` (its caller; unchanged).
- The external consumers that must keep working until T-OUT-02: `cli/src/commands/drt.ts` (`oracleTable` deep import), `scripts/gen-loop-examples.mjs` (`translateProgram`, `collectExternalSignatures`, `renderExternalsFile`, `collectShapes`, `renderShapesFile`), `scripts/check-corpus-sourcemaps.mjs` (text `buildSourceMap`/`verifySourceMap`/`summarize` plus T-NAME-01's transitional deep imports), `cli/src/commands/verify.ts` and `scripts/tsl-census-e2e.mjs` (`moduleIdentity`).

## Deliverables
- **`packages/translate/src/translation.ts` (new).** It contains `translate()`, the `Translation`/`ModuleOutcome`/`DeclarationOutcome`/`ProjectRefusal`/`OracleEntry` types, and file assembly.
  - Assembly writes the header lines, `open TsLean`, the module's namespace blocks exactly as the corpus has them today (three blocks per module file: types, functions, extern comments, joined by one blank line), then the definitions in emit order with `mutual … end`.
  - It also writes `<Root>.lean`, `<Root>/External.lean`, `<Root>/Shapes.lean` and the oracle files.
- **`DeclarationScope`** (internal, in `expr.ts` or a new `scope.ts`) replaces `EmitContext`. Every emitter function (`emitExpr`, `emitStmts`, `emitFunction`, `emitConstant`, `emitTypeDecls`, the union/shape/oracle helpers) takes it.
  - Deleted: `resultName` (the `__result` spelling comes from `LeanNames`), `generated` (moved to `outcome.invented`), and `modulePath`/`fnSigs`/`constants`/`throwers`/`decls`/`program` (now answered by `program: ProgramIndex` and `names: DeclarationNames`).
  - Deleted: `scopeNames`' default.
- **An internal emission counter**, moved from T-REF-01 to `translation.ts` and exported only from that file for tests. It proves one emitter entry per declaration per `translate()` call.
- **`packages/translate/src/index.ts`.**
  - It exports D-05's interface: `translate`, `leanRootProblem`, `DEFAULT_LEAN_ROOT` (the documented default of `TranslateOptions.root`, which the CLI's `--namespace` shows) and the outcome types.
  - It keeps these transitional views with outside consumers, each marked `@deprecated transitional: T-OUT-02 switches <consumer> and deletes it`:
    - `oracleTable(modules)` = `translate(modules).oracle` (`cli/src/commands/drt.ts`);
    - `translateProgram(program)`, returning the module's namespace blocks as `TranslatedFile`s from the internal assembly (`scripts/gen-loop-examples.mjs`);
    - `collectExternalSignatures`/`renderExternalsFile`/`collectShapes`/`renderShapesFile` (`gen-loop-examples.mjs`);
    - the text-based `buildSourceMap(input)` together with `renderSourceMap`/`verifySourceMap`/`summarize` (`cli/src/corpus.ts`, `check-corpus-sourcemaps.mjs`);
    - `moduleIdentity` (`verify.ts`, census e2e).
  - Every other export is deleted, now that no test imports it: `translateModules`, `emitFunctions`, `emitTypeDecls`, `emitFunction`, `moduleRefusals`, `programFacts`, `moduleContext`, `mutualGroups`, `callGraph`, `throwingFunctions`, `errorTypeName`, `moduleDependencies`, `oracleFiles`, `EmitContext` and the rest of the `export *` surface.
- **`packages/translate/src/layout.ts` is deleted**; the tests no longer need the shim.
- **Leftovers T-NAME-01 deliberately kept, all deleted here (T-NAME-01 review).**
  - The private three-path `moduleFiles` helper in `emit.ts` (it feeds `ModuleTranslation.files`; `funs.test.ts` pins those paths): delete it with the three-file layout and move the `funs.test.ts` path expectations to the assembled file.
  - The `root = DEFAULT_LEAN_ROOT` default of `namespacePrefix` in `lean-names.ts` (the shim's tests were its only users): the root becomes required, or `namespacePrefix` becomes internal.
  - The `ctx.names ?? scopeNames({})` fallback in `types.ts` `leanType` and the `names = scopeNames({}, mod)` default of `emitTypeDecls`: `names` becomes required (they are `scopeNames` uses, covered by the `scopeNames` acceptance below).
  - `backward.ts`' `scopeNames({}).isVocabulary`: only if `backward.ts` still exists (T-OUT-03 deletes it).
  - `localName` (exported by `lean-names.ts`, imported by `loops.ts`, `stmt.ts` and `backward.ts`): either `DeclarationScope` carries it, or it stays an internal of `lean-names.ts` with no importer outside the module. Decide and record it in the handoff.
- **`packages/cli/src/corpus.ts`.**
  - `leanCorpusFiles` calls `translate(covered, { root })`.
  - A non-empty `projectRefusals` becomes `ProjectRefused` (TSL-E510/E511, same messages and spans).
  - It writes `translation.files`, and it builds each `.sourcemap.json` with the transitional text-based `buildSourceMap`, from `translation.files[module.file]` plus the manifest's front rows. T-OUT-02 switches this to outcomes.
  - Deleted from `corpus.ts`: the header/import strings, the External/Shapes/oracle rendering calls, and the `@ts-lean/translate` imports of `renderExternalsFile`, `collectExternalSignatures`, `renderShapesFile`, `collectShapes`, `translateModules` and `translateProgram`.
- **Tests.**
  - `packages/translate/test/support/translate-one.ts` (new) wraps an expression, a statement list, a function or a module into a synthetic module. It calls `translate()` and returns `{ text, translation, outcome, declarationText }`, where `declarationText` is the declaration's lines sliced from its module file by `leanLine`.
  - `test/support/lean-probe.ts` `moduleText` uses `translate()`.
  - Every test that built a context by hand, or imported an internal emitter entry, is migrated. `packages/translate/test/translation.test.ts` (new) pins the interface.

## Interface
```ts
// packages/translate/src/index.ts (after this task; transitional views listed under Deliverables)
export function translate(modules: readonly TsirModule[], options?: TranslateOptions): Translation
export const DEFAULT_LEAN_ROOT: "TsLeanCorpus"
export function leanRootProblem(root: string): string | null
export type { Translation, ModuleOutcome, DeclarationOutcome, ProjectRefusal, OracleEntry, TranslatorCode, TranslateOptions }
export type { ModuleSourceMap, SourceMapEntry, RefusedEntry } from "./sourcemap.ts"   // tsl-map/1 types (cli verify/translate read them)

export interface TranslateOptions { readonly root?: string }   // default DEFAULT_LEAN_ROOT; invalid → throws (leanRootProblem)
export interface Translation {
  readonly root: string
  readonly projectRefusals: readonly ProjectRefusal[]          // non-empty ⇒ files = {} and declarations empty
  readonly files: Readonly<Record<string, string>>              // byte-identical to the committed corpus for the same modules and root
  readonly modules: ReadonlyMap<string, ModuleOutcome>         // by TS module path
  readonly declarations: ReadonlyMap<string, DeclarationOutcome> // by TSIR id: every module-level function, constant and type
  readonly oracle: readonly OracleEntry[]
}
export interface ModuleOutcome { readonly path: string; readonly lean: string; readonly file: string; readonly imports: readonly string[] }
export interface ProjectRefusal { readonly code: "TSL-E510" | "TSL-E511"; readonly module: string; readonly message: string }
interface OutcomeBase { readonly id: string; readonly module: string; readonly kind: "function" | "constant" | "type"; readonly leanLine: number }
export type DeclarationOutcome =
  | (OutcomeBase & { readonly status: "emitted"; readonly lean: string;
      readonly errorType?: "generic" | "opaque" | { readonly declared: TsirType }; readonly recursive?: boolean;
      readonly invented: readonly string[] })
  | (OutcomeBase & { readonly status: "refused"; readonly code: TranslatorCode; readonly detail: string; readonly because?: string })

// internal (never exported from src/index.ts)
interface DeclarationScope {
  readonly program: ProgramIndex         // T-REF-01
  readonly lean: LeanNames               // T-NAME-01
  readonly names: DeclarationNames       // lean.forDeclaration(id)
  readonly errName: string               // "ε" or the declaration's error type
  readonly thrownType: TsirType | null
  readonly resultType: TsirType
  readonly locals: Map<string, TsirType> // block scoping stays in stmt.ts scoped()
}
```
Error modes:
- An invalid root throws, as today.
- An unknown TSIR node kind is an internal error.
- A layout problem or a type-only import cycle is returned in `projectRefusals`, never thrown.
- Every declaration refusal is an outcome.

## Instructions
1. **Baseline**, recorded in the handoff:
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`;
   - `time node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` (wall time);
   - `rg -c "expect\(" packages/translate/test | awk -F: '{s+=$2} END {print s}'` (assertion count);
   - `rg -n "fresh: \(" packages/translate/test | wc -l`;
   - `pnpm vitest run packages/translate/test packages/cli/test`.
2. **Add `translation.ts` and `translate()` next to the old code.**
   - Move the corpus assembly from `cli/src/corpus.ts` into it verbatim: header lines, the dependency `import`s from `Linked.imports`, `open TsLean`, the three namespace blocks, `<Root>.lean`, External, Shapes and the oracle files.
   - Switch `leanCorpusFiles` to it. The corpus must stay byte-identical.
   - Record `leanLine` for every declaration while assembling. Never regex-search for it.
3. **Outcomes.**
   - Fill `declarations` for every function, constant and type of every module:
     - `lean` from `lean.ref(id)`;
     - `errorType` from `program.throws` and the declared thrown type;
     - `recursive` from `emitOrder`;
     - `invented` from `forDeclaration(id).invented`;
     - `because` from `Linked.refusal(id)`.
   - Add the completeness test over the full golden corpus (`packages/cli/src/corpus.ts` `readTsirGoldens`, the `apps/` modules). Every TSIR declaration has exactly one outcome. Every emitted `leanLine` in its module file holds `lean.site(id)`. Every refused `leanLine` holds `-- <code>:`. Every `because` names a declaration that is refused or on a cycle.
4. **`DeclarationScope`, one field per commit.** Replace each `EmitContext` field with a required scope field, or delete it (the list is under Deliverables). Keep the corpus byte-identical after each commit. `tyOf` reads `scope.program`/`scope.lean`. `__result` is `scope.lean`'s spelling. Delete `scopeNames`.
5. **Migrate the tests, file by file.**
   - Before each file, record its `expect(` count.
   - Replace hand-built contexts and internal-entry imports (`emitFunctions`, `emitTypeDecls`, `emitFunction`, `emitExpr` with `{ fresh }`, `throwingFunctions`, `errorTypeName`, `mutualGroups`, `callGraph`, `programFacts`, `moduleDependencies`, `translateModules`, `oracleFiles`) with `translate()` or `translate-one.ts`.
   - Keep every assertion. Where an assertion checked a substring of an expression emission, assert the same substring on `declarationText`.
   - If an assertion becomes a type error because it tested an internal that no longer exists, list it in the handoff with the interface test that now covers it.
   - `name-capture.test.ts` reads `outcome.invented` instead of `ctx.generated`.
   - T-P2-55's `cross-module-ref.test.ts` keeps every expectation; only its input construction changes to `translate()`.
   - `widening-flows.test.ts` (after T-FLOW-01) and `module-statements.test.ts` (after T-P2-56) switch to `translate()` the same way.
   - Delete `layout.ts` once no test imports it.
6. **Prune `src/index.ts`** to the interface plus the transitional views under Deliverables. Replace `export * from …` with explicit named exports so the surface is visible in one place. Run `pnpm vitest run packages/translate/test packages/cli/test` and the scripts: `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `check-corpus-sourcemaps.mjs`.
7. **Interface tests in `translation.test.ts`:**
   - the root option (`MyProj`: every name under `MyProj`; the old `withLeanRoot` cases);
   - determinism under reversed module order (`translate(reversed)` deep-equals `translate(sorted)`, files and outcomes);
   - `projectRefusals` for E510 and a type-only E511, with `files` and `declarations` empty;
   - one emission per declaration (the counter) on the golden corpus;
   - the three T-BUG-04 collision probes and T-P2-55's two-module cases, restated through `translate()`: E507 detail, thrower ε, no spurious `partial_fixpoint`, qualification, imports by reference kind, E511.
8. Record in the handoff the before/after wall time of `gen-corpus-lean.mjs` (one emission instead of three; D-05 expects it to drop), the `expect(` counts per file, and the `rg -n "fresh: \("` count (target 0).
9. **Unowned importers of the translator internals (T-CHK-10).** `tests/differential/for-of-head.differential.test.ts` imports `packages/translate/test/support/lean-probe.ts` (`HEADER`, `REPO`, `lean`, `moduleText`) and `packages/translate/src/{funs,layout}.ts` (`errorTypeName`, `throwingFunctions`, `namespacePrefix`) by relative path, because this task owns `packages/translate/test/**`. When you move or narrow those helpers, `rg -n "translate/(src|test)" tests/` and keep the exports it needs or migrate that test to `translate()` and the new support module in the same change; do not let it rot silently (`pnpm check` would fail it, but name it in the handoff).

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/translate/test/translation.test.ts`: outcome completeness on the corpus, root option, reversed-order determinism, `projectRefusals`, single emission, and the collision and cross-module probes through `translate()`.
  - `packages/translate/test/support/translate-one.ts`: the one helper; nothing else builds a scope.
- **Deleted (waste once the interface tests exist):**
  - Every hand-built `EmitContext` in `expr`, `stmt`, `local-callee`, `null-undef`, `truthiness`, `externals`, `libconst-rows`, `name-capture`, `funs`, `recursive`, `shapes`, `spread-merge`, `wellformed` and `test/support/lean-probe.ts`. The assertions are kept and routed through `translate-one.ts`.
  - The direct-internal cases: `funs.test.ts` (`mutualGroups`/`throwingFunctions`/`moduleRefusals`/`errorTypeName`/`emitFunctions`), `wellformed.test.ts` (`moduleDependencies`/`throwingFunctions`), `names.test.ts` (the `layout.ts` spellings), and the `emitTypeDecls`/`emitFunctions` harnesses in `recursive`, `shapes`, `spread-merge`, `alias-groups`, `wellformed` and `lean-probe`. Each is replaced by an outcome or file assertion, and the count must not drop.
- **Kept unchanged (regression guards):**
  - The *expectations* of `cross-module-ref.test.ts` (translate and cli), `name-collision.test.ts`, `shadowing.test.ts`, `lean-reserved-names.test.ts`, `oracle.test.ts` and the Node-vs-Lean `lake` tests. Only their input construction changes.
  - `packages/cli/test/*` unchanged.
  - `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` unchanged. Its transitional `translateProgram` view returns the same blocks.

## Acceptance criteria
- [ ] Corpus byte-identical after every commit: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (commit list in the handoff).
- [ ] Determinism: `node --experimental-strip-types scripts/check-determinism.mjs --lean && node --experimental-strip-types scripts/check-determinism.mjs --lean --self-test` → exit 0.
- [ ] Emitted examples unchanged: `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0.
- [ ] Source maps still verify: `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs` → exit 0.
- [ ] Interface tests: `pnpm vitest run packages/translate/test/translation.test.ts` → pass, including the completeness, single-emission, reversed-order and root cases.
- [ ] Whole translator and cli suites: `pnpm vitest run packages/translate/test packages/cli/test` → pass. The total `rg -c "expect\(" packages/translate/test | awk -F: '{s+=$2} END {print s}'` is ≥ the baseline, and any lower per-file count is explained in the handoff.
- [ ] No hand-built scope: `rg -n "fresh: \(" packages/translate/test` → no match.
- [ ] `EmitContext` gone: `rg -n "EmitContext|resultName|scopeNames" packages/translate/src packages/translate/test` → no match.
- [ ] REF's fragment-link leftovers gone (T-REF-EXIT): `indexOfFacts` (the hand-built-context path of `program.ts`, called only by the transitional `moduleRefusals`/`programFacts` in `funs.ts`) and the `closed` option of `ProgramIndex.link`/`linkProgram` (a whole program is always closed once no context is hand-built): `rg -n "indexOfFacts|closed:|closed: boolean" packages/translate/src` → no match.
- [ ] Three-file layout gone: `rg -n "moduleFiles|Types\.lean|Funs\.lean|FunsExternal_Template" packages/translate/src packages/cli/src` → no match (spec/doc mentions are T-OUT-02's).
- [ ] `layout.ts` gone: `test ! -e packages/translate/src/layout.ts` → exit 0.
- [ ] No transitional root default left: `rg -n -e "root: string = DEFAULT_LEAN_ROOT" -e "scopeNames" packages/translate/src packages/translate/test` → no match.
- [ ] Corpus assembly left the CLI: `rg -n "open TsLean|import TsLean\.Value|contentHash|renderExternalsFile|renderShapesFile|translateModules|translateProgram" packages/cli/src/corpus.ts` → no match.
- [ ] Interface surface: `rg -n "^export \*" packages/translate/src/index.ts` → no match, and every named export is either in the D-05 interface or carries `@deprecated transitional` naming its consumer and T-OUT-02.
- [ ] The corpus builds: check step 75 (`lake build TsLeanCorpus`) → exit 0.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **The fresh counter is per module and shared.** Emitting constants in source order and then functions in emit order must hand out exactly today's names, or the corpus diffs (D-05 Open risks). `forDeclaration` enforces the order; do not work around it in tests.
- **The module file text is pinned byte for byte, including its three namespace blocks** (types, functions, extern comments). Restructuring the text (one namespace block, no extern comment block) is a corpus change that this pure refactor does not make.
- **Test-migration coverage loss is the main risk.** About 15 files build contexts by hand. Migrate file by file, and record the `expect(` count before and after for each. Delete an assertion only if it has become a type error, and list each such case with the interface test that replaces it.
- **Keep the transitional views.** Removing `oracleTable` or `translateProgram` breaks `cli/src/commands/drt.ts` and `scripts/gen-loop-examples.mjs` before T-OUT-02 switches them (D-10 §6). The same goes for the text `buildSourceMap`, which `cli/src/corpus.ts` and the check script still use.
- **`projectRefusals` must not throw.** `cli` converts them to `ProjectRefused`, keeping the TSL-E510/E511 message text the CLI tests pin.
- **`gen-loop-examples.mjs` translates a module outside `apps/`** (`packages/translate/test/fixtures/loops/input.ts`). Its Lean module name must not be refused by TSL-E510; check `translate([mod]).projectRefusals` is empty.
- **The other epics' translator halves must not interleave** between T-REF-01 and this task (D-10 §6). After this task they code against `translate()`/`DeclarationScope`.

## Out of scope
- Source maps built from outcomes, switching `drt.ts`/`verify.ts`/the scripts/the census to `translate()`, deleting the transitional views, the deep-import gate, and spec 004/ARCHITECTURE: T-OUT-02.
- Backward functions: T-OUT-03.
- Conversions at flow sites (`convert.ts`): T-FLOW-05. Lean codecs rendered from value forms: T-VAL-05. `FACADE` by form: T-BLT-07. Each codes against `DeclarationScope` after this task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T18:40Z · claude-impl-out01 · in-progress → review
- Did:
  - `translation.ts` (new): `translate(modules, { root })` indexes the program once, emits every declaration once (constants in source order, then functions in emit order), links, and assembles each module file itself (import header, `open TsLean`, the three namespace blocks, `mutual … end`) plus `<Root>.lean`, `External`, `Shapes` and the oracle files. It returns `Translation` with a `DeclarationOutcome` per function, constant and type (Lean name, 1-based `leanLine` recorded during assembly, error type, recursion, invented names, or code/detail/`because`), `ModuleOutcome` (Lean identity, imports) and `projectRefusals` (TSL-E510/E511, never thrown). The single-emission counter (`emissionLog`) moved here. `type-decls.ts` is the old `emit.ts` type emission, now also recording each type's line.
  - `scope.ts` (new): `DeclarationScope` (program, lean, names, errName, thrownType, resultType, locals; all required) replaces `EmitContext`. `resultName`, `generated`, `modulePath`/`fnSigs`/`constants`/`throwers`/`decls`/`fresh` are gone; `expr.ts`, `stmt.ts`, `loops.ts`, `funs.ts` read the program index and `names`. `funs.ts` now only emits one declaration (`emitFunction`, `emitConstant`, `errorTypeOf`).
  - `program.ts`: `ProgramFacts` moved here; `indexOfFacts`, `programTypes`, `importsOf`, `LinkOptions.closed` deleted (a program is always closed). `lean-names.ts`: `scopeNames`, `LeanNamesOptions` (`supply`/`generated`/`checkOrder`), `generatedFor` deleted; `namespacePrefix` takes a required root; `LeanNames.local(id)` and `specResult` (`__result`) added.
  - `localName` decision: it is internal to `lean-names.ts`; emitters read `scope.lean.local` (loops.ts takes a `local` function, backward.ts takes a `LeanNames`). `types.ts` `leanType` requires `names`; `emitTypeDecls`' `scopeNames` default is gone. `layout.ts` deleted; the private three-path `moduleFiles` is gone with the three-file layout.
  - `index.ts`: explicit named exports. D-05 interface (`translate`, `leanRootProblem`, `DEFAULT_LEAN_ROOT`, outcome types, tsl-map/1 types) plus `@deprecated transitional` views naming their consumer and T-OUT-02: `oracleTable`, `translateProgram` (deep-imported from `emit.ts`, which is now only that), `collectExternalSignatures`, `renderExternalsFile`, `collectShapes`, `renderShapesFile`, `buildSourceMap` (now takes `root` instead of `lean`), `renderSourceMap`, `verifySourceMap`, `summarize`, `moduleIdentity`. `oracle.ts`: `renderModuleOracle`/`oracleFiles` deleted, reads an `OracleView`.
  - `cli/src/corpus.ts`: `leanCorpusFiles` is `translate(covered, { root })` + `ProjectRefused` conversion + source maps (text-based `buildSourceMap` over `translation.files[module.file]`). No header, import, External/Shapes or oracle code left.
  - Tests: new `test/support/translate-one.ts` and `test/translation.test.ts`; `lean-probe.ts` through `translate()`; all 40 other files that built contexts or imported internals migrated (four forks, reviewed by me); `tests/differential/for-of-head.differential.test.ts` migrated (added to `touches`, T-CHK-10 instruction 9).
- Acceptance:
  - Corpus byte-identical: `gen-corpus-lean.mjs --check` → exit 0 at c873a6e9, 77cf03dc and fc247a38 (and after the constant-scope fix, below). Wall time 0.80 s before → 0.34 s after (one emission instead of three).
  - `check-determinism.mjs --lean` and `--lean --self-test` → exit 0. `gen-loop-examples.mjs --check` → 0. `check-corpus-sourcemaps.mjs` → 0 (47 modules round-trip).
  - `pnpm vitest run packages/translate/test packages/cli/test tests/differential/for-of-head.differential.test.ts` → 66 files, 801 tests passed (baseline 64 files / 778 tests for translate+cli only). `translation.test.ts` alone: 21 passed (outcome completeness over the 47 apps modules, single emission, reversed order deep-equal, root `MyProj`, invalid root throws, E510/E511 with empty files/declarations, T-BUG-04 probes as outcomes).
  - `expect(` total 1016 → 1082. Per file, only these are lower: `program.test.ts` 68 → 66 (the `link(…, { closed: false })` fragment-mode expectation and the `oracleFiles(…) === translation.oracle.files` comparison; the mode and the function no longer exist; the single-emission claim is `translation.test.ts` + the kept `emissionLog` check), `recursive.test.ts` 48 → 47 and `shapes.test.ts` 23 → 22 (a duplicated local `lean()` copy's `expect(build.status).toBe(0)`; they use `lean-probe.ts`'s identical one). Higher: funs +5, layout-problems +1, cross-module-ref +3.
  - `rg -n "fresh: \(" packages/translate/test` → none (baseline 21). `rg -n "EmitContext|resultName|scopeNames"` (src, test) → none. `rg -n "indexOfFacts|closed:|closed: boolean" src` → none. `rg -n "moduleFiles|Types\.lean|Funs\.lean|FunsExternal_Template" translate/src cli/src` → none. `-e "root: string = DEFAULT_LEAN_ROOT" -e "scopeNames"` → none. corpus.ts grep → none. `^export \*` in index.ts → none. `test ! -e src/layout.ts` → 0.
  - `pnpm check` → fails only on `tests/differential/evaluate-decision.differential.test.ts` (3 tests, `fiber.succeedWith is not a function`, the known ../qadi baseline). It aborts the chain, so check steps 49–82 (lake builds incl. 75 `lake build TsLeanCorpus`, typecheck, goldens, regeneration, determinism, source maps, DRT, oracle, scenarios, seam) were run individually: all 0. 205/206 test files, 6846/6849 tests passed. `node scripts/check-plan.mjs` → valid. `node .tasks/tracker.mjs` on the branch only reports a stale TRACKER (the claim state lives on main).
  - No regenerated artifact changed (TSIR goldens, Lean corpus, digest): nothing regenerated.
- Evidence: commits c873a6e9 (src), 77cf03dc (helper + interface tests), fc247a38 (test migration + constant-scope fix) on tsl/T-OUT-01-translate-outcomes.
- Deviations:
  - The scope was converted in one commit, not one field per commit (the fields are read all over `expr.ts`/`stmt.ts`; a partial scope cannot be type-correct). The corpus was checked byte-identical at each commit.
  - `emit.ts` still exists (only the transitional `translateProgram`/`TranslatedFile`) because `scripts/gen-loop-examples.mjs` deep-imports it; `translateProgram`'s `root` is now required. `oracleTable(modules, root?)` keeps the optional second argument `cli/src/commands/drt.ts` passes. `oracle.ts` ↔ `translation.ts` import each other (function-level only) because of that view.
  - `buildSourceMap`'s input takes `root` (it builds its own single-module `LeanNames`) instead of `lean`, because `Translation` does not expose `LeanNames`; the text-based map is T-OUT-02's.
  - `translate-one.ts` adds `bodyLines` to the interface's `{ text, translation, outcome, declarationText }` (the statement tests assert on body lines).
  - The constant scope's `resultType` is `void`: with `constant.type` a lambda that does not inherit a function type coerced its returns to the constant's type (found by `widening-flows.test.ts`; `void` is what the old absent field meant, retType `Unit`).
  - Test-side behaviour changes the migration made visible, all faithful to program-level linking: a declared error type, a record or a callee must now exist in the program (before, the unlinked per-module emission never asked, so e.g. `funs.test.ts` declares `AuthError`; `externals.test.ts` passes its record types as modules).
  - `tests/differential/for-of-head.differential.test.ts` added to `touches` (instruction 9).
  - Census comparison against a clean main worktree: no gate or script in this repo exercises it for this change; the corpus, source maps, oracle files, loop examples and determinism gates above are the byte-identity evidence.
- Open: T-OUT-06 filed (delete `guard.ts`, `renderExternalTemplate`/`renderExternal`, `load.ts`, which have no production caller once the three-file layout is gone; depends on T-OUT-05 for the shared `externals.ts`); `T-OUT-EXIT` now depends on it. `isPureBody` stays (funs.test.ts pins it; no production caller; T-OUT-06 or T-OUT-02 may drop it). `DEFAULT_LEAN_ROOT` remains in `lean-names.ts` (the vocabulary line and the constant), `index.ts` (the export), `translation.ts` (the documented default of `TranslateOptions.root`) and `cli/src/commands/drt.ts` (T-OUT-02).
- Next: T-OUT-02 switches `drt.ts`, `verify.ts`, `gen-loop-examples.mjs`, `check-corpus-sourcemaps.mjs` and the census to `translate()` and deletes the `@deprecated transitional` views listed in `index.ts`; it also builds source maps from `DeclarationOutcome.leanLine`. T-FLOW-05, T-VAL-05 and T-BLT-07 code against `DeclarationScope` and `translateOne`.

### 2026-10-04T21:10Z · reviewer (claude-rev-out01) · review → done
- Verdict: **approved**, `baseline-only: yes`. Rebased onto main 8aa40d7d (plan/protocol commits only), merged ff-only.
- Byte identity (independent, on the rebased tree): `gen-corpus-lean --check` → 129 byte-identical; `check-determinism --lean` and `--self-test` → 0; `gen-loop-examples --check` → 0; `check-corpus-sourcemaps` → 0 (47 modules); `gen-tsir-goldens --check` → 48 byte-identical; `ts-lean verify --gate --digest` digest `cmp` committed golden → identical (248 translated, 586 theorems PROVEN, lake build of the corpus inside it); check steps 49-82 run individually → all exit 0 (incl. 75 `lake build TsLeanCorpus`).
- Census vs a clean main worktree: `tsl-census.mjs` qadi.json `cmp` identical. `tsl-census.mjs --translate` (the translator-exercising e2e): its final `lake build` fails in BOTH trees (stale generated workspace in ../qadi/node_modules/.cache pointing at the removed worktree tsl-T-P2-55; environment), so I compared what the translator wrote: all 103 generated `TsLeanQadi*` Lean files plus `report.json` and `qadi-e2e.json` → `diff -r` identical main vs branch. qadi.json / qadi-e2e.json restored afterwards.
- Acceptance greps (all with -e): `fresh: \(`, `EmitContext|resultName|scopeNames`, `indexOfFacts|closed:`, `moduleFiles|Types\.lean|Funs\.lean|FunsExternal_Template`, `root: string = DEFAULT_LEAN_ROOT|scopeNames`, corpus.ts grep, `^export \*` → no match; `test ! -e layout.ts` → 0. Remaining `DEFAULT_LEAN_ROOT`: lean-names.ts (constant + vocabulary line), index.ts export, translation.ts documented default, cli translate.ts `--namespace` default (interface item) and drt.ts (T-OUT-02 switches it to `translate().oracle`, T-OUT-02 text l.117). `emit.ts` `translateProgram(program, root)` now takes a required root; its only caller (gen-loop-examples.mjs) passes `ROOT`, so the old default was removed, not renamed. Each `@deprecated transitional` names its consumer and T-OUT-02.
- Constant scope `resultType: void`: faithful. Old code had `resultType` absent for a constant (flow retType `"Unit"`, `coerceTo(..., undefined)` a no-op); lambdas override it from their own fn type. I probed five constants (fn-typed and non-fn-typed lambdas, statement and expression bodies, returning a Src record where Dst is expected) on clean main (`translateProgram`) and this branch (`translate`): identical Lean bodies. Not a hidden bug.
- Test migration audit: diffed every assertion line of the 46 changed test files (not only counts). No assertion weakened or deleted except: `program.test.ts` 68→66 (the `link(..., {closed:false})` fragment-mode expectation, whose option the task deletes; one of three identical `emissionLog` repeats), `recursive.test.ts` 48→47 and `shapes.test.ts` 23→22 (each a private copy of `lean()` whose `expect(build.status).toBe(0)` is the same line in `support/lean-probe.ts`, which both now import). Input changes in funs/externals tests (declared AuthError, record types as modules) are the program-level linking the task prescribes. Migrated cross-module-ref/name-collision expectations are unchanged in content. `expect(` 944→1010 in the changed files (1016→1082 total as claimed).
- Mutations on `translation.ts` (killed by corpus `--check` and/or unit tests): drop E510, drop E511, header blank line, block order, `end` suffix, import order (unit only: the corpus has no cross-module imports), drop one oracle file, root `.lean` import dropped, leanLine off by one, recursive flag, invented names, function-level `mutual` without `end` (killed by the lake tests only). Survivors: `mutual ` with a trailing space and the mutual block's member indentation. Non-blocking: function-level `mutual` blocks are in no corpus module and no text test pins their bytes (`funs.test.ts` uses `toContain("mutual")`/`("end")`, as on main). Candidate for T-OUT-02 (pin one mutual block byte for byte).
- translate() probes: a program with a TSL-E501 refusal in a.ts and its caller in b.ts → a.ts/b.ts both emitted, `bad` refused E501 at the refusal-comment line, `user` refused E507 `because v:a.ts#bad`, `ok` emitted, all 8 files present, no projectRefusals; two modules mapping to one Lean name → E510 only, `files` and `declarations` empty; type-only cycle → E511 for both modules, nothing else; bad root throws; unknown node kind throws as an internal error.
- Cycle risk: `oracle.ts` imports `translate` (function-level use, for the `oracleTable` view) and `translation.ts` imports `renderProgramOracle`; no module-load-time use either way, gone when T-OUT-02 deletes `oracleTable`.
- T-OUT-06: the "no production caller" claim verified by `rg` across packages/scripts/tests (only `guard.ts`, `externals.ts` itself and `guard.test.ts`/`load.test.ts`); depends_on [T-OUT-01, T-OUT-05]; T-OUT-EXIT depends on it; `node .tasks/tracker.mjs` valid. It omits several template sections (Findings addressed, Decision, Read first, Tests replaced, Pitfalls); non-blocking (S task), the implementer of T-OUT-06 should add them.
- Gate: `pnpm check` on the rebased tree → only the 3 known `evaluate-decision.differential` failures (205/206 files, 6850/6853 tests); steps 49-82 individually all 0; typecheck:packages 0; check-front-hygiene ok; check-plan valid; `pnpm vitest run packages/translate/test packages/cli/test tests/differential/for-of-head.differential.test.ts` → 66 files, 801 passed.
- No regenerated artifact changed.
