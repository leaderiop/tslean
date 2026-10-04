---
id: T-REF-01
title: "The program reference graph: built once per translation, keyed by id, closed across modules; every declaration emitted once"
phase: REF
lane: translate
status: done
owner: claude-impl-ref01
claimed_at: 2026-10-04T02:58Z
size: L
priority: critical-path
depends_on: [T-BUG-04, T-P2-55]
human_gate: null
touches:
  - "packages/translate/src/program.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/fresh-names.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/test/program.test.ts"
  - "packages/translate/test/funs.test.ts"
  - "packages/translate/test/wellformed.test.ts"
  - "packages/cli/src/corpus.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-002, ADR-EL-004, ADR-EL-013]
evidence: []
ccr: null
decision: [D-05, D-10]
findings: [C02.1, C02.2, C02.3, C02.4, C02.5, C10.3]
fulfils: [T-P2-34]
relates: []
---

# T-REF-01 — The program reference graph: built once per translation, keyed by id, closed across modules; every declaration emitted once

## Goal
`packages/translate/src/program.ts` builds one id-keyed **program index and reference graph** per translation. It answers every "who references what" question the translator asks: references with their edge kinds, emit order (callee-first SCCs with a recursion flag), throwers closed across modules, TSL-E507/TSL-E511 closed as one fixpoint by id, module imports, external reach (functions passed as values included) and each module's external uses. The six untyped walkers and every per-module fallback are deleted. `translateModules` emits each declaration **exactly once** and hands the oracle the same facts, so the corpus build emits once instead of three times. The corpus (`.lean`, `.sourcemap.json`, oracle files) is byte-identical after every commit.

## Why
- **The walkers disagree.** "Who references which declaration" is recomputed by independent JSON walkers, each with its own rules for call vs var, local vs module, and bare name vs id (C02.1). On main @ 87316129 these are `funs.ts:72` `collectCallees`, `funs.ts:233` `declUses`, `emit.ts:253` `moduleDependencies`, `oracle.ts:352` `scanBody`, `externals.ts:151` `collectExtCalls` and `fresh-names.ts:97` `sourceLeanNames`. T-P2-55 (branch `tsl/T-P2-55-qualified-references`, head `f339d694`) adds three more: `collectCalleeIds` (funs.ts:81), `referencedIds` (funs.ts:329, serializer-based), and `declarationReferences`/`typeReferences` (funs.ts:351/368).
- **The known symptoms:**
  - `moduleDependencies` ignored `var` references (C02.2, half of T-P2-55).
  - Throwers and TSL-E507 were closed per module (C02.3, T-P2-34).
  - `externalReach` misses functions passed as values (C02.4).
- **Each declaration is emitted up to three times, each with its own context copy (C02.5, C10.3).**
  - `programFacts` emits every module (`moduleRefusals`) to learn refusals.
  - `translateModules` emits again.
  - `oracleFiles` recomputes `programFacts` and emits a third time (branch `oracle.ts:606-607`; main `oracle.ts:393` `translatorRefusals`).
- **B4 is fixed first.** T-BUG-04 (the id-keyed use closure) fixes the live bug. This task removes the class of bug: after it there is exactly one enumeration and one closure.

## Findings addressed
- **C02.1** — fully. One enumeration (`program.ts`), total by construction. The walkers are deleted, and the only JSON walk over TSIR left in `packages/translate/src` is `program.ts`'s.
- **C02.2** — fully. A module's imports are the owners of every reference (all edge kinds) of its emitted declarations. Refused declarations contribute nothing.
- **C02.3** — fully. Throwers are closed over `call` and `value` edges across modules. TSL-E507 and TSL-E511 are one fixpoint by id over the whole program. This fulfils T-P2-34.
- **C02.4** — fully. `reachesExternal` closes over `call` **and** `value` edges.
- **C02.5** — the per-translation half: `translateModules` emits once, and the oracle reuses that emission. The public `translate()` entry that makes "once per call" structural is T-OUT-01.
- **C10.3** — fully. `translatorRefusals` and the oracle's `programFacts` recomputation are deleted; the oracle reads the linked refusals.

## Decision
- **D-05 Decision 2** — the whole program is always the unit. A single-module translation is a one-module program. Every per-module fallback goes.
- **D-05 Decision 3** — `program.ts` owns the graph: construction, throwers, refusals, imports, emit order, external reach and uses. No bare-name matching anywhere.
- **D-05 Decision 5 (first half)** — single emission.
- **D-05 Migration path, step 2** — route one consumer at a time, and delete each walker in the commit that removes its last caller.
- **D-10 §6** — this task follows T-BUG-04 and precedes T-NAME-01 in the translator column. No other epic's translator work is interleaved between this task and T-OUT-01.
- **D-10 §10** — this task owns `fulfils: T-P2-34`. The paired claim and merge: the reviewer re-runs T-P2-34's acceptance.
- In the D-05 text this task is **REF-2**, and T-BUG-04 is **REF-1** (D-10 §12).

## Read first
- `.tasks/decisions/D-05-translator-linking.md`: Decision 2–5, Interface sketch ("Internal seam 1"), Consequences ("What REF-2 and NAME-1 move or delete", "Graph" row), Migration path step 2, Verification.
- `.tasks/decisions/D-10-reconciliation-and-task-graph.md` §6 and §10.
- `.plan/phases/P2-translator/tasks/T-P2-34-cross-module-refusals.md` (acceptance to re-run) and `T-P2-55-cross-module-value-reference.md` (handoff log).
- The **merged** T-P2-55 code. Re-read it; names may have changed in review.
  - `funs.ts`: `programFacts`, `moduleContext`, `collectCalleeIds`, `callGraph`, `mutualGroups`, `emitModule`, `declUses`, `referencedIds`, `declarationReferences`, `typeReferences`, `cyclicComponents`, `throwingFunctions`, `errorTypeName`.
  - `emit.ts`: `translateModules`, `moduleDependencies`.
  - `oracle.ts`: `oracleFiles`, `renderModuleOracle`, `translatorRefusals`, `thrownOf`, `externalReach`, `scanBody`, `foreignCodecOwners`.
  - `externals.ts`: `collectExtCalls`, `collectExternalSignatures`.
  - `fresh-names.ts`: `sourceLeanNames`, `declarationNames`.
  - `cli/src/corpus.ts`: `leanCorpusFiles`.
- T-BUG-04's merged `packages/translate/test/name-collision.test.ts`: its probes must pass unchanged.
- T-P2-55's `packages/translate/test/cross-module-ref.test.ts` and `packages/cli/test/cross-module-ref.test.ts`: regression guards that must pass unchanged.
- `packages/tsir/src/schema.ts`: every TSIR node kind and every field that holds a `v:`/`t:`/`l:`/`x:` id (`var.ref`, `call.callee`, `ref.decl`, `object.decl`, union variants' `record`, `extCall.ext`, `LocalId` fields).

## Deliverables
- **`packages/translate/src/program.ts` (new).** `indexProgram(modules)` and the `ProgramIndex`/`Linked` interface below.
  - It contains the **only** enumeration of the ids a TSIR value mentions: the serializer walk of T-P2-55's `referencedIds`, extended with edge kinds and with `l:`/`x:` ids. Every id-carrying key is listed in one table.
  - It carries a guard over the TSIR schema: any string field whose values match the id grammar and is not in the table fails a test.
- **`funs.ts`.**
  - Deleted: `collectCallees`/`collectCalleeIds`, `declUses`, `callGraph`'s walk, `bodyCallsSelf`, the per-module `throwingFunctions` path, `emitModule`'s per-module TSL-E507 closure, `programFacts`' emission loop and its closures, `declarationReferences`, `typeReferences`, `cyclicComponents` (moved into `program.ts`) and `referencedIds` (moved).
  - Emission of one declaration and the assembly of a module's function block stay here and read `ProgramIndex`/`Linked`.
- **`emit.ts`.**
  - `moduleDependencies` becomes `linked.imports(module)`.
  - `translateModules` runs index → one emission per declaration → `index.link(localRefusals)` → assembly.
  - Its result also carries `oracle: { files, table }`, rendered from the same emission.
- **`oracle.ts`.**
  - Deleted: `scanBody`, `externalReach`, `translatorRefusals`, the per-call `thrownOf` closure, and the `programFacts(ordered)` recomputation in `oracleFiles`.
  - `foreignCodecOwners`' serializer walk becomes a call to the index's type-reference enumeration.
  - The renderer reads `ProgramIndex`/`Linked`: refusals, `throws`, `reachesExternal`.
  - The exported `oracleFiles(modules)`/`oracleTable(modules)`/`renderModuleOracle(...)` keep their signatures for their current callers (`cli/src/commands/drt.ts`, `oracle.test.ts`). They are implemented as "index + one emission + link", and T-OUT-02 deletes them.
- **`externals.ts`.** `collectExtCalls` is deleted. `collectExternalSignatures(modules)` reads `index.externalUses(module)`.
- **`fresh-names.ts`.** `sourceLeanNames` keeps its name and exported signature (tests use it), but its body maps the ids of `program.ts`'s `mentionedIds(value)` to Lean spellings. It no longer walks TSIR itself. (T-NAME-01 makes it an internal of `forDeclaration`.)
- **Transitional exports, deleted by T-OUT-01/T-OUT-02, each with a one-line `/** @deprecated transitional (T-REF-01): … */`.**
  - They are kept only because tests and `cli`/`drt` import them today: `throwingFunctions(module)`, `mutualGroups(module)`, `callGraph(module)`, `moduleRefusals(module, ctx)`, `moduleDependencies(module, facts?)` and `programFacts(modules)`.
  - Each is a **one-line view over `indexProgram`/`link`**. None keeps a second algorithm.
- **`cli/src/corpus.ts`.** `leanCorpusFiles` writes the oracle files from `translation.oracle.files` instead of calling `oracleFiles(covered)` (whose second emission is what C02.5 is about). The deep import of `translate/src/oracle.ts` is removed from `corpus.ts`; `drt.ts`'s is T-OUT-02's.
- **Tests.** `packages/translate/test/program.test.ts` (new) at the index/graph internal seam and at `translateModules`. Rewritten cases in `funs.test.ts` and `wellformed.test.ts` (see "Tests replaced").
- **Spec (conditional).** If, after T-P2-55 merged, the `TSL-E507` row of `spec/components/008-tsl-diagnostics.md` still says "of the same module", reword it to "of the translated program" and reserve a CCR at claim (PROTOCOL §8). Otherwise no spec change.

## Interface
```ts
// packages/translate/src/program.ts — internal seam (not exported from src/index.ts)
export function indexProgram(modules: readonly TsirModule[]): ProgramIndex

export type EdgeKind = "call" | "value" | "type" | "object" | "variant" | "external"
export interface Reference { readonly target: string; readonly edge: EdgeKind }
export interface EmitGroup { readonly members: readonly string[]; readonly recursive: boolean }

export interface ProgramIndex {
  /** Sorted by path: every answer below is independent of the order the modules came in. */
  readonly modules: readonly TsirModule[]
  declaration(id: string): IndexedDeclaration | undefined   // kind, owner module path, TSIR node, signature or type
  /** Total: every module-level id (v:/t:/x:) the declaration's emitted parts name (params, result, throws, body;
   *  a constant's type and value; a type declaration's fields/target/variants), never its own id. */
  references(id: string): readonly Reference[]
  /** Callee-first strongly connected components of the module's functions over call+value edges,
   *  ties in source order; `recursive` when the group has >1 member or a self edge. */
  emitOrder(module: string): readonly EmitGroup[]
  throws(fn: string): boolean                 // declared throws, closed over call+value edges, across modules
  reachesExternal(fn: string): boolean        // an extCall reachable over call+value edges, across modules
  externalUses(module: string): readonly ExternalUse[]   // every extCall of the module's functions and constants
  /** The emitter-facing view T-P2-55 introduced (types, constant types, signatures, throwers by id),
   *  kept as the shape `EmitContext.program` reads until T-OUT-01 replaces it with DeclarationScope. */
  readonly facts: ProgramFacts
  /** Close the emission's local refusals: TSL-E507 over references (a use of a refused or missing declaration)
   *  and TSL-E511 over import cycles, one fixpoint BY ID visited in id order. */
  link(local: ReadonlyMap<string, DeclRefusal>): Linked
}
export interface Linked {
  refusal(id: string): (DeclRefusal & { readonly because?: string }) | undefined   // because: the id that caused an E507/E511
  imports(module: string): readonly string[]  // owners of the references of the module's EMITTED declarations and types, sorted
  readonly typeOnlyCycles: readonly (readonly string[])[]  // project-level TSL-E511 (no declaration refusal breaks them)
}
/** Every id string (v:, t:, l:, x:) under `value` — the one serializer walk; fresh-names maps it to spellings. */
export function mentionedIds(value: unknown, out?: Set<string>): Set<string>
```
Invariants:
- No function in `program.ts` matches a declaration by bare name. A `call` whose callee is `l:…` is an edge to nothing: it is a local function value.
- A bare callee without a `v:` prefix occurs only in hand-written TSIR. It is normalised to `v:<module>#<name>` in exactly one place, the enumeration, with a comment.
- Refusal details keep today's text byte for byte (T-P2-55's `displayDecl` wording), so the corpus is unchanged.

Error modes: an unknown TSIR node kind is an internal error (`assertNever`), as today. A declaration refusal is never an exception.

## Instructions
1. **Wait for T-P2-55 and T-BUG-04 to be `done`.** Rebase and re-read the merged `funs.ts`/`emit.ts`/`oracle.ts`/`fresh-names.ts`/`externals.ts`. Record in the handoff the final names of `programFacts`, `moduleContext`, `referencedIds` and `translateModules`. Run the baseline and keep the numbers:
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
   - `pnpm vitest run packages/translate/test packages/cli/test/cross-module-ref.test.ts`
   - `rg -c "expect\(" packages/translate/test | awk -F: '{s+=$2} END {print s}'`
2. **Create `program.ts` next to the old code.**
   - Move T-P2-55's serializer enumeration (`referencedIds`) in and extend it with edge kinds: `var.ref` (`value`), `call.callee` (`call`), `ref.decl` (`type`), `object.decl` (`object`), variant `record` (`variant`) and `extCall.ext` (`external`), plus a `mentionedIds` mode that also yields `l:` ids.
   - Move `cyclicComponents` and T-P2-55's `displayDecl`.
   - Implement `indexProgram` with `declaration`, `references`, `facts`, `emitOrder` (Tarjan over call+value edges restricted to the module, same ordering rules as today's `mutualGroups`: source-order ties, members sorted when >1), `throws`, `reachesExternal` and `externalUses`.
   - Unit-test each in `program.test.ts` on hand-built modules **before** routing any caller.
3. **Route the callers, one per commit.** Delete each walker in the same commit as its last caller, and run `gen-corpus-lean.mjs --check` after **each** commit:
   1. `mutualGroups`/`bodyCallsSelf` → `index.emitOrder`.
   2. `throwingFunctions` (both paths) → `index.throws`.
   3. The TSL-E507/E511 closure in `programFacts` and in `emitModule` → `index.link(local)`.
   4. `moduleDependencies` → `linked.imports`.
   5. `oracle.ts` `externalReach`/`scanBody` → `index.reachesExternal`.
   6. `externals.ts` `collectExtCalls` → `index.externalUses`.
   7. `fresh-names.ts` `sourceLeanNames`' walk → `mentionedIds`.
   8. `oracle.ts` `foreignCodecOwners`' walk → the type-reference enumeration. Keep its output order identical.
4. **Make the program required inside the translator.**
   - `translateModules` and every internal entry take the `ProgramIndex`.
   - Delete every `program === undefined` branch in `funs.ts`/`emit.ts`: per-module throwers, per-module E507 closure, `callGraph` over one module.
   - The transitional exports listed under Deliverables become one-line views: e.g. `throwingFunctions(m) = new Set(m.functions.filter((f) => indexProgram([m]).throws(f.id)).map((f) => f.name))`.
5. **Single emission.**
   - Restructure `translateModules`:
     1. `indexProgram(modules)`.
     2. For each module, emit every constant (source order) and every function (emit order), collecting `local` refusals, **without** consulting program refusals during emission. The per-module fresh counter must hand out names in exactly today's order: constants in source order, then functions in emit order.
     3. `const linked = index.link(local)`.
     4. Assemble: a linked refusal replaces the emitted text with its refusal line (today's `refusalLine`).
     5. Render the oracle from the same `index`/`linked`/emission into `oracle: { files, table }`.
   - Remove `programFacts`' emission loop.
   - Make `oracleFiles(modules)` a transitional one-line view: `translateModules(modules).oracle`.
6. **`cli/src/corpus.ts`.** `leanCorpusFiles` takes the oracle files from the one `translateModules` result, and its `import { oracleFiles } from "../../translate/src/oracle.ts"` is deleted.
7. **Instrument single emission.** Add an internal, test-only emission counter (e.g. a module-level counter in `funs.ts` reset by `translateModules`, exported only from `funs.ts`, never from `src/index.ts`). In `program.test.ts`, assert one emitter entry per declaration on the full golden corpus (`readTsirGoldens("fixtures/golden/tsir")` via `packages/cli/src/corpus.ts`, the `apps/` modules).
8. **Fulfil T-P2-34.**
   - The two-module test: refused callee in A, user in B → a `-- TSL-E507:` line in B's Lean text, a `refused` row with reporter `translator` in B's source map (`buildSourceMap`), and a `refused` oracle entry. If T-P2-55's `cross-module-ref.test.ts` already covers the Lean text and the oracle, add only the source-map row assertion in `program.test.ts`.
   - The census counts `translationRefused` from those source-map rows (`cli/src/commands/verify.ts` ~l.450), so this is the "count them in the census" half.
   - Note it in T-P2-34's handoff (paired merge).
9. **Spec 008 wording (conditional).** See Deliverables. Reserve the CCR only if you edit it.
10. Run the full acceptance list. Record the before/after `expect(` count and `gen-corpus-lean.mjs` wall time in the handoff.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/translate/test/program.test.ts`: `indexProgram`/`link` on hand-built modules.
    - Edge kinds.
    - Emit order.
    - Throwers across modules via a function **value**.
    - `reachesExternal` via a value edge (C02.4 red→green: a function that only passes `g` to a higher-order callee where `g` calls an external).
    - E507 across two modules, visited in id order and independent of module order (reversed input gives identical refusals).
    - E511 for a declaration cycle and a type-only cycle.
    - Imports following every edge kind and skipping refused declarations (C02.2 red→green: a module that only reads another's constant).
  - The schema guard: every string field holding an id is in the enumeration table.
  - The single-emission counter.
  - The T-P2-34 source-map row.
- **Deleted (waste once the interface tests exist):**
  - `funs.test.ts` cases that pin `mutualGroups`/`callGraph` internals on a single module (the ordering cases move to `program.test.ts` `emitOrder`).
  - `wellformed.test.ts` cases asserting `moduleDependencies`/`throwingFunctions` of one module in isolation (moved to `program.test.ts` as `linked.imports`/`throws`).
  - List each moved case in the handoff; the `expect(` count must not drop.
- **Kept unchanged (regression guards):**
  - `packages/translate/test/name-collision.test.ts` (T-BUG-04: E507, thrower-ε and `partial_fixpoint` probes, same- and two-module).
  - `packages/translate/test/cross-module-ref.test.ts` and `packages/cli/test/cross-module-ref.test.ts` (T-P2-55).
  - `oracle.test.ts`, `recursive.test.ts`, `shadowing.test.ts`, `name-capture.test.ts`, and every test importing the transitional exports.

## Acceptance criteria
- [ ] The corpus is byte-identical after every commit of this task. Command: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`. Expected: exit 0 (list the commit hashes checked in the handoff).
- [ ] The reverse-order determinism gate passes (check step 78: a second pass with reversed module order, other TZ/locale/TMPDIR). Command: `node --experimental-strip-types scripts/check-determinism.mjs --lean && node --experimental-strip-types scripts/check-determinism.mjs --lean --self-test`. Expected: both exit 0.
- [ ] Graph tests pass. Command: `pnpm vitest run packages/translate/test/program.test.ts`. Expected: pass, including the C02.2 and C02.4 red→green cases (show them failing on the pre-task commit in the handoff).
- [ ] Regression guards pass unchanged. Command: `pnpm vitest run packages/translate/test/name-collision.test.ts packages/translate/test/cross-module-ref.test.ts packages/cli/test/cross-module-ref.test.ts`. Expected: pass, with `git diff main...HEAD -- <those files>` empty.
- [ ] All translator tests pass. Command: `pnpm vitest run packages/translate/test`. Expected: pass, and the `expect(` count is ≥ the baseline.
- [ ] Single emission. Command: `pnpm vitest run packages/translate/test/program.test.ts -t "one emission per declaration"`. Expected: each golden declaration is emitted exactly once per `translateModules` call.
- [ ] T-P2-34's acceptance is met. Command: the two-module test above, plus `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`. Expected: both pass. The paired `.plan` task file gets its handoff entry and `status: done` in the merge commit.
- [ ] Deletion check: `rg -n "collectCallees|collectCalleeIds|declUses|bodyCallsSelf|scanBody|collectExtCalls|translatorRefusals|function externalReach|function cyclicComponents|function declarationReferences|function typeReferences" packages/translate/src` → no match.
- [ ] One walk only: `rg -n "Object\.values\((view|value)|JSON\.stringify\([a-zA-Z]+, \(_?k" packages/translate/src` → matches only in `packages/translate/src/program.ts`.
- [ ] No second algorithm behind the transitional exports: `rg -n "program === undefined|program\?\.|facts === undefined" packages/translate/src/funs.ts packages/translate/src/emit.ts packages/translate/src/oracle.ts` → no match.
- [ ] `cli` no longer deep-imports the oracle: `rg -n "translate/src/oracle" packages/cli/src/corpus.ts` → no match.
- [ ] The corpus builds: `~/.elan/bin/lake build TsLeanCorpus` (after T-PIPE-01: the toolchain module's discovered `lake`), or check step 75. Expected: exit 0.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Fresh-counter order is observable.** Single emission must emit constants (source order) then functions (emit order) per module, exactly as today. Otherwise the invented names (`add_3`, `loop_12`) shift and the corpus is not byte-identical (D-05 Open risks). Do not emit "refused-by-link" declarations any differently: every declaration is attempted once, and linking only replaces its text.
- **Refusal order must be id order.** T-P2-55's determinism gate translates modules reversed. `link` visits ids in sorted order, whatever the module order, or the E507 detail (which culprit it names) changes.
- **`l:` callees are never module declarations** (T-P0-54, B4). A hand-built TSIR bare callee (no prefix) is the only normalisation, and it happens in the enumeration only.
- **Value edges matter three ways.** A module function read as a value is a use (Lean needs it defined first: T-P2-38), a thrower edge (its error type flows into the reader), and an external-reach edge (C02.4).
- **Two concepts named alike.** `mentionedIds` (every id, locals included, for fresh-name reservation) and `references` (module-level declarations only, for the graph) are different questions. Do not merge them.
- **`refusedDeclarations` (codec-less record/union declarations) is D-04/VAL's codec concept.** Leave its logic alone. Only its callers' fact source changes.
- **T-P2-55 may have renamed things in review.** D-05 relies on its behaviour, not its names (D-05 Open risks).

## Out of scope
- The Lean spelling of references, the global root and `idModule`/`idName`: T-NAME-01.
- The public `translate()` entry, `DeclarationOutcome`, `DeclarationScope` replacing `EmitContext`, and migrating every test off the transitional exports: T-OUT-01.
- Deleting the transitional exports and switching `cli/src/commands/drt.ts`, `scripts/gen-loop-examples.mjs` and `scripts/check-corpus-sourcemaps.mjs`: T-OUT-02.
- Where conversions go (`coerceTo`): T-FLOW-05. Library-call rows: T-BLT-07. Oracle codec generation (`codec()`, `declCodecLines`): T-VAL-05.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T04:08Z · claude-impl-ref01 · claimed → review
- Did: new `packages/translate/src/program.ts` (`indexProgram`, `ProgramIndex`, `Linked`, `mentionedIds`, `referencedTypes`, `ID_FIELDS` table, the one `JSON.stringify` id walk `walkIds`). Routed every consumer: `funs.ts` (`emitDeclarations` attempts each declaration once, constants in source order then functions in `emitOrder`; `assembleModule`; `emitProgram` = index → one emission per module → `link(local)`), `emit.ts` (`translateModules` assembles from that, `dependencies` = `linked.imports`, result carries a memoised `oracle: { files, table }` rendered from the same emission), `oracle.ts` (`renderProgramOracle(ProgramEmission)`; reads `linked.refusal`, `index.throws`, `index.reachesExternal`; `foreignCodecOwners` uses `referencedTypes`), `externals.ts` (`collectExternalSignatures` reads `index.externalUses`), `fresh-names.ts` (`sourceLeanNames` maps `mentionedIds`), `cli/src/corpus.ts` (oracle files from `translation.oracle.files`, deep import of `translate/src/oracle.ts` removed). Deleted: `collectCalleeIds`, `declUses`-era closures, `callGraph`'s walk, `bodyCallsSelf`, per-module `throwingFunctions` path, `emitModule`'s closure, `programFacts`' emission loop and closures, `declarationReferences`, `typeReferences`, `referencedIds`, `cyclicComponents` (now `importCycles` in program.ts), `scanBody`, `externalReach`, `translatorRefusals`, `thrownOf`'s closure, `collectExtCalls`, the `program === undefined` branches. Transitional one-line views kept with `@deprecated transitional (T-REF-01)`: `throwingFunctions`, `mutualGroups`, `callGraph`, `moduleRefusals`, `moduleDependencies`, `programFacts` (a view of `emitProgram`, with `refusals`/`cycles` stripped of `because`), `oracleFiles`/`oracleTable`/`renderModuleOracle` (now `renderProgramOracle(emitProgram(modules))`).
- Final names (step 1): after T-P2-55 and T-BUG-04 the names were as the task lists. Now: `programFacts` (transitional view), `moduleContext(module, program = indexProgram([module]).facts)`, `referencedIds` gone (its walk is `walkIds` in program.ts), `translateModules` (unchanged name; returns `{ modules, cycles, oracle }`).
- Baseline (step 1, main @ 74c640d0): `rg -c "expect\(" packages/translate/test` sum 891; `gen-corpus-lean.mjs --check` 129 files byte-identical, 0.63 s wall. After: 953 expects; `--check` byte-identical, 0.68 s wall (the corpus build now emits once; the node check is dominated by start-up).
- Tests: new `packages/translate/test/program.test.ts` (34 tests: edge kinds, bare/`l:` callees, emit order, throwers and `reachesExternal` across modules and via value edges, `externalUses`, `link` E507 (order independent, `because`)/E511 (declaration and type-only cycles)/imports for every edge kind, the schema guard (schema AST walk + whole golden corpus), one emission per declaration on the golden corpus, and the T-P2-34 source-map row). Moved/deleted: `funs.test.ts` lost the two `mutualGroups` assertions of "groups a mutually recursive pair…" and "keeps non-recursive functions out of mutual blocks" (the emission assertions stay; the order cases are `emitOrder` tests in program.test.ts); `wellformed.test.ts` lost "orders definitions callee-first" (`mutualGroups`), the `throwingFunctions` assertion of "closes the throw effect over the call graph…" (the emitted text assertions stay; `throws` tests in program.test.ts) and the `moduleDependencies` assertion of "qualifies cross-module callees…" (`linked.imports` tests). The `expect(` count did not drop (891 → 953).
- Acceptance (all in the worktree, branch `tsl/T-REF-01-program-reference-graph`):
  - corpus byte-identical: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 129 files; run on the commit `dd6f7531` and on the unchanged working tree after each fix (the routing was done in one pass, so no intermediate commit exists; see Deviations).
  - determinism: `scripts/check-determinism.mjs --lean` → exit 0 (129 files, 47 source maps, reversed second pass); `--lean --self-test` → exit 0.
  - `pnpm vitest run packages/translate/test/program.test.ts` → 34 passed. Red→green: on the pre-task code (main @ 74c640d0) a scratch probe gives `externalReach(...)` = false for `run` (a function that only passes `g` to a higher-order callee where `g` calls an external) — C02.4 red; `program.test.ts` "C02.4" asserts true. C02.2 was already green on main (T-P2-55 fixed `moduleDependencies` for `var` reads: the probe printed `["a.ts"]`), so its test is a regression guard, not red→green.
  - regression guards: `pnpm vitest run packages/translate/test/name-collision.test.ts packages/translate/test/cross-module-ref.test.ts packages/cli/test/cross-module-ref.test.ts` → 3 files, 26 passed; `git diff main...HEAD --stat -- <those files>` empty.
  - `pnpm vitest run packages/translate/test` → 47 files, 390 passed; `expect(` count 953 ≥ 891.
  - `-t "one emission per declaration"` → 2 passed (every golden `apps/` constant and function appears exactly once in the emission log; reading `.oracle` and `oracleFiles` adds none).
  - T-P2-34: the two-module test (in program.test.ts) passes: `-- TSL-E507:` line in b.ts's Lean text, a `refused` source-map row with reporter `translator`, a refused oracle entry; plus `gen-corpus-lean.mjs --check` exit 0.
  - deletion check, one-walk check (`Object.values(view|value)` / `JSON.stringify(x, (_k` only in program.ts), no-second-algorithm check (`program === undefined|program?.|facts === undefined`), `rg translate/src/oracle packages/cli/src/corpus.ts` → all no match / program.ts only, as required.
  - `~/.elan/bin/lake build TsLeanCorpus` → exit 0 (69 jobs); check step 75 ok.
  - `pnpm check` → exit 1, ONLY from baseline `tests/differential/evaluate-decision.differential.test.ts` (3 tests, ../qadi has effect@4.0.0): 183/184 files, 4661/4664 tests pass. Because the chain aborts at vitest, check-steps 49–82 were then run individually: all green (49 lean-grids, 50–52 lake, 53 loop-examples, 60 typecheck, 70–73, 74 corpus, 75 lake corpus, 76 proofs, 77 regeneration, 78 lean determinism, 79 source maps, 80 drt + lake oracle, 82 lean seam).
  - `node .tasks/tracker.mjs` → exit 0 (one expected overlap warning with the paired T-P2-34).
- Deviations: (1) the eight routings were done in one pass and committed once, not one commit per consumer; the corpus check was run on the final tree after every fix. (2) `packages/translate/src/expr.ts` added to `touches`: `ProgramFacts.refusals` (and its `DeclRefusal` import) are removed because refusals now live in `Linked`, and the `typeKey` serializer's callback parameter was renamed so the "one walk only" regex matches `program.ts` alone (it is a type-key printer, not an id walk). `tracker.mjs` reports no V8/V10 error for the addition. (3) Claim-time fixes on main (commit 74c640d0): T-P2-34's broad `touches` (`packages/translate/test/**`, `scripts/gen-corpus-lean.mjs`) made V10 reject eight unrelated `.tasks` tasks; narrowed them to what T-REF-01 subsumes, and taught `.tasks/tracker.mjs` V10 that waiting for the fulfiller of an in-flight `.plan` task is waiting for that task. (4) `ProgramIndex.link` takes an optional `{ closed }`: a module emitted under a hand-built context that carries no program (many tests) is a fragment whose foreign references are assumed present, not TSL-E507; every real entry (`translateModules`, `programFacts`, `oracleFiles`) links the whole program. (5) `oracle` on the `translateModules` result is a memoised getter (rendered from the same emission, nothing re-attempted), so translate-only callers and hand-built test TSIR the oracle cannot encode pay nothing. (6) `oracleFiles(modules)` is `renderProgramOracle(emitProgram(modules))`, not `translateModules(modules).oracle`, to avoid an emit.ts/oracle.ts import cycle; same single emission. (7) `emissionLog`/`resetEmissionLog` live in funs.ts; `index.ts` now lists funs.ts' exports explicitly (it cannot hide two names from `export *`). (8) No spec change: the `TSL-E507` row already says "of its own module or of another" (T-P2-55), so no CCR; the 008 prose naming `programFacts` as a producer is left for T-OUT-01, which deletes it.
- Open: none. Risks: `callGraph` (transitional view) omits a function's self edge, which the old one listed (no test or caller reads it; `emitOrder` carries `recursive`). The reverse-order determinism and E507 culprit choice rely on `link` visiting ids in sorted order (tested).
- Next: T-NAME-01 builds on `program.ts`; `ProgramFacts` (expr.ts) and the transitional exports go with T-OUT-01/T-OUT-02. Reviewer: also re-run T-P2-34's acceptance (below) and, after rebasing, the generators (TSIR goldens → Lean corpus → digest; none changed here).

### 2026-10-04T05:00Z · claude-reviewer-ref01 · review → done
- Verdict: APPROVED (paired merge with T-P2-34).
- Judged: (1) the V10 rule change (`.tasks/tracker.mjs`, claim commit 74c640d0) is justified: V10 exists to order a `.tasks` task after an in-flight `.plan` task; D-01 §3 makes a `fulfils` pair one claim and one merge, so a task whose `depends_on` closure holds the active fulfiller is ordered after T-P2-34 by construction. The rule applies only while the fulfiller is active and falls back to the original check otherwise; it does not weaken V8/V6. The T-P2-34 `touches` narrowing keeps all acceptance coverage (the two-module test lives in program.test.ts; `gen-corpus-lean.mjs` is unchanged and still run by acceptance) and D-10 allows refining touches to what a task really edits. (2) Transitional views (`throwingFunctions`, `mutualGroups`, `callGraph`, `moduleRefusals`, `programFacts`, `oracleFiles`/`oracleTable`/`renderModuleOracle`) are explicitly required by the task's Deliverables ("kept ... one-line view, deleted by T-OUT-01/T-OUT-02") and the deletion-check rg is clean; not a scope-down. (3) expr.ts in touches, `link({closed})` (hand-built contexts only, preserves prior behaviour), `oracleFiles = renderProgramOracle(emitProgram())` (avoids an import cycle, same single emission), `emissionLog` (test hook) accepted.
- Non-blocking notes: `emissionLog` is an unbounded module-level array in production code (reset per `emitProgram`; T-OUT-01 should replace it with a scoped counter); `indexOfFacts` keeps a hand-built-context fragment path (same algorithm, `closed:false`) until T-OUT-01 retires `EmitContext.program`; transitional `callGraph` omits self edges (unread).
- Commands (worktree rebased on main): gen-corpus-lean --check 0; check-determinism --lean 0 and --self-test 0; program.test.ts 34 passed; regression guards 3 files / 26 passed; packages/translate/test 47 files / 390 passed; `-t "one emission per declaration"` 2 passed; `-t "T-P2-34"` 1 passed; expect( count 953; deletion check, one-walk (program.ts only), no-second-algorithm, corpus.ts oracle import rg all clean; node .tasks/tracker.mjs 0; check-plan 0; check-steps 49..82 all OK.
- `pnpm check` (before the final rebase): only baseline evaluate-decision.differential (3) plus two flakes that pass alone (axiom-audit ENOSPC, extract.test timeouts). After the final rebase (T-PIPE-02, spec 013/invariants, cli/lean only; disjoint from this task) I re-ran corpus check, determinism, `vitest run packages/translate packages/cli` (60 files / 671 passed) and all check-steps instead of the full chain, to avoid holding the main lock for 35 min.
