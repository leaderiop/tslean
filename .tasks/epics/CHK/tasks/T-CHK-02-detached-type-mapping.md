---
id: T-CHK-02
title: "Detached type mapping owned by types.ts; withScratch is deleted"
phase: CHK
lane: front
status: in-progress
owner: claude-impl-chk02
claimed_at: 2026-10-04T06:34Z
size: M
priority: normal
depends_on: [T-CHK-01, T-SRC-02, T-P2-56, T-PS-18, T-PS-22]
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/types-detached.test.ts"
  - "packages/front/test/fixtures/types-detached/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/lower-gen.test.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/specs.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/write.test.ts"
  - "packages/front/test/record-field-accounting.test.ts"
  - "packages/front/test/project.test.ts"
  - "scripts/check-front-hygiene.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-10]
findings: [C09.3]
fulfils: []
relates: []
---

# T-CHK-02 — Detached type mapping owned by types.ts; withScratch is deleted

## Goal
The type mapper owns its caches. They live in a private `TypeMapCaches` inside `types.ts`, created only by `createTypeMapContext`, and rolled back only through the mapper's own checkpoint. There are seven:
- `decls`, `ids`, `aliases`, `namedAliases`, `refusedEnums`, `expanding`;
- the declaration diagnostics.

Callers learn nothing about them.

**Exports:**
- `mapTypeDetached` maps a type and leaves nothing behind;
- `declarations(ctx)` and `declarationDiagnostics(ctx)` are the read-only views;
- `registerDeclaration(ctx, decl)` is the one outside writer (the Effect library adapter's data-class records);
- `checkpointTypeMap`/`rollbackTypeMap` take an opaque token, for `lower/module.ts`'s rollback on a throw.

**Deleted:**
- `call-flows.ts#withScratch`/`scratchMap`;
- the `namedUnionOf` undo in `types.ts` (1180–1195);
- the snapshot and restore of the type-map fields in `module.ts`'s `containFailure`.

**Also:** `TypeMapContext` loses `checker` (it carries `adapter`). Every construction site and every test builds contexts from the adapter, so after this task no front test touches a raw checker. Outputs are byte-identical, and a test shows a detached mapping of a refused enum and a recursive type leaks nothing.

## Why
- **C09.3:** `call-flows.ts:57-72` snapshots and rolls back five of the mapper's caches *from outside* and forgets `refusedEnums` and `expanding`. `types.ts:1091-1194` has its own ad hoc save and restore of `ids` and `decls`, and `lower/module.ts:578-620` (`containFailure`) a third one over all fields. Three rollback mechanisms each know the cache list, and one of them is wrong.
- D-09 detached mapping, Option 1: one checkpoint mechanism serves every use. A new cache field is added in one class.

## Findings addressed
- **C09.3:** closed. "Map a type without registering declarations" becomes a mapper operation, and the caches become private.

## Decision
- **D-09 "Detached mapping: Option 1":**
  - `TypeMapCaches` with `checkpoint`/`rollback` over **all** caches;
  - `mapTypeDetached`, `declarations(ctx)`, `declarationDiagnostics(ctx)`;
  - `withScratch`/`scratchMap` deleted;
  - `types.ts:1180-1195` uses the checkpoint;
  - the mutable cache fields leave the exported `TypeMapContext`.
- **D-10 §7:** on `lower/call-flows.ts` the order is SRC-02 → **CHK-02** → CHK-04 → FLOW-08 → FLOW-11; on `types.ts`, BUG-05 → **CHK-02** → CHK-03 → CHK-06.
- **Beyond D-09, found while planning:** `lower/module.ts`'s `containFailure` is a third rollback site over the same caches. `specs.ts` builds a `TypeMapContext` literal. Both must move to the mapper's API, or the caches cannot become private (see "Files held by in-flight `.plan` tasks").

## Files held by in-flight `.plan` tasks
This task also edits two files that in-flight `.plan` tasks held at planning time. Both are in `touches`, and the planner added the V10 edges to `depends_on`, so the task is claimable only once those tasks are `done`:
- `packages/front/src/lower/module.ts`: `typeContext` (454–467) and the `containFailure` type-map snapshot (578–620). It is held by T-P2-56, which is already in this task's closure through T-CHK-01.
- `packages/front/src/specs.ts`: its `TypeMapContext` literal (607–617) and `makeLowerContext({ checker })` (624). It is held by T-PS-18 and T-PS-22 (in flight on `specs.ts`).

`depends_on` lists T-P2-56, T-PS-18 and T-PS-22 directly. V8 holds: `module.ts`'s other tasks (BUG-06, FLOW-01 and CHK-01 before, BLT-03 after) and `specs.ts`'s other open task (T-RUN-05, after) are all ordered with this one.

## Read first
- `.tasks/decisions/D-09-checker-adapter-and-value-sources.md`: "Detached mapping — Option 1/2", "CHK: detached type mapping" (Interface sketch).
- `packages/front/src/types.ts`:
  - 25–67 (`TypeMapContext`);
  - 1085–1200 (the `namedUnionOf` pre-registration with `savedIds`/`savedDeclIds` and its two restores);
  - `declIdFor` (222);
  - every write to `ctx.decls`/`ctx.ids`/`ctx.aliases`/`ctx.namedAliases`/`ctx.refusedEnums`/`ctx.expanding`/`ctx.diagnostics` (`rg -n "ctx\.(decls|ids|aliases|namedAliases|refusedEnums|expanding|diagnostics)" packages/front/src/types.ts`).
- `packages/front/src/lower/call-flows.ts:48-72` (`scratchMap`, `withScratch`) and their callers `flowInto`, `signatureFlow`, `indexFlow`, `elementFlow`, `libraryCallFlowRefusal`.
- `packages/front/src/lower/module.ts:450-500` (`typeContext`, the merge of `ctx.types.diagnostics`, `[...ctx.types.decls.values()]`) and `:570-625` (`containFailure`).
- `packages/front/src/specs.ts:600-640`.
- `packages/front/src/adapters/effect.ts`:
  - 428–436 (`registerDataClassRecord`, keyed by `ctx.checker`);
  - 482 (`ctx.decls.set`, an outside writer);
  - 644–681 (reads of `ctx.decls`);
  - every `ctx.checker` on a `TypeMapContext` (`rg -n "ctx\.checker" packages/front/src/adapters/effect.ts`).
- `packages/front/src/lower/expr.ts`: the reads `ctx.types.decls.get(…)`/`.values()` (370, 641, 722, 1126–1128, 1143, 1219, 1231 on 87316129).
- Test construction sites:
  - `rg -n "refusedEnums: new Set|makeLowerContext\(|withProject\(" packages/front/test`;
  - `types.test.ts:27-90`, which also has direct `checker.` calls.

## Deliverables
- **`packages/front/src/types.ts`:**
  - `TypeMapContext` is `{ adapter, sourceFile, sourceFiles, repoRoot, typeBindings?, maxDepth? }`. `typeBindings` stays public and mutable: `lowerFunctionLike` swaps it.
  - The private `TypeMapCaches` class and a module-private `WeakMap<TypeMapContext, TypeMapCaches>`.
  - `createTypeMapContext`, `mapTypeDetached`, `declarations`, `declarationDiagnostics`, `registerDeclaration`, `checkpointTypeMap`, `rollbackTypeMap`.
  - The `namedUnionOf` undo uses `checkpointTypeMap`/`rollbackTypeMap`.
  - The internals read the caches through `caches(ctx)`, and call the checker through `rawChecker(ctx.adapter)` until T-CHK-03. `adapterOf` from T-CHK-01 is deleted: `ctx.adapter` is always present.
- **`lower/call-flows.ts`:** `withScratch` and `scratchMap` are deleted. Every scratch mapping is `mapTypeDetached(ctx.types, type, at)`. `ctx.types.decls` reads are `declarations(ctx.types)`.
- **`lower/expr.ts`:** each `ctx.types.decls` read → `declarations(ctx.types)`. Nothing else in the file changes.
- **`adapters/effect.ts`:**
  - `registerDataClassRecord` keys by the `TypeMapContext` (`WeakMap<TypeMapContext, …>`);
  - line 482's `ctx.decls.set` → `registerDeclaration(ctx, decl)`;
  - `ctx.decls.get` → `declarations(ctx).get`;
  - `ctx.checker` on a `TypeMapContext` → `rawChecker(ctx.adapter)` (the file is ratcheted for `bridge` until T-CHK-05).
- **Amended files:**
  - `lower/module.ts`:
    - `typeContext` returns `createTypeMapContext({ adapter: project.adapter, sourceFile: file, sourceFiles: project.sourceFiles, repoRoot })`;
    - `containFailure` takes `const cp = checkpointTypeMap(ctx.types)` and `rollbackTypeMap(ctx.types, cp)` on the throw path, and keeps restoring its own non-type fields and `typeBindings`;
    - the merge reads `declarationDiagnostics`/`declarations`.
  - `specs.ts`: `createTypeMapContext(...)` and `makeLowerContext({ adapter: project.adapter, ... })`.
- **Tests** (`types.test.ts`, `lower-gen.test.ts`, `lower-stmt.test.ts`, `lower-expr.test.ts`, `specs.test.ts`, `adapter-effect.test.ts`, `write.test.ts`):
  - destructure `adapter` (not `checker`) from `withProject`;
  - build contexts with `createTypeMapContext` and `makeLowerContext({ adapter, … })`;
  - `types.test.ts`'s direct `checker.getSymbolAtLocation(node)`/`checker.getTypeAtLocation([node])[0]` become `adapter.symbolAt(node)`/`adapter.typeAt(node)`.
  
  Assertions do not change.
- **New:** `packages/front/test/types-detached.test.ts` and `packages/front/test/fixtures/types-detached/{tsconfig.json,input.ts}`.
- **`scripts/check-front-hygiene.mjs`:** the ratchet entries for `lower/module.ts` and `specs.ts` are removed; `types.ts` gains `bridge` until T-CHK-03.

## Interface
```ts
// packages/front/src/types.ts
export interface TypeMapContext {
  readonly adapter: CheckerAdapter
  readonly sourceFile: SourceFile
  readonly sourceFiles: readonly SourceFile[]
  readonly repoRoot: string
  typeBindings?: ReadonlyMap<number, TsirType> | undefined     // swapped by lowerFunctionLike (unchanged semantics)
  readonly maxDepth?: number
}
export function createTypeMapContext(input: {
  readonly adapter: CheckerAdapter; readonly sourceFile: SourceFile; readonly sourceFiles: readonly SourceFile[]
  readonly repoRoot: string; readonly typeBindings?: ReadonlyMap<number, TsirType>; readonly maxDepth?: number
}): TypeMapContext
/** Maps `type` and rolls back EVERY mapper cache (decls, ids, aliases, namedAliases, refusedEnums, expanding,
 *  declaration diagnostics); undefined when the mapping is a diagnostic or embeds one. */
export function mapTypeDetached(ctx: TypeMapContext, type: TypeRef, at: Node): TsirType | undefined
export function declarations(ctx: TypeMapContext): ReadonlyMap<string, TsirTypeDecl>
export function declarationDiagnostics(ctx: TypeMapContext): readonly Diagnostic[]
/** The one writer outside the mapper: registers a declaration (idempotent by id); undone by a rollback. */
export function registerDeclaration(ctx: TypeMapContext, decl: TsirTypeDecl): void
declare const checkpointBrand: unique symbol
export type TypeMapCheckpoint = { readonly [checkpointBrand]: true }            // opaque
export function checkpointTypeMap(ctx: TypeMapContext): TypeMapCheckpoint
export function rollbackTypeMap(ctx: TypeMapContext, checkpoint: TypeMapCheckpoint): void
```
**Invariants:**
- `rollbackTypeMap(ctx, checkpointTypeMap(ctx))` after any sequence of mapper calls leaves `declarations(ctx)` and `declarationDiagnostics(ctx)` deep-equal to their values at the checkpoint, and restores the five internal caches too.
- `mapTypeDetached` never changes any of the seven caches.

## Instructions
1. **Claim**, with the front-matter amendment above. Record the byte-identity baselines: goldens, corpus and census, as in T-SRC-02 Instruction 1.
2. **Build `TypeMapCaches`**, a class holding the seven caches, with `checkpoint()`, which copies the maps and sets and records the diagnostics length, and `rollback(cp)`, which restores them in place. Existing `Map`/`Set` objects keep their identity, because `declarations(ctx)` may be held by a caller. Implement:
   - `createTypeMapContext`;
   - `caches(ctx)`, which throws `Error("TypeMapContext not created by createTypeMapContext")` for a foreign object;
   - the four public functions over them.
   
   Rewrite every `ctx.decls`/… access in `types.ts` as `caches(ctx).decls`/…, and replace the `namedUnionOf` save and restore with a checkpoint.
3. **`mapTypeDetached`:** `const cp = checkpointTypeMap(ctx); try { mapped = mapType(ctx, type, at, 0) } finally { rollbackTypeMap(ctx, cp) }`. It returns `undefined` for a diagnostic, or when `findEmbeddedDiagnostic` finds one (move that check into `types.ts`, or import it from `lower/context.ts`, as `scratchMap` did).
4. **Migrate `call-flows.ts`** (delete `withScratch`/`scratchMap`; each detached mapping is `mapTypeDetached`), then `effect.ts` and `lower/expr.ts` (reads, the writer, the checker bridge), then the amended `module.ts` and `specs.ts`.
5. **Migrate the seven test files** to `adapter` and the constructors, and write `types-detached.test.ts`:
   - (a) on the fixture, `collectTypeDecls`, then serialise `declarations` and `declarationDiagnostics` (canonical JSON);
   - (b) `mapTypeDetached` of an inline object type `{ length: number }` that the program never mentions, taken from the callback parameter of `Array.from` in the fixture;
   - (c) `mapTypeDetached` of a type naming a non-string enum (a refused enum: TSL-E114 path, `refusedEnums`);
   - (d) `mapTypeDetached` of a recursive interface (`expanding`);
   - after each, the serialisation equals (a), and a subsequent ordinary `mapType` of a field of the refused-enum type answers exactly as in a fresh context. That last check pins the `refusedEnums` leak that `withScratch` had;
   - (e) `rollbackTypeMap` after a failed `namedUnionOf`-style pre-registration restores the declaration ids.
6. **Hygiene:** remove the `lower/module.ts` and `specs.ts` ratchet entries (both now clean) and add `bridge` to `types.ts`'s entry. `node scripts/check-front-hygiene.mjs` → ok.
7. **Byte-identity:** goldens `--check`, corpus `--check`, census `cmp`. Then `pnpm check` and hand off.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/front/test/types-detached.test.ts`. It tests the mapper through `mapTypeDetached`/`checkpointTypeMap`/`rollbackTypeMap`, never through its caches.
- **Edited, assertions unchanged:** the seven test files named in Deliverables, for construction only.
- **Deleted:** none. No test targeted `withScratch`; its behaviour is pinned end to end by `fixtures/ownership-exact` and the goldens, which stay byte-identical.
- **Kept unchanged (regression guards):** `ownership-exact.test.ts`, `hardening.test.ts`, `recursive-types.test.ts`, `union-capability.test.ts`, the goldens and the corpus.

## Acceptance criteria
- [ ] Outside rollback is gone:
  - `rg -n "withScratch|scratchMap" packages/front/src` → no match;
  - `rg -n "savedIds|savedDeclIds" packages/front/src/types.ts` → no match;
  - `rg -nE "types\.(decls|ids|aliases|namedAliases|refusedEnums|expanding|diagnostics)\b" packages/front/src` → no match;
  - `rg -nE "restore(Set)?\(ctx\.types\." packages/front/src/lower/module.ts` → no match.
- [ ] The caches are private: `rg -nE "^\s+(readonly )?(decls|ids|aliases|namedAliases|refusedEnums|expanding|diagnostics)\??:" packages/front/src/types.ts` matches only inside `class TypeMapCaches`; `rg -n "refusedEnums: new Set" packages/front packages/*/test` → no match.
- [ ] No raw checker in front tests: `rg -n "\bchecker\b" packages/front/test/*.ts` matches only comments. `rg -n "\.checker\b|checker\s*\." packages/front/src/types.ts` → no match (internals use `rawChecker(ctx.adapter)`).
- [ ] Detached mapping leaks nothing: `pnpm vitest run packages/front/test/types-detached.test.ts` → all pass, with cases (a)–(e).
- [ ] Byte-identical: goldens `--check`, corpus `--check` and census `cmp` → identical.
- [ ] `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, with no stale entry.
- [ ] `pnpm vitest run packages/front/test` → all pass.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Keep `Map`/`Set` identity across a rollback.** Restore in place: clear, then refill. `declarations(ctx)` handed to `nonRecordFlow` in a caller's loop must still be the live map.
- **`containFailure` also restores lowering state that is not type-map state** (`functions`, `constants`, `externals`, `assumptions`, `genDepth`, `assumeCounter`, `diagnostics`, `typeBindings`). Only the type-map part moves to the checkpoint; keep the rest.
- **The checkpoint copies maps.** `call-flows.ts` maps detached per argument; if the qadi front bench regresses noticeably, switch `TypeMapCaches` to a write journal (same interface). T-CHK-07's 10 % budget applies to the whole epic.
- **`registerDataClassRecord`'s cache key changes** from the checker to the context. Two contexts over one checker previously shared data-class records. Confirm no caller relied on that (`rg -n "registerDataClassRecord|dataClassRecords" packages/front/src`); if one did, key by `ctx.adapter` instead.
- **Size:** this task is sized M (resized by the planner) because it carries the construction-site migration of eight files. If it runs past two days, split it under PROTOCOL §6.5 (a new task for the test migrations) rather than leaving the caches half-private.

## Out of scope
- The type mapper's checker calls and flags: T-CHK-03.
- Lowering/`call-flows.ts` checker calls: T-CHK-04.
- Removing `LowerContext.checker`/`LoadedProject.checker`: T-CHK-07.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
