---
id: T-OUT-01
title: "translate(): one interface returning per-declaration outcomes; DeclarationScope replaces EmitContext"
phase: OUT
lane: translate
status: in-progress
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
