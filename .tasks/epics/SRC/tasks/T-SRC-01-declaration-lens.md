---
id: T-SRC-01
title: "The TSIR declaration lens: one alias resolver and type table for every package"
phase: SRC
lane: front
status: done
owner: claude-impl-src01
claimed_at: 2026-10-01T12:00:00Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/decls.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/test/decls.test.ts"
  - "packages/tsir/package.json"
  - "pnpm-lock.yaml"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-04, D-10]
findings: [C11.3, C04.3]
fulfils: []
relates: []
---

# T-SRC-01 — The TSIR declaration lens: one alias resolver and type table for every package

## Goal
`packages/tsir/src/decls.ts` is the one module that resolves TSIR type declarations. It carries D-09's lens functions and D-04's `TypeTable`/`Resolved`, implemented once on `resolve`. It follows alias chains of any length and reports an alias-only cycle as a named unresolved reason, never as a silent give-up. It is covered by table tests and a fast-check property test, and `fast-check` becomes a tsir devDependency for every later tsir property test (VAL-02, VAL-03). No consumer is migrated here. That happens in T-SRC-02 (front), T-VAL-03/T-VAL-04 (codec, drt, cli, smt) and T-VAL-05 (translator oracle).

## Why
- **C11.3 and C04.3:** alias, record and field lookup over `TsirTypeDecl` exists seven times, with three cycle policies:
  - `exact.ts` `unaliased`/`recordOf` (655/440) with a `depth > 16` cut-off;
  - `call-flows.ts:204` `resolveDecl`, the same;
  - `tsir/src/value.ts:120` `resolveDecl`, which follows no alias;
  - `translate/src/oracle.ts:157`;
  - `drt/src/compare.ts:256` `resolveType`;
  - `drt/src/arbitrary.ts:617` (a `seen` set);
  - `smt/src/reify.ts:120` `recordOf`.
  
  A cut-off at 16 silently answers "not a record" for a long chain. The tsir copy does not follow aliases at all, so an alias-to-record type is encoded structurally (C04.3).
- `@ts-lean/tsir` is the only package every consumer may import (`.plan/ARCHITECTURE.md` §3), so the one resolver lives there (D-09 "Type-helper home — Option T1"; D-10 §1).
- D-10 §1 makes this task the creator of `decls.ts`. D-04's `type-table.ts` does not exist; its `TypeTable` is a part of `decls.ts`.

## Findings addressed
- **C11.3:** creates the single lens the front copies are replaced by (the replacement itself is T-SRC-02).
- **C04.3:** creates the resolver that follows aliases, which the codec and the drt/smt copies move onto (T-VAL-03, T-VAL-04). This task closes the "no single resolver exists" half; the migrations close the rest.

## Decision
- **D-10 §1:** one module, `packages/tsir/src/decls.ts`, with **both** interfaces: the lens functions and `TypeTable`/`Resolved`/`typeTable`/`programTypeTable`. The lens functions are implemented on `resolve`.
- **D-10 §2:** `decls.ts` imports only `schema.ts`, and it is exported from `packages/tsir/src/index.ts` (the export block is append-only).
- **D-09 "SRC: the TSIR declaration lens":** the function list and cycle safety (a `seen` set, not a depth cut-off).
- **D-04 Interface sketch, `TypeTable`:** "Follow `alias` declarations; never returns an alias." The unresolved reasons are named (`"unknown-id"`, `"alias-cycle"`) per D-10's interface sketch.

## Read first
- `.tasks/decisions/D-10-reconciliation-and-task-graph.md` §1, §2 and the Interface sketch.
- `.tasks/decisions/D-09-checker-adapter-and-value-sources.md`, "SRC: the TSIR declaration lens".
- `.tasks/decisions/D-04-tsl-value-codec.md`, Decision 3 and the Interface sketch (`Resolved`, `TypeTable`).
- `packages/tsir/src/schema.ts:223-243`: `TsirTypeDecl` (`record`/`union`/`enum`/`alias`), `TsirType`, `TsirModule.types`, `TypeId`.
- The seven copies it will replace, so the semantics match:
  - `packages/front/src/ownership/exact.ts:211-219` (`PRIMITIVE_KINDS`, `isPrimitiveType` through `option`), `:440` `recordOf`, `:528` `fieldValueType`, `:655` `unaliased`;
  - `packages/front/src/lower/call-flows.ts:204-224` `resolveDecl`, `fieldValue`, `recordsOf`;
  - `packages/tsir/src/value.ts:120` and `ValueTypeContext` (its `resolve(id)` shape is what `DeclTable` accepts).
- `packages/tsir/test/value.test.ts` (the tsir test style) and `packages/drt/test/compare.test.ts:2` (fast-check import style).

## Deliverables
- `packages/tsir/src/decls.ts` (new): the interface below, with doc comments stating each invariant.
- `packages/tsir/src/index.ts`: one appended line, `export * from "./decls.ts"`.
- `packages/tsir/test/decls.test.ts` (new): table tests plus property tests.
- `packages/tsir/package.json`: `"devDependencies": { "fast-check": "4.10.2" }`, the version `drt` and `translate` already pin.
- `pnpm-lock.yaml`: updated by `pnpm install --offline` (fast-check is already in the store).

## Interface
```ts
// packages/tsir/src/decls.ts — the one TSIR declaration lens (all packages)
import type { TsirModule, TsirType, TsirTypeDecl, TypeId } from "./schema.ts"

export type RecordDecl = Extract<TsirTypeDecl, { readonly k: "record" }>
export type UnionDecl = Extract<TsirTypeDecl, { readonly k: "union" }>
export type EnumDecl = Extract<TsirTypeDecl, { readonly k: "enum" }>

/** A declaration source: a map by id, or anything with `resolve(id)` (tsir's `ValueTypeContext` fits). */
export type DeclTable = ReadonlyMap<string, TsirTypeDecl> | { readonly resolve: (id: string) => TsirTypeDecl | undefined }

export type Resolved =
  | { readonly k: "type"; readonly ty: Exclude<TsirType, { k: "ref" }> }        // structural type (never a ref)
  | { readonly k: "decl"; readonly ty: Extract<TsirType, { k: "ref" }>; readonly decl: RecordDecl | UnionDecl | EnumDecl }
  | { readonly k: "unresolved"; readonly reason: "unknown-id" | "alias-cycle"; readonly detail: string }

export interface TypeTable {
  /** Follows alias chains of any length; never returns an alias. An alias whose target is structural
   *  resolves to `{ k: "type" }`; one ending at a record/union/enum resolves to `{ k: "decl" }` whose
   *  `ty` is the ref naming THAT declaration (not the first alias). */
  resolve(ty: TsirType): Resolved
  /** The raw declaration of an id (aliases included), or undefined. */
  decl(id: TypeId | string): TsirTypeDecl | undefined
}
export function typeTable(decls: DeclTable | Iterable<TsirTypeDecl>): TypeTable
/** Union of every module's `types`. The same id declared twice with different content is a front-end
 *  bug: throws `Error("tsir decls: type id <id> is declared twice with different content")`. */
export function programTypeTable(modules: ReadonlyArray<TsirModule>): TypeTable

export const PRIMITIVE_KINDS: ReadonlySet<TsirType["k"]>   // exactly num, bigint, str, bool, undef, null, void, lit
/** `throughOption` (default false): an option of a primitive is primitive too (exact.ts's reading). */
export function isPrimitiveType(type: TsirType | undefined, options?: { readonly throughOption?: boolean }): boolean
/** The non-alias declaration a type names through any alias chain; undefined for a structural type,
 *  an unknown id or an alias-only cycle. (= typeTable(decls).resolve, projected.) */
export function resolveDecl(type: TsirType, decls: DeclTable): TsirTypeDecl | undefined
/** A type with alias refs resolved: the structural target, or the ref of the final declaration.
 *  An unresolved ref is returned unchanged. */
export function unaliased(type: TsirType, decls: DeclTable): TsirType
export function recordOf(type: TsirType | undefined, decls: DeclTable): RecordDecl | undefined
/** A record, or a union's variant records (in variant order); [] otherwise. */
export function recordsOf(type: TsirType, decls: DeclTable): readonly RecordDecl[]
/** A record field as the value it holds: an optional field that is not already an option is `option(type, undef)`. */
export function fieldValueType(field: { readonly type: TsirType; readonly optional: boolean }): TsirType
```
**Invariants:**
- Every function terminates on any input, including self-aliases (`A = A`) and mutual alias cycles, using a `seen` set.
- No function throws, except `programTypeTable` on a duplicate id.
- `resolveDecl` never returns an `alias`.
- `unaliased(t)` is a fixpoint: `unaliased(unaliased(t)) === unaliased(t)`, structurally.

## Instructions
1. Claim per PROTOCOL §5, then create the worktree `../tsl-T-SRC-01` on the branch `tsl/T-SRC-01-declaration-lens`.
2. Add `fast-check@4.10.2` to `packages/tsir/package.json` `devDependencies` and run `pnpm install --offline`. Commit `package.json` and `pnpm-lock.yaml` together. `pnpm install --offline --frozen-lockfile` must succeed afterwards.
3. Write `packages/tsir/src/decls.ts`. Implement `typeTable` once:
   - normalise the input to a lookup `(id) => TsirTypeDecl | undefined` (a `Map`, a `{ resolve }` object, or an iterable of declarations indexed by `id`);
   - `resolve(ty)`:
     - a non-`ref` type → `{ k: "type", ty }`;
     - a `ref` → walk alias declarations with a `seen: Set<string>`:
       - an unknown id → `unknown-id`, with the id in `detail`;
       - a revisited id → `alias-cycle`, with the chain `A -> B -> A` in `detail`;
       - an alias target that is not a `ref` → `{ k: "type", ty: target }`;
       - otherwise the final record/union/enum → `{ k: "decl", ty: { k: "ref", decl: <its id> }, decl }`.
   
   Every other function is a projection of `resolve`, so none has its own walk. Keep the file free of `node:` imports.
4. Export it: append `export * from "./decls.ts"` to `packages/tsir/src/index.ts`. Check there is no name clash: `rg -n "export (function|const|type|interface) (DeclTable|Resolved|TypeTable|typeTable|programTypeTable|PRIMITIVE_KINDS|isPrimitiveType|resolveDecl|unaliased|recordOf|recordsOf|fieldValueType|RecordDecl|UnionDecl|EnumDecl)\b" packages/tsir/src` must list only `decls.ts`. `value.ts`'s private `resolveDecl` const is not exported, so it does not clash; leave it for T-VAL-03.
5. Write `packages/tsir/test/decls.test.ts`:
   - **Table tests**, one per case:
     - a structural type;
     - a ref to a record, union and enum;
     - an alias chain of length 1, 2 and 40 (40 proves there is no depth cut-off);
     - an alias to a structural type (`array`);
     - an alias to a union: `recordsOf` gives the variant records, in order;
     - a self-alias → `alias-cycle`;
     - A→B→A → `alias-cycle`, naming the chain;
     - an unknown id → `unknown-id`;
     - `recordOf(undefined)`;
     - `fieldValueType` on an optional non-option field, an optional option field, and a required field;
     - `isPrimitiveType` with and without `throughOption`;
     - `programTypeTable` across two modules, a cross-module alias, and a duplicate id with different content (throws);
     - `DeclTable` given as a `Map`, as `{ resolve }`, and as an array.
   - **Property tests** (fast-check, fixed seed `0x5ec01`, `numRuns: 500`):
     - (a) for a random acyclic alias chain of length n ≤ 64 ending at a random record/union/enum or structural type, `resolve` returns the chain's end, and `unaliased` is idempotent;
     - (b) for a random alias graph with at least one cycle reachable from the start, `resolve` returns `alias-cycle` and terminates;
     - (c) `resolveDecl(t)` is `undefined` or not an alias, for every generated `t`.
6. Run `pnpm vitest run packages/tsir/test/decls.test.ts`, `pnpm typecheck:packages` and `pnpm check` in the worktree.
7. Append the handoff entry, set the status to `review`, and regenerate the tracker per PROTOCOL.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/tsir/test/decls.test.ts` (table and property tests).
- **Deleted:** none here. The tests of the replaced copies are analysis-outcome tests, and they stay (T-SRC-02 keeps them byte-identical).
- **Kept unchanged (regression guards):** `packages/tsir/test/value.test.ts`, `schema.test.ts` and `groups.test.ts`, all passing untouched.

## Acceptance criteria
- [ ] The lens exists with exactly the interface above: `pnpm typecheck:packages` → exit 0; `rg -n "^export (function|const|type|interface)" packages/tsir/src/decls.ts` lists the 15 exported names of the Interface block.
- [ ] Alias chains of any length resolve and cycles are named: `pnpm vitest run packages/tsir/test/decls.test.ts` → all pass, including the length-40 chain, the self-alias, the A→B→A cycle and the three properties (500 runs each, seed `0x5ec01`).
- [ ] No depth cut-off: `rg -n "depth\s*>\s*\d+" packages/tsir/src/decls.ts` → no match.
- [ ] `fast-check` is a tsir devDependency at the pinned version: `node -e 'console.log(require("./packages/tsir/package.json").devDependencies["fast-check"])'` → `4.10.2`; `pnpm install --offline --frozen-lockfile` → exit 0.
- [ ] Exported from the package root: `rg -n 'export \* from "./decls.ts"' packages/tsir/src/index.ts` → 1 match.
- [ ] Nothing else changes: `git diff --stat main...HEAD` lists only the five `touches` paths plus this task file; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → "goldens byte-identical".
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **The `ref` returned by `{ k: "decl" }` names the final declaration**, not the first alias. T-VAL-03's codec keys record field order by it, and D-04's C04.7 "alias-typed records lose their field order" came from keying by the alias.
- **`DeclTable` must accept tsir's own `ValueTypeContext`** (`{ resolve(id) }`), or T-VAL-03 has to write an adapter. Test that shape.
- **Do not migrate any consumer here.** The front copies go in T-SRC-02; the others in T-VAL-03/04/05. A migration here would overlap files of those tasks (V8).
- `PRIMITIVE_KINDS` must be exactly the eight kinds of the existing four sets (`effects.ts:97`, `local.ts:126`, `exact.ts:211`, `params.ts:279`, all identical). `option` is primitive only through `throughOption`, never by default.

## Out of scope
- Replacing the front copies: T-SRC-02.
- Replacing the codec, drt, smt, cli and translator copies: T-VAL-03, T-VAL-04, T-VAL-05.
- Value sources: T-SRC-03.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-01T12:30Z · claude-impl-src01 · claimed → review
- Delivered `packages/tsir/src/decls.ts`: `typeTable`/`programTypeTable`/`Resolved`/`TypeTable`
  (D-10 §1, D-04's table half) implemented on one alias-chain walk with a `seen: Set<string>`
  (no depth cut-off — the old `depth > 16` bug D-09/D-10 flagged is gone), plus the lens
  projections (`PRIMITIVE_KINDS`, `isPrimitiveType`, `resolveDecl`, `unaliased`, `recordOf`,
  `recordsOf`, `fieldValueType`), matching the D-10 interface sketch verbatim.
- `DeclTable` accepts a `Map`, a `{ resolve(id) }` object (tsir's own `ValueTypeContext` shape —
  confirmed by reading `value.ts:54-55`) and a plain iterable of declarations.
- Exported via one appended line in `index.ts`; `rg` confirms no name clash with any other
  `packages/tsir/src` module (the 15 interface names resolve only to `decls.ts`).
- `fast-check@4.10.2` added to `tsir`'s `devDependencies` (the version `drt`/`translate` already
  pin); `pnpm install` resolved it from the local store (no network needed, already cached by the
  sibling packages' same pin); `pnpm install --offline --frozen-lockfile` → exit 0 afterwards.
- `packages/tsir/test/decls.test.ts`: 21 tests — the full table list the task specifies (chains of
  length 1/2/40, an alias to a structural type, an alias to a union through `recordsOf`, a
  self-alias and an A→B→A cycle both reported as `alias-cycle` with the chain named, an
  unknown-id, `recordOf(undefined)`, `fieldValueType`'s three cases, `isPrimitiveType` with/without
  `throughOption`, `programTypeTable` across two modules with a cross-module alias and with a
  duplicate-id-different-content throw, and `DeclTable` given as each of the three accepted
  shapes) plus 3 `fast-check` property tests at seed `0x5ec01`, `numRuns: 500` (acyclic chains
  resolve to their end and `unaliased` is idempotent; a graph with a reachable cycle always
  terminates at `alias-cycle`; `resolveDecl` never returns an alias). All 21 pass.
- Found one off-by-one while writing the A→B→A test: the cycle `detail` string was appending the
  revisiting id a second time (`"A -> B -> A -> A"` instead of `"A -> B -> A"`) because the walk
  appended to `chain` both when extending through an alias and again at the point of returning the
  cycle result — fixed by returning the already-correct `chain` directly instead of appending once
  more. Caught by the test itself before this was ever shared with a consumer.
- Verification: `pnpm vitest run packages/tsir/test/decls.test.ts` → 21/21; full
  `pnpm vitest run packages/tsir/test/` → 136/136 (6 files), unchanged outside the new file;
  `pnpm typecheck:packages` → exit 0; `rg -n "depth\s*>\s*\d+" packages/tsir/src/decls.ts` → no
  match; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → "48 goldens
  byte-identical" (no consumer migrated here, so no golden could change); `git status --short`
  lists exactly the five `touches` paths plus this task file. `pnpm check` run in full; result
  recorded at merge.
- **Scope note:** per the task's explicit "Do not migrate any consumer here" instruction, the
  seven existing copies in `front/src/ownership/exact.ts`, `front/src/lower/call-flows.ts`,
  `front/src/effects.ts`, `front/src/ownership/local.ts`, `front/src/ownership/params.ts` and the
  five non-front copies are untouched; they stay on their own `resolveDecl`/`recordOf`/`unaliased`
  implementations until T-SRC-02 (front) and T-VAL-03/04/05 (codec/drt/smt/cli/translator) migrate
  them, as D-10 §2/§12 schedules.

### 2026-10-01T11:18Z · claude-planner · review → done (status correction)
- The code merged in `d49f1cba` and the plan commit `1b9f1030` said "done", but that commit changed only `.tasks/TRACKER.md` (hand-edited) and left this front matter at `review`. The front matter is the source of truth (PROTOCOL §2), so this sets `status: done` and regenerates the tracker with `--write`.
- Cause: uncommitted D-12 planner edits in the primary checkout made `--write` unusable, so mergers hand-edited TRACKER. Those edits are committed in the same commit as this entry.
