---
id: T-NAME-01
title: "LeanNames: one owner of every Lean spelling, no global root, and the id grammar in @ts-lean/tsir"
phase: NAME
lane: translate
status: done
owner: claude-impl-name01
claimed_at: 2026-10-04T13:03Z
size: L
priority: normal
depends_on: [T-REF-01, T-PIPE-02, T-P2-55, T-VAL-04]
human_gate: null
touches:
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/src/layout.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/fresh-names.ts"
  - "packages/translate/src/scoped-names.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/loops.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/src/backward.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/test/names.test.ts"
  - "packages/translate/test/lean-names.test.ts"
  - "packages/translate/test/layout-problems.test.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/translate/test/lean-reserved-names.test.ts"
  - "packages/translate/test/checker-string-fidelity.test.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/tsir/src/ids.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/test/ids.test.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/commands/translate.ts"
  - "packages/cli/src/commands/verify.ts"
  - "scripts/check-corpus-sourcemaps.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/translate/src/program.ts"
  - "packages/cli/src/commands/drt.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/gen-loop-examples.mjs"
  - "packages/translate/test/cross-module-ref.test.ts"
  - "packages/translate/test/externals.test.ts"
  - "packages/translate/test/name-collision.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/program.test.ts"
  - "packages/translate/test/recursive.test.ts"
  - "packages/translate/test/shadowing.test.ts"
  - "packages/translate/test/shapes.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/translate/test/spread-merge.test.ts"
  - "packages/translate/test/wellformed.test.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
kpis: []
adrs: [ADR-EL-004, ADR-EL-013]
evidence: []
ccr: CCR-EL-193
decision: [D-05, D-10]
findings: [C05.1, C05.2, C05.3, C05.4, C05.5]
fulfils: []
relates: [T-P2-55]
---

# T-NAME-01 — LeanNames: one owner of every Lean spelling, no global root, and the id grammar in @ts-lean/tsir

## Goal
`packages/translate/src/lean-names.ts` owns every Lean spelling the translator produces:
- the Lean module and file identity of a TS module;
- the TSL-E510 layout check, moved here from `cli/src/corpus.ts`;
- the module, External, Shapes and Oracle namespaces;
- declaration-site names and fully qualified references to values and types;
- `forDeclaration(id)`, which bundles a declaration's scoped locals and its reserving fresh supply, and itself enforces the call order that callers keep by hand today.

`idModule`/`idName` live in `@ts-lean/tsir`, the owner of the id grammar. What goes:
- the module-global `leanRoot`, with `withLeanRoot`/`currentLeanRoot`;
- `types.leanName`;
- every hand re-spelling of a qualified name;
- every regex copy of the id grammar in the translator and in `cli/src/corpus.ts`.

The corpus (`.lean`, `.sourcemap.json`, oracle files) is byte-identical after every commit.

## Why
- **C05.1:** on main @ 87316129 a `var` reference prints `refLeanName` unqualified (`expr.ts:487-498`), while a `call` is qualified through `qualifiedCallee` (`expr.ts:1284-1300`). T-P2-55 fixed that instance with `valueRef`/`declRef`, but the spelling still has no owner.
- **C05.2:** `layout.ts:65` holds a module-global `leanRoot`, which `namespacePrefix`, `isEmitterVocabulary`, `externalNamespace`, `shapesNamespace` and `oracleNamespace` read implicitly. `withLeanRoot` must throw on an async callback to keep it sound.
- **C05.3:** qualified names are re-spelled by hand:
  - `oracle.ts:448,470` `${prefix}.${declLeanName(…)}`;
  - `sourcemap.ts:145,154`;
  - `cli/src/corpus.ts:262-270` `pascal`/`leanModuleSuffix`, which duplicates `layout.ts` `moduleNamespace`;
  - `scripts/check-corpus-sourcemaps.mjs:26-27`, which copies `pascal` again.

  The id grammar is re-parsed about six times: `expr.ts` `declModule`, T-P2-55's `types.ts` `moduleOfId`, `oracle.ts:87` `modulePathOf`, `cli/src/corpus.ts:112` `moduleOfDecl`, `types.ts` `localName`'s regexes, and `declName`'s `t:` strip.
- **C05.4:** callers must keep a naming order (`funs.ts:147,169,338`): `withEmissionNames` → `declarationNames` on the *renamed* function → `reservingFresh` → `generatedFor`. One prime rule (1877a66f) touched five modules, and T-P2-55 lists 20 files.
- **C05.5:** `types.leanName` is a pure pass-through to `mangleIdent`, and `declName` has its own `ᵤXXXX` escaping.

## Findings addressed
- **C05.1:** fully. Every value, callee and type reference is spelled by one `LeanNames.ref(id)`, qualified by its owning module. `var` and `call` cannot diverge.
- **C05.2:** fully. The root is a field of `LeanNames`. No module-level mutable root exists.
- **C05.3:** fully in `packages/translate/src` and `packages/cli/src`. The two scripts read `LeanNames`/`moduleIdentity` instead of re-spelling. T-OUT-02 later switches them to outcomes.
- **C05.4:** fully. The call order lives inside `forDeclaration`, which throws an internal error on misuse (twice, or out of emission order).
- **C05.5:** fully. `types.leanName` is deleted, and `declName`'s escaping is one internal speller of `lean-names.ts`.

## Decision
- **D-05 Decision 4:** the Lean name environment, including what it owns, its internal seams (`names.ts` `mangleIdent`, `scoped-names.ts` and `lean-tokens.ts` stay unchanged in behaviour), the checked ordering and id parsing in `@ts-lean/tsir`.
- **D-05 Migration path step 3:** introduce the new code alongside the old spellers, thread `LeanNames` through, move `withLeanRoot` callers to pass `root`, then delete the global. Byte-identical corpus.
- **D-05 Consequences, "Names" row:** the exact list of what moves or is deleted.
- **D-10 §2:** `packages/tsir/src/ids.ts` is the only parser of `v:`/`l:` ids (`idModule`, `idName`); T-RUN-05 later adds `RESULT_LOCAL`. The export block of `packages/tsir/src/index.ts` is append-only.
- **D-10 §6:** this task follows T-REF-01 and precedes T-OUT-01 in the translator column.
- **D-10 §8:** `cli/src/commands/verify.ts` changes in the order PIPE-01 → PIPE-02 → **NAME-01** → OUT-02. Re-read `verify.ts` after T-PIPE-02.
- **D-05 names this task NAME-1.** Its NAME-2 (delete `backward.ts`) became T-OUT-03 (D-10 §9, §12). This task edits `backward.ts` only to keep it compiling (one import).

## Read first
- `.tasks/decisions/D-05-translator-linking.md`: Decision 4, the Interface sketch ("Internal seam 2" and the `@ts-lean/tsir` block), the Consequences "Names" row, Migration path step 3 and Verification (structural gates).
- `.tasks/decisions/D-10-reconciliation-and-task-graph.md` §2, §6, §8.
- The merged code: `layout.ts` (whole file), `fresh-names.ts` (whole file), `types.ts` (`declName`, `leanName`, `localName`, T-P2-55's `moduleOfId`/`declRef`), `scoped-names.ts` (the header comment and `withEmissionNames`/`exprWithEmissionNames`), `names.ts`, `lean-tokens.ts`, `expr.ts` (`var`/`call` cases, `narrow`, the `qualifiedCallee` family or T-P2-55's `valueRef`), `oracle.ts` (`oracleNamespace`, `oracleModule`, `qualifiedDecl`, `codecName`, `renderEntries`, `renderOracleRoot`), `externals.ts` (`externalNamespace`, `renderExternalsFile`), `shapes.ts` (`shapesNamespace`, `renderShapesFile`), `unions.ts`, `sourcemap.ts:105-160`, and T-REF-01's `program.ts`.
- `cli/src/corpus.ts:262-340` (`pascal`, `leanModuleSuffix`, `leanLayoutProblems` with T-P2-55's root/`TsLean` component rule, `leanCorpusFiles`), `cli/src/commands/translate.ts`, `cli/src/commands/verify.ts` (the `leanModuleSuffix` use in `indexMaps`, the `--namespace` flow) and `scripts/tsl-census-e2e.mjs:360-390`.
- `spec/components/008-tsl-diagnostics.md` (the TSL-E510 row and prose, CCR-EL-170) and `spec/components/005-tsir-v0.md` §2 (the id grammar).

## Deliverables
- **`packages/tsir/src/ids.ts` (new)** with its tests in `packages/tsir/test/ids.test.ts`: `idModule` and `idName`, the one parser of `v:`/`t:`/`l:` ids. Add one line to the export block of `packages/tsir/src/index.ts` (append-only).
- **`packages/translate/src/lean-names.ts` (new).** It absorbs:
  - from `layout.ts`: `moduleNamespace`, `moduleFiles` (deleted: the three-file layout is not what ships, D-05 Constraints), `DEFAULT_LEAN_ROOT`, `leanRootProblem`, `RESERVED_LEAN_ROOTS`, `checkModuleCollision`, and `namespacePrefix` as a **pure** function of `(modulePath, root)`;
  - from `fresh-names.ts`: `EMITTER_VOCABULARY`, `isEmitterVocabulary` (now a function of the root), `declLeanName`, `refLeanName`, T-P2-55's `valueRef`, and the reservation logic (`sourceLeanNames`, `declarationNames`, `reservingFresh`, `generatedFor`) as internals of `forDeclaration`;
  - from `types.ts`: `declName`, T-P2-55's `declRef`, and `localName` as an internal;
  - `expr.ts` `qualifiedCallee`/`declModule`/`calleeIsLocal` (or T-P2-55's successors);
  - the namespaces `oracleNamespace`/`oracleModule`/`externalNamespace`/`shapesNamespace`;
  - `cli/src/corpus.ts` `leanLayoutProblems`/`leanModuleSuffix`/`pascal`, as `layoutProblems()` and `moduleIdentity()`.
- **`layout.ts`** shrinks to a transitional re-export shim for tests only: `export { namespacePrefix, moduleNamespace, DEFAULT_LEAN_ROOT, leanRootProblem } from "./lean-names.ts"`, marked `@deprecated transitional (T-NAME-01): tests only; T-OUT-01 migrates them and deletes this file`. There is no function body in it.
- **`fresh-names.ts`, `types.ts`, `expr.ts`, `stmt.ts`, `loops.ts`, `funs.ts`, `emit.ts`, `unions.ts`, `shapes.ts`, `externals.ts`, `oracle.ts`, `sourcemap.ts`, `scoped-names.ts`** spell nothing themselves. They read `LeanNames`, reached through the context field `lean` or passed explicitly.
  - `scoped-names.ts` takes the root (or a vocabulary predicate) as a parameter instead of reading the global through `isEmitterVocabulary`.
  - `backward.ts` changes one import (`leanName` → `mangleIdent` from `names.ts`) and nothing else.
- **`EmitContext` (`expr.ts`)** gains `lean: LeanNames`. Production entry points always set it. A hand-built test context without it gets `leanNames(indexProgram([module]), DEFAULT_LEAN_ROOT)` through one function, `scopeNames(ctx)`, marked `@deprecated transitional (T-NAME-01): deleted by T-OUT-01 when DeclarationScope makes it required`. That function is the only place the default root is applied outside test helpers.
- **The package interface (`src/index.ts`).**
  - `translateModules(modules, { root })` takes the root (required; the old default is gone) and returns `projectRefusals` (TSL-E510 from `layoutProblems()`, TSL-E511 type-only cycles from T-REF-01's `Linked`) next to `modules` and `oracle`.
  - Deleted exports: `withLeanRoot`, `currentLeanRoot`, `namespacePrefix`, `moduleNamespace`, `moduleFiles`, `leanName`, `declLeanName`, `refLeanName`, `valueRef`, `declRef`, `declName`, `moduleOfId`.
  - New transitional export: `moduleIdentity(path, root): { lean, file }`, marked `@deprecated transitional (T-NAME-01): T-OUT-02 switches its consumers to Translation.modules and deletes it`.
  - `leanRootProblem` stays (CLI flag validation, D-05 interface).
- **`cli/src/corpus.ts`.**
  - Deleted: `pascal`, `leanModuleSuffix`, `leanLayoutProblems`, the `withLeanRoot` wrapper and `moduleOfDecl` (replaced by `idModule`).
  - `leanCorpusFiles` passes `{ root }` to `translateModules` and converts `projectRefusals` into `ProjectRefused` (TSL-E510 and TSL-E511 with today's messages and spans, byte for byte).
  - `LAYOUT_CODE`/`CYCLE_CODE` stay as CLI constants. The other TSL-E510 half, where two modules map to one TSIR document (`tsirGoldenFiles`), stays in cli: it is about TSIR files, not Lean.
- **`cli/src/commands/translate.ts`, `cli/src/commands/verify.ts`** pass the root explicitly. `verify.ts` `indexMaps` uses `moduleIdentity(m.module, root).lean` instead of `leanModuleSuffix`.
- **`scripts/check-corpus-sourcemaps.mjs`** stops re-spelling (`pascal`, `leanBase`, `namespacePrefix`, `declName`, `leanName`). It builds `leanNames(indexProgram(goldens), "TsLeanCorpus")` through a transitional deep import of `lean-names.ts`/`program.ts`, which T-OUT-02 replaces with outcomes.
- **`scripts/tsl-census-e2e.mjs`** uses `moduleIdentity` from the translate package entry (`packages/translate/src/index.ts`) instead of `corpus.ts`'s `leanModuleSuffix`.
- **Tests.**
  - `packages/translate/test/lean-names.test.ts` (new): the `LeanNames` internal seam.
  - `packages/translate/test/layout-problems.test.ts` (new): every TSL-E510 case at the translator, moved from the unit logic in `cli`. The CLI-level E510 tests in `packages/cli/test/verify.test.ts`/`extract.test.ts` stay unchanged.
  - `names.test.ts`: the `withLeanRoot` cases become `translateModules(…, { root })`/`leanNames(…, root)` cases.
  - Import-path updates for tests that imported deleted spellers: `name-capture`, `lean-reserved-names`, `checker-string-fidelity`, `literal-node-text`, `lone-surrogate-literals`.
- **Spec 008** (append-only file): the TSL-E510 prose and row name the translator (`packages/translate/src/lean-names.ts`, `layoutProblems`) as the Lean-layout producer, and `packages/cli/src/corpus.ts` (`tsirGoldenFiles`) as the TSIR-document producer. Add a Change History entry and reserve a CCR at claim (PROTOCOL §8).

## Interface
```ts
// packages/tsir/src/ids.ts — the id grammar (EL-COMP-005 §2): path ids `v:<path>#<name>`, `t:<path>#<Name>`
// (exactly one '#'), local ids `l:<name>` or `l:<name>#<n>`. The ONLY parser of v:/t:/l: ids (D-10 §2).
export function idModule(id: string): string | undefined   // "v:src/a.ts#k" → "src/a.ts"; "t:m.ts#R" → "m.ts"; "l:x" / "x:…" → undefined
export function idName(id: string): string                 // "v:src/a.ts#k" → "k"; "t:m.ts#R" → "R"; "l:x#2" → "x" (the SOURCE name)

// packages/translate/src/lean-names.ts — internal seam (the package exports only moduleIdentity, transitionally)
export function leanNames(index: ProgramIndex, root: string): LeanNames   // throws on leanRootProblem(root) !== null
export interface LeanNames {
  readonly root: string
  /** TSL-E510: module-name components that are not Lean identifiers or are keywords; reserved layout modules
   *  (<Root>.External/Shapes/Oracle, <Root>.<M>.Oracle); two modules mapping to one Lean module (case-insensitive);
   *  a component spelled like the root or `TsLean` (T-P2-55). One per module involved, sorted by path. */
  layoutProblems(): readonly LayoutProblem[]
  module(path: string): { readonly lean: string; readonly file: string }   // "<Root>.<M>", "<Root>/<M>.lean"
  oracleModule(path: string): string                                        // "<Root>.<M>.Oracle"
  oracleNamespace(path: string): string                                     // "<Root>.Oracle.<M>"
  readonly oracleRoot: string                                               // "<Root>.Oracle"
  readonly external: string                                                 // "<Root>.External"
  readonly shapes: string                                                   // "<Root>.Shapes"
  isVocabulary(name: string): boolean      // EMITTER_VOCABULARY ∪ {root} ∪ type-name heads
  site(id: string): string                 // declaration-site (unqualified) name of a v:/t: declaration
  ref(id: string): string                  // fully qualified reference to a v:/t: declaration (value, callee or type)
  /** Once per declaration, in emission order (constants in source order, then functions in emit order,
   *  per module); throws an internal error otherwise. The module's fresh counter is shared. */
  forDeclaration(id: string): DeclarationNames
}
export interface DeclarationNames {
  readonly source: TsirFunction | TsirConstant   // locals renamed (scoped-names.ts)
  local(id: string): string                      // emitted name of a local id ("l:x#2" → «x#2», T-P0-58)
  fresh(base: string): string                    // reserving supply (fresh-names rules, T-P2-40)
  readonly invented: ReadonlySet<string>         // names handed out so far
}
export interface LayoutProblem { readonly code: "TSL-E510"; readonly module: string; readonly message: string }
/** Pure module identity (no index needed); LeanNames.module delegates to it. Transitional package export. */
export function moduleIdentity(path: string, root: string): { readonly lean: string; readonly file: string }
```
Invariants:
- `ref(id)` is injective over the program's declarations.
- `site(id)` never equals a name in `EMITTER_VOCABULARY ∪ {root}`; T-P2-40's trailing-`'` rule applies.
- No function of `lean-names.ts` reads module-level mutable state.
- Every spelling equals today's output byte for byte for the same modules and root.

## Instructions
1. **Start after T-REF-01 and T-PIPE-02 are `done`.** Re-read `verify.ts` as T-PIPE-02 left it. Record the baseline:
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`;
   - `pnpm vitest run packages/translate/test packages/cli/test`;
   - `rg -n "currentLeanRoot|withLeanRoot|namespacePrefix|declLeanName|refLeanName|valueRef|declRef|moduleOfId|leanModuleSuffix|moduleOfDecl|modulePathOf|declModule" packages/translate/src packages/cli/src scripts | wc -l`.
2. **`@ts-lean/tsir` first.**
   - Add `ids.ts` and `ids.test.ts`: every id kind; malformed ids (`v:` without `#`, two `#`s) → `idModule` undefined; `idName` of `l:x#2` is `x`. Append the export line to `packages/tsir/src/index.ts`.
   - Replace every regex/slice parser of `v:`/`t:` ids in `packages/translate/src` and `packages/cli/src/corpus.ts` with `idModule`/`idName`. Keep `localName`'s emitted-name semantics for `l:` ids: `l:x#2` stays `x#2` (see Pitfalls).
   - Run `gen-corpus-lean.mjs --check`.
3. **Create `lean-names.ts` alongside the old spellers.**
   - Implement `moduleIdentity`, `leanNames`, `layoutProblems` (moved verbatim from `cli/src/corpus.ts`, T-P2-55 root rule included; same messages), the namespaces, `site`/`ref` (`declLeanName` for values, `declName` by kind for types, qualified through `moduleIdentity`) and `isVocabulary`.
   - Unit-test them in `lean-names.test.ts` against today's functions (`namespacePrefix` under `withLeanRoot`, `declLeanName`, `declRef`, `valueRef`, `oracleNamespace`, …) for every golden declaration, under the default root and under `MyProj`.
   - This parity test is transitional. Delete its parity half in step 8, and keep the direct expectations.
4. **Thread `LeanNames` through the emitter, one area per commit, corpus byte-identical after each:**
   1. `expr.ts` references (`var`, `call`, `narrow`, zero-arg thunks).
   2. `unions.ts`/`emit.ts` type references.
   3. `shapes.ts`/`externals.ts` namespaces (`renderShapesFile`, `renderExternalsFile` take the names).
   4. `oracle.ts`: namespaces, entry calls `${prefix}.${declLeanName(…)}` → `lean.ref(id)`, `codecName`/`qualifiedDecl` qualification.
   5. `sourcemap.ts`: map entry `lean` names via `lean.ref(id)`/`lean.module(path)`.
   6. `loops.ts`/`stmt.ts` local names via `DeclarationNames.local` or `mangleIdent`.
5. **`forDeclaration`.**
   - Move `withEmissionNames`/`exprWithEmissionNames` (as the renamer), `declarationNames`, `reservingFresh` and `generatedFor` behind `forDeclaration(id)`. The module's fresh counter moves into `LeanNames` (one per module); `moduleContext` takes `fresh` from it.
   - `funs.ts` `emitFunction`/`emitConstant` call `forDeclaration` exactly once each, in emission order. Delete the three-step sequence at `funs.ts:147,169,338`.
   - Keep `ctx.generated` recording until T-OUT-01 moves `invented` into outcomes: `forDeclaration` adds each invented name to `ctx.generated` when present.
   - Add a misuse test in `lean-names.test.ts`: calling `forDeclaration` twice for one id, or out of emission order, throws `ts-lean internal error`.
6. **Delete the global root.**
   - `translateModules(modules, { root })`: move every caller to pass the root (`cli/src/corpus.ts` `leanCorpusFiles`, `cli/src/commands/translate.ts`, `verify --project`).
   - Then delete `leanRoot`, `withLeanRoot` and `currentLeanRoot`.
   - `isEmitterVocabulary(name)` becomes `lean.isVocabulary(name)`. `scoped-names.ts` receives the predicate.
7. **Move TSL-E510.**
   - `leanCorpusFiles` calls `translateModules(covered, { root })`, and a non-empty `projectRefusals` becomes `ProjectRefused` with the same codes, messages and spans as today.
   - Delete `leanLayoutProblems`, `leanModuleSuffix`, `pascal` and `moduleOfDecl` from `cli/src/corpus.ts`.
   - `verify.ts` and `scripts/tsl-census-e2e.mjs` use `moduleIdentity`.
   - `scripts/check-corpus-sourcemaps.mjs` uses `leanNames(indexProgram(goldens), "TsLeanCorpus")` for every name it checks, and its `pascal`/`leanBase` copies are deleted.
8. **Delete the old spellers** (`types.leanName`, `declLeanName`/`refLeanName`/`valueRef`/`declRef`/`declName`/`moduleOfId`/`namespacePrefix` outside `lean-names.ts`). Leave `layout.ts` as the re-export shim, and remove the parity half of `lean-names.test.ts`. Update the imports of the five test files listed under Deliverables. Do not change any assertion.
9. **Spec 008:** reword the TSL-E510 producer and add the Change History entry citing the CCR. Then run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
10. Run the acceptance list. Record the before/after counts of step 1 in the handoff.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/tsir/test/ids.test.ts`.
  - `packages/translate/test/lean-names.test.ts`: spellings, namespaces, root independence, `forDeclaration` order and misuse, and injectivity of `ref` over every golden declaration under two roots.
  - `packages/translate/test/layout-problems.test.ts`: every TSL-E510 case — non-identifier component, keyword, reserved module, case-insensitive clash, root/`TsLean` component — run through `translateModules(…, { root })` as `projectRefusals`.
- **Deleted or moved (waste once the interface tests exist):**
  - The `withLeanRoot` cases in `names.test.ts` (l.111-160) are rewritten as root-option cases, and the synchronous-only guard case is deleted with the global.
  - The unit-level `leanLayoutProblems` assertions, if any exist outside the CLI tests, move to `layout-problems.test.ts`.
- **Kept unchanged (regression guards):**
  - `packages/translate/test/cross-module-ref.test.ts`, `packages/cli/test/cross-module-ref.test.ts` (T-P2-55), `name-collision.test.ts` (T-BUG-04), `program.test.ts` (T-REF-01).
  - `shadowing.test.ts` and `lean-reserved-names.test.ts` (assertions unchanged; only the import path may change).
  - `name-capture.test.ts` (validator unchanged: every free identifier of the corpus is a source name, an invented name, a closed binder or vocabulary).
  - The TSL-E510 CLI tests in `packages/cli/test/verify.test.ts` and `extract.test.ts`.

## Acceptance criteria
- [ ] The corpus is byte-identical after every commit. Command: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`. Expected: exit 0 (commit list in the handoff).
- [ ] Order and environment independence: `node --experimental-strip-types scripts/check-determinism.mjs --lean` → exit 0.
- [ ] Source maps verify through `LeanNames`: `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs` → exit 0.
- [ ] New tests pass: `pnpm vitest run packages/tsir/test/ids.test.ts packages/translate/test/lean-names.test.ts packages/translate/test/layout-problems.test.ts` → pass.
- [ ] Name probes and guards pass unchanged: `pnpm vitest run packages/translate/test/names.test.ts packages/translate/test/name-capture.test.ts packages/translate/test/shadowing.test.ts packages/translate/test/lean-reserved-names.test.ts packages/translate/test/cross-module-ref.test.ts packages/translate/test/name-collision.test.ts packages/cli/test/cross-module-ref.test.ts` → pass.
- [ ] The whole suite passes with no assertion lost: `pnpm vitest run packages/translate/test packages/cli/test packages/tsir/test` → pass, and `rg -c "expect\(" packages/translate/test | awk -F: '{s+=$2} END {print s}'` ≥ the baseline.
- [ ] No global root: `rg -n "let leanRoot|currentLeanRoot|withLeanRoot" packages/translate/src packages/cli/src scripts` → no match.
- [ ] Deletion check (spellers): `rg -n "declLeanName\(|refLeanName\(|valueRef\(|declRef\(|declName\(|moduleOfId\(|namespacePrefix\(|leanModuleSuffix|function leanName|moduleOfDecl|modulePathOf|function declModule|function qualifiedCallee" packages/translate/src packages/cli/src scripts --glob '!packages/translate/src/lean-names.ts'` → no match.
- [ ] Deletion check (id regexes): `rg -n "\^\[tv\]:\(\[\^#\]\*\)#|\^v:\(\[\^#\]\*\)#|\^v:\[\^#\]\*#|\^t:\[\^#\]\*#|indexOf\(\"#\"\)" packages/translate/src packages/cli/src/corpus.ts` → no match (id parsing is `idModule`/`idName`).
- [ ] `layout.ts` is only the shim: `rg -n "function |=>" packages/translate/src/layout.ts` → no match.
- [ ] The spec gates pass (if spec 008 changed): `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] The corpus builds: check step 75 (`lake build TsLeanCorpus` through the toolchain module's discovered `lake`) → exit 0.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **`idName` returns the SOURCE name; the emitted local name is not it.**
  - `idName("l:x#2")` is `x` (D-10 §2 interface), but the emitted Lean local for `l:x#2` is `«x#2»` (`scoped-names.ts`, T-P0-58): a binding that a visible binding of `x` would shadow keeps its unique id.
  - `DeclarationNames.local(id)` must keep today's `localName` semantics (`l:x#2` → `x#2` → mangled `«x#2»`).
  - Replacing it with `idName` would silently rename shadowing locals and break the bare-block fix (`bareConst(3)` was 6 in Lean and 5 in Node before T-P0-58).
- **Fresh-counter order.** The counter is per module and shared across declarations. `forDeclaration` must hand out names in exactly today's order (constants in source order, then functions in emit order), or invented names shift and the corpus changes (D-05 Open risks).
- **The root is part of the vocabulary.** A local spelled like a non-default root captures `<Root>.M.f` (T-P2-43). Under `MyProj`, `isVocabulary("MyProj")` must be true and `isVocabulary("TsLeanCorpus")` false, as `inVocabulary` does today through the global.
- **`_root_` qualification of Lean core heads (T-P2-55 review, `Option.map`, `List.map`, `Int.repr`) is part of spelling.** It moves into `LeanNames` or stays in the emitter's core-name table, but it must not be re-derived in two places.
- **TSL-E510 message text is user-visible and pinned by CLI tests.** Move it verbatim.
- **Transitional defaults are not a new silent-default class.** The only defaulted root allowed is in `scopeNames(ctx)` for hand-built test contexts and in the `layout.ts` test shim. Production entry points take `{ root }` as required. Show this with `rg -n "DEFAULT_LEAN_ROOT" packages/translate/src packages/cli/src` in the handoff: the only hits are the definition, the shim, `scopeNames`, and the CLI's `--namespace` default.

## Out of scope
- The reference graph: T-REF-01, done before this task.
- Replacing `EmitContext` with `DeclarationScope` (every field required), `translate()`, `DeclarationOutcome.invented` and migrating tests off the `layout.ts` shim: T-OUT-01.
- Switching `verify`, `drt`, the scripts and the census to `Translation` outcomes, deleting `moduleIdentity` and the transitional deep imports, and the deep-import gate: T-OUT-02.
- `backward.ts` beyond its one import: T-OUT-03.
- Id parsers in other packages (front, drt, smt): their own epics (D-04, D-06, D-08; T-RUN-05 adds `RESULT_LOCAL`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T15:55Z · claude-impl-name01 · claimed → review
- Did:
  - **`@ts-lean/tsir`:** `src/ids.ts` (`idModule`, `idName`, the only parser of `v:`/`t:`/`l:` ids), one export line in `src/index.ts`, `test/ids.test.ts`.
  - **`packages/translate/src/lean-names.ts` (new):** `leanNames(index, root, options?)`, `LeanNames`, `DeclarationNames`, `LayoutProblem`, `moduleIdentity`. It absorbs `moduleNamespace`, `namespacePrefix` (pure of `(path, root)`), `DEFAULT_LEAN_ROOT`, `leanRootProblem`, `checkModuleCollision`, `declName`, `declLeanName`, `localName`, the vocabulary (`isEmitterVocabulary(name, root)`), the reservation logic (`sourceLeanNames`, `declarationNames`, `reservingFresh`, `generatedFor`) and the TSL-E510 check from `cli/src/corpus.ts`. `forDeclaration(id)` renames the locals, reserves the fresh supply, enforces once-per-declaration and emission order (constants in source order, then functions callee-first, per module), and shares the module's counter. `fresh-names.ts` is deleted; `layout.ts` is the five-name re-export shim (no function body).
  - **Emitter:** `expr.ts` (`EmitContext.lean`, every `var`/`call`/`narrow`/external/union reference through `LeanNames.ref`), `unions.ts`, `shapes.ts`, `externals.ts`, `emit.ts` (`translateModules(modules, { root })` returns `projectRefusals` and `lean`; `emitTypeDecls` takes the names), `funs.ts` (`emitFunction`/`emitConstant` call `forDeclaration` once; the three-step sequence is gone; `moduleContext(module, lean)` takes `fresh` from the names; `emitProgram(modules, root)`), `oracle.ts`, `sourcemap.ts` (`lean` in the input, `names` in `RoundTripEnv`), `scoped-names.ts` (takes a vocabulary predicate), `program.ts`/`backward.ts`/`stmt.ts`/`loops.ts`/`types.ts`. `types.leanName`, `declName`, `declRef`, `moduleOfId` and the global root (`leanRoot`, `withLeanRoot`, `currentLeanRoot`) are deleted.
  - **CLI and scripts:** `cli/src/corpus.ts` (`pascal`, `leanModuleSuffix`, `leanLayoutProblems`, `moduleOfDecl` and the `withLeanRoot` wrapper deleted; `root` required; `projectRefusals` become `ProjectRefused` with the same codes, messages and spans), `commands/verify.ts` (`moduleIdentity`), `commands/drt.ts`, `scripts/check-corpus-sourcemaps.mjs` (`leanNames(indexProgram(goldens), "TsLeanCorpus")`), `scripts/tsl-census-e2e.mjs` (`moduleIdentity`, `idModule`), `scripts/gen-corpus-lean.mjs`, `scripts/gen-loop-examples.mjs` (explicit root and names).
  - **Spec:** CCR-EL-193, EL-COMP-008 rev 1.29 (the TSL-E510/E511 producers), `spec/README.md` rev 1.194.
  - **Tests:** new `lean-names.test.ts`, `layout-problems.test.ts`, `ids.test.ts`. `names.test.ts` root cases rewritten as `leanNames(…, root)` cases, and the `moduleFiles` cases dropped (`funs.test.ts` pins the file paths). Import-path and call-site updates in the listed test files, plus `cross-module-ref`, `name-collision`, `program`, `oracle`, `sourcemap`, `shapes`, `recursive`, `spread-merge`, `wellformed`, `externals`, `shadowing`, `lean-probe` (arguments only: root or names; no assertion changed or removed) and `cli/test/cross-module-ref.test.ts` (its unit call of the deleted `leanLayoutProblems` now goes through `leanCorpusFiles` and `ProjectRefused`, the same expected strings).
- Acceptance (all in the worktree, commit f36f9f97 plus the `gen-loop-examples.mjs` fix in the review commit):
  - corpus byte-identical: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 129 files byte-identical, at the ids commit (786552d4) and the second commit (f36f9f97). TSIR goldens, Lean corpus and digest were not regenerated (nothing changed).
  - `node --experimental-strip-types scripts/check-determinism.mjs --lean` → exit 0 (129 files byte-identical across two processes).
  - `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs` → exit 0 (47 modules).
  - `pnpm vitest run packages/tsir/test/ids.test.ts packages/translate/test/lean-names.test.ts packages/translate/test/layout-problems.test.ts` → 3 files, 33 passed.
  - name probes and guards (names, name-capture, shadowing, lean-reserved-names, translate and cli cross-module-ref, name-collision) → 7 files, 58 passed.
  - `pnpm vitest run packages/translate/test packages/cli/test packages/tsir/test` → passed (the `pnpm check` vitest run: 204 files, 6479 passed, 3 failed, only the known baseline `tests/differential/evaluate-decision.differential.test.ts`, "fiber.succeedWith is not a function", `../qadi` has effect@4.0.0). `rg -c "expect\(" packages/translate/test | awk` → 953 on main before, 1014 now.
  - `rg -n -e "let leanRoot|currentLeanRoot|withLeanRoot" packages/translate/src packages/cli/src scripts` → no match. Speller deletion check (`declLeanName\(|…|modulePathOf|function declModule|function qualifiedCallee`, excluding `lean-names.ts`) → no match. Id-regex check on `packages/translate/src packages/cli/src/corpus.ts` → no match. `rg -n -e "function |=>" packages/translate/src/layout.ts` → no match. Counts of step 1 (`currentLeanRoot|withLeanRoot|namespacePrefix|declLeanName|refLeanName|valueRef|declRef|moduleOfId|leanModuleSuffix|moduleOfDecl|modulePathOf|declModule`, in `packages/translate/src packages/cli/src scripts`): 108 before, 23 after (all inside `lean-names.ts`, the `layout.ts` shim and `kernel-audit.ts`'s unrelated Lean `declModule`).
  - `rg -n "DEFAULT_LEAN_ROOT" packages/translate/src packages/cli/src` → `lean-names.ts` (definition, `scopeNames`, `namespacePrefix`'s transitional default, the vocabulary), `layout.ts` shim, `index.ts` export, `emit.ts` `translateProgram`, `commands/translate.ts` (`--namespace` default), `commands/drt.ts` (corpus oracle table). See Deviations.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
  - check step 75 (`lake build TsLeanCorpus`) → exit 0.
  - `pnpm check` (log `check-name01.log`) → fails ONLY on the known baseline (3 tests of `evaluate-decision.differential.test.ts`); `pnpm check` stops there, so every `scripts/check-steps/[4-9]*.mjs` was run individually: 49-53, 60, 70-82 → all exit 0 (53 after the `gen-loop-examples.mjs` fix).
  - `node .tasks/tracker.mjs` → validates; its only message is the stale `TRACKER.md` (regenerated on main by the merger).
- Evidence: commits 786552d4 (ids), f36f9f97 (LeanNames) and the review commit; CCR-EL-193.
- Deviations:
  - `backward.ts` changes more than one import: it passes the vocabulary predicate (`scopeNames({}).isVocabulary`) to `withEmissionNames` and uses `idName` in place of two `^t:[^#]*#` regexes (the id-regex deletion check covers `packages/translate/src`). Behaviour is the default root's, as before.
  - Defaults beyond `scopeNames` and the `layout.ts` shim: `namespacePrefix(path, root = DEFAULT_LEAN_ROOT)` (the shim's tests), `translateProgram(program, root = DEFAULT_LEAN_ROOT)` (kept so `widening-flows.test.ts`, claimed by T-FLOW-04, `funs.test.ts` and the loop-example generator need no edit; it is deleted by T-OUT-02), `programFacts` emits under `scopeNames({}).root` (its facts and refusals do not depend on the root), `drt.ts` passes `DEFAULT_LEAN_ROOT` to `oracleTable` (the corpus oracle; the table is root-independent; T-OUT-02 rewrites it). The production entries (`translateModules`, `leanCorpusFiles`, `emitProgram`, `renderModuleOracle`, `oracleFiles`, `oracleTable`) take the root and have no default.
  - `isVocabulary("TsLeanCorpus")` is false under another root, as the task's pitfall states. Before, `EMITTER_VOCABULARY` held the literal and made it vocabulary under every root; the corpus is unaffected and no committed output has a local so spelled.
  - A project the layout refuses is not translated (`translateModules` returns `modules: []` with the `projectRefusals`), preserving that nothing is emitted for it; `ProjectRefused` messages, spans and codes are unchanged.
  - `moduleFiles` is not exported any more, but a private three-path helper stays in `emit.ts` for `ModuleTranslation.files`, whose paths `funs.test.ts` pins (it is not in `touches`): T-OUT-01 deletes the three-file layout (its Deliverables already name `moduleFiles`) and must delete this helper too.
  - Call-site edits (root or names arguments, no assertion touched) in `cross-module-ref.test.ts`, `name-collision.test.ts` and `program.test.ts` (kept-unchanged guards) and in `oracle`, `sourcemap`, `shapes`, `recursive`, `spread-merge`, `wellformed`, `externals`, `shadowing` tests and `support/lean-probe.ts`, none in `touches`, because the root and the names are now required arguments; none is claimed by an open task except via the shared-translator-tests chain VAL-02 → VAL-04 → NAME-01 → OUT-01 (D-10).
  - `scripts/gen-corpus-lean.mjs` and `scripts/gen-loop-examples.mjs` (not in `touches`) pass the root explicitly.
  - The parity half of `lean-names.test.ts` (step 3) was not written, since the old spellers go in the same change; instead the committed corpus's source maps are the independent oracle for every declaration's qualified name.
- Open: no unowned work found. Residuals and their owners: the `layout.ts` shim, `scopeNames` and the private `moduleFiles` helper (T-OUT-01); `moduleIdentity`, `translateProgram`, `oracleTable`'s root argument and the scripts' deep imports (T-OUT-02). `localName` is a pure function of `lean-names.ts` that `loops.ts`, `stmt.ts` and `backward.ts` still import (D-05 keeps block scoping of `locals` in `stmt.ts`; `DeclarationNames.local` serves `funs.ts`/lambdas); T-OUT-01's `DeclarationScope` may carry it.
- Next: after merge the reviewer re-runs the generators (TSIR goldens → Lean corpus → digest; none changes), regenerates `.tasks/TRACKER.md`, and resolves the `spec/README.md` / `008` Change History and revision on rebase (keep both entries; CCR-EL-193).

### 2026-10-04T16:40Z · claude-reviewer-name01 · review → done
- Verdict: **approved** (one in-scope fix and ownership lines added by the reviewer).
- Old-vs-new comparison (old = main @ 5c58afec in a separate worktree, new = this branch; the same front-end TSIR fed to both):
  - Goldens, `leanCorpusFiles` under 8 roots (`TsLeanCorpus`, `MyProj`, `Foo`, `A1`, `Oracle2`, `Corpus_x`, ...) x forward/reverse: 1548 files byte-identical; no `TsLeanCorpus` string appears in any non-default-root output.
  - Synthetic projects x 14 roots x forward/reverse (196 cases): (p1) same basenames in `a/`, `b/`, `a/sub/` with cross-module `v:` constants, calls and types and a declaration named `none`; (p2) vocabulary and keyword names (`some`, `pure`, `Option`, `List`, `TsLean`, `throwJs`, `_root_`, `ε`, `Record_X`, `Union_Y`, `fun`, `def`, `end`, `match`, `$dollar`, `naïve`, `add_1` colliding with an invented name), locals spelled like the root and like emitter helpers, loops; (p3) ten TSL-E510 layouts (`2fa`, `type`, `a-b` vs `aB`, `oracle`, `external`, `a+b`, `myproj/x` under `MyProj`, `lib/tsLean/jsNum`, `m/oracle`); (p6) a module component spelled like the root; handbuilt TSL-E511 cycles (2-cycle, 3-cycle, self-cycle) alone and mixed with a TSL-E510 module; invalid roots (`bad`, `TsLean`, `Option`). All identical: Lean text, source maps, oracle files, `ProjectRefused` (what, codes, messages, spans, order) and root errors. The ONLY differences (20 cases, 160 lines, all in p2 and all containing `TsLeanCorpus`) are the documented one: a user name spelled `TsLeanCorpus` is emitter vocabulary only under the default root (`def TsLeanCorpus'` and `«TsLeanCorpus#0»` under `TsLeanCorpus`, plain under another root). That is sound (nothing the translator emits under another root names `TsLeanCorpus`) and is what the task's Pitfall requires.
  - CLI `translate --namespace` old vs new on p1/p2/p3/p6 x 3 namespaces: stdout, stderr, exit codes and written trees identical (modulo the output path in the summary line and the same documented p2 difference); the refused projects (p3, p6/Foo) exit 2 with the same TSL-E510 text.
  - `oracleTable(modules, root)` is identical under two roots and equal to main's `oracleTable(modules)` (so `drt.ts` passing `DEFAULT_LEAN_ROOT` is sound).
- Hidden-default probe: with a temporary trap (reverted) that throws when `scopeNames` falls back to the default root, `leanCorpusFiles` over the goldens and all synthetic projects under non-default roots never reached it: no production path uses the default root. The remaining default uses are exactly: `scopeNames` (hand-built contexts, also reached through `types.ts` `leanType`'s `ctx.names ?? scopeNames({})` and `emitTypeDecls`' default, test/typeText only), `namespacePrefix`'s default, `translateProgram`'s default (loop-example generator and tests), `programFacts` (root-independent) and `drt.ts` (root-independent table). The last four were not all on the implementer's list (`leanType`/`emitTypeDecls` fallbacks and `namespacePrefix`'s default were): now owned by T-OUT-01 (see below).
- Misuse of `forDeclaration`: the production callers (`emitFunction`/`emitConstant` through `emitProgram`) and every consumer (oracle, source maps, drt, verify, census, check steps) never hit the order guard; the guard is off only for hand-built contexts (`checkOrder: false`).
- Commands (this worktree, rebased on main @ c1a5ef98 first, then re-run after the final rebase, see the merge entry):
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 129 files byte-identical; `scripts/gen-tsir-goldens.mjs --check` → 48 goldens byte-identical; `scripts/check-determinism.mjs --lean` → exit 0 (129 files, 47 source maps); `scripts/check-corpus-sourcemaps.mjs` → exit 0 (47 modules); `scripts/gen-loop-examples.mjs --check` → exit 0 and the output equal to main's; check step 75 (`lake build TsLeanCorpus` + axiom audit) → exit 0.
  - The task's acceptance greps (with `-e` where alternation is used): global root, speller deletion, id-regex deletion, `layout.ts` has no `function`/`=>` → no match; `DEFAULT_LEAN_ROOT` hits as listed above; `expect(` count in `packages/translate/test` 1014 (main 953).
  - New tests (33) and guards (58) pass; `pnpm check` on the rebased branch: vitest 204 files, 6494 passed, 3 failed, ONLY the baseline `tests/differential/evaluate-decision.differential.test.ts` (`fiber.succeedWith is not a function`, `../qadi` effect@4.0.0); `scripts/check-steps/14` and `49`-`82` run individually → all exit 0.
- Findings and fixes by the reviewer:
  - `packages/cli/src/commands/verify.ts` kept a hand parse of declaration ids (`moduleOf`, `id.slice(id.indexOf(":") + 1, id.indexOf("#"))`), outside the acceptance grep's paths. Replaced with `idModule` (`verify.test.ts`, `extract.test.ts` pass; `tsc -p packages/tsconfig.json` clean). Other hand parses of `v:`/`t:` ids found by an `rg` over all packages and scripts: `scripts/gen-tsir-goldens.mjs` `printParity` (now T-OUT-02's, added to its touches and Deliverables); `packages/front/src/{extract.ts,lower/module-init.ts}`, `packages/smt/src/reify.ts` (their own epics, Out of scope).
  - Tests outside `touches` (translate tests and `support/lean-probe.ts`, `cli/test/cross-module-ref.test.ts`): diffed; every change is a root/names argument. In `cli/test/cross-module-ref.test.ts` the unit call of the deleted `leanLayoutProblems` goes through `leanCorpusFiles`/`ProjectRefused`; the expected strings are unchanged. No assertion changed or removed. Their paths, `program.ts`, `drt.ts` and the two generator scripts are now listed in this task's `touches` so the record is truthful.
  - Ownership of the leftovers (nothing rots): the `layout.ts` shim, `scopeNames` and the private `moduleFiles` helper were already T-OUT-01's (acceptance greps); the `namespacePrefix` root default, the `leanType`/`emitTypeDecls` fallbacks, `backward.ts`' `scopeNames` use and `localName`'s importers are now listed in T-OUT-01 Deliverables with an acceptance grep; `moduleIdentity`, `translateProgram`, `oracleTable` and the scripts' deep imports are T-OUT-02's (already explicit).
- Not blocking, noted: `check-corpus-sourcemaps.mjs`' second half now compares a map's names with `LeanNames.ref`, the same function the generator uses; the independent account is the committed corpus (`gen-corpus-lean.mjs --check`) until T-OUT-02 rewrites that half.
