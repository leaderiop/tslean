---
id: T-FLOW-03
title: "programFlows: the one enumeration of flow sites and their targets, specified in spec 005"
phase: FLOW
lane: front
status: done
owner: claude-impl-flow03
claimed_at: 2026-10-04T06:51Z
size: M
priority: normal
depends_on: [T-FLOW-02, T-SRC-01]
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/flows.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "packages/tsir/test/flows-roles.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-190
decision: [D-02, D-10]
findings: [C01.1, C01.2]
fulfils: []
relates: []
---

# T-FLOW-03 — programFlows: the one enumeration of flow sites and their targets, specified in spec 005

## Goal
`programFlows`/`functionFlows`/`constantFlows` return every flow site with its target, every opaque site and `targetOf`. They cover context inheritance, place typing (including field and index places), optional slots, spread sources and same-program signatures, behind the `LibraryFlowFacts` seam with `NO_LIBRARY_FACTS`. A per-field sweep proves totality, and spec 005 gains the normative §6.x "Flow positions" table.

## Why
Five hand-kept lists enumerate flow positions today (C01.1). Each review round of T-P3-14 and T-P3-15 found a position one of them forgot:
- `translate/src/expr.ts:648,649,769,842,893,1313` and `stmt.ts:312,348,385` (`coerceTo`);
- `front/src/ownership/exact.ts:600` (`wideningFlows`), `:879` (`structuralFlows`) and `:828` (`libraryFlows`);
- `front/src/lower/call-flows.ts:278`.

`wideningFlows` and `lambdaResults` (`exact.ts:575-651`) also copy by hand the translator's `resultType`/`thrownType` inheritance, and the two can drift apart silently (C01.2). This task builds the single enumeration every consumer will read (T-FLOW-04 exactness, T-FLOW-05 translator, T-FLOW-09 SMT), and it owns the context rules once.

## Findings addressed
- **C01.1** (part): the one enumeration exists and is tested for totality. The five lists are deleted by T-FLOW-04 (front), T-FLOW-05 (translator) and T-FLOW-09 (SMT).
- **C01.2** (part): context inheritance (a lambda whose type is not `fn` inherits the enclosing result; lambdas inherit the thrown type) is computed only here. `lambdaResults` is deleted in T-FLOW-04 and the translator's copy in T-FLOW-05.

## Decision
- **D-02 Decision 3:**
  - `programFlows(program, library)` returns, per declaration, every flow site `{ value, to, rule, path, span }`, every opaque site `{ value, callee, index, path }` and `targetOf(value)`.
  - It owns the context rules, local and place typing (including `assign` to a field or index place), record slots (optional slots at their `Option` type) for `object`/`spreadUpdate`/`spreadMerge` props, array and tuple elements, and same-program and local-function-value parameter types.
  - A node reached at two positions with different targets is an internal error.
- **D-02 Decision 4:** `LibraryFlowFacts.parameterTypes(call)` is the seam, with `NO_LIBRARY_FACTS` meaning every library call is opaque.
- **D-10 §6 (supersedes D-02 FLOW-05's spec edit):** spec 005's new normative §6.x "Flow positions" is written **here**, where the table is defined. Spec 005 changes in the order T-FLOW-03 → T-BLT-06 → T-CHK-06.
- **D-10 §1/§2:** alias, record and field resolution uses `packages/tsir/src/decls.ts` (T-SRC-01: `unaliased`, `recordOf`, `fieldValueType`, `typeTable`). `flows.ts` never re-implements it.

## Read first
- `packages/tsir/src/flows.ts` (T-FLOW-02): `FIELD_ROLES`, `FlowRule`.
- `packages/tsir/src/decls.ts` (T-SRC-01): the declaration lens.
- `packages/front/src/ownership/exact.ts`, the lists being replaced:
  - `wideningFlows` (600–651);
  - `lambdaResults` (575–588);
  - `returnValues` (196–204);
  - `structuralFlows` (879–949): local typing via `collect`, the `sources` recursion over `spreadMerge`, `logic` excluding `l` for `and`, calls of `l:` locals;
  - `libraryFlows` (828–870).
- `packages/translate/src/expr.ts`:
  - the lambda context at 822–846 (`resultType` inherited unless `expr.type.k === "fn"`);
  - `coerceTo` sites: the cond arms (648/649); the object field (769, **required slots only** today); the lambda expression body (842); `assumeCast` (893); args (1313).
- `packages/translate/src/stmt.ts:312` (`let.init`, including the `keepsOption` index path), `:348` (`return`), `:385` (`throw` → `thrownType`).
- `spec/components/005-tsir-v0.md` §5 (statements and places), §6 (expressions), §8 (version policy; this task does not change the schema).
- `.plan/phases/P3-ownership/tasks/T-P3-14-widening-flow-guard.md`, handoff log: the known site list and the "lambda whose type is not `fn`" rule.

## Deliverables
- **`packages/tsir/src/flows.ts`**: `FlowSite`, `OpaqueSite`, `DeclFlows`, `LibraryFlowFacts`, `NO_LIBRARY_FACTS`, `ProgramFlowContext`, `programFlows`, `functionFlows`, `constantFlows`, as specified below.
- **`packages/tsir/test/flows.test.ts`** (new): the per-field sweep and the rule tests (Tests below).
- **`spec/components/005-tsir-v0.md`**: a new §6.x "Flow positions", normative. It contains:
  - the rule table (one row per `FlowRule`: which fields, how the target is computed);
  - the statement "every flow site either converts to its target or is refused with a located diagnostic; an opaque site is related at lowering to the checker-resolved signature";
  - the operand justifications by reference to `FIELD_ROLES`;
  - the shared-node rule.

  Change History row with the reserved CCR (PROTOCOL §8).

## Interface
```ts
// packages/tsir/src/flows.ts (additions)
export interface FlowSite {
  readonly value: TsirExpr        // the expression whose value flows
  readonly to: TsirType           // the declared type it lands in (a `fn` type for a callback: its calling type)
  readonly rule: FlowRule
  readonly path: string           // stable position: "body[2].then[0].value.args[1]", "value" for a constant's root
  readonly span: SourceSpan       // the value's span
  readonly checkOnly: boolean     // true only for "castTo": exactness checks it, no conversion happens there
}
/** An argument of a callee TSIR cannot see into: related at lowering (front `lowerOpaqueCall`, T-FLOW-08). */
export interface OpaqueSite { readonly value: TsirExpr; readonly callee: LibModelId | ExternalId; readonly index: number; readonly path: string }
export interface DeclFlows {
  readonly sites: readonly FlowSite[]      // evaluation order, then path
  readonly opaque: readonly OpaqueSite[]
  /** The conversion target of a value node: the target of its non-checkOnly site; undefined when the node is at no site.
   *  Internal error when one node object is at two DIFFERENT positions with different targets. */
  targetOf(value: TsirExpr): TsirType | undefined
}
export interface LibraryFlowFacts {
  /** Per argument: the type the model calls it at (a callback: its `fn` calling type), `undefined` for an argument
   *  the model does not type; `undefined` overall for an opaque callee. Instantiated with this call's receiver,
   *  argument and result types. */
  parameterTypes(call: Extract<TsirExpr, { k: "libCall" | "extCall" }>): readonly (TsirType | undefined)[] | undefined
}
export const NO_LIBRARY_FACTS: LibraryFlowFacts            // every call opaque (the translator's behaviour today)
export interface ProgramFlowContext {
  readonly types: TypeTable                                 // decls.ts (T-SRC-01)
  signature(callee: string): readonly TsirType[] | undefined // same-program function params by `v:` id
}
export function programFlows(program: TsirProgram, library: LibraryFlowFacts): ReadonlyMap<string /* DeclId */, DeclFlows>
export function functionFlows(fn: TsirFunction, context: ProgramFlowContext, library: LibraryFlowFacts): DeclFlows
export function constantFlows(constant: TsirConst, context: ProgramFlowContext, library: LibraryFlowFacts): DeclFlows
```
The `checkOnly` field is a clarification of D-02's sketch. D-02 describes `castTo` as "a second site on the same value", so `targetOf` must return the `self` target for an `assumeCast.arg`. The shared-node error concerns two different positions, not two rules at one position.

**Rule semantics** (normative; spec 005 §6.x repeats them):

| Rule | Site value | Target |
|---|---|---|
| `declared` | `let.init` (non-null) | `let.type` |
|  | a constant's `value` (path `"value"`) | `constant.type` |
| `place` | `assign.value` | local place: the local's declared type<br>field place: the record slot of the base place's type<br>index place: the element of the base place's array type |
| `result` | `return.value` | the enclosing result: a lambda's own `fn` result, else inherited, up to `fn.result` |
|  | a lambda's expression body | the same |
| `thrown` | `throw.value` | the enclosing function's declared `throws`<br>lambdas inherit it; no site when `throws` is `null` |
| `self` | `cond.then`, `cond.else`, `logic.r`, `assumeCast.arg` | the parent's `type` |
|  | `logic.l` | the parent's `type`; **no site when `op = "and"`** |
| `castTo` | `assumeCast.arg`, when `to` differs from `type` (canonical key without `readonly`) | `to`; `checkOnly: true` |
| `slot` | `ExprField.value` of `object` | the slot of `{ k: "ref", decl }` |
|  | `ExprField.value` of `spreadUpdate`/`spreadMerge` props | the slot of the node's `type` |
|  | all of the above | an optional slot's target is `Option T` (`fieldValueType`), required and optional alike (today the translator converts required slots only) |
| `element` | an `item` of an array | the element type (tuple: the element at that index) |
|  | a `spread` item | the array type (after alias resolution) |
| `parameter` | `call.args` with callee `v:` | `context.signature(callee)[i]` |
|  | `call.args` with callee `l:` | the local's `fn` type `params[i]` |
|  | `libCall`/`extCall` args | `library.parameterTypes(call)?.[i]`; an argument without a type is an `OpaqueSite` |

- **Local typing** (for `place` and `l:` callees) comes from `let.type`, function parameters, lambda parameters, `forOf.binding` and `try.catchBinding`:
  - a `forOf.binding` takes the element of the iterable's type: array or tuple element, set element, map entry tuple, `str` for a string;
  - a `try.catchBinding` takes the function's thrown type, else `{ k: "opaque" }`.
  - All locals are collected before sites, as `structuralFlows#collect` does, because a `let` may follow a use in a loop.
  - An unknown local at a `place` or `parameter` rule is an **internal error**, never "no site".
- **Alias resolution:** every target passes through `decls.ts` when a rule needs a record or array shape (slot lookup, element). The `to` of a site keeps the declared spelling (unresolved `ref`), so conversions name the declared type.

## Instructions
1. **Prerequisites.** `flows.ts` imports `decls.ts`, which T-SRC-01 creates; `depends_on` lists T-SRC-01 (added by the planner), so the task is claimable only once it is `done`. Do not write a private alias resolver.
2. **Reserve the CCR** in the claim commit (spec 005 changes).
3. **Implement the enumeration in two passes, driven by `FIELD_ROLES`** (not by per-kind `if`s):
   - (a) Collect local types.
   - (b) Walk every field of every node with the role table:
     - on a `flow` field, compute the target by its rule;
     - if the target is defined, push a site;
     - recurse into operands and flows alike.

   Thread a context `{ result: TsirType | undefined; thrown: TsirType | undefined; locals }`:
   - entering a lambda sets `result` to its own `fn` result, or keeps the enclosing one;
   - `thrown` is always inherited.
4. **Build `targetOf`** as a `Map<TsirExpr, TsirType>` from non-`checkOnly` sites, keyed by object identity. On insert, if the key exists with a different path, throw `ts-lean internal error: TSIR node reached at two flow positions (<path1>, <path2>)`.
5. **`library.parameterTypes`:** call it once per `libCall`/`extCall`. An argument whose entry is `undefined` (or all arguments when the result is `undefined`) becomes an `OpaqueSite`. `extCall` arguments are **always** opaque under `NO_LIBRARY_FACTS`: an external's Lean signature follows the call site (ADR-EL-013, D-02 Constraints).
6. **Write `flows.test.ts`** (Tests below). Use the per-field positions from `packages/tsir/test/support/positions.ts` (T-FLOW-02), a record pair `Src`/`Dst` like `translate/test/widening-flows.test.ts`'s, and a stub `LibraryFlowFacts`.
7. **Run the no-conflict check.** Run `programFlows` over every TSIR golden (`fixtures/golden/tsir/*.tsir.json`, decoded with the tsir decoder) with `NO_LIBRARY_FACTS`. It must throw no shared-node error. Add this as a test in `flows.test.ts`: it reads the goldens from disk, which is deterministic and needs no network.
8. **Write spec 005 §6.x.** Add the CCR row to spec 005's Change History and to `spec/README.md`'s Document History (PROTOCOL §8). Run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
9. Run `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/tsir/test/flows.test.ts`.
  - **Per-field sweep:**
    - For every `flow` field of every kind, the probe placed there alone, under every block host and under a lambda body, is enumerated **exactly once**, with the expected rule and target.
    - For every `operand` field, the probe is **not** a site (but its own children still are).
    - `logic.l` is a site for `or`/`nullish` and not for `and`.
    - `assumeCast.arg` gives `self` plus `castTo` (`checkOnly`) only when `to` ≠ `type`.
  - **Context inheritance:** a `fn`-typed lambda's `return` → its result; a non-`fn` lambda's block `return` → the enclosing result; `throw` in a lambda → the function's `throws`; `throws: null` → no site.
  - **Place typing:** `assign` to `local`, to `field` (`o.f = v` → slot type) and to `index` (`a[i] = v` → element), including nested places (`a[i].f`).
  - **Optional slots:** `{ note: v }` into an optional `note` → target `Option T`.
  - **`spreadMerge`:** `when` sources, both arms' `props` fields, and `spread` values not sites.
  - **Parameters:** `v:` callee, `l:` callee of `fn` type, `libCall` with the stub facts (typed args are sites, untyped are opaque), `extCall` always opaque.
  - **Shared node:** the same object at two positions with different targets throws; at the same position with `self` and `castTo` it does not.
  - **Goldens:** no conflict on any TSIR golden.
- **Deleted:** none yet. The consumers' old lists go in T-FLOW-04, T-FLOW-05 and T-FLOW-09.
- **Kept unchanged:** everything. This task adds a module with no consumer.

## Acceptance criteria
- [x] Sweep and rules pass — `pnpm vitest run packages/tsir/test/flows.test.ts` → all pass; the sweep reports ≥ 1 case per `flow` field of every kind (assert the count equals the number of `flow` entries in `FIELD_ROLES` × hosts)
- [x] No shared-node conflict on real TSIR — the golden test in `flows.test.ts` passes over all `fixtures/golden/tsir/*.tsir.json`
- [x] No private alias walk — `rg -n "decls\.get\(|k === \"alias\"" packages/tsir/src/flows.ts` → no match (resolution goes through `decls.ts`)
- [x] Spec — `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, and spec 005 has §6.x "Flow positions" with the rule table
- [x] Nothing else moved — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **Required and optional slots.** Today the translator converts only **required** object slots (`expr.ts:769` finds `!slot.optional`) and `fieldValue` wraps optional ones. The enumeration must report **both**, with an optional slot's target `Option T`. T-FLOW-05 then deletes `fieldValue`'s private wrap (D-02 Decision 6). Copying the translator's `!slot.optional` filter recreates C01.1's gap.
- **`assign` to field and index places** is the gap D-02 found by reading (C01.9: `structuralFlows` checks only `target.k === "local"`). The `place` rule must type field and index places. The red-then-green probe is T-FLOW-04's; this task's test pins the enumeration.
- **The `keepsOption` `let`** (`stmt.ts:311`): `const x = a[i]` keeps `atIndex`'s option in Lean. That is a translator representation choice; the site is still `declared` → `let.type`. Do not special-case it here; T-FLOW-05 handles it in `convert.ts`.
- **Determinism.** Site order must not depend on `Map` iteration over object keys. Use evaluation order (the walk order), then path.
- **Paths are part of diagnostics** (T-FLOW-05's refusal names the path). Choose a stable, readable grammar and pin it in the test: `body[i]`, `.then[i]`, `.value`, `.args[i]`, `.fields.<name>`, `.items[i]`, `.sources[i]`.

## Out of scope
- Any consumer: exactness (T-FLOW-04), translator (T-FLOW-05), SMT (T-FLOW-09).
- The production `LibraryFlowFacts` from the catalogue: T-FLOW-06. The interim front provider: T-FLOW-04.
- The lowering-time relation at opaque sites: T-FLOW-08, T-FLOW-11.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T09:50Z · claude-impl-flow03 · in-progress → review
- Did: `programFlows`/`functionFlows`/`constantFlows`, `FlowSite`/`OpaqueSite`/`DeclFlows`/`LibraryFlowFacts`/`NO_LIBRARY_FACTS`/`ProgramFlowContext` in `packages/tsir/src/flows.ts`. One role-driven traversal run twice (pass 1 collects local types, pass 2 emits sites); containers are walked through the ELEMENT tables (`ExprField.value` slot, `ArrayItem.value` element, lambda body result), `FieldRole.also` gives the check-only `castTo` of `assumeCast.arg`, `containerShapeOf` THROWS on an unknown `(table, field)` instead of defaulting. `logic.l` declines for `and` (the `it.todo` in `flows-roles.test.ts` is now a real test). Spec 005 revision 1.13 §6.1 "Flow positions" + CCR-EL-190 (spec/README revision 1.190).
- Decisions beyond the task text (please review): (1) `ProgramFlowContext` gained an optional `variantTag(record)`; a union's discriminant (`_tag`) is not a record slot (found on goldens: `object` of a variant record names `_tag`, which is not in the record's `fields`), so no site there; `programFlows` fills it from the union decls. (2) `extCall` arguments go through `library.parameterTypes` like `libCall` (opaque under `NO_LIBRARY_FACTS`). (3) A `spread` array item lands at the array expression's own type. (4) Site order is pre-order walk order (a field's site, then the sites inside its value). (5) A shared node at two positions with the SAME target is allowed (both sites listed); only different targets throw. (6) Unknown local / `l:` callee / `v:` callee / missing slot / non-array literal type are internal errors (all 48 goldens pass without one). (7) A union-typed `spreadMerge`/`spreadUpdate` whose variants give a slot different types throws (none in goldens); revisit if T-FLOW-05 meets one.
- Acceptance: `pnpm vitest run packages/tsir/test/flows.test.ts` → 1087 pass (sweep: every non-data field x 17 hosts; flow cases == flow entries of FIELD_ROLES x hosts); goldens test (all 48 modules, one program) passes; `rg 'decls\.get\(|k === "alias"' packages/tsir/src/flows.ts` → no match; `check-registries`/`check-links`/`check-ccr` → OK (186 registered, 186 cited); `gen-tsir-goldens --check` 48 byte-identical, `gen-corpus-lean --check` 129 byte-identical; `pnpm check` → only the 3 baseline failures of tests/differential/evaluate-decision.differential.test.ts (qadi effect@4.0.0), run stops there as on main; every later `scripts/check-steps/*` module (49-53, 60, 70-80, 82) run individually → rc 0. (First `pnpm check` also caught front-hygiene `shapeOf` "corpus-specific function name": renamed `containerShapeOf`.) `node .tasks/tracker.mjs` → valid except "TRACKER.md is stale", because the branch status moved off `claimed`; TRACKER is regenerated on main at merge.
- Evidence: none.
- Open / filed: T-FLOW-12 (one container-shape table shared by `walk.ts#containerOf`, which still defaults to `exprs`, and `flows.ts#containerShapeOf`; added to T-FLOW-EXIT's depends_on). Next: T-FLOW-04/05/09 can read `programFlows(program, library)`; callers must pass a whole program (the `v:` signature table spans modules). `touches` extended with `spec/README.md` and `packages/tsir/test/flows-roles.test.ts`.

### 2026-10-04T10:30Z · claude-rev-flow03 · review → done
- Verdict: approved. Reviewed as an independent reviewer (not the implementer).
- Completeness: `flows.test.ts` run after 38 + 5 source mutations of `flows.ts`, each killed by `flows.test.ts` or `flows-roles.test.ts`: dropped flow role on `let.init`, `assign.value`, `throw`, `cond.else`, `logic.r`, lambda body, `call`/`extCall` args, `spread` item, `ExprField.value`; `also` removed (assumeCast castTo); `logic.l` and-decline off / over-wide; castTo made non-check-only, unconditional, or `readonly`-sensitive; spread item landing at the element; item landing at the array; lambda result always-own / always-inherited; lambda `thrown` reset; optional slot unwrapped; object slot from `type` instead of `decl`; `when` arm slot lost; field place typed as its base; index place (array / map / tuple) typed wrongly; `l:` callee ignored; library facts ignored; opaque site dropped; `result`/`thrown`/constant `declared` dropped; second pass off; shared-node check off / too strict; `variantTag` off; for-of string / catch binding; container fields (`object.fields`, `array.items`) wrongly classified as flows. None survived.
- Choices beyond the task text, judged: `variantTag` (a union's `_tag` is not a slot), `extCall` through the facts (opaque under `NO_LIBRARY_FACTS`), spread item at the array's own type, pre-order, same-target shared nodes allowed, internal errors on unknown local/callee/slot: all accepted; they are in spec §6.1. Throw on a union-typed `spreadMerge`/`spreadUpdate` whose variants give a slot different types: accepted, NOT a crash risk today (the translator already throws "spreadMerge needs a record type" for a non-record; a union-typed spread with divergent payloads extracted 0 declarations in a probe; the front refuses `o.f = v`/`xs[i] = v` with TSL-E314 so no TSIR carries a field or index `assign` place yet). Robustness run: `functionFlows`/`constantFlows` per declaration with `NO_LIBRARY_FACTS` over fixtures/apps (102 decls, 617 sites, 70 opaque), fixtures/corpus positive + negative (58 decls), the three fixtures/generality projects, the qadi core (`tsconfig.src.json`: 31 declarations), and every `tsconfig.json` under packages/ (about 900 declarations in all): 0 crashes.
- For T-FLOW-04/05 to watch: if T-P3-05 (backward functions) makes `assign` to a field or index place reachable, `o.opt.n = 1` after a narrowing types the base place as `Option Inner` and `slotOf` throws (no record in an option); decide then between unwrapping the option for place bases and an opaque site.
- Commands: `pnpm vitest run packages/tsir/test/flows.test.ts` → 1087 pass; `rg 'decls\.get\(|k === "alias"' packages/tsir/src/flows.ts` → no match; `check-registries`/`check-links`/`check-ccr` → OK (188/188 after the rebase); `gen-tsir-goldens --check` 48 and `gen-corpus-lean --check` 129 byte-identical; `node scripts/check-plan.mjs` → valid; `pnpm check` on the branch and again after the rebase onto 86d45f84 (T-CHK-02) → only the 3 baseline failures of `tests/differential/evaluate-decision.differential.test.ts` (qadi effect@4.0.0), 6433 other tests pass; steps 49-53, 60, 70-82 individually → rc 0; `pnpm typecheck:packages` → rc 0.
- T-FLOW-12 and T-FLOW-EXIT: front matter and sections follow the template, `depends_on: [T-FLOW-03]`, T-FLOW-EXIT lists it, `check-plan` finds no cycle.
- Rebase: spec/README.md conflict resolved by keeping CCR-EL-190 as revision 1.192 above 1.191 (CCR-EL-189); EL-COMP-005 stays at 1.13 (main had 1.12). Merged `--ff-only`.
