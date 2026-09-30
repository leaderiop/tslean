---
id: D-09
title: "How far does tsapi.ts deepen into the checker adapter ADR-EL-003 describes, how does the type mapper get a private 'map without registering' mode, and what is the value-sources module the ownership analyses share?"
status: decided
decided_by: claude-fork-d09
date: 2026-09-30
epics: [CHK, SRC]
adrs: [ADR-EL-003, ADR-EL-012]
reopens: []
human_gate: null
---

# D-09 — Checker adapter, detached type mapping, value sources

This record covers two questions, both about deepening modules inside `@ts-lean/front`:
- **CHK:** the checker adapter, plus the type mapper's detached mode.
- **SRC:** the value-sources module, plus the one TSIR declaration lens.

This decision **restores ADR-EL-003**. It does not reopen it, so no human gate is needed.

## Question

1. **CHK — the checker adapter.**
   - ADR-EL-003 says "all direct TypeScript imports **and API-shape adaptation** live in `packages/front/src/tsapi.ts`. Callers receive project-owned values rather than TypeScript API objects."
   - Today the import half holds: only `tsapi.ts` imports `typescript/unstable/*`.
   - The adaptation half does not hold:
     - `tsapi.ts` is 42 lines of re-exports.
     - Eleven files call `Checker` methods directly. About 113 call sites, by `grep -oE 'checker\.[a-zA-Z]+'` on main `87316129`:

       | File | Calls |
       |---|---|
       | `types.ts` | 40 |
       | `lower/expr.ts` | 21 |
       | `adapters/effect.ts` | 18 |
       | `mono.ts` | 10 |
       | `lower/call-flows.ts` | 8 |
       | `lower/module.ts` | 6 |
       | `origin.ts` | 4 |
       | `lower/context.ts` | 3 |
       | `trust.ts` | 1 |
       | `lower/stmt.ts` | 1 |
       | `lower/gen.ts` | 1 |

     - Callers cast API shapes: `types.ts:453/467/477/571` and about 20 more `as unknown as` handle and node views in `types.ts`, `call-flows.ts:44/130/263`, `lower/expr.ts:561–566`.
     - Flag bits are hard-coded:

       | Location | Constant | Correct? |
       |---|---|---|
       | `types.ts:578` | `OBJECT_FLAG_MAPPED = 1 << 5` | yes |
       | `lower/expr.ts:566` | `flags & 1` (HasRestParameter) | yes, but reads a private field |
       | `types.ts:1276` | `flag & 0b11` (rest/variadic) | **no** — see T-P0-67 |

     - Checker panic containment (`try { … } catch { return undefined }`) is re-implemented around `getTypeArguments` at `types.ts:458` and `call-flows.ts:117`, and around `getSignaturesOfType` at `call-flows.ts:132`.
   - How deep should the adapter go, and what enforces the seam?

2. **CHK — detached type mapping.**
   - `call-flows.ts:57–72` (`withScratch`) snapshots and rolls back `TypeMapContext`'s `decls`, `ids`, `aliases`, `namedAliases` and `diagnostics` from outside. It does not roll back `refusedEnums` or `expanding`.
   - `types.ts:1180–1195` performs its own ad hoc save/restore of `ids` and `decls` (the `namedUnionOf` undo).
   - How does "map a type without registering anything" become an operation of the type mapper, with its caches private?

3. **SRC.**
   - Which expression's value is "the same as", "part of", "a view of", or "fresh storage holding" which operand? Seven places answer this, each differently:
     - `local.ts:142` `isAllocation`
     - `local.ts:285` `contentsOf` / `holdsSharedValue`
     - `local.ts:563` `scanExpr`
     - `lower/receiver-mutation.ts:48` `isFreshTemporary`
     - `ownership/params.ts:94` `isFreshAllocation`
     - `ownership/exact.ts:291` `flowExact`
     - `effects.ts:110` `valueFlow` — the walk missed this one; it is the most complete of the seven
   - TSIR type helpers are duplicated:
     - The primitive-kind set exists four times: `effects.ts:97`, `local.ts:126`, `exact.ts:211`, `params.ts:279`.
     - Alias/record/field lookup exists twice in front: `exact.ts` `unaliased`/`recordOf`/`fieldValueType` (655/440/528) and `call-flows.ts:204–224` `resolveDecl`/`recordsOf`/`fieldValue`.
     - It exists five more times outside front: `tsir/value.ts:120`, `translate/oracle.ts:157`, `drt/compare.ts:256`, `drt/arbitrary.ts:617`, `smt/reify.ts:120`.
   - What is the shared module, where do the type helpers live, and how do the analyses' **intentional** differences stay expressible?

## Constraints

- **ADR-EL-003:** one adapter module absorbs the TS 7 API; callers receive project-owned values; requests are batched; the API process is closed in `finally` (already true: `withApi`).
- **ADR-EL-005:** origin recognition stays on the checker's canonical symbol (`origin.ts#unalias`). The adapter must expose alias following. It must not change it.
- **ADR-EL-012:** Tier-1 ownership soundness. A shared value-sources module must never make an analysis *accept* something it refuses today unless the new acceptance is proven sound.
- **Package rules (`.plan/ARCHITECTURE.md` §3):**
  - `tsir → effect` only; front, translate, drt and smt all import `@ts-lean/tsir`.
  - A TSIR type lens that every package can use must therefore live in `@ts-lean/tsir`.
  - Value sources are ownership-specific: only front consumes them.
- **The pinned TypeScript is `typescript@7.0.2`.** Its public `typescript/unstable/sync` surface already exports:
  - the `ElementFlags`, `ObjectFlags`, `SignatureFlags` and `SignatureKind` enums;
  - typed `Checker.getSignaturesOfType(type, SignatureKind)`, `getTypeArguments(TypeReference)`, `getIndexInfosOfType`, `isTypeAssignableTo` and `getParameterType`;
  - `TupleType.elementFlags` and `Signature.hasRestParameter`.

  So every hand-coded bit and every `as unknown as { getSignaturesOfType?… }` is avoidable today. See `node_modules/.pnpm/typescript@7.0.2/node_modules/typescript/dist/api/sync/api.d.ts:207–327, 511–527` and `dist/enums/elementFlags.js`.
- **In-flight `.plan` tasks.**
  - No claimed `.plan` task touches `packages/front/src/{tsapi,types,origin,mono,effects}.ts`, `lower/*` or `ownership/*`. The claimed ones are T-P2-55, T-P2-56, T-P4-07, T-PS-17, T-PS-18 and T-PS-22.
  - T-P0-67 (`todo`, S) touches `types.ts` and is the same class of bug as the hand-coded flags.
- **Coordination with sibling decisions:**
  - D-02 (flow positions) consumes value sources in `flowExact` and rewrites `call-flows.ts`.
  - D-03 (built-in rows) owns the built-in facts value sources read: fresh result, returns-operand, live view.
  - D-04 (tsl-value codec) owns alias resolution for value encoding.

## Options considered

### CHK — Option A: semantic checker adapter (opaque handles, named queries)

- `tsapi.ts` becomes the only module that:
  - calls a `Checker` method;
  - reads a Type/Symbol/Signature handle member (`getTarget`, `getSymbol`, `getAliasSymbol`, `elementFlags`, `objectFlags`, `value`, `declarations`, `hasRestParameter`);
  - interprets a flag enum;
  - reaches a node escape (`parent`, `getText`, `getSourceFile`);
  - contains a native panic.
- It exports a `CheckerAdapter`: about 30 named queries, deduplicated from today's 113 call sites.
- Handles are **opaque branded types** (`TypeRef`, `SymbolRef`, `SignatureRef`), so callers can only hand them back to the adapter.
- Decoded values are project-owned: tuple element kinds, signature shapes, index infos, literal values, type facts.
- The typed AST (`Node`, `SyntaxKind`, `SourceFile` and the node interfaces) stays visible, re-exported by `tsapi.ts`. The lowering is an AST walk, and the AST is the typed, stable half of the API.
- **Depth:** the adapter concentrates handle laziness, panic containment, batching, flag decoding and API casts, which today are spread over 11 files. It passes the deletion test: deleting it would return all of that to the callers.
- **Cost:** about 113 mechanical call-site rewrites, in 5 tasks.
- **Risk:** extraction speed. Mitigations:
  - Brands are zero-cost casts.
  - Batch variants (`typesAt`, `symbolsAt`) are kept.
  - Census timing is measured.

### CHK — Option B: typed surface only (ban the escape hatches, keep direct checker calls)

- Callers keep calling `checker.*`, now through the typed 7.0.2 surface.
- `tsapi.ts` re-exports the enums and hosts the handful of decoders the typed API does not cover (literal values, alias declarations, node text).
- A lint bans `as unknown as` over API objects and numeric flag masks outside `tsapi.ts`.
- **Depth:** shallow. Callers still learn:
  - the lazy-handle rules (e.g. "reading `target` as a property yields undefined", `types.ts:552`);
  - which calls panic on non-reference handles;
  - batching.
- **Upgrade cost:** a TS 7 minor upgrade still touches 11 files.
- It restores the letter of "no casts" but not ADR-EL-003's "callers receive project-owned values".
- **Cost:** small.

### CHK — Option C: adapter only for the awkward half

- Wrap only the queries that need shape knowledge (flags, tuple elements, signatures, index infos, type arguments, literal values, alias declarations).
- Plain typed queries (`getTypeAtLocation`, `getSymbolAtLocation`, `typeToString`) stay direct.
- **Depth:** medium. It leaves two ways to reach the checker, and a caller can bypass the adapter's panic containment and batching. That is a hypothetical seam with a real leak.

### Detached mapping — Option 1: journaled caches owned by types.ts (`mapTypeDetached`)

- Every mapper cache moves behind a private `TypeMapCaches` class inside `types.ts`:
  - `decls`, `ids`, `aliases`, `namedAliases`, `refusedEnums`, `expanding`
  - the declaration diagnostics
- The class exposes `checkpoint()` and `rollback(cp)`.
- `types.ts` exports `mapTypeDetached(ctx, type, at): TsirType | undefined`, which maps inside a checkpoint and always rolls back. Callers learn nothing about caches.
- The `namedUnionOf` undo at `types.ts:1180–1195` uses the same checkpoint/rollback.
- One mechanism serves both uses, and a new cache field is added in one class.
- The exported context keeps read-only views of the mapper's outputs:
  - `declarations(ctx): ReadonlyMap<string, TsirTypeDecl>`
  - `declarationDiagnostics(ctx): readonly Diagnostic[]`

### Detached mapping — Option 2: forked mapper instance (copy-on-write overlay)

- `forkTypeMapContext(ctx)` returns a child whose maps read through to the parent and write locally; the child is discarded.
- It is isolated by construction, but only for the fields the overlay wraps.
- It needs an overlay `Map` implementation with merged iteration, and it needs every reader of `ctx.decls` to go through the overlay.
- The `namedUnionOf` undo still needs rollback (it is "try, then keep or discard"), so two mechanisms would exist.

### SRC — Option X: one value-sources module, one-level shape plus derived deep queries

- `packages/front/src/value-sources.ts` answers, for any `TsirExpr`, how its value relates to its operands' values.
- This happens at **one level**, with a `switch` that is exhaustive over `TsirExpr["k"]`: a new node kind fails to compile, the same guarantee `tsir-walk.ts` gives traversal.
- Derived, transitive queries are built on the one-level answer and replace the seven helpers.
- Intentional differences are **named properties of a source**, not accidental case lists:
  - **`retyped`:** an `assumeCast` operand is the same value at another static type. Exactness must stop there; aliasing and freshness look through it.
  - **`view`:** a live `values`/`keys`/`entries` iterator shares the receiver's storage.
  - **`is`:** `valueOf` and a returns-operand mutator (`sort`, `set`) *are* their operand.
- **Built-in facts:** exactly one internal function reads them. Today that is `mutating-members.ts` `returnsFreshContainer`/`mutatingMemberOf`, plus the `LIVE_VIEW_*` sets moved out of `local.ts`. D-03's rows later replace that one function.

### SRC — Option Y: shared predicates only (freshness and primitive set), analyses keep their walks

- Export `isFreshStorage` and `PRIMITIVE_KINDS` from one module, and leave `contentsOf`, `valueFlow`, `scanExpr` and `flowExact` as they are.
- **Depth:** shallow. It is a shared helper, not a module owning the concept. The next reviewer-found position (e.g. 55baac12's live view) would again land in one analysis and not the others.

### Type-helper home — Option T1: `@ts-lean/tsir` `decls.ts` lens, the single alias resolver for all packages

- It is pure data-over-data, needs no TypeScript, and can be imported by every package under the dependency rules.
- It is cycle-safe with a `seen` set, not depth cutoffs: alias-only cycles are real (T-P4-11) and `depth > 16` silently gives up.

### Type-helper home — Option T2: a front-only `ownership/type-lens.ts`

- It keeps the five non-front copies alive and leaves D-04 to create a sixth.

## Decision

### CHK: Option A — a semantic checker adapter

`packages/front/src/tsapi.ts` is the checker adapter:
- **Rule 1.** It may become a directory, `tsapi/` with `index.ts`, but it stays one module with one interface.
- **Rule 2.** It is the only front module that:
  - (a) imports `typescript` or `typescript/*`;
  - (b) references the `Checker`, `Type`, `Symbol` or `Signature` types, or calls a checker method;
  - (c) reads a handle member or node escape (`parent`, `getText`, `getSourceFile`, `declarations`, `getTarget`, `getSymbol`, `getAliasSymbol`, `elementFlags`, `objectFlags`, `value`, `hasRestParameter`, `flags`);
  - (d) uses a flag enum or a numeric flag mask;
  - (e) contains a native panic.
- **Rule 3.** Callers hold a `CheckerAdapter`. `LowerContext.checker: Checker` and `TypeMapContext.checker: Checker` become `adapter: CheckerAdapter`.
- **Rule 4.** Callers receive opaque handles and decoded project-owned values.
- **Rule 5.** The typed AST re-exports stay.
- **Enforcement, two layers:**
  - **(i) The type system.** `tsapi.ts` stops exporting `Checker`, `Type`, `Symbol` and `Signature`, so a direct checker call does not compile.
  - **(ii) Front hygiene.**
    - New `FRONT_RULES` in `scripts/check-front-hygiene.mjs`, run by `scripts/check-steps/70-front-hygiene.mjs` and therefore by `pnpm check`, apply to `packages/front/src/**` except `packages/front/src/tsapi.ts` / `tsapi/**`. They reject:
      - `from "typescript` imports;
      - `\.checker\b`;
      - `as unknown as {…}` views naming any handle member in (c);
      - numeric flag masks (`flags … & <number>` and `1 << n`).
    - The rules land in CHK-01 with a **ratchet allowlist** of not-yet-migrated files. Each migration task removes its files from the list. CHK-05 deletes the allowlist.

### Detached mapping: Option 1

- `types.ts` owns a private `TypeMapCaches` with `checkpoint`/`rollback` over **all** caches (the five `withScratch` restored, plus `refusedEnums` and `expanding`, which it forgot).
- It exports `mapTypeDetached`.
- `call-flows.ts#withScratch` and `scratchMap` are deleted, and `types.ts:1180–1195` uses the checkpoint.
- The mutable cache fields leave the exported `TypeMapContext` interface. Readers use `declarations(ctx)` and `declarationDiagnostics(ctx)`.

### SRC: Option X + Option T1

- `packages/front/src/value-sources.ts` is the one module that decides value relations.
- `packages/tsir/src/decls.ts` is the one TSIR declaration lens for **all** packages.
- **Relation to D-04:** D-04's value-encoding alias resolution is the same function. The lens in `@ts-lean/tsir` wins as the single alias resolver, so the codec and the other packages consume it.
  - If the VAL epic reaches `tsir/value.ts` first, it creates `decls.ts` with exactly the interface below. The SRC task then only migrates front.
  - The five non-front copies are migrated by VAL (codec: `tsir/value.ts`, `translate/oracle.ts`, `drt/compare.ts`, `drt/arbitrary.ts`) and by D-06/D-08's epics (`smt/reify.ts`, and the alias part of `smt/encode.ts#sortFor`), each against this lens.
- **Boundaries:**
  - D-03's rows replace SRC's single built-in-fact reader. D-03's row schema must carry a **result relation** per member: `fresh | operand | view | part | opaque`.
  - D-02 receives the interface in "Interface sketch" below.

### T-P0-67 is absorbed by CHK

- The adapter's `tupleElements(type)` decodes `ElementFlags` through the enum, so the wrong-bit read disappears by construction.
- A dedicated task, CHK-02, carries T-P0-67's **full** acceptance, not only the decode:
  - a fixed tuple parameter maps to TSIR `tuple`;
  - optional, rest and variadic members are refused, naming the kind;
  - every fixed tuple that newly reaches the translator (element reads, destructuring, `Object.entries`, `Map` entries) is modelled faithfully or refused;
  - the Lean output agrees with Node on sample rows;
  - the `fixtures/apps` census is re-measured.
- How T-P0-67 is marked superseded is D-01's call.

## Rationale

- **CHK A over B and C.**
  - The value of ADR-EL-003's seam is that a TS 7 upgrade lands in one module. With B or C it still lands in up to 11 files.
  - Panic containment already exists in three copies; in B and C each caller must remember it.
  - The only defect in this area (T-P0-67) comes from a caller hand-decoding a flag that the pinned API exports as an enum. A seam that decodes once removes the whole class.
  - A's interface is wide (about 30 queries) but deep: each query hides handle laziness, panics and batching, and callers (`types.ts`, lowering, the Effect library adapter, mono, origin) stop needing to know TS 7 internals.
  - Branded opaque handles make the seam a compile-time fact, not a review convention.
  - The typed AST stays visible because lowering *is* an AST walk. Wrapping every `Node` would add indirection without hiding any behaviour, which fails the deletion test.
- **Option 1 over 2.** The type mapper already needs "try, then discard" internally (`namedUnionOf`). One checkpoint mechanism serves both uses and closes the `refusedEnums`/`expanding` gap: `withScratch` does not restore them today. A caller-visible "cache list" is exactly the knowledge the interface must hide.
- **SRC X over Y.**
  - Reading the code confirms the walk's finding: the seven helpers are one concept. `valueFlow`'s same/part/holds lattice (`effects.ts:79–88`) is already the sound general form. The others are projections of it with accidental omissions:
    - `isAllocation` misses `cond`/`logic`/`assumeCast` and fresh-container results;
    - `isFreshTemporary` misses `logic`;
    - `isFreshAllocation` misses constructors, `cond` and casts.
  - The one real, intentional difference is exactness stopping at `assumeCast`. Looking through `({ a: 1, b: 2 } as { a: number })` would call the literal exact at `{ a }` while it carries the excess key `b`; this is exactly the as-cast flow the T-P3-14 guard found. That difference becomes the `retyped` flag on a source instead of a missing `case`.
  - Y would leave the next missed position (55baac12 was one) to be found per analysis again.
- **T1 over T2.** Seven alias resolvers exist, with three different cycle policies (`depth > 16`, a `seen` set, none). `@ts-lean/tsir` is the only home all packages may import. D-04 needs the same function, so one lens wins over a front-local copy that would become the eighth.

### The claim that "all current divergences only over-refuse" is verified

This was checked by reading each helper's call sites on `87316129`:

| Helper | A `false` answer leads to | Direction |
|---|---|---|
| `local.ts:715/736` `isAllocation` | the local is "not allocated"; its mutation is refused (TSL-E300 path, spec 007 §1) | over-refusal |
| `receiver-mutation.ts:103` `isFreshTemporary` | the call is refused (TSL-E313) | over-refusal |
| `params.ts:619` `isFreshAllocation` | falls through to the last-use rule, otherwise TSL-E301 | over-refusal |
| `exact.ts:291` `flowExact` | `default: false`, so the widening/non-record check runs and refuses (TSL-E305) | over-refusal |

- Every `true` answer of the three freshness predicates is a subset of "top-level storage allocated by this evaluation, holding only what `contentsOf` records". The contents are tracked separately (`store(…, contentsOf(…))`), so no accepted case hides an alias.
- `valueFlow` and `contentsOf` differ only in how conservative they are:
  - `var v:` is `EMPTY` in `valueFlow` (module constants are not parameters) and `unknown` in `contentsOf` (shared storage).
  - Neither drops a local root.
- **Conclusion:** no silent unsoundness was found; the claim holds. This is a reading, not a proof. That is why SRC-03, which *widens acceptance*, carries a Node-vs-Lean probe per newly accepted shape.

## Interface sketch

### CHK: the adapter

```ts
// packages/front/src/tsapi.ts — the checker adapter (ADR-EL-003)
declare const typeBrand: unique symbol
declare const symbolBrand: unique symbol
declare const signatureBrand: unique symbol
export type TypeRef = { readonly [typeBrand]: true }            // opaque; only the adapter looks inside
export type SymbolRef = { readonly [symbolBrand]: true }
export type SignatureRef = { readonly [signatureBrand]: true }

export type TupleElementKind = "required" | "optional" | "rest" | "variadic"   // decoded from ElementFlags (enum, never bits)
export interface SignatureShape {
  readonly parameters: readonly SymbolRef[]
  readonly rest: boolean                     // Signature.hasRestParameter
  readonly returnType: TypeRef | undefined
}
export interface IndexInfo { readonly key: "string" | "number"; readonly value: TypeRef }
export type TypeFacts = ReadonlySet<                                      // decoded TypeFlags / ObjectFlags callers ask about
  "object" | "union" | "intersection" | "number" | "string" | "boolean" | "bigint" | "literal"
  | "undefined" | "null" | "void" | "any" | "unknown" | "never" | "typeParameter"
  | "reference" | "tuple" | "array" | "mapped" | "enum" | "esSymbol">
export type SymbolFacts = ReadonlySet<"alias" | "function" | "method" | "property" | "variable" | "class" | "interface" | "typeAlias" | "enum" | "enumMember" | "module" | "optional">

export interface CheckerAdapter {
  // symbols
  symbolAt(node: Node): SymbolRef | undefined
  symbolsAt(nodes: readonly Node[]): readonly (SymbolRef | undefined)[]        // batched
  shorthandValueSymbol(node: Node): SymbolRef | undefined
  canonicalSymbol(symbol: SymbolRef): SymbolRef                                // alias-following (ADR-EL-005; replaces origin.ts#unalias's checker use)
  symbolName(symbol: SymbolRef): string
  symbolId(symbol: SymbolRef): number
  symbolFacts(symbol: SymbolRef): SymbolFacts
  declarationsOf(symbol: SymbolRef): readonly Node[]
  // types
  typeAt(node: Node): TypeRef | undefined
  typesAt(nodes: readonly Node[]): readonly (TypeRef | undefined)[]            // batched
  typeOfSymbol(symbol: SymbolRef): TypeRef | undefined
  contextualType(node: Node): TypeRef | undefined
  nonNullable(type: TypeRef): TypeRef | undefined
  typeId(type: TypeRef): number
  typeFacts(type: TypeRef): TypeFacts
  typeText(type: TypeRef, at?: Node): string                                   // typeToString
  literalValue(type: TypeRef): string | number | bigint | boolean | undefined  // incl. the lone-surrogate U+FFFD caveat as a typed miss
  unionParts(type: TypeRef): readonly TypeRef[]
  properties(type: TypeRef): readonly SymbolRef[]
  typeArguments(type: TypeRef): readonly TypeRef[] | undefined                 // panic-contained; non-reference handle → undefined
  tupleElements(type: TypeRef): readonly { readonly kind: TupleElementKind; readonly type: TypeRef }[] | undefined
  indexInfos(type: TypeRef): readonly IndexInfo[]
  referenceName(type: TypeRef): string | undefined                             // target symbol name (Array, Map, …)
  aliasDeclaration(type: TypeRef): Node | undefined                            // alias symbol's declaration
  isAssignable(source: TypeRef, target: TypeRef): boolean | undefined          // undefined = checker panicked (caller decides)
  // signatures
  callSignatures(type: TypeRef): readonly SignatureRef[]                       // SignatureKind.Call, typed
  resolvedSignature(call: Node): SignatureRef | undefined
  signatureShape(signature: SignatureRef): SignatureShape
  parameterType(signature: SignatureRef, index: number): TypeRef | undefined
  // node escapes the typed AST does not cover
  nodeText(node: Node): string
  parentOf(node: Node): Node | undefined
  sourceFileOf(node: Node): SourceFile | undefined
}
export function withCheckerAdapter<A>(program: Program, use: (adapter: CheckerAdapter) => A): A
// Re-exported unchanged: Node, SourceFile, SyntaxKind, the node interfaces, skipTrivia, withApi.
// NOT exported any more: Checker, Type, Symbol, Signature, TypeFlags, SymbolFlags, ObjectFlags, ElementFlags.
```

**Invariants:**
- No query throws on a checker panic. A panic becomes `undefined`, or `false`/`[]` where the type says so.
- Batch queries preserve order.
- `TypeRef`s and `SymbolRef`s are valid only inside the `withCheckerAdapter` scope, as today's handles are.
- The exact query list is fixed by migration. CHK-02..04 may add a query only when a call site needs one, and never add a pass-through for a raw handle.

### CHK: detached type mapping

```ts
// packages/front/src/types.ts
export function mapTypeDetached(ctx: TypeMapContext, type: TypeRef, at: Node): TsirType | undefined
//   maps `type` and rolls back EVERY mapper cache (decls, ids, aliases, namedAliases, refusedEnums, expanding,
//   declaration diagnostics); undefined when the mapping is a diagnostic or embeds one.
export function declarations(ctx: TypeMapContext): ReadonlyMap<string, TsirTypeDecl>
export function declarationDiagnostics(ctx: TypeMapContext): readonly Diagnostic[]
// TypeMapContext keeps: adapter, sourceFile, sourceFiles, repoRoot, typeBindings, maxDepth; the caches become private.
```

### SRC: value sources

```ts
// packages/front/src/value-sources.ts
export type ValueSource =
  | { readonly k: "is"; readonly of: TsirExpr; readonly retyped: boolean }  // cond arms, logic operands, assumeCast (retyped: true), valueOf / returns-operand mutators (retyped: false)
  | { readonly k: "part"; readonly of: TsirExpr }                          // field/index reads; a non-fresh library or user call result may be part of any operand
  | { readonly k: "view"; readonly of: TsirExpr }                          // live values/keys/entries iterator: shares the operand's storage
  | { readonly k: "held"; readonly of: TsirExpr }                          // fresh storage holding the operand's value (literal items, spread sources, constructor args, fresh-container results)
  | { readonly k: "local"; readonly local: LocalId }                       // leaf: a local's value
  | { readonly k: "captured"; readonly local: LocalId }                    // a lambda's capture
  | { readonly k: "opaque" }                                               // unknown origin: module constant, libConst, user-call result, yield*, non-fresh library result

export interface ValueShape {
  readonly primitive: boolean            // static type is primitive: carries no reference (sources = [])
  readonly allocates: boolean            // this node itself creates new top-level storage
  readonly sources: readonly ValueSource[]
}
export function valueShape(expr: TsirExpr): ValueShape                   // one level, exhaustive over TsirExpr["k"]

export interface ValueRoots {                                            // transitive; replaces effects.valueFlow and local.contentsOf
  readonly same: ReadonlySet<LocalId>
  readonly part: ReadonlySet<LocalId>
  readonly view: ReadonlySet<LocalId>
  readonly held: ReadonlySet<LocalId>
  readonly opaque: boolean
}
export function valueRoots(expr: TsirExpr): ValueRoots
export function isFreshStorage(expr: TsirExpr): boolean                 // allocates, or every "is" source (casts included) is fresh
export function isUniquelyOwned(expr: TsirExpr): boolean                 // isFreshStorage && held/opaque empty (params' R-UniqueParam rule, named)
export function identitySources(expr: TsirExpr, options: { readonly acrossRetyping: boolean }): readonly TsirExpr[]
//   the leaf expressions whose value `expr` evaluates to, following "is" sources; stops at retyped ones unless asked.
```

**D-02 gets:**
- `identitySources(expr, { acrossRetyping: false })`, which replaces `flowExact`'s hand-listed `cond`/`logic` recursion;
- `isFreshStorage`;
- `valueShape` for any position-local question.

`flowExact` keeps its exactness policy (`sameType`, field checks); only the "which operands is this value" part moves.

### SRC: the TSIR declaration lens

```ts
// packages/tsir/src/decls.ts — the one TSIR declaration lens (all packages)
export type DeclTable = ReadonlyMap<string, TsirTypeDecl> | { readonly resolve: (id: string) => TsirTypeDecl | undefined }
export const PRIMITIVE_KINDS: ReadonlySet<TsirType["k"]>
export function isPrimitiveType(type: TsirType | undefined, options?: { readonly throughOption?: boolean }): boolean
export function resolveDecl(type: TsirType, decls: DeclTable): TsirTypeDecl | undefined   // follows alias chains; cycle-safe (seen set)
export function unaliased(type: TsirType, decls: DeclTable): TsirType
export function recordOf(type: TsirType | undefined, decls: DeclTable): Extract<TsirTypeDecl, { k: "record" }> | undefined
export function recordsOf(type: TsirType, decls: DeclTable): readonly Extract<TsirTypeDecl, { k: "record" }>[] // record, or a union's variant records
export function fieldValueType(field: { readonly type: TsirType; readonly optional: boolean }): TsirType
```

## Consequences for the plan

Task ids are suggestions under epic codes CHK and SRC; the parent assigns the final ids.

### CHK tasks

| Task | Size | Depends on |
|---|---|---|
| CHK-01 | M | — |
| CHK-S | S–M | CHK-01 |
| CHK-02 | M | CHK-01 |
| CHK-03 | L | CHK-01, CHK-S |
| CHK-04 | M | CHK-01 |
| CHK-05 | S | CHK-02, CHK-03, CHK-04 |

- **CHK-01 — adapter skeleton and ratchet.** Depends on nothing.
  - Delivers: `CheckerAdapter`, branded handles, `withCheckerAdapter`, panic containment, batch queries.
  - Migrates the small users: `origin.ts`, `lower/context.ts`, `trust.ts`, `lower/stmt.ts`, `lower/gen.ts`, `lower/module.ts`, `project.ts`/`extract.ts` wiring.
  - Adds the hygiene rules with the ratchet allowlist: `types.ts`, `lower/expr.ts`, `lower/call-flows.ts`, `adapters/effect.ts`, `mono.ts`.
  - Tests: `packages/front/test/tsapi.test.ts`. These are adapter-interface tests on tiny projects, using `withProject`:
    - panic containment of `typeArguments` on a non-reference handle;
    - batch order;
    - `canonicalSymbol` over a re-export chain (EV-18 rows);
    - `signatureShape.rest`.
- **CHK-S — detached type mapping.** Depends on CHK-01.
  - `TypeMapCaches` with checkpoint/rollback, `mapTypeDetached`, `declarations()`, `declarationDiagnostics()`.
  - `types.ts:1180–1195` uses the checkpoint.
  - Deletes `withScratch` and `scratchMap` in `call-flows.ts`.
  - Test, through the interface: extract a program with and without a detached mapping of an inline library parameter type (`Array.from` with a callback over `{ length: number }`). The TSIR must be byte-identical and no declaration may leak. This must include a type that registers a refused enum and one that recurses (`expanding`).
- **CHK-02 — the type mapper through the adapter, absorbing T-P0-67.** Depends on CHK-01.
  - Migrates all 40 calls and handle casts in `types.ts`.
  - Replaces `OBJECT_FLAG_MAPPED` and `flag & 0b11` with `typeFacts(t).has("mapped")` and `tupleElements`.
  - `mapTuple` refuses exactly optional/rest/variadic, naming the kind.
  - Carries T-P0-67's whole acceptance: TSIR `tuple` for fixed tuples; translator reachability audit (element reads, destructuring, `Object.entries`, `Map` entries) with faithful modelling or refusal; Node-vs-Lean rows; census re-measured; goldens regenerated with every delta explained.
- **CHK-03 — lowering through the adapter.** Depends on CHK-01 and CHK-S.
  - Covers `lower/expr.ts` (21 calls; `callbackShape` uses `callSignatures` + `signatureShape`, and the `& 1` read goes away) and `lower/call-flows.ts` (8 calls; the casts at 44/130/263 go away).
  - Sequencing with D-02: FLOW tasks that edit `call-flows.ts` depend on CHK-03, unless the parent schedules FLOW first and folds this migration into it. Either way, one task owns `call-flows.ts` at a time.
- **CHK-04 — the Effect library adapter and mono through the adapter.** Depends on CHK-01.
  - Covers `adapters/effect.ts` (18 calls) and `mono.ts` (10).
- **CHK-05 — close the seam.** Depends on CHK-02, CHK-03 and CHK-04.
  - Stops exporting `Checker`, `Type`, `Symbol`, `Signature` and the flag enums.
  - Deletes the ratchet allowlist.
  - Adds a hygiene self-test proving each rule fires on a planted violation.
  - Updates ADR-EL-003's Consequences text only if the reviewer asks. The decision is unchanged, so no CCR is expected unless `spec/` changes.
  - Measures qadi front-census wall time before and after; a regression above 10 % is a failure.
- **Tests (replace, don't layer):**
  - The adapter's behaviour is tested only in `tsapi.test.ts`.
  - Existing type-mapper and lowering tests stay, because they test those modules' own interfaces.
  - Any test that constructs a raw `Checker` stub is rewritten against a real project; none are expected.

### SRC tasks

| Task | Size | Depends on |
|---|---|---|
| SRC-01 | M | — |
| SRC-02 | M | SRC-01 |
| SRC-03 | L | SRC-02 |

D-02's `flowExact` rewrite depends on SRC-02.

- **SRC-01 — the TSIR declaration lens.** Depends on nothing (coordinate with VAL: whichever lands first creates it).
  - Adds `packages/tsir/src/decls.ts`, exported from `index.ts`, with `packages/tsir/test/decls.test.ts`: alias chains, alias-only cycles, a union's records, optional fields, `throughOption`.
  - Migrates every front copy:
    - the primitive-kind sets: `effects.ts:97`, `local.ts:126`, `exact.ts:211`, `params.ts:279`;
    - `exact.ts` `recordOf`/`unaliased`/`fieldValueType`;
    - `call-flows.ts` `resolveDecl`/`recordsOf`/`fieldValue`.
  - Behaviour-preserving: TSIR goldens, corpus and census are byte-identical, except where `depth > 16` gave up on a genuine cycle. Each such delta is explained.
  - The non-front copies belong to VAL / RUN / CLAIM, which must use this lens.
- **SRC-02 — the value-sources module.** Depends on SRC-01.
  - Adds `value-sources.ts`, exhaustive over `TsirExpr["k"]` (22 kinds on `87316129`), and moves the built-in fact reads into it:
    - `returnsFreshContainer`, `mutatingMemberOf(...).returnsOperand`;
    - `LIVE_VIEW_OWNERS`/`LIVE_VIEW_MEMBERS` and `valueOf` from `local.ts:159–181`.
  - Migrates the two sound, complete helpers, **behaviour-preserving**:
    - `effects.ts#valueFlow` → `valueRoots`;
    - `local.ts#contentsOf`/`holdsSharedValue` → `valueRoots`;
    - `local.ts#resultSharesReceiverSlots`/`liveViewRoot` → `view` sources.
  - Tests: `packages/front/test/value-sources.test.ts`, table-driven over every kind with synthetic TSIR (`test/support/tsir-positions.ts`).
    - It includes the 55baac12 cases: live view; a fresh literal holding a shared value.
    - It includes a compile-time exhaustiveness guard.
  - TSIR goldens, corpus and census are byte-identical.
- **SRC-03 — freshness through value sources.** Depends on SRC-02.
  - `isAllocation`, `isFreshTemporary` and `isFreshAllocation` become `isFreshStorage` / `isUniquelyOwned`.
  - The value-carrying cases of `local.ts#scanExpr` (var/field/index/lambda/cond/logic/assumeCast/literals) read `valueRoots`. Evaluation order, call retention and `resultDiscarded` stay in `local.ts`: they are escape policy, not value relations.
  - **Acceptance widens.** Newly accepted shapes include `const t = c ? [] : []; t.push(1)`, `(a || [x]).push(…)` over fresh operands, and `touch(new Map())`.
  - Every newly accepted shape gets:
    - a front test;
    - a Node-vs-Lean e2e row showing agreement;
    - a DRT run on the affected corpus functions with 0 divergences.
  - Census and goldens are re-measured, and every changed outcome is listed in the handoff.
  - Waste deleted: `receiver-mutation.test.ts`'s direct `isFreshTemporary` cases, whose cases move to `value-sources.test.ts`. The analysis-outcome tests stay.
- **D-02 handoff:** `exact.ts#flowExact` is rewritten on `identitySources(expr, { acrossRetyping: false })` in a FLOW task that depends on SRC-02. The `assumeCast` stop is preserved and becomes a named test ("an as-cast literal is not exact at the cast type").
- **D-03 handoff:**
  - When built-in rows land, the row schema carries `result: "fresh" | "operand" | "view" | "part" | "opaque"`, plus `operand: "receiver" | "arg0"` for `operand`.
  - `value-sources.ts`'s single fact reader switches to rows, and `FRESH_RESULTS` and the `LIVE_VIEW_*` sets are deleted.
  - That switch is a BLT task and must leave `value-sources.test.ts` green unchanged.
- **Spec/CCR impact:**
  - CHK: none unless ADR-EL-003's text is touched.
  - SRC-03: changes acceptance, so it updates `spec/components/007-ownership-tier1.md` where it enumerates fresh shapes (§1 "every reaching definition allocates"; the R-UniqueParam fresh allocation) and needs a CCR.
  - CHK-02: may touch `spec/components/005-tsir-v0.md` if tuple reachability changes documented refusals, and needs a CCR if so.

## Migration path

1. **CHK-01.**
   - The adapter exists alongside direct use.
   - Small users are migrated.
   - The hygiene rules land, with an allowlist of exactly the five unmigrated files.
   - Gate: `pnpm check` green.
2. **CHK-S.** Detached mapping lands. `call-flows.ts` uses `mapTypeDetached`; nothing else changes. Goldens are byte-identical.
3. **SRC-01.** The lens lands in `@ts-lean/tsir`, and front copies are replaced. Byte-identical.
4. **CHK-02, CHK-03, CHK-04.** These run in any order and in parallel: their `touches` are disjoint, apart from the append-only hygiene allowlist line each removes. Each removes its files from the allowlist.
   - CHK-02 also carries T-P0-67's reachability work and census.
5. **SRC-02.** The module lands; `valueFlow` and `contentsOf` are migrated. Byte-identical.
6. **SRC-03.** Freshness predicates and `scanExpr` value cases are migrated. Acceptance widens, with each widening probed against Node and DRT.
7. **CHK-05.** Raw types are unexported and the allowlist is deleted. The seam is closed by the compiler and the hygiene gate.
8. **Handoffs.**
   - D-02's `flowExact` rewrite runs after SRC-02 (and after CHK-03 if it edits `call-flows.ts`).
   - D-03's row switch runs after SRC-02.

## Verification

- **The hygiene gate.** `node scripts/check-front-hygiene.mjs` reports 0 violations after CHK-05, and its self-test shows each new rule firing on a planted violation.
- **Counts.**
  - `grep -rE 'checker\.[a-zA-Z]+\(' packages/front/src --exclude-dir=tsapi | grep -v '^packages/front/src/tsapi.ts'` → 0.
  - `grep -rn 'as unknown as' packages/front/src` shows no API-shape views outside `tsapi`.
  - `grep -rnE '1 << [0-9]|flags[^&]*& *(0[bx])?[0-9]' packages/front/src` shows none outside `tsapi`.
- **T-P0-67.**
  - `(p: readonly [number, string]) => p[0]` extracts to TSIR `tuple` and its Lean agrees with Node.
  - `[number, ...string[]]` is refused, naming "rest".
- **Detached mapping.**
  - The interface test above passes: byte-identical TSIR with and without detached mappings, covering a refused enum and a recursive type.
  - `grep -n 'withScratch' packages/front/src` → 0.
- **Duplication.**
  - `grep -rn '"num", "bigint", "str", "bool"' packages/*/src` → exactly one hit (`tsir/src/decls.ts`) after SRC-01 and the VAL/RUN/CLAIM migrations.
  - `grep -rnE 'function (unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType)\b' packages/*/src` → only `tsir/src/decls.ts`.
- **Value sources.**
  - `value-sources.test.ts` covers all 22 expression kinds, and deleting a `case` fails to compile.
  - After SRC-02: goldens, corpus and census are byte-identical.
  - After SRC-03: every census delta is a newly *accepted* shape backed by a Node-vs-Lean row and the DRT gate (`ts-lean drt`, 0 divergences). No newly *refused* shape appears, unless it is explained as a found bug.
- **Performance.** Qadi front-census wall time is within 10 % of the pre-CHK baseline, with both numbers recorded in the CHK-05 handoff.

## Open risks

- **The unstable API changes a handle member.** This is exactly the churn the adapter exists to absorb. `tsapi.test.ts` pins the behaviour of every query against real projects, so a TS bump fails in one test file.
- **Branding friction.** `TypeRef`s are used as `Map` keys and for identity (`expanding` by handle id; `exactLiteralIndex` by id). Keying uses `typeId(ref)`, never object identity, to stay safe if the adapter ever re-wraps handles.
- **SRC-03 widening is unsound somewhere.** Mitigations:
  - one probe per newly accepted shape, run against Node;
  - the DRT gate;
  - the T-P3-14-style black-box position sweep, extended to the freshness predicates.
  - Any disagreement blocks the task; it is not waived.
- **Merge contention on `call-flows.ts`** (CHK-S, CHK-03 and FLOW all edit it). Mitigation: explicit `depends_on` ordering, one owner at a time (`.plan` PROTOCOL §3.4-style overlap rule).
- **VAL creates `decls.ts` first with a different shape.** The shape is fixed here. The parent must copy this interface into the VAL task, or reconcile D-04 to it.
- **Performance** of about 30 extra function hops per checker query is negligible next to IPC. Batching must be preserved: `typesAt`/`symbolsAt` for the hot loops in `types.ts` and `lower/expr.ts`. The CHK-05 timing check catches regressions.
