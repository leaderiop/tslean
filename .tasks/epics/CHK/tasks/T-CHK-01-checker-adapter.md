---
id: T-CHK-01
title: "The checker adapter: branded handles and the full named-query surface; small users migrated; hygiene ratchet"
phase: CHK
lane: front
status: in-progress
owner: claude-impl-chk01
claimed_at: 2026-10-04T03:46Z
size: M
priority: normal
depends_on: [T-FLOW-01, T-P2-56]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/origin.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/test/fixtures/tsapi/**"
  - "packages/front/test/origin.test.ts"
  - "packages/front/test/front-hygiene.test.ts"
  - "scripts/check-front-hygiene.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-10]
findings: [C09.1]
fulfils: []
relates: []
---

# T-CHK-01 — The checker adapter: branded handles and the full named-query surface; small users migrated; hygiene ratchet

## Goal
`packages/front/src/tsapi.ts` becomes the checker adapter ADR-EL-003 describes.

It exposes:
- `CheckerAdapter` with D-09's **complete** named-query surface;
- branded handles (`TypeRef`, `SymbolRef`, `SignatureRef`), transitionally open;
- panic containment, batching and decoded flags, including the AST `NodeFlags` binding kind.

The small users go through it. Every *cross-file* function that takes a raw `Checker` takes a `CheckerAdapter` instead, so migrated files never hold a raw checker. `scripts/check-front-hygiene.mjs` gains the adapter rules and a **ratchet allowlist** naming each not-yet-migrated `(file, rule)` pair and the task that removes it. A stale entry fails the gate. A self-test proves every rule fires. The qadi front-bench baseline is recorded for T-CHK-07's 10 % budget. Outputs are byte-identical.

## Why
- **C09.1:** `tsapi.ts` is 42 lines of re-exports. About 113 checker calls sit in 11 front files: `types.ts` about 40, `lower/expr.ts` about 21, `adapters/effect.ts` 18, `mono.ts` 10, `lower/call-flows.ts` 8, `lower/module.ts` 6, `origin.ts` 4, `lower/context.ts` 3, and one each in `trust.ts`, `lower/stmt.ts` and `lower/gen.ts`.
- ADR-EL-003 says "all direct TypeScript imports **and API-shape adaptation** live in `packages/front/src/tsapi.ts`. Callers receive project-owned values." The import half holds; the adaptation half does not.
- The only defect in this area so far, T-P0-67, is a caller hand-decoding a flag the pinned API exports as an enum. A seam that decodes once removes the whole class.
- **D-10 §7:** this task delivers the **complete** surface, so migration tasks (T-CHK-03/04/05) never edit `tsapi.ts`. A missing query is a `touches` amendment under PROTOCOL §6.3.

## Findings addressed
- **C09.1:** the adapter, the small users, and the signature ratchet. It is closed in full when T-CHK-07 unexports the raw types and deletes the ratchet.

## Decision
- **D-09 "CHK: Option A — a semantic checker adapter"**, Rules 1–5, and the Interface sketch "CHK: the adapter". Its invariants:
  - no query throws on a checker panic;
  - batch queries preserve order;
  - handles are valid only inside the project scope;
  - there is no pass-through for a raw handle.
- **D-09 enforcement (ii):**
  - the new `FRONT_RULES` land here with a ratchet allowlist of exactly the unmigrated files;
  - each migration task removes its entries;
  - T-CHK-07 deletes the allowlist.
- **D-10 §7:** `tsapi.ts` is CHK-01 → CHK-07. The order on `scripts/check-front-hygiene.mjs` is CHK-01 → CHK-03 → CHK-04 → CHK-05 → CHK-07. `lower/module.ts` goes T-P2-56 → BUG-06 → FLOW-01 → **CHK-01** → BLT-03.
- **This task's migration mechanics** (they refine D-09 without changing its decision; record any deviation in the handoff):
  - **Open brands:** `TypeRef = Type & { readonly [typeBrand]?: "TypeRef" }` (and the same for symbols and signatures). This keeps unmigrated files compiling while migrated files already speak in refs. T-CHK-07 closes them to opaque `{ readonly [typeBrand]: "TypeRef" }`.
  - **Project scope:** D-09's `withCheckerAdapter(program, use)` is realised as `LoadedProject.adapter`, created by `withProject` from the checker it already owns. The handle scope is the `withProject` callback, as today.
  - **Bridge:** one export, `rawChecker(adapter): Checker`, is permitted only in ratchet-allowlisted `(file, "bridge")` pairs, and is deleted by T-CHK-07.

## Read first
- `spec/decisions/003-ts7-checker-front-end.md` (ADR-EL-003).
- `.tasks/decisions/D-09-checker-adapter-and-value-sources.md`: "CHK — Option A", "CHK: the adapter" (Interface sketch and invariants), "Consequences" CHK-01.
- `.tasks/decisions/D-10-reconciliation-and-task-graph.md` §7 (the front column, `tsapi.ts` complete surface, the hygiene order).
- The pinned API: `node_modules/.pnpm/typescript@7.0.2/node_modules/typescript/dist/api/sync/api.d.ts`:
  - `Checker`, 207–327;
  - `TypeObject` fields `flags`/`objectFlags`/`elementFlags`/`value`/`target`/`aliasSymbol`, around 410–440;
  - `Signature`, 511–527 (`hasRestParameter`, `getParameters`);
  - the enums re-exported at line 21 (`ElementFlags`, `ObjectFlags`, `SignatureFlags`, `SignatureKind`, `SymbolFlags`, `TypeFlags`).
  
  `dist/enums/elementFlags.enum.d.ts`: Required = 1, Optional = 2, Rest = 4, Variadic = 8. `dist/ast/index.d.ts:6` exports `NodeFlags`.
- Today's small users and cross-file entry points:
  - `packages/front/src/origin.ts:47-195`: `unalias`, `symbolFor`, `esOrigin`, `isEsGlobalAt`, `resolveOrigin`;
  - `trust.ts:33,62`: `scanTsIgnoreComments`, `scanAnyTypedValues`, which read `intrinsicName`;
  - `lower/context.ts:18,60-140`: `LowerContext.checker`, `moduleDeclId`, `makeLowerContext`;
  - `lower/stmt.ts:20,235`: `typeAt`, and `view.flags & 2`/`& 1`, which are `NodeFlags` Let/Const;
  - `lower/gen.ts:126`;
  - `lower/module.ts`:
    - 42–58 (`typeAt`, `returnTypeAt` with its `getSignaturesOfType` cast);
    - 195 (`planMonomorphizationSafe`), 454 (`typeContext`), 804, 944 (`list.flags`);
    - 970/1089/1097 (`serviceTable`/`dataClassOf`), 1265–1284;
  - `project.ts:37-46,187-220` (`LoadedProject`, `withProject`);
  - `extract.ts:196-197`;
  - cross-file raw-checker APIs in unmigrated files:
    - `adapters/effect.ts`: `serviceTable` 215, `portOfTagReference` 347, `dataClassOf` 369, `dataClassOfType` 438;
    - `mono.ts:72`: `PlanMonomorphizationInputs.checker`;
  - `types.ts:1131,1379,1672,1732,1735,1749`: its calls into `effect.ts`.
- `scripts/check-front-hygiene.mjs` (the rules today) and `scripts/check-steps/70-front-hygiene.mjs`, which runs it in `pnpm check`.
- `scripts/bench-front.mjs` (`--qadi` writes `.reports/tsl/bench/front.json` `qadi.totalMs`/`msPerKloc`; it needs `../qadi` or `QADI_SRC`).
- Line numbers are on `main` @ 87316129. T-FLOW-01, BUG-05, BUG-06 and T-P2-56 edit some of these files first, so re-locate by name.

## Deliverables
- **`packages/front/src/tsapi.ts`:**
  - the Interface below;
  - `checkerAdapter(checker)`, whose implementation holds every handle-member read, `as unknown as` API view, flag-enum decode, and `try … catch` around a native call in the front end;
  - a header comment listing each query and the call sites it serves (the inventory of Instruction 1).
- **`packages/front/src/project.ts`:** `LoadedProject.adapter: CheckerAdapter`, created in `withProject`. `checker` stays, marked `@deprecated transitional: removed by T-CHK-07`.
- **`packages/front/src/lower/context.ts`:**
  - `LowerContext.adapter` (required);
  - `makeLowerContext` accepts `{ adapter }`, or, transitionally, `{ checker }`, for `specs.ts` until T-CHK-02;
  - `LowerContext.checker` stays as a transitional field, set via `rawChecker(adapter)` when only an adapter is given;
  - `moduleDeclId` and the other own calls go through the adapter.
- **`origin.ts`, `trust.ts`, `lower/stmt.ts`, `lower/gen.ts`, `lower/module.ts`, `extract.ts`:** migrated. No `checker` access, no flag enum, no numeric mask, no API view.
  - `origin.ts`'s exported functions take a `CheckerAdapter`. `unalias` is deleted, since `canonicalSymbol` replaces it.
  - `extract.ts` passes `project.adapter` to `trust.ts`.
- **The signature ratchet, in the unmigrated files:**
  - `adapters/effect.ts`: `serviceTable`, `portOfTagReference`, `dataClassOf` and `dataClassOfType` take `adapter: CheckerAdapter`; bodies use `const checker = rawChecker(adapter)` until T-CHK-05, and its `unalias` calls become `adapter.canonicalSymbol`.
  - `mono.ts`: `PlanMonomorphizationInputs.adapter`; the body bridges likewise.
  - `lower/expr.ts`: its `origin.ts` calls pass `ctx.adapter`.
  - `types.ts`: its calls into `effect.ts` pass `adapterOf(ctx)`, a transitional helper (`ctx.adapter ?? memoised checkerAdapter(ctx.checker)`); `TypeMapContext` gains an optional `adapter`, which `module.ts` sets.
- **`scripts/check-front-hygiene.mjs`:** the adapter rules and the ratchet (Instruction 5). `checkFrontHygiene(root, options?)` accepts injected rules and ratchet for the self-test.
- **`packages/front/test/tsapi.test.ts` and `packages/front/test/fixtures/tsapi/{tsconfig.json,input.ts,reexport-a.ts,reexport-b.ts}`:** adapter-interface tests on a small real project.
- **`packages/front/test/front-hygiene.test.ts`:** the self-test.
- **`packages/front/test/origin.test.ts`:** calls `resolveOrigin(adapter, program, node)`; its assertions are unchanged.

## Interface
```ts
// packages/front/src/tsapi.ts — the checker adapter (ADR-EL-003). Only module that imports typescript/*.
import type { Checker, Program, Type, Symbol as TsSymbol, Signature } from "typescript/unstable/sync"
declare const typeBrand: unique symbol
declare const symbolBrand: unique symbol
declare const signatureBrand: unique symbol
/** TRANSITIONAL open brands: assignable to and from the raw handle so unmigrated files compile. T-CHK-07 closes them. */
export type TypeRef = Type & { readonly [typeBrand]?: "TypeRef" }
export type SymbolRef = TsSymbol & { readonly [symbolBrand]?: "SymbolRef" }
export type SignatureRef = Signature & { readonly [signatureBrand]?: "SignatureRef" }

export type TupleElementKind = "required" | "optional" | "rest" | "variadic"    // decoded from ElementFlags (the enum, never bits)
export interface SignatureShape { readonly parameters: readonly SymbolRef[]; readonly rest: boolean; readonly returnType: TypeRef | undefined }
export interface IndexInfo { readonly key: "string" | "number"; readonly value: TypeRef }
export type TypeFacts = ReadonlySet<"object" | "union" | "intersection" | "number" | "string" | "boolean" | "bigint" | "literal"
  | "undefined" | "null" | "void" | "any" | "unknown" | "never" | "typeParameter" | "reference" | "tuple" | "array" | "mapped" | "enum" | "esSymbol" | "error">
export type SymbolFacts = ReadonlySet<"alias" | "function" | "method" | "property" | "variable" | "class" | "interface" | "typeAlias"
  | "enum" | "enumMember" | "module" | "optional">
export type BindingKind = "var" | "let" | "const" | "using" | "awaitUsing"      // decoded from NodeFlags (AST)

export interface CheckerAdapter {
  // symbols
  symbolAt(node: Node): SymbolRef | undefined
  symbolsAt(nodes: readonly Node[]): readonly (SymbolRef | undefined)[]        // batched, order preserved
  shorthandValueSymbol(node: Node): SymbolRef | undefined
  canonicalSymbol(symbol: SymbolRef): SymbolRef                                // follows aliases (ADR-EL-005); cycle-safe
  symbolName(symbol: SymbolRef): string
  symbolId(symbol: SymbolRef): number
  symbolFacts(symbol: SymbolRef): SymbolFacts
  declarationsOf(symbol: SymbolRef): readonly Node[]                           // resolved; the value declaration first when there is one
  // types
  typeAt(node: Node): TypeRef | undefined
  typesAt(nodes: readonly Node[]): readonly (TypeRef | undefined)[]            // batched, order preserved
  typeOfSymbol(symbol: SymbolRef): TypeRef | undefined
  contextualType(node: Node): TypeRef | undefined
  nonNullable(type: TypeRef): TypeRef | undefined
  typeId(type: TypeRef): number
  typeFacts(type: TypeRef): TypeFacts
  typeText(type: TypeRef, at?: Node): string
  literalValue(type: TypeRef): string | number | bigint | boolean | undefined  // undefined for the U+FFFD lone-surrogate ambiguity (a typed miss)
  unionParts(type: TypeRef): readonly TypeRef[]
  properties(type: TypeRef): readonly SymbolRef[]
  typeArguments(type: TypeRef): readonly TypeRef[] | undefined                 // panic-contained: non-reference handle → undefined
  tupleElements(type: TypeRef): readonly { readonly kind: TupleElementKind; readonly type: TypeRef }[] | undefined
  indexInfos(type: TypeRef): readonly IndexInfo[]
  referenceName(type: TypeRef): string | undefined                             // target symbol name (Array, Map, …), falling back to own symbol (mapped aliases)
  aliasDeclaration(type: TypeRef): Node | undefined
  isAssignable(source: TypeRef, target: TypeRef): boolean | undefined          // undefined = checker panicked
  // signatures
  callSignatures(type: TypeRef): readonly SignatureRef[]                       // SignatureKind.Call
  resolvedSignature(call: Node): SignatureRef | undefined
  signatureShape(signature: SignatureRef): SignatureShape
  parameterType(signature: SignatureRef, index: number): TypeRef | undefined
  // node escapes the typed AST does not cover
  nodeText(node: Node): string
  parentOf(node: Node): Node | undefined
  sourceFileOf(node: Node): SourceFile | undefined
}
export function checkerAdapter(checker: Checker): CheckerAdapter
/** AST NodeFlags decode of a VariableDeclarationList (not a checker query; lives here with every other flag decode). */
export function bindingKind(declarationList: Node): BindingKind
/** TRANSITIONAL migration bridge: allowed only in ratchet-allowlisted (file, "bridge") pairs; deleted by T-CHK-07. */
export function rawChecker(adapter: CheckerAdapter): Checker
// Re-exported unchanged: Node, SourceFile, SyntaxKind, the node interfaces, skipTrivia, withApi, API, DiagnosticCategory.
// Still exported until T-CHK-07 (the ratchet needs them): Checker, TypeFlags, SymbolFlags.
```
**Invariants:**
- No query throws on a native checker panic. The panic becomes `undefined`, or `[]`/`false` where the type says so.
- Batch queries preserve order.
- Refs are valid only inside `withProject`.
- Maps keyed by a handle use `typeId`/`symbolId`, never object identity.

## Instructions
1. **Baseline and inventory**, before any edit:
   - (a) Bench baseline: in a baseline worktree of the claim point, run `node scripts/bench-front.mjs --qadi` three times and record the median `fixtures.totalMs` and `qadi.totalMs`/`qadi.msPerKloc` in the handoff (T-CHK-07 compares against them). Then `git checkout -- .reports/tsl/bench/front.json`.
   - (b) Call-site inventory:
     - `rg -n "checker\.[A-Za-z]+|as unknown as \{|(Type|Symbol|Object|Element|Signature|Node)Flags\.|flags[^;]*& *[0-9]|1 << [0-9]" packages/front/src`;
     - map every hit to a query of the Interface (or to `bindingKind`);
     - a hit that fits no query means the surface is incomplete: add the query here, before writing any migration.
     
     The inventory table (file:line → query) goes in the handoff.
2. **Write the adapter** in `tsapi.ts`:
   - one private `contain(() => …, fallback)` for panic containment;
   - flag decoding by the enums (`ElementFlags.Required`/`Optional`/`Rest`/`Variadic`, `ObjectFlags.Mapped`, `SignatureKind.Call`, `SymbolFlags.*`, `TypeFlags.*`, `NodeFlags.Let`/`Const`/`Using`/`AwaitUsing`);
   - batched `typesAt`/`symbolsAt` over the array overloads of `getTypeAtLocation`/`getSymbolAtLocation`;
   - `canonicalSymbol` as `origin.ts#unalias`'s loop: `SymbolFlags.Alias`, `getAliasedSymbol`, a visited set of ids;
   - `referenceName` as `types.ts#referenceNameOf`: `getTarget()` symbol name, else own symbol name;
   - `literalValue` reading `value` and returning `undefined` for the U+FFFD case `types.ts:877` describes;
   - `rawChecker` returns the wrapped checker.
3. **Migrate the small users:** `origin.ts`, `trust.ts`, `lower/context.ts`, `lower/stmt.ts`, `lower/gen.ts`, `lower/module.ts`, `project.ts`, `extract.ts`.
   - `typeAt` helpers call `ctx.adapter.typeAt(node)` and pass the ref to `mapType` (the open brand makes it a `CheckerType`).
   - `returnTypeAt` uses `callSignatures` + `signatureShape(...).returnType`.
   - `stmt.ts:235` and `module.ts:944` use `bindingKind`.
   - `trust.ts` reads `typeFacts(t).has("any")`, never `intrinsicName`.
4. **Apply the signature ratchet** as listed in Deliverables. Every cross-file function that takes a `Checker` now takes a `CheckerAdapter`. Callers in migrated files pass `ctx.adapter`/`project.adapter`. Only allowlisted files call `rawChecker`.
5. **Hygiene rules and the ratchet** in `scripts/check-front-hygiene.mjs`. Apply to `packages/front/src/**`, except `packages/front/src/tsapi.ts` and `packages/front/src/tsapi/**`:

   | Rule name | Pattern (JS regex, `g`) |
   |---|---|
   | `ts-import` | `from\s+["']typescript(?:\/[^"']*)?["']` |
   | `checker` | `\.checker\b\|\bchecker\s*\.\s*[A-Za-z_]` |
   | `api-view` | `as\s+unknown\s+as\s*\{[^}]*\b(?:parent\|getText\|getSourceFile\|declarations\|valueDeclaration\|getTarget\|getSymbol\|getAliasSymbol\|elementFlags\|objectFlags\|value\|hasRestParameter\|flags\|resolve\|intrinsicName\|getSignaturesOfType\|getTypeArguments\|getIndexInfosOfType)\b` |
   | `flag-enum` | `\b(?:TypeFlags\|SymbolFlags\|ObjectFlags\|ElementFlags\|SignatureFlags\|SignatureKind\|NodeFlags)\s*\.` |
   | `flag-mask` | `\bflags\b[^;\n]*&\s*(?:0[bx][0-9a-fA-F_]+\|\d+)\b\|\b1\s*<<\s*\d+` |
   | `bridge` | `\brawChecker\s*\(` |

   `CHECKER_RATCHET` is a list of `{ file, rules, until }`:

   | file | rules | until |
   |---|---|---|
   | `packages/front/src/types.ts` | checker, api-view, flag-enum, flag-mask | T-CHK-03 |
   | `packages/front/src/lower/expr.ts` | checker, api-view, flag-enum, flag-mask | T-CHK-04 |
   | `packages/front/src/lower/call-flows.ts` | checker, api-view, flag-enum | T-CHK-04 |
   | `packages/front/src/adapters/effect.ts` | checker, api-view, flag-enum, bridge | T-CHK-05 |
   | `packages/front/src/mono.ts` | checker, api-view, flag-enum, bridge | T-CHK-05 |
   | `packages/front/src/lower/module.ts` | checker (its `TypeMapContext` literal `checker: project.checker`) | T-CHK-02 |
   | `packages/front/src/specs.ts` | checker | T-CHK-02 |
   | `packages/front/src/lower/context.ts` | checker, bridge (the transitional `LowerContext.checker`) | T-CHK-07 |

   A violation in a listed `(file, rule)` pair is exempt. A listed pair with **zero** matches fails as `stale ratchet entry … (its migration is done: remove the entry)`, so the list can only shrink. Adjust the table to what the inventory shows, keeping it minimal; any difference from the table above goes in the handoff. If a rule trips on a TSIR (not checker) view, remove the needless `as unknown as` rather than widening the rule.
6. **Tests:**
   - `tsapi.test.ts`, on the fixture project (via `withProject`):
     - panic containment: `typeArguments` of a string-literal type → `undefined`, no throw;
     - batch order: `typesAt` over three nodes, one without a type → the same positions;
     - `canonicalSymbol` over a two-file re-export chain and an import alias equals the declaration's symbol id (EV-18 shape);
     - `signatureShape(...).rest` for `(...xs: number[]) => void` true, for `(a: number) => void` false, with parameter counts;
     - `tupleElements` of `[number, string?, ...boolean[]]` → required, optional, rest;
     - `typeFacts` has `mapped` for `Record<string, number>`, and `union`/`literal`/`tuple`/`array` where due;
     - `literalValue` for string, number, bigint and boolean literal types;
     - `isAssignable("a", string)` true, `(number, string)` false;
     - `indexInfos` of `{ [k: string]: number }` → key `string`;
     - `symbolFacts` has `optional` for `{ a?: number }.a`;
     - `bindingKind` for `var`/`let`/`const`;
     - `declarationsOf`, `sourceFileOf`, `parentOf` and `nodeText` on one declaration.
   - `front-hygiene.test.ts`:
     - for each rule, a planted violating file in a temporary root (`packages/front/src/planted.ts`) → `checkFrontHygiene(tmpRoot)` reports it with the rule name;
     - the same file under an injected ratchet entry → exempt;
     - an injected ratchet entry for a clean file → the `stale ratchet entry` failure;
     - `packages/front/src/tsapi.ts` itself is never checked.
7. **Prove byte-identity:**
   - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`;
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`;
   - the census `cmp` recipe of T-SRC-02 Instruction 1/5, restoring `qadi.json` afterwards.
   
   Then run `pnpm check` and hand off.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/front/test/tsapi.test.ts`, the only home of adapter-behaviour tests (D-09 "Tests"), and `packages/front/test/front-hygiene.test.ts`.
- **Moved:** none.
- **Edited, assertions unchanged:** `packages/front/test/origin.test.ts` (call shape only).
- **Deleted:** none.
- **Kept unchanged (regression guards):** `hardening.test.ts` (native-checker fault classes: the adapter's containment must keep them green), `lower-*.test.ts`, `types.test.ts`, `adapter-effect.test.ts`, `mono.test.ts`, `specs.test.ts` (they still build contexts with `checker`, which the transitional `makeLowerContext` accepts).

## Acceptance criteria
- [ ] The adapter surface is complete: every hit of the Instruction 1(b) inventory is mapped to a query in the handoff table, and `pnpm typecheck:packages` → exit 0.
- [ ] Adapter behaviour: `pnpm vitest run packages/front/test/tsapi.test.ts` → all pass (every bullet of Instruction 6).
- [ ] Small users are migrated: with the ratchet applied, `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`. `rg -n "\.checker\b|checker\.[A-Za-z]|Flags\.|as unknown as \{" packages/front/src/{origin,trust,extract,project}.ts packages/front/src/lower/{stmt,gen}.ts` → no match (`lower/module.ts` may keep only its `TypeMapContext` literal line, ratcheted until T-CHK-02).
- [ ] The ratchet is tight: `pnpm vitest run packages/front/test/front-hygiene.test.ts` → all pass, including the stale-entry case. The committed ratchet lists only pairs that currently have matches.
- [ ] No raw checker crosses a file boundary: `rg -nE "(checker|inputs\.checker)\s*:\s*Checker" packages/front/src` matches only `project.ts`/`lower/context.ts`/`types.ts` transitional fields.
- [ ] Byte-identical outputs: goldens `--check`, corpus `--check` and the census `cmp` → all identical.
- [ ] Bench baseline recorded: the handoff has the three-run median of `fixtures.totalMs`, `qadi.totalMs` and `qadi.msPerKloc` at the claim point, and `.reports/tsl/bench/front.json` is unchanged in the diff.
- [ ] `pnpm vitest run packages/front/test/hardening.test.ts packages/front/test/origin.test.ts` → all pass.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Handles are lazy.** Reading `target`/`symbol` as properties yields `undefined` on this checker (`types.ts:552`). Use `getTarget()`/`getSymbol()`/`getAliasSymbol()` inside the adapter, exactly as `types.ts#typeHandle` does today.
- **Non-reference handles panic the native checker** in `getTypeArguments` (`types.ts:447-462`). Gate on the object flag *and* contain the panic, as today.
- **Batching is a performance contract.** The hot loops in `types.ts` and `lower/expr.ts` use `getTypeAtLocation([node])`. Keep `typesAt`/`symbolsAt` true batch calls, not loops of single calls (D-09 Open risks).
- **`referenceName` must fall back to the own symbol.** Instantiated aliases of generic builtins (`Record<string, number>`) are mapped types with no target (`types.ts:581-588`).
- **`LowerContext.checker`, `LoadedProject.checker` and `TypeMapContext.checker` stay** until T-CHK-07/T-CHK-02. Do not remove them here: `specs.ts` (in flight, T-PS-18/22) still passes `project.checker`.
- **Do not migrate `types.ts`, `lower/expr.ts` or `lower/call-flows.ts` internals here**, beyond the signature-ratchet call sites. That is T-CHK-03 and T-CHK-04. Keep the diff in those files to the call sites Deliverables names.

## Out of scope
- `TypeMapContext` construction and detached mapping: T-CHK-02.
- The type mapper's internals: T-CHK-03.
- Lowering and `call-flows.ts`: T-CHK-04.
- Effect and mono internals: T-CHK-05.
- Admitting tuples: T-CHK-06.
- Closing the brands, unexporting the raw types, deleting the ratchet and the bridge: T-CHK-07.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
