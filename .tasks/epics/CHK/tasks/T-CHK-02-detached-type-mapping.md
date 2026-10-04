---
id: T-CHK-02
title: "Detached type mapping owned by types.ts; withScratch is deleted"
phase: CHK
lane: front
status: done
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

### 2026-10-04T09:30Z · claude-impl-chk02 · in-progress → review
- Did (branch `tsl/T-CHK-02-detached-type-mapping`, code commit `323146fe`; claim commit `9d436cc7` on `main`):
  - `types.ts`: `TypeMapContext` is `{ adapter, sourceFile, sourceFiles, repoRoot, typeBindings?, maxDepth? }`; the seven caches live in a private `TypeMapCaches` class (`decls, ids, aliases, namedAliases, refusedEnums, expanding`, diagnostics) behind a module-private `WeakMap`; `createTypeMapContext`, `declarations`, `declarationDiagnostics`, `registerDeclaration`, `checkpointTypeMap`/`rollbackTypeMap` (opaque token, restores every cache in place, `Map`/`Set` identity kept), `mapTypeDetached`, and `withDetachedMapper` (see Deviations). The `namedUnionOf` undo (`savedIds`/`savedDeclIds`, two restores) is one `checkpointTypeMap` and two `rollbackTypeMap` calls. `adapterOf` is deleted; every `ctx.checker` is `chk(ctx)` = `rawChecker(ctx.adapter)`.
  - `lower/call-flows.ts`: `withScratch`/`scratchMap` deleted; `flowInto`/`signatureFlow`/`indexFlow`/`elementFlow` take the session's `DetachedMapper`; `ctx.types.decls` reads are `declarations(ctx.types)`.
  - `lower/expr.ts`, `adapters/effect.ts`: `declarations(ctx.types)` reads; `registerDeclaration` replaces the `ctx.decls.set` writer; `ctx.checker` on a `TypeMapContext` is `rawChecker(ctx.adapter)`.
  - `lower/module.ts`: `typeContext` is `createTypeMapContext(...)`; `containFailure` takes `checkpointTypeMap` and calls `rollbackTypeMap` on the throw path (it keeps restoring `typeBindings` and its own non-type marks); the merge reads `declarationDiagnostics`/`declarations`. `specs.ts`: `createTypeMapContext` and `makeLowerContext({ adapter, ... })`.
  - Tests: `types.test.ts`, `lower-expr`, `lower-stmt`, `lower-gen`, `specs`, `adapter-effect`, `write` now take `adapter` and build contexts with `createTypeMapContext`/`makeLowerContext({ adapter, ... })` (assertions unchanged; `types.test.ts`'s direct checker calls are `adapter.symbolAt/typeAt/properties/typeOfSymbol`). New `types-detached.test.ts` + `fixtures/types-detached/{tsconfig.json,input.ts}` (10 tests: cases (a)-(e), rollback invariant incl. live-map identity, session lifetime, foreign context/checkpoint errors). Mutation check: disabling the `refusedEnums` restore fails case (c).
  - `scripts/check-front-hygiene.mjs`: `lower/module.ts` and `specs.ts` entries removed; `types.ts` gains `bridge` (until T-CHK-03).
- Acceptance:
  - Outside rollback gone: `rg -n "withScratch|scratchMap" packages/front/src` → none; `rg -n "savedIds|savedDeclIds" packages/front/src/types.ts` → none; `rg -n "types\.(decls|ids|aliases|namedAliases|refusedEnums|expanding|diagnostics)\b" packages/front/src` → none; `rg -n "restore(Set)?\(ctx\.types\." packages/front/src/lower/module.ts` → none. (The task text writes these as `rg -nE ...`; in ripgrep `-E` is an encoding flag, so I ran them without it.)
  - Caches private: `rg -n "^\s+(readonly )?(decls|ids|aliases|namedAliases|refusedEnums|expanding|diagnostics)\??:" packages/front/src/types.ts` → one match, line 80, `diagnostics`, inside `class TypeMapCaches` (the checkpoint record uses `at*` field names so no match outside the class; the other six caches are `readonly x = new ...` initialisers); `rg -n "refusedEnums: new Set" packages/front packages/*/test` → none.
  - No raw checker: `rg -n "\.checker\b|checker\s*\." packages/front/src/types.ts` → only two prose comments (words "this checker"), no code; `rg -nw checker packages/front/test/*.ts` outside comments and string literals → only `tsapi.test.ts:263-264` (the `rawChecker(adapter) === checker` bridge test of T-CHK-01, deleted with the bridge by T-CHK-07) and the rule fixtures inside `front-hygiene.test.ts`, which are the strings the hygiene self-test feeds the gate.
  - `pnpm vitest run packages/front/test/types-detached.test.ts` → 10 passed; `pnpm vitest run packages/front/test` → 49 files, 3377 tests passed.
  - Byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 48 goldens byte-identical; `gen-corpus-lean.mjs --check` → 129 corpus files byte-identical; census in a clean worktree of the claim commit `9d436cc7` (qadi at `../qadi`) vs the branch → `cmp` exit 0; `.reports/tsl/census/qadi.json` restored. No generator output changed, so no digest claims change.
  - `node scripts/check-front-hygiene.mjs` → `front hygiene: ok` (no stale entry); `pnpm typecheck:packages` (`scripts/check-steps/60`) → ok.
  - `pnpm check` in the worktree → only the known baseline failure (`tests/differential/evaluate-decision.differential.test.ts`, 3 tests, `fiber.succeedWith is not a function`, `../qadi` has effect@4.0.0): 190/191 files, 4788 passed + 3 failed. Every `scripts/check-steps/*` module 49-82 run individually → all OK (bad: 0).
  - `node .tasks/tracker.mjs` → valid apart from `TRACKER.md` being stale on this branch (regenerated on `main` at merge, per README).
- Bench (per-file worker processes, `node scripts/bench-front.mjs --qadi`, 6 alternating runs each of the claim commit and the branch, machine shared with other agents, so noisy): `fixtures.totalMs` base 9105 9409 9488 9743 10318 10561 (median 9616), branch 9690 9908 10210 10514 10538 10833 (median 10362, +8 %, inside the run-to-run spread of ~15 %); `qadi.totalMs` base median 11664, branch 11393 (-2 %); `qadi.msPerKloc` base ~1003, branch ~954. The copying checkpoint is therefore not a measurable cost at scale; the journal fallback of the Pitfalls was not needed. `.reports/tsl/bench/front.json` restored, not in the diff. T-CHK-07 still owns the epic-wide 10 % budget; these numbers are against the claim commit, T-CHK-01's against its own.
- Evidence: commit `323146fe` on `tsl/T-CHK-02-detached-type-mapping`; census, bench and check logs in the implementer's scratchpad only.
- Deviations:
  - **`call-flows.ts` uses a scratch session, not a bare `mapTypeDetached` per mapping.** The Deliverable says every scratch mapping becomes `mapTypeDetached(ctx.types, type, at)`. That cannot be byte-identical: the old scratch mappings accumulated their synthesized records in `ctx.types.decls` until the end of `libraryCallFlowRefusal`, and `nonRecordFlow(argMapped, mapped, decls)`, `describeType(..., decls)`, `recordsOf` resolve the `ref`s of those mappings through that table. A `mapTypeDetached` rolls back before the caller can use the result (a `{ length: number }` parameter would map to a `ref` to a record that is gone, and `Array.from(xss, (l: Len) => ...)` would stop being refused). So the mapper exports `withDetachedMapper(ctx, use)`, a scoped checkpoint with one rollback at the end (the same mechanism and all seven caches), whose `map(type, at)` is the old `scratchMap`. `mapTypeDetached` is exactly `withDetachedMapper(ctx, m => m.map(type, at))`, as specified and tested; it has no production caller in `src` today (its docs say when to use the session instead). The outside rollback, the `withScratch`/`scratchMap` names and the knowledge of the cache list are gone from `call-flows.ts`, which is the goal.
  - **`registerDataClassRecord` is keyed by the `CheckerAdapter` (`ctx.adapter`), not by the `TypeMapContext`.** The Pitfalls offer this branch: the table is documented as "per checker session and program-wide" (a data class is also mapped in the modules that import it, one `TypeMapContext` per module), and its reader `refuseDataClassMember` has only a `LowerContext`. Keying by context would lose records across modules; `adapter` is memoised per checker, so this is the old key.
  - `touches` amended under PROTOCOL §6.3: `packages/front/test/record-field-accounting.test.ts` and `packages/front/test/project.test.ts` (both read the checker directly in a test; migrated to `adapter.symbolAt/typeAt/properties/symbolFacts/typeFacts` so the acceptance "no raw checker in front tests" holds except for the two items above). Neither is touched by an open task.
  - `lower/context.ts` is not in `touches` and was not edited: `makeLowerContext` keeps its transitional `{ checker } | { adapter }` input union until T-CHK-07; no caller passes `checker` any more.
  - `adapter-effect.test.ts`'s channel-embedding cases used a hand-made `{ decls: new Map(...) } as unknown as TypeMapContext`, which cannot work with private caches; they now build a real context over the types fixture's project and register the declarations through `registerDeclaration`.
  - `mapType` of a field of a multi-member numeric enum returns a `ref` to the (refused, hence unregistered) enum, because `ids` is consulted before `refusedEnums`; only a single-member enum collapses to a literal that re-refuses. Pre-existing and harmless (the holding record is refused with the enum at collection: the fixture's `UsesMode` is absent from `declarations`), unchanged here; the fixture therefore uses a single-member enum, like `types.test.ts`'s `Mixed`.
  - `expanding` cannot be observed stuck through the public interface (`mapObject` removes its entry in a `finally`), so case (d) pins the observable behaviour (refusal, nothing registered, an ordinary mapping afterwards identical to a fresh context) rather than the set itself; the rollback of the set is by construction (`restoreSet(expanding)`).
- Open: none new. (`T-CHK-03` removes `chk()`/`rawChecker` from `types.ts` and its `bridge` ratchet entry; `T-CHK-04` migrates `call-flows.ts`/`expr.ts` checker calls and can keep using `withDetachedMapper`.)
- Next: reviewer: re-run the generators after rebase (goldens → corpus → digest; none changed here), `scripts/check-steps/*` individually, and the census `cmp` against a clean `main` worktree. T-CHK-03 builds on `chk(ctx)` in `types.ts`; T-CHK-04 on the `scratch: DetachedMapper` parameter now threaded through the flow helpers of `call-flows.ts`.

### 2026-10-04T10:45Z · claude-rev-chk02 · review → done
- Verdict: approved, merged (ff-only after a rebase onto main 426043d8, which brought T-SRC-03, T-VAL-03, T-CHK-09, T-PIPE-03).
- Re-run (worktree, rebased): every acceptance `rg` (with `-e`) → no match except the one `diagnostics` initialiser inside `class TypeMapCaches`; no raw checker in front tests beyond tsapi.test.ts bridge test and hygiene self-test strings; `types-detached.test.ts` 10 passed; `node scripts/check-front-hygiene.mjs` → ok; `pnpm typecheck:packages` → ok; goldens `--check` 48 identical; corpus `--check` 129 identical; census `cmp` vs a clean `main` worktree → identical (a run in the dirty primary checkout differed only in `advisory` counts, an environment effect, not the branch); `pnpm check` after the rebase → only the known baseline failure (evaluate-decision.differential, 3 tests), 197/198 files, 5345 passed; `scripts/check-steps/49-82` run individually → all exit 0; touches respected (the only extra file is the task file).
- Deviations judged: #1 accepted. The old `withScratch` accumulated scratch records until the end of `libraryCallFlowRefusal` and the flow helpers resolve `ref`s through them, so a per-mapping `mapTypeDetached` cannot be byte-identical; `withDetachedMapper` is the same mechanism with ONE rollback over all seven caches (strictly more than the old five). `mapTypeDetached` is specified, exported and tested but has no production caller (it is `withDetachedMapper(ctx, m => m.map(...))`). #2 accepted: adapters are memoised per checker (`tsapi.ts` WeakMap), so the key is the old one; no cross-program leak beyond what existed. `registerDeclaration` overwrites by id (the old writer was guarded by `has`); the only caller derives the id from its content, so no change. #4, #7 accepted.
- Mutation checks: disabling the `atDiagnostics`, `aliases`, `decls` restores fails `types-detached` (c)/(b)/(e); disabling the `ids` restore passes `types-detached` but fails 3 tests in `adapter-effect`/`record-field-accounting`; the `namedAliases` and `expanding` restores can be disabled with every test passing.
- Non-blocking follow-up for whoever next edits `types-detached.test.ts` (T-CHK-03/06): extend case (c) to assert `namedAliases` is cleared by a rollback taken before `collectTypeDecls` (`expanding` is unobservable by design), and add an `ids` assertion there.
- Bench (3 alternating runs, noisy shared machine): fixtures base 10127/9806/10494 vs branch 13911(outlier)/9609/9910; qadi base 10819/10285/12353 vs branch 11590/11665/10843: no measurable regression; the epic-wide 10 % budget stays with T-CHK-07.
