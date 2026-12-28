---
id: D-05
title: "How is the translator restructured around one declaration reference graph, one Lean name environment and per-declaration translation outcomes — one module or several, and in what order?"
status: decided
decided_by: claude-decision-d05
date: 2026-09-30
epics: [REF, NAME, OUT]
adrs: [ADR-EL-002, ADR-EL-004, ADR-EL-012, ADR-EL-013]
reopens:
  - "T-P3-05: backward functions emitted by a standalone v0 emitter (backward.ts) with its own renderer and naming"
  - "spec 004 §ts-lean source maps: the corpus generator merges the emitter's Types/Funs/FunsExternal_Template files and the map is rebuilt from the merged text"
human_gate: null
---

# D-05 — Translator linking: reference graph, Lean names, per-declaration outcomes

## Question

The architecture review (candidates 02, 05, 10) found three concepts of the translator that have no owner:

1. **Who references which declaration.** Six untyped JSON walkers each decide call vs value, local vs module, bare name vs id differently: `collectCallees` (`funs.ts:72`), `declUses` (`funs.ts:233`), `moduleDependencies` (`emit.ts:253`), `scanBody` (`oracle.ts:352`), `collectExtCalls` (`externals.ts:151`) and `sourceLeanNames` (`fresh-names.ts:97`). The in-flight T-P2-55 adds three more: `collectCalleeIds`, `referencedIds` and `declarationReferences`/`typeReferences`.
2. **How a reference is spelled in Lean.** The spelling is spread over `localName`/`leanName`/`declName` (`types.ts`), `mangleIdent` (`names.ts`), `declLeanName`/`refLeanName` (`fresh-names.ts`), a module-global `leanRoot` (`layout.ts:65`), `qualifiedCallee`/`declModule`/`calleeIsLocal` (`expr.ts:1284–1300`), and hand re-spellings in `oracle.ts:448,470`, `sourcemap.ts:145,154` and `cli/src/corpus.ts:269`. Callers must keep an order: `withEmissionNames`, then `declarationNames` on the renamed function, then `reservingFresh` (`funs.ts:147,169,338`).
3. **What happened to each declaration.** The translator does not return it. Callers rebuild it:
   - `sourcemap.ts:105–160` regex-parses `def` lines and `-- TSL-E5xx` comments out of the emitted text.
   - `oracle.ts:393` re-runs the whole emission to learn refusals.
   - `cli/src/corpus.ts:325–368` concatenates the three files, writes the import header (`open TsLean`, which `names.ts` `isPlainLeanIdent` silently assumes) and deep-imports `oracle.ts`.
   - `EmitContext` (`expr.ts:235`; 12 fields, 11 optional on main, 13/12 with T-P2-55's `program?`) is built by hand in 9+ places. Leaving out `modulePath` makes every callee local and unqualified, with no error.

It also found a live soundness bug from bare-name matching. Probed today, 2026-09-30, with hand-built TSIR:

| Probe | main `87316129` | T-P2-55 branch `f339d694` |
|---|---|---|
| `user` calls its own function-typed parameter `k` (`l:k`); module function `k` is refused (TSL-E501) | `user` refused **TSL-E507** "uses k" | **still refused TSL-E507** (`declUses` unchanged) |
| `user` calls its own parameter `f` (`l:f`); module function `f` throws | `user` is a thrower, ε becomes `TsLean.TslValue` | fixed (`collectCalleeIds` skips `l:`) |
| a local lambda named like its enclosing function | spurious `partial_fixpoint` | fixed (id-keyed `callGraph`) |

The implementer cannot decide how many modules the fix needs, where each seam sits, whether the whole program is visible at emission, what happens to `backward.ts`, or how this composes with T-P2-55. Those decide the shape of every task in REF/NAME/OUT, and of the oracle, source-map and census code in `cli`.

## Constraints

- **ADR-EL-002 / ARCHITECTURE §3.** `translate → tsir` only. The translator is a pure, synchronous function of TSIR with no TypeScript and no Lean process. Nothing here adds a dependency.
- **ADR-EL-004.** TSIR is the versioned contract. This decision changes no TSIR schema. Id grammar (`v:<path>#name`, `t:…`, `l:…`, `x:…`) is part of that contract and should be parsed by it.
- **ADR-EL-013.** Generated files stay separate from External and Proof files, and regeneration never touches hand-written files. The shipped generated layout is `<Root>.lean`, `<Root>/<M>.lean`, `<Root>/External.lean`, `<Root>/Shapes.lean`, `<Root>/Oracle.lean` and `<Root>/<M>/Oracle.lean`. The three-file `<M>/Types|Funs|FunsExternal_Template.lean` layout that `translateProgram` returns (`layout.ts` `moduleFiles`) is **not** what ships; `.plan/ARCHITECTURE.md` §2 is stale on this. Moving file assembly into the translator is therefore within ADR-EL-013.
- **ADR-EL-012.** Backward functions for uniquely owned mutated parameters are part of Tier 1. No production path emits one today: front refuses with TSL-E300/E301/E307/E313/E314, the translator with TSL-E501, and `backward.ts` is imported only by `backward.test.ts`.
- **In-flight `.plan` work.** Nothing here may edit a file an in-flight task holds.
  - **T-P2-55** (claimed by claude-impl-p255; branch `tsl/T-P2-55-qualified-references`, status review, CCR-EL-179) already holds `expr.ts`, `emit.ts`, `types.ts`, `unions.ts`, `shapes.ts`, `oracle.ts`, `externals.ts`, `stmt.ts`, `funs.ts`, `fresh-names.ts`, `sourcemap.ts`, `layout.ts`, `cli/src/corpus.ts` and `lean/TsLeanCorpus/**`. It introduces:
    - `ProgramFacts` and `programFacts(modules)`: signatures, constant types and type declarations by id, throwers closed across modules, TSL-E507 closed across modules, TSL-E511 import cycles.
    - `moduleContext`, `translateModules(modules)` with per-module `dependencies`.
    - `valueRef`/`declRef`: every reference qualified by its owning module.
    - `referencedIds`: a serializer-based walk that is total by construction.
    - `leanLayoutProblems(…, root)`.

    **This decision builds on T-P2-55's result and waits for it to merge.**
  - Other open tasks touching these files: T-P2-34 (its goal is met by T-P2-55's `programFacts`), T-P2-51 (touches `backward.ts`), T-P0-27 (touches `sourcemap.ts`, `gen-corpus-lean.mjs`, `check-corpus-sourcemaps.mjs`), T-P5-03b (touches `emit.ts`). D-01 decides how `.tasks` records them; the ordering needs are listed below.
- **Boundaries with the other decisions.**
  - **D-02** owns where coercions go (the `coerceTo` sites). This decision only supplies program-wide signatures by id.
  - **D-03** owns library-call rows (`libCall`, `LIB_CALL_TABLE`, …).
  - **D-04** owns oracle codec generation: `codec()`, `declCodecLines`, what encodes a type, and the codec terms. This decision owns what the oracle reads about declarations (refusals, error types, Lean names, external reach) and all namespace spelling.
  - **D-07** owns how the CLI pipeline composes steps. Its translate step calls the interface defined here.
- **Determinism and byte-identity.** `scripts/gen-corpus-lean.mjs --check` is today's oracle for "no behaviour change". Every pure-refactor step here keeps the corpus (`.lean`, `.sourcemap.json`, oracle files) byte-identical.
- **Never scope down.** Every walker, spelling site and reconstruction the review found is covered below, including T-P2-55's additions.

## Options considered

### Option A — three exported modules that callers compose

- **`ReferenceGraph`**, built once per program and keyed by id. It answers uses, dependencies, throwers across modules, refusal reach, emit order and external reach.
- **`LeanNames`** maps a reference to its spelling. It holds no global state and keeps its ordering rules internal.
- **`translateProgram`** returns `DeclarationOutcome[]`.

`oracle.ts`, `sourcemap.ts`, `cli/corpus.ts`, `drt.ts` and the scripts import the graph and the names directly.

- **Interface:** three public interfaces, about 25 functions.
- **Seam:** at each module.
- **Depth:** each module is deep internally, but the package interface grows. Callers still assemble files, spell module names and read graph facts themselves, which is the current problem in a tidier form. `LeanNames` and `ReferenceGraph` would each have exactly one real caller (the translator's own emission) plus convenience callers that should not need them. By the rule "one adapter = hypothetical seam", those are not real seams.
- **Cost:** medium.
- **Risk:** consumers keep re-spelling names, just through a shared helper. The check script, for example, spells names to verify maps.

### Option B — one "linker" module that owns graph, names and ordering

`link(modules, root) → LinkedProgram` holds the graph, the name environment, emit order and the refusal fixpoint in one implementation. The emitter becomes a pure `emitDeclaration(decl, linked)`. Callers see `LinkedProgram` and the emitted text.

- **Interface:** small.
- **Locality:** one place for "everything about linking".
- **Implementation risk:** graph facts and name spelling change for different reasons and have disjoint invariants. The graph must be id-keyed, total over node kinds and closed across modules. The names must be injective, qualified, clear of vocabulary and clear of fresh names. Fusing them makes one large implementation with no internal seam, so a naming test must build a graph and vice versa.
- **Outcomes:** still not modelled. `emitDeclaration` returns text, and file assembly stays with callers.
- **Cost:** medium to high.

### Option C — a resolution pass that annotates TSIR ("resolved TSIR")

A pass rewrites every reference node into `{ ref, target, lean: "<Root>.M.x", edge: "call"|"value"|… }` before emission. The emitter prints pre-spelled names, and graph facts are attached to declarations.

- **Depth:** the pass is deep, and the emitter becomes trivially simple about names.
- **Cost:** it creates a second IR shape (a TSIR variant with annotations) that every TSIR walker in the translator must learn. Each new TSIR node kind must be handled in both the pass and the emitter. Fresh names depend on per-declaration scopes that the pass would have to model as well. It duplicates the contract ADR-EL-004 made the single one.
- **Cost:** high.
- **Risk:** drift between annotated and plain TSIR.

### Option D (chosen) — Option B's external interface, Option A's decomposition as internal seams

- **External interface:** one entry, `translate(modules, { root }) → Translation`. `Translation` carries every generated file, every declaration's outcome, every module's Lean identity and imports, the project refusals (TSL-E510/E511) and the oracle dispatch table.
- **Internal modules:** three, each with its own invariants, behind internal seams that are not exported from the package:
  - `program.ts`: the **program index and reference graph**.
  - `lean-names.ts`: the **Lean name environment**.
  - `translation.ts`: emits each declaration once, links the results and assembles the files.
- **The emitter:** `expr.ts`, `stmt.ts`, `funs.ts` and the type-declaration half of `emit.ts` become the per-declaration emitter. It receives a `DeclarationScope` whose fields are all required.

## Decision

**Option D.** Concretely:

1. **One external interface.** `@ts-lean/translate` exports `translate`, `leanRootProblem` (CLI flag validation), the source-map functions (`buildSourceMap` taking a `Translation`, `renderSourceMap`, `verifySourceMap`, `summarize`) and the outcome types. It stops exporting:
   - `translateProgram`, `translateModules`, `emitFunctions`, `emitTypeDecls`, `emitFunction`, `moduleRefusals`, `programFacts`, `moduleContext`;
   - `mutualGroups`, `callGraph`, `throwingFunctions`, `errorTypeName`, `moduleDependencies`;
   - `withLeanRoot`, `currentLeanRoot`, `namespacePrefix`, `moduleNamespace`, `moduleFiles`;
   - `declName`, `leanName`, `localName`, `declLeanName`, `refLeanName`, `valueRef`, `declRef`;
   - `oracleFiles`, `oracleTable`;
   - `EmitContext`.

   No package or script deep-imports `packages/translate/src/*`. Today `cli/corpus.ts`, `cli/commands/drt.ts`, `scripts/check-corpus-sourcemaps.mjs` and `scripts/gen-loop-examples.mjs` do.
2. **The whole program is always the unit.** A single-module translation is a one-module program. The optional `program?: ProgramFacts` path and every per-module fallback are deleted: `throwingFunctions(module)` without facts, the per-module TSL-E507 closure in `emitModule`, and `callGraph`/`bodyCallsSelf` over one module. Each fact has one computation.
3. **The reference graph (`program.ts`).**
   - **Construction:** built once per `translate()` call, without emitting anything. It enumerates references by id with one enumeration that is total by construction: T-P2-55's serializer-based `referencedIds`, extended with an edge kind (`call`, `value`, `type`, `object`, `variant`, `external`).
   - **Throwers:** closed across modules over `call` and `value` edges. A function read as a value carries its error type into the reader.
   - **Refusals:** TSL-E507 and TSL-E511 are closed as a fixpoint by id over the local refusals the single emission reports. Refusals are visited in id order, whatever the module order.
   - **Imports:** a module's imports are the owners of the references its emitted declarations make; refused declarations contribute nothing.
   - **Other answers:** emit order (callee-first strongly connected components, with a recursion flag), external reach, and each module's external uses.
   - **Bare names:** matching by bare name is removed everywhere.
   - **Future adoption:** if D-02 moves a total typed TSIR walker into `@ts-lean/tsir`, the graph switches its internal enumeration to it without an interface change.
4. **The Lean name environment (`lean-names.ts`).**
   - **Construction:** built from the program index and the root. The module-global `leanRoot`, `withLeanRoot` and `currentLeanRoot` are deleted.
   - **What it owns:**
     - Lean module and file identity of every TS module. This absorbs `layout.ts` `moduleNamespace` and `cli/corpus.ts` `leanModuleSuffix`.
     - `layoutProblems()`, which is TSL-E510. It moves from `cli/corpus.ts` `leanLayoutProblems` to the translator, where spec 008 already registers it.
     - Namespace spelling for the module, oracle, External and Shapes namespaces.
     - Declaration-site names (`site`) and fully qualified references (`ref`). These absorb `declLeanName`, `refLeanName`, `valueRef`, `declRef`, `declName` and `qualifiedCallee`.
     - `forDeclaration(id)`, which returns the declaration's renamed TSIR (`scoped-names.ts`), its reserving fresh supply (`fresh-names.ts`) and the names it handed out.
   - **Internal seams:** `mangleIdent` (`names.ts`), `scoped-names.ts` and `lean-tokens.ts` stay, unchanged in behaviour. `types.leanName`, a pure pass-through, is deleted.
   - **Checked ordering:** the fresh counter stays per module, as today, so the corpus stays byte-identical. `forDeclaration` enforces the "once per declaration, in emission order" invariant by throwing an internal error, instead of relying on callers.
   - **Id parsing:** parsing a module path or name out of an id moves to `@ts-lean/tsir` (`idModule`, `idName`), the owner of the id grammar. This replaces `moduleOfId`, `declModule`, `localName`'s regexes, `modulePathOf` and the `/^v:([^#]*)#/` copies in the translator and `cli/corpus.ts`. Other packages' id parsers adopt it under their own decisions (D-04, D-06, D-08).
5. **Outcomes and assembly (`translation.ts`).**
   - **Single emission:** each declaration is emitted **exactly once** per `translate()` call. Today `programFacts` emits every module to learn refusals, `translateModules` emits again, and `oracleFiles` recomputes `programFacts` and emits a third time.
   - **Linking and assembly:** the local results go to `graph.link()`. The final outcome of each declaration is either its emitted text or its registered refusal. The translator then assembles each module file itself: import header, `open TsLean`, the namespace block, types, then definitions in emit order with `mutual` blocks. That puts the header next to the naming rules that assume it.
   - **Recorded facts:** outcomes record each declaration's Lean name, its 1-based line in its module file (known at assembly, never regex-found), error type, recursion flag, the names its supply invented and, for TSL-E507/E511, the id that caused the refusal.
   - **Oracle and three-file layout:** the oracle dispatch table and oracle files are generated from the `Translation` internals, so no second fact computation or re-spelling happens. The three-file `moduleFiles` layout is deleted.
6. **`EmitContext` becomes the internal `DeclarationScope`**, and every field is required.
   - `resultName` is deleted (nothing sets it); `__result` is spelled by `LeanNames`.
   - `generated` is deleted; the invented names are in the outcome.
   - `modulePath`, `fnSigs`, `constants` and `throwers` are replaced by the program index and the declaration's names.
   - No test builds a scope by hand: one test helper goes through `translate()`.
7. **`backward.ts` is deleted, together with `backward.test.ts`.** It is a second emitter with a third naming scheme: unmangled `def ${fn.name}`, non-injective `Thrown_` names (T-P2-51), and its own expression renderer that shares nothing with `emitExpr`. It has no production caller. The backward-function capability of ADR-EL-012 will be built as a mode of the main emitter on top of `DeclarationScope`/`LeanNames`/outcomes. The NAME task that deletes the file must file a `.plan` task for it (lane translate/P3). That task's acceptance must include `backward.test.ts`'s semantics: result/updated-parameter tuple, caller rebinding, post-state on the throw path. It is gated on the front-end admitting a uniquely owned mutated parameter (T-P3-10, T-P0-48). The ADR is unchanged; only its v0 implementation changes, so there is no human gate.

## Rationale

- **Depth.** Callers learn one function and one result type. Today they learn 30+ exported functions, one hidden global, a call-order rule and a 12-field context whose optional fields change behaviour silently. The graph, the names and the assembly concentrate behind that small interface.
- **Locality.**
  - Every bug class the review traced (bare-name use, unqualified reference, missing import, per-module-only closure, header assumption, map drift from text) gets exactly one owner.
  - Option A would have kept the spelling in callers: the oracle, the source map, the census, the scripts.
  - Option B fuses two unrelated invariant sets.
  - Option C duplicates the IR.
- **Seam placement.** The only real seam is the package interface. Its two real callers are the CLI corpus/verify/translate path and the DRT oracle table, plus tests. The graph and the names each have one real caller, the translation. So they are internal seams, which the design vocabulary allows to have their own tests, but they are not exported.
- **Soundness.** Id-keyed edges remove bare-name collisions. Required scope fields remove the silent default of an omitted `modulePath`/`throwers`. Line numbers known at assembly remove the regex-mapping failure mode. Single emission removes three emissions that could disagree once state, such as the fresh counter, is involved.
- **Cost control.** Every step except the bug fix is a pure refactor with a byte-identical corpus. It builds directly on T-P2-55's `programFacts`/`translateModules`/`valueRef`/`declRef`, which already solve the cross-module half: qualification, imports, cross-module TSL-E507, import cycles.

## Interface sketch

```ts
// ── External interface: packages/translate/src/index.ts (after OUT) ─────────
export function translate(modules: readonly TsirModule[], options?: TranslateOptions): Translation
export function leanRootProblem(root: string): string | null           // CLI flag validation (unchanged)
export function buildSourceMap(t: Translation, module: string, front: FrontFacts): ModuleSourceMap
export { renderSourceMap, verifySourceMap, summarize }                   // unchanged
export type { Translation, ModuleOutcome, DeclarationOutcome, ProjectRefusal, OracleEntry, TranslatorCode }

export interface TranslateOptions {
  /** Root namespace of the generated tree; default "TsLeanCorpus". Invalid → throws (leanRootProblem). */
  readonly root?: string
}

export interface Translation {
  readonly root: string
  /** TSL-E510 (layout) and TSL-E511 (type-declaration-only import cycles), located by module.
   *  Non-empty ⇒ `files` is empty and `declarations` is empty. */
  readonly projectRefusals: readonly ProjectRefusal[]
  /** Every generated file, by path under the Lean source root: `<Root>.lean`, `<Root>/<M>.lean`,
   *  `<Root>/External.lean`, `<Root>/Shapes.lean`, `<Root>/Oracle.lean`, `<Root>/<M>/Oracle.lean`.
   *  Byte-identical to today's corpus for the same modules and root. */
  readonly files: Readonly<Record<string, string>>
  readonly modules: ReadonlyMap<string /* TS module path */, ModuleOutcome>
  /** Every module-level function, constant and type declaration, by TSIR id. */
  readonly declarations: ReadonlyMap<string, DeclarationOutcome>
  /** The DRT dispatch table (codec half: D-04). */
  readonly oracle: readonly OracleEntry[]
}

export interface ModuleOutcome {
  readonly path: string                 // TS module path
  readonly lean: string                 // `<Root>.<M>` (Lean module name = namespace)
  readonly file: string                 // `<Root>/<M>.lean`
  readonly imports: readonly string[]   // TS module paths it imports, sorted
}

interface OutcomeBase {
  readonly id: string
  readonly module: string
  readonly kind: "function" | "constant" | "type"
  /** 1-based line in the module file: the declaration's first line, or its refusal line. */
  readonly leanLine: number
}
export type DeclarationOutcome =
  | (OutcomeBase & {
      readonly status: "emitted"
      readonly lean: string                                                 // fully qualified Lean name
      readonly errorType?: "generic" | "opaque" | { readonly declared: TsirType } // functions
      readonly recursive?: boolean                                          // emitted with partial_fixpoint
      readonly invented: readonly string[]                                  // fresh names handed out
    })
  | (OutcomeBase & {
      readonly status: "refused"
      readonly code: TranslatorCode
      readonly detail: string
      readonly because?: string        // TSL-E507 / TSL-E511: the id whose refusal or cycle caused this one
    })

// ── Internal seam 1: packages/translate/src/program.ts (REF) ────────────────
export function indexProgram(modules: readonly TsirModule[]): ProgramIndex
export interface ProgramIndex {
  readonly modules: readonly TsirModule[]                       // sorted by path (determinism)
  declaration(id: string): IndexedDeclaration | undefined       // kind, owner module, TSIR node, signature / type
  references(id: string): readonly Reference[]                  // total: every id the declaration's TSIR names
  emitOrder(module: string): readonly EmitGroup[]               // callee-first SCCs, source-order ties
  throws(fn: string): boolean                                   // closed over call+value edges, across modules
  reachesExternal(fn: string): boolean
  externalUses(module: string): readonly ExternalUse[]
  /** Close the emission's local refusals: TSL-E507 over uses and TSL-E511 over import cycles, by id, in id order. */
  link(local: ReadonlyMap<string, LocalRefusal>): Linked
}
export interface Reference { readonly target: string; readonly edge: "call" | "value" | "type" | "object" | "variant" | "external" }
export interface EmitGroup { readonly members: readonly string[]; readonly recursive: boolean }
export interface Linked {
  refusal(id: string): Refusal | undefined
  imports(module: string): readonly string[]                    // owners of the references of emitted declarations
  readonly typeOnlyCycles: readonly (readonly string[])[]       // → project-level TSL-E511
}

// ── Internal seam 2: packages/translate/src/lean-names.ts (NAME) ────────────
export function leanNames(index: ProgramIndex, root: string): LeanNames
export interface LeanNames {
  readonly root: string
  layoutProblems(): readonly ProjectRefusal[]                   // TSL-E510
  module(path: string): { readonly lean: string; readonly file: string }
  oracleModule(path: string): string
  readonly external: string                                     // `<Root>.External`
  readonly shapes: string                                       // `<Root>.Shapes`
  site(id: string): string                                      // unqualified declaration-site name
  ref(id: string): string                                       // fully qualified reference (value or type)
  /** Once per declaration, in emission order (throws otherwise): the module's counter is shared. */
  forDeclaration(id: string): DeclarationNames
}
export interface DeclarationNames {
  readonly source: TsirFunction | TsirConstant                  // locals renamed (scoped-names)
  local(id: string): string
  fresh(base: string): string                                   // reserving supply (fresh-names)
  readonly invented: ReadonlySet<string>
}

// ── Internal: the emitter's scope (replaces EmitContext; every field required) ─
interface DeclarationScope {
  readonly program: ProgramIndex
  readonly lean: LeanNames
  readonly names: DeclarationNames
  readonly errName: string                                      // "ε" or the declaration's error type
  readonly thrownType: TsirType | null
  readonly resultType: TsirType
  readonly locals: Map<string, TsirType>                        // block scoping stays inside stmt.ts
}

// ── @ts-lean/tsir (id grammar owner) ────────────────────────────────────────
export function idModule(id: string): string | null   // `v:`/`t:`/`x:` → module path
export function idName(id: string): string            // the declaration / local name part
```

Error modes of `translate`:
- An invalid root throws, as today.
- A malformed program (an unknown TSIR node kind) throws an internal error, as today.
- A layout or type-only import cycle is returned as `projectRefusals`. `cli` converts it to `ProjectRefused`; it is not thrown.
- Every declaration refusal is an outcome and never an exception.
- *(2026-12-28, T-P6-464.)* Exceptions stay reserved for broken invariants. From T-P6-464 on, one that is met while a function or a constant is emitted reaches no further than that declaration: it is its refusal `TSL-E599`, which no command passes over in silence. One met anywhere else ends the run, as before.

Performance: one indexing pass, one emission per declaration, one fixpoint.

## Consequences for the plan

**Prerequisite for every task below.** T-P2-55 is `done` (merged). Each task re-reads the merged `funs.ts`/`emit.ts`/`fresh-names.ts`/`types.ts`, because names such as `programFacts`, `moduleContext`, `valueRef` and `declRef` may change in review. Task ids follow D-01's scheme; the names here are provisional.

| # | Task | Size | Depends on | Delivers | Deletes |
|---|---|---|---|---|---|
| **REF-1** (bug) | Id-keyed use closure | S | T-P2-55 | The per-module TSL-E507 closure keyed by id (a callee `l:k` is never a module declaration). Regression tests at the translation interface for all three probes above: E507 collision (fails on main and on T-P2-55 today), thrower collision, `partial_fixpoint` collision. Each also has a two-module variant. | `declUses` |
| **REF-2** | Program index and reference graph | L | REF-1 | `program.ts`. Every caller reads the graph. Single emission: `programFacts` no longer emits; local refusals come from the one emission. `program?` becomes required. Corpus byte-identical. | Everything else in the Graph row of the table below |
| **NAME-1** | Lean name environment | L | REF-2 | `lean-names.ts`; `idModule`/`idName` in `@ts-lean/tsir`; TSL-E510 moved into the translator. `oracle.ts`, `sourcemap.ts` and `scripts/check-corpus-sourcemaps.mjs` spell nothing; they read `LeanNames` until OUT hands them outcomes. Corpus byte-identical. | Everything in the Names row of the table below |
| **NAME-2** | Delete the dormant backward emitter | S | NAME-1; T-P2-51 not in flight | `.plan` task filed for backward functions on the main emitter (ADR-EL-012), with `backward.test.ts`'s semantics as its acceptance. T-P2-51's `backward.ts` half marked moot. | `backward.ts`, `backward.test.ts` |
| **OUT-1** | `translate()` and outcomes | L | NAME-2 | `translation.ts`, `Translation`, file assembly (header, imports, namespace, `mutual`), `DeclarationScope`. The package index exports only the interface above. Tests migrated to `translate()` or one helper, `test/support/translate-one.ts`, that wraps an expression, statement list, function or module. `name-capture.test.ts` reads `outcome.invented`. Corpus byte-identical. | See "Tests" below |
| **OUT-2** | Consumers read outcomes | M | OUT-1 | Details listed after this table. Spec 004 (source maps built from outcomes; the translator writes the module file) and `.plan/ARCHITECTURE.md` §2 are updated, with a CCR. | See the list after this table |

**OUT-2 in detail:**
- `buildSourceMap` is built from outcomes. It no longer scans refusal comments or uses the `findDeclLine` regex.
- `check-corpus-sourcemaps.mjs` verifies each map against the Lean text using outcomes and spells nothing.
- `cli/src/corpus.ts` `leanCorpusFiles` becomes `translate()` → `ProjectRefused` conversion, plus source maps from outcomes and front manifest rows. It loses its header, import and assembly code and its `oracleFiles`/`withLeanRoot`/`leanModuleSuffix` imports.
- `cli/src/commands/drt.ts` reads `translation.oracle`.
- `cli/src/commands/verify.ts` uses the module identity from `Translation`, not `leanModuleSuffix`.
- `scripts/gen-loop-examples.mjs` calls `translate()`.
- No deep imports of `translate/src/*` remain; a grep gate enforces it.

**What REF-2 and NAME-1 move or delete:**

| Area | Items |
|---|---|
| Graph (REF-2) | `collectCalleeIds`, `callGraph`, `mutualGroups`, `bodyCallsSelf`, both `throwingFunctions` paths, `referencedIds`, `declarationReferences`, `typeReferences`, `cyclicComponents`, the closures in `programFacts`, `moduleDependencies`, `oracle.ts` `scanBody`/`externalReach`/`translatorRefusals`/`thrownOf`'s per-call closure, `externals.ts` `collectExtCalls` |
| Names (NAME-1) | `withLeanRoot`, `currentLeanRoot`, `leanRoot`, `namespacePrefix`, `moduleNamespace`, `moduleFiles`, `types.leanName`, `declLeanName`/`refLeanName`/`valueRef`/`declRef`/`declName` as exported spellers, `qualifiedCallee`/`declModule`/`calleeIsLocal`, `moduleOfId`, the `oracle.ts` `${prefix}.${declLeanName(…)}` re-spellings and `codecName` qualification, the `sourcemap.ts` `${prefix}.${name}` spellings, `cli/corpus.ts` `leanModuleSuffix`/`leanLayoutProblems`/`pascal`, `sourceLeanNames`/`declarationNames`/`reservingFresh`/`generatedFor` as exported functions (they become internals of `forDeclaration`) |

**Order:** T-P2-55 → REF-1 → REF-2 → NAME-1 → NAME-2 → OUT-1 → OUT-2.

The chain is strictly sequential, because every step touches `funs.ts`, `emit.ts`, `fresh-names.ts` and `oracle.ts`. REF-1 can land alone and first, because it is the live soundness bug. Other epics that touch the same files must be sequenced around this chain by D-01/the tracker:
- D-02's coercion work in `expr.ts`/`stmt.ts`;
- D-03's rows in `expr.ts`;
- D-04's codecs in `oracle.ts`/`stmt.ts`;
- D-07's CLI steps in `corpus.ts`/`verify.ts`/`drt.ts`.

The recommendation is that those land either before REF-2 or after OUT-1, never interleaved inside REF-2…OUT-1. OUT-1 is the point after which they code against `translate()`.

**Tests (replace, don't layer).**

*New tests at the interface (`translate()`):*
- the three collision probes, each in same-module and cross-module form;
- the T-P2-55 two-module tests, retargeted: qualification, silent-wrong-constant, imports by reference kind, cross-module TSL-E507, TSL-E511 at both levels;
- determinism under reversed module order;
- outcome completeness: every TSIR declaration has exactly one outcome, and every emitted outcome's `leanLine` holds its `site` name;
- the root option: the old `withLeanRoot` cases become `translate(…, { root })` cases;
- TSL-E510 cases moved from `cli/test` to `translate/test`;
- an internal-seam counter asserting one emission per declaration;
- a `forDeclaration` misuse test (internal seam).

*Existing tests that become waste and are rewritten against `translate()` or deleted:*
- `funs.test.ts` direct calls of `mutualGroups`/`throwingFunctions`/`moduleRefusals`/`errorTypeName`/`emitFunctions`;
- `wellformed.test.ts` `moduleDependencies`/`throwingFunctions` cases;
- `names.test.ts` `withLeanRoot` cases;
- `sourcemap.test.ts` cases that build a map from hand-written Lean text (the tamper test becomes "verifySourceMap rejects a map whose line does not hold its name");
- the `emitTypeDecls`/`emitFunctions` harnesses in `recursive`, `shapes`, `spread-merge`, `alias-groups`, `wellformed` and `lean-probe`;
- every test that builds an `EmitContext` by hand (`expr`, `stmt`, `local-callee`, `null-undef`, `truthiness`, `externals`, `libconst-rows`, `name-capture`, `funs`, `recursive`, `shapes`, `spread-merge`, `wellformed`, `test/support/lean-probe.ts`). Their assertions are kept and routed through `translate-one.ts`. The implementer records the assertion count before and after, and it must not drop.
- `backward.test.ts` is deleted in NAME-2; its semantics move to the filed `.plan` task.

Tests that spawn `lake` (Node-vs-Lean) keep their assertions and switch their input construction to `translate()`.

**Spec, ADR and CCR impact.**
- **No ADR change.** ADR-EL-012's capability is kept; only its dormant v0 file goes. ADR-EL-013 is honoured.
- **Spec 004** changes (the translator writes the module file; maps come from outcomes). **Spec 008** changes only in wording: the TSL-E510 implementer is the translator, where it is already registered. **`.plan/ARCHITECTURE.md` §2** layout line is fixed. Each of these is a CCR in OUT-2, or in NAME-1 for spec 008.
- No new diagnostic codes, and no TSIR version change.

## Migration path

1. **Wait for T-P2-55 to merge.** Rebase and re-read its final code. REF-1 then replaces `declUses` with the id-keyed references T-P2-55 already computes. The three regression tests go in first, failing on the unfixed code for the E507 probe; the thrower and fixpoint probes pass on T-P2-55. Then the gates: `pnpm check`, corpus `--check` (byte-identical).
2. **REF-2: introduce the graph alongside the old code.**
   - Add `program.ts` (`indexProgram`) and route one consumer at a time: `emit order` → `throws` → `link` → `imports` → oracle `reachesExternal` → External uses. Delete each replaced walker in the same commit as its last caller.
   - Then make `program` required and delete the per-module paths.
   - Then switch to single emission: `programFacts`' emission loop goes, local refusals are collected from the one emission, and `oracleFiles` takes the computed facts through a temporary internal parameter until OUT-1.
   - Byte-identical corpus after each commit.
3. **NAME-1: introduce the names alongside the old spellers.**
   - Add `idModule`/`idName` to `@ts-lean/tsir` (with tests there) and replace the regex copies.
   - Add `lean-names.ts` and thread `LeanNames` through the scope in place of the global root. Move `withLeanRoot` callers (`leanCorpusFiles`, the translate command, `verify --project`) to pass `root`, then delete the global.
   - Route `oracle.ts`, `sourcemap.ts` and the check script through `LeanNames`.
   - Move `leanLayoutProblems` into `LeanNames.layoutProblems()`; `cli` converts its result.
   - Byte-identical.
4. **NAME-2.** Confirm with a grep that `backward.ts` has no caller. File the `.plan` task. Delete the file and its test. Record the T-P2-51 interaction in both task files.
5. **OUT-1.**
   - Add `translation.ts` and `translate()`, and have `leanCorpusFiles` call it, with header and imports now produced by the translator. Byte-identical.
   - Convert `EmitContext` to `DeclarationScope`, one field at a time, making each required. Delete `resultName` and `generated`.
   - Migrate tests file by file to `translate-one.ts`, keeping the assertion count.
   - Remove the old exports from `index.ts`.
6. **OUT-2.**
   - Rebuild `buildSourceMap` from outcomes, then delete the text parsing. The corpus `.sourcemap.json` stays byte-identical.
   - Switch the check script, `drt.ts`, `verify.ts` and `gen-loop-examples.mjs`.
   - Add the deep-import grep gate.
   - Update spec 004 and ARCHITECTURE §2 with a CCR.

## Verification

- **Soundness regressions:** the E507 collision probe fails before REF-1 and passes after. The thrower and `partial_fixpoint` probes and all T-P2-55 cross-module tests pass throughout.
- **Behaviour preserved:** `node scripts/gen-corpus-lean.mjs --check` is byte-identical after every commit of REF-2, NAME-1, NAME-2, OUT-1 and OUT-2 (Lean, source maps and oracle files). `pnpm check` exits 0 after each task. Theorem counts are unchanged (PROVEN before = after).
- **Structural gates** (grep, run in each task's acceptance):
  - `Object.values(view)` / JSON walks over TSIR in `packages/translate/src`: only in `program.ts`'s enumeration.
  - `currentLeanRoot|withLeanRoot|namespacePrefix|declLeanName|refLeanName|valueRef|declRef|moduleOfId|leanModuleSuffix` outside `lean-names.ts`: 0 hits.
  - `/\^v:\(\[\^#\]\*\)#/`-style id regexes in `translate/src` and `cli/src/corpus.ts`: 0 hits.
  - `fresh: (` in `packages/translate/test`: 0 hits (no hand-built scope).
  - `translate/src/` imported from `packages/cli`, `packages/drt` or `scripts`: 0 hits.
  - `findDeclLine|REFUSAL_COMMENT` in `sourcemap.ts`: 0 hits.
- **Single emission:** an internal-seam counter shows one emitter entry per declaration on the full corpus. `gen-corpus-lean.mjs` wall time before and after is recorded in the OUT-1 handoff (expected to drop, from three emissions to one).
- **Outcome completeness:** a test over the full corpus checks that every TSIR declaration has exactly one outcome, each emitted `leanLine` holds `site(id)`, each refusal line holds its code, and each `because` names a refused or cyclic declaration.

## Open risks

- **T-P2-55 changes in review.** Mitigation: every task in this chain starts by re-reading the merged code; the decision relies on T-P2-55's behaviour (qualified references, program-wide closure, import-cycle refusals), not on its function names.
- **Hidden order dependence in the per-module fresh counter.** Single emission must hand out names in exactly today's order: constants in source order, then functions in emit order, per module. Mitigation: byte-identical corpus at every commit, plus `forDeclaration`'s order check.
- **Test migration loses coverage.** About 15 files build contexts by hand. Mitigation: file-by-file migration with assertion counts recorded before and after in the handoff; no assertion is deleted unless it becomes a type error, and each such case is listed.
- **Collisions with D-02, D-03, D-04 and D-07 on `expr.ts`, `stmt.ts`, `oracle.ts` and `cli/corpus.ts`.** Mitigation: those epics land before REF-2 or after OUT-1, enforced in the tracker via `depends_on` and touches overlap.
- **T-P0-27 (type-declaration spans) and T-P5-03b (Effect translate) touch `sourcemap.ts`/`emit.ts`.** If they land first, OUT absorbs them. If after, they code against `translate()`. The tracker must not let them run concurrently with OUT-1/OUT-2.
- **ADR-EL-012 capability gap.** After NAME-2 the codebase has no backward emitter until the filed `.plan` task lands. Mitigation: no production path used it; the front and the translator refuse every such function loudly (TSL-E3xx/E501). The filed task carries the old test's semantics as acceptance.
- **Serializer-based enumeration is total but untyped.** A new TSIR field holding an id under a new key name would be missed. Mitigation: the enumeration lists the id-carrying keys in one place, with a guard test that sweeps every TSIR node kind (the tsir schema) for string fields matching the id grammar. If D-02 lands a typed total walker in `@ts-lean/tsir`, the graph adopts it.
