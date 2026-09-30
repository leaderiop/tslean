---
id: D-02
title: "Where does the flow-positions module live, what is its interface, and how do the exactness checks and the translator's record conversions consume it?"
status: decided
decided_by: fork-d02-flow-positions
date: 2026-09-30
epics: [FLOW]
adrs: [ADR-EL-004, ADR-EL-012, ADR-EL-003]
reopens:
  - "T-P3-14: a black-box guard (translate/test/widening-flows.test.ts) instead of a shared flow table both packages import"
human_gate: null
---

# D-02: A flow typing table in `@ts-lean/tsir`, read by every consumer; the translator converts or refuses at every flow

## Question

A *flow position* is a place where a value of static type S lands in a place of declared type T: a `let` initializer, a `return`, a thrown value, a cast operand, a record field, an array item, a call argument, a callback handed to a library, and so on. Today five hand-kept lists enumerate these positions:

1. The translator's `coerceTo` call sites: `translate/src/expr.ts:648, 649, 769, 842, 893, 1313` and `stmt.ts:312, 348, 385`.
2. `exact.ts#wideningFlows` (600) together with `lambdaResults` (575). This is a hand copy of list 1 and of the translator's context-inheritance rules.
3. `exact.ts#structuralFlows` (879).
4. `exact.ts#libraryFlows` (828).
5. `lower/call-flows.ts#libraryCallFlowRefusal` (278), wired by hand into `lowerCall` at `lower/expr.ts:411` and `:439–443`.

The two predicates that run over these lists, `missingOnWidening` and `nonRecordFlow`, are correct. Every soundness bug since T-P3-11 has been a position that some list forgot:

| Round | Positions found missing |
|---|---|
| T-P3-14 guard | `assumeCast`, `throw`, inherited lambda returns |
| T-P3-14 review | narrowed spreads (Lean `none`, Node `"x"`) |
| T-P3-15 | whole-local `assign`, logic operands, array items |
| T-P3-15 review 1 | library, external and adapter arguments |
| T-P3-15 review 2 | strings, Maps, array-likes, tuple elements, call signatures, index signatures |

The translator side of the same concept is T-P2-57, which is still open: five extracted shapes emit ill-typed Lean because the translator does not convert at those flows.

This record decides:
- which module owns "every flow position";
- where that module lives, given ADR-EL-004 (the translator depends on `@ts-lean/tsir` only);
- how totality is enforced;
- how the checker-only flows join;
- what happens to `widening-flows.test.ts` and to T-P2-57.

Leaving it to an implementer would repeat T-P3-14, which weighed this exact choice and picked the cheaper, layered one.

## Constraints

- **ADR-EL-004.** `translate → tsir` only. Anything the translator and the front end must share lives in `@ts-lean/tsir` or travels in TSIR. A TSIR shape change needs a version bump (EL-COMP-005 §8), refusal of unknown versions, and regenerated goldens.
- **ADR-EL-003.** Only `@ts-lean/front` sees the TypeScript checker. A library, external or adapter callee's resolved signature is checker-only knowledge. TSIR carries arguments, not the callee's instantiated parameter types, and many of those types are not representable as `TsirType`: `ArrayLike<T> | Iterable<T>`, index signatures, `(substring, ...args: any[]) => string`.
- **ADR-EL-012.** Reflective operations require exactness, and every accepted mutation or flow has a stated argument. Refusal beats silent modelling.
- **The external's Lean signature is built from the call site** (`externalSignature(expr.ext, args.map(a => a.type), …)`). Wrapping external arguments in conversions would change `FunsExternal_Template.lean` signatures that users' hand-written `FunsExternal.lean` implement (ADR-EL-013).
- **In-flight `.plan` work.**
  - T-P2-55 is claimed and touches `translate/src/{expr,stmt,emit,funs,types,…}.ts`.
  - T-P2-56 is claimed and touches `front/src/lower/{module,context}.ts`.
  - T-P2-57 (`todo`) is the translator half of this concept.
  - T-P0-67 (`todo`) changes the tuple mapper that `call-flows.ts#elementFlow` works around.
- **Boundaries with other decisions.**
  - D-03 owns built-in rows. Facts such as `ELEMENT_CALLBACKS` and `FOLD_CALLBACKS` belong to rows; this decision only states the interface it consumes.
  - D-09 owns the checker adapter (the `withScratch` cache rollback) and the value-sources helper that `flowExact` overlaps.
  - D-05 owns the translator's reference graph and naming. It should reuse the total walker this decision moves into `@ts-lean/tsir`.

## Options considered

### Option A: a shared enumeration function in `@ts-lean/tsir`, consumers keep their own structure

`flowPositions(body, context): { value, to }[]` in `tsir`. `exact.ts` loops over it. The translator keeps its nine `coerceTo` sites and a test checks that each one lines up with an enumerated position.

- **Depth.** Shallow. The enumeration is one more list next to the translator's sites. "Where the translator converts" stays a separate list that must match by hand or by test, so the test only moves the guard.
- **Totality.** Only as good as the enumeration's own traversal.
- **Verdict.** This is the literal "shared flow table" T-P3-14 rejected. It removes lists 2–4 but keeps list 1 and the cross-package guard. Rejected as stated. The winning option keeps its location and changes who consumes it and how.

### Option B: every flow explicit in TSIR (`tsir/0.3`, a `convert` node)

The front end wraps every value at a flow position whose type differs from the target in `{ k: "convert", arg, to }`. The translator has one `convert` case. The exactness pass and the SMT encoder walk `convert` nodes. For library calls, the front end could put the checker-resolved parameter type where it can be mapped.

- **Depth and locality.** High for the translator, which becomes trivially total at conversions. The front end owns placement.
- **Seam.** TSIR itself. Flows become visible and reviewable in the 48 TSIR goldens.
- **Cost.**
  - A schema version bump. Decoders accept `tsir/0.3` and must either refuse `tsir/0.2` or migrate it. A migration would need the same placement logic, which the translator cannot import from `front`, so the choice is refusal.
  - All TSIR goldens change.
  - Spec 005 changes in §6 and §8.
  - A predicate is still needed for when types "differ enough" to deserve a node. Readonly, literal widening and callback arity all differ trivially, and a node for each would flood the goldens. That predicate is the same flow typing knowledge Option C puts in `tsir`.
- **Soundness.** A missed insertion is exactly today's failure mode: no node means no check and no conversion. Guarding against it needs a TSIR typing checker ("every child whose type differs from its expected type sits under a `convert`"). That checker *is* Option C's table. So B is C plus serialization.
- **External arguments.** Resolved parameter types are often unmappable, so the lowering-time check stays either way. Converting external arguments would rewrite user-facing external signatures (ADR-EL-013), so B would need two meanings for one node: "check only" at opaque calls and "convert" elsewhere.
- **Verdict.** Rejected. It costs more than C (version, goldens, migration or refusal, two meanings of the node), gains only visibility in goldens, and still needs C's table to be trustworthy.

### Option C: status quo plus (extend the black-box guard)

Keep the five lists. Extend `widening-flows.test.ts` to every structural flow, and the probe sweep to every child field rather than one position per kind. The current `tsir-positions.ts` places the probe in one child per kind, for example only `cond.else` and only `logic.r`.

- **Verdict.** Rejected. It is the layering T-P3-14 chose, and two review rounds of T-P3-15 found gaps after it. The guard detects rebuilds by searching emitted Lean for `note := none`. It cannot see flows the translator does not convert (T-P2-57's loud shapes), nor flows into opaque callees. It keeps the translator's conversion list, the exactness lists and `lambdaResults` as copies that must agree.

### Option D (chosen): a flow typing table in `@ts-lean/tsir`, the one source every consumer reads

`@ts-lean/tsir` defines TSIR's *flow typing* in a table that also classifies every child field of every node kind:
- `data`;
- `operand`: the child's value is consumed, and nothing lands at a declared type;
- `flow(rule)`: the child's value lands at a declared type computed by `rule`.

The table is a mapped type over `keyof` every node kind, like `tsir-walk.ts`'s `STMT_FIELDS`/`EXPR_FIELDS`. A new kind or a new field therefore fails to compile until someone decides whether it is a flow.

From the table, `flowSites` computes every site of a declaration with its target type. Consumers use it as follows:
- **Front exactness** checks `nonRecordFlow` and `missingOnWidening` at every site. The separate notion of "widening flows" disappears, because the translator now converts at every site.
- **The translator** converts, or refuses with a located `TSL-E50x`, at every site, through one conversion point. Its nine `coerceTo` call sites disappear.
- **The SMT encoder** checks sort agreement at every site instead of at `let`, `assign` and `return` only.
- **Library calls.**
  - For a modelled library call, a `LibraryFlowFacts` provider supplies the parameter types the facade calls its arguments at, and those become ordinary `parameter` sites. The provider is an injected seam with a production adapter from D-03's rows and a stub adapter in tests.
  - For an opaque callee (an external, an unmodelled library member, or an adapter call), the argument is an `opaque` site. Its check is the front end's lowering-time relation to the checker-resolved signature, reached through one constructor that cannot be bypassed.

- **Depth.** High. The interface is one table plus `flowSites`/`targetOf`. Behind it sit context inheritance (lambda results, thrown types), place typing, record slots, spread sources, same-program signatures and library parameter types.
- **Leverage.** Three consumers: exactness, translator, SMT.
- **Locality.** A new position is classified once, in one table, and the compiler forces that.
- **Seam.** No TSIR version change, no golden churn (TSIR goldens stay byte-identical), ADR-EL-004 respected.
- **Dependency category.** In-process for the table and sites; local-substitutable (the real TS 7 checker) for the opaque half.

## Decision

1. **Move the total walker into `@ts-lean/tsir`.** Move `packages/front/src/tsir-walk.ts` into `packages/tsir/src/walk.ts`, exported from `@ts-lean/tsir`, together with the position tables `front/test/support/tsir-positions.ts` (as `packages/tsir/test/support/positions.ts`). Front and translate import them from there. The field-classification tables become the single role table of item 2.
2. **One role table.** `FIELD_ROLES` in `packages/tsir/src/flows.ts` classifies every field of every `TsirStmt`, `TsirExpr`, `Place`, `ObjectSource`, `ArrayItem`, `ExprField` and `SwitchCase` as `"data" | "operand" | { flow: Rule }`.
   - It is a mapped type over `keyof` each kind with all keys required, so a new field is a compile error until classified.
   - `walk.ts` derives "child" (`operand` or `flow`) from it, so the walk and the flow typing can never disagree about which fields hold expressions.
   - Every `operand` entry carries a one-line justification that nothing lands at a declared type there. The rule set is fixed in the interface sketch below.
3. **`flowSites`, the one enumeration.** `programFlows(program, library)` returns, per declaration (function or module constant), every flow site `{ value, to, rule, path, span }`, every opaque site `{ value, callee, index, path }`, and `targetOf(value)`.
   - The enumeration owns what `wideningFlows`, `lambdaResults`, `structuralFlows` and `libraryFlows` hand-code today:
     - the context rules (lambda result inheritance, thrown type);
     - local and place typing (`let`, lambda parameters, and `assign` to a field or index place as well as a whole local);
     - record slots for `object`, `spreadUpdate` and `spreadMerge` `props`, including optional slots at their `Option` type;
     - array and tuple elements;
     - same-program and local-function-value parameter types.
   - A node reached at two positions with different targets is an internal error (TSIR from `load.ts` is a tree; in-process TSIR may share subtrees).
4. **Library flows through an injected seam.** `LibraryFlowFacts.parameterTypes(call)` returns the types the model calls each argument at, instantiated with the call's receiver and result types, or `undefined` when the callee is opaque. A callback argument's parameter type is a `fn` type: `rs.map<NotedRule>(r => r)` on `rs: readonly Rule[]` gives `[fn(Rule, num, readonly Rule[]) → NotedRule]`.
   - The production adapter is built from D-03's built-in rows and must be importable by both `front` and `translate`, which under ADR-EL-004 means it lives in `@ts-lean/tsir` or reaches the translator through TSIR. D-03 decides which.
   - The test adapter is a stub table in `tsir` tests.
   - Until the rows land, front exactness uses an interim adapter that is today's `libraryFlows` logic moved verbatim. The translator uses `NO_LIBRARY_FACTS` (every library call opaque), which is exactly today's behaviour, because the translator converts no library argument today.
5. **Exactness reads sites only.**
   - `exact.ts` deletes `wideningFlows`, `lambdaResults`, `structuralFlows` and the `libraryFlows` hand list.
   - At every site it checks `nonRecordFlow(site.value.type, site.to)` and `missingOnWidening(site.value.type, site.to)`. The latter is excused as today by `flowExact` on the value.
   - `missingOnWidening` and `nonRecordFlow` both become variance-aware over `fn` targets: parameters are contravariant and results covariant. `nonRecordFlow` already is; `missingOnWidening` gains it. So a callback declared `(n: NotedRule) => …` that receives `Rule` elements is a widening, the `pFnValue` hole of T-P2-57.
6. **The translator converts or refuses at every site, in one place.**
   - A new module, `packages/translate/src/convert.ts`, owns `conversion(from, to, ctx): Conversion | Refusal`. It absorbs today's `coerceTo` and `coerceValue` and adds:
     - `fn` conversions (eta: parameters contravariant over the arity the callback declares, result covariant);
     - variant injection from a separately declared record;
     - the non-null unwrap at an `assumeCast` from `Option T` to `T` under its ASSUMED `nonNull` id;
     - the single wrap of an optional slot, so `fieldValue` stops wrapping on its own.
   - `emitExpr` applies `targetOf(expr)` once, at its end. Every emission of a child, including `emitIndex`'s option-keeping path, therefore converts.
   - All nine `coerceTo` call sites are deleted.
   - A thrown value under the opaque carrier (`errName = TsLean.TslValue`) is encoded through the codec (D-04's `encodable-at-type` answer) instead of converted; the site is the same.
   - No conversion means the declaration is refused with a located `TSL-E50x` naming the site's `rule` and `path`. Nothing is left to "Lean's own unification" or to Lean's `Option` coercion.
7. **Opaque sites are checked at lowering, through one constructor.**
   - Every `libCall`, `extCall` and `new` whose callee origin is `lib` or `package`, and every Effect adapter call that lowers, is built by a single function in `lower/call-flows.ts`, `lowerOpaqueCall(ctx, node, …)`. It always runs the resolved-signature relation (today's `libraryCallFlowRefusal`, unchanged in substance) before it returns a node.
   - The two hand-wired calls in `lower/expr.ts` (411, 439–443) go.
   - D-09's "map without registering" mode replaces `withScratch` when it lands; this decision only requires that the relation keep its current coverage (unions, iterable-likes, strings, Maps, array-likes, tuple elements, call signatures, index signatures).
8. **`widening-flows.test.ts` is deleted** (replace, don't layer). Its property ("every rebuild is at a position the check visits") holds by construction once conversions happen only at `flowSites` through `convert.ts`. The replacements, at the new interfaces:
   - (a) `packages/tsir/test/flows.test.ts`: a per-**field** sweep derived from `FIELD_ROLES`. Every `flow` field of every kind, alone and under every block host, is enumerated exactly once with the right target; every `operand` field is not. This replaces the one-position-per-kind sweep.
   - (b) `packages/translate/test/convert.test.ts`: a conversion or a named refusal for every `(rule, from-shape, to-shape)` pair, including T-P2-57's five probes.
   - (c) `packages/translate/test/conversion-point-guard.test.ts`: a source guard in the style of `tsir-walk-guard.test.ts`. The record-rebuild form, `coerceValue` and `convert` are referenced only from `convert.ts` and `emitExpr`'s single application. This closes the "a second rebuild helper would go unseen" gap the T-P3-14 reviewer accepted.
   - (d) `analyzeExactness` tests over synthetic sites.
   - The `ownership-exact` fixture probes stay: they are the public behaviour.
9. **T-P2-57 is absorbed.**
   - FLOW-05 (the translator's single conversion point) delivers its variant-injection, non-null and whole-local shapes.
   - FLOW-06 (library parameter types from rows) delivers `pMapTyped`, `pFnValue` and `qReduce`.
   - Each of its five probes becomes an acceptance test.
   - D-01 records the supersession in `.plan` (status `dropped` with a pointer, or `done` by FLOW).

## Rationale

- **It removes every list, not just some.**
  - Option A leaves the translator's list, and Option C leaves all five.
  - Under D, "which positions are flows" exists once (`FIELD_ROLES`), "what type lands there" once (the rules in `flows.ts`), and "what the translation does there" once (`convert.ts`).
  - The exactness checks no longer need to know where the translator converts, because it converts everywhere.
- **Totality moves from review to the compiler.**
  - A new kind or field fails to compile until classified.
  - A classified-but-unenumerated field fails the per-field sweep.
  - A conversion outside `convert.ts` fails the guard.
  - A missing conversion is a located refusal, never ill-typed Lean.
- **It respects the seams we have.**
  - No TSIR version bump, and TSIR goldens stay byte-identical (ADR-EL-004).
  - The checker-only half stays in front (ADR-EL-003) behind one constructor.
  - External signatures are untouched (ADR-EL-013).
- **The library facts are a real seam.** There are two adapters: rows in production and a stub in tests. D-03's placement choice cannot block the flow table, and the rows gain a second consumer.
- **It finds gaps no list does.** The table forces `assign.value` to be classified against every `Place` kind. `structuralFlows` visits only a whole-local target (`statement.target.k === "local"`), so an `o.f = xs` or `a[i] = xs` flow into a record-typed slot is not checked today (found by reading, not yet reproduced). FLOW-04 probes it red-then-green.

## Interface sketch

```ts
// packages/tsir/src/walk.ts: moved from front/src/tsir-walk.ts
// (walkStmts, walkExpr, stmtParts, exprParts, placeExprs; TsirVisitor, TsirPart).
// "child" fields are derived from FIELD_ROLES below.

// packages/tsir/src/flows.ts
import type { DeclId, ExternalId, LibModelId, SourceSpan, TsirConstant, TsirExpr, TsirFunction, TsirProgram, TsirType, TsirTypeDecl } from "./schema.ts"

/** Where a child's value lands. Every rule computes a TsirType from the parent node and the walk's context. */
export type FlowRule =
  | "declared"   // let.init → let.type
  | "place"      // assign.value → the place's type: a local's declared type, a field's record slot, an index's element
  | "result"     // return.value; a lambda's expression body → the enclosing result (a lambda whose type is not `fn` inherits it)
  | "thrown"     // throw.value → the enclosing function's thrown type (lambdas inherit it)
  | "self"       // cond.then/else, logic.r, logic.l (op ≠ "and"), assumeCast.arg → the parent's own `type`
  | "castTo"     // assumeCast.arg → its `to`, when it differs from `type` (a second site on the same value)
  | "slot"       // object / spreadUpdate fields, spreadMerge props fields → the record slot (optional slot: Option T)
  | "element"    // array item → element (tuple: position); array spread item → the array type
  | "parameter"  // call.args → same-program signature or the local function value's `fn` params;
                 // libCall / extCall args → LibraryFlowFacts.parameterTypes, else an opaque site
export type FieldRole = "data" | "operand" | { readonly flow: FlowRule }

/** Mapped types over every node kind: a new kind or field is a compile error until classified. */
export const FIELD_ROLES: {
  readonly stmt: KindRoles<TsirStmt>
  readonly expr: KindRoles<TsirExpr>
  readonly place: KindRoles<Place>
  readonly source: KindRoles<ObjectSource>
  readonly item: KindRoles<ArrayItem>
}

export interface FlowSite {
  readonly value: TsirExpr         // the expression whose value flows
  readonly to: TsirType            // the declared type it lands in (may be `fn`: a callback's calling type)
  readonly rule: FlowRule
  readonly path: string            // stable position, e.g. "body[2].then[0].value.args[1]"
  readonly span: SourceSpan
}
/** An argument of a callee TSIR cannot see into: checked at lowering against the checker's resolved signature. */
export interface OpaqueSite { readonly value: TsirExpr; readonly callee: LibModelId | ExternalId; readonly index: number; readonly path: string }

export interface DeclFlows {
  readonly sites: readonly FlowSite[]      // deterministic order: evaluation order, then path
  readonly opaque: readonly OpaqueSite[]
  /** The single target of a value node (undefined: the node is not at a flow). Throws an internal error when
   *  one node object is reached at two sites with different targets. */
  targetOf(value: TsirExpr): TsirType | undefined
}

/** The seam to the built-in rows (D-03). Production: rows. Tests: a stub table. */
export interface LibraryFlowFacts {
  /** The types the model calls each argument at, instantiated with this call's receiver/argument/result types
   *  (a callback argument: its `fn` calling type); undefined for an opaque callee. */
  parameterTypes(call: Extract<TsirExpr, { k: "libCall" | "extCall" }>): readonly (TsirType | undefined)[] | undefined
}
export const NO_LIBRARY_FACTS: LibraryFlowFacts   // every library call opaque (translator's behaviour today)

export function programFlows(program: TsirProgram, library: LibraryFlowFacts): ReadonlyMap<DeclId, DeclFlows>
export function functionFlows(fn: TsirFunction, program: ProgramFlowContext, library: LibraryFlowFacts): DeclFlows
export function constantFlows(c: TsirConstant, program: ProgramFlowContext, library: LibraryFlowFacts): DeclFlows
// ProgramFlowContext = { decls: ReadonlyMap<string, TsirTypeDecl>; signature(callee: DeclId): readonly TsirType[] | undefined }
```

```ts
// packages/translate/src/convert.ts: the only module that emits a conversion
export type Conversion = { readonly k: "identity" } | { readonly k: "term"; readonly apply: (term: string) => string }
export function conversion(from: TsirType, to: TsirType, site: FlowRule, ctx: EmitContext): Conversion | TranslatorRefusal
// emitExpr(expr, ctx): …emission… then, once: const to = ctx.flows.targetOf(expr); to === undefined ? e : apply(conversion(expr.type, to, …), e)
```

Interface needed from D-09 (value sources): nothing new. `flowExact` keeps its role of excusing a widening of an exact value. If D-09 re-expresses `flowExact`'s pass-through cases (conditional arms, logic operands, casts) through its value-sources module, FLOW is unaffected, because sites carry the value node and exactness asks about that node.

Interface needed from D-03 (rows): an implementation of `LibraryFlowFacts.parameterTypes`, reachable from both `front` and `translate`. It must return a callback argument's calling type as a `fn` type whose parameters are what the facade passes (element, index, array, or accumulator) and whose result is where the callback's result lands (a result element, the accumulator).

## Consequences for the plan

Tasks (epic FLOW). In every task the sizes follow `.plan` conventions, and the task's "Pitfalls" section names the protocol-rule check (§3.4) against in-flight T-P2-55 and T-P2-56.

| Id | Size | Delivers | Deletes | Depends on |
|---|---|---|---|---|
| FLOW-01 | S | Move `front/src/tsir-walk.ts` → `tsir/src/walk.ts` and `front/test/support/tsir-positions.ts` → `tsir/test/support/positions.ts`; update imports in `front` (exact, local, params, captures, effects, throws, receiver-mutation, integrate) and in tests; move `tsir-walk.test.ts` and `tsir-walk-guard.test.ts` with it (the guard now scans `packages/*/src`). No behaviour change: `pnpm check` green, goldens and corpus byte-identical. | the front copies | — |
| FLOW-02 | M | `FIELD_ROLES` in `tsir/src/flows.ts` (data / operand / flow rule) over every kind and every untagged record; `walk.ts` derives children from it; the `operand` justifications; `positions.ts` extended to a **per-field** position table derived from `FIELD_ROLES`. | `STMT_FIELDS`, `EXPR_FIELDS` and the other field tables as independent tables | FLOW-01 |
| FLOW-03 | M | `programFlows`, `functionFlows`, `constantFlows`, `DeclFlows.targetOf`, `LibraryFlowFacts`, `NO_LIBRARY_FACTS`, the shared-node conflict error; `tsir/test/flows.test.ts` (the per-field sweep, context inheritance, place typing incl. field/index places, optional slots, spreadMerge `when` sources, stub library facts). | — | FLOW-02 |
| FLOW-04 | M | `exact.ts` reads `programFlows` (interim front `LibraryFlowFacts` = today's `libraryFlows` logic, moved verbatim); `missingOnWidening` variance-aware over `fn`; both predicates at every site; probes red-then-green for field/index place assignment into a record slot, and for widenings at sites the old lists skipped (logic operands, array items, optional slots, spreadMerge props, callbacks). Census `fixtures/apps` byte-identical or each change justified; spec 007 §6 rewritten to reference the table (CCR). | `wideningFlows`, `lambdaResults`, `structuralFlows`, `libraryFlows`, `ELEMENT_CALLBACKS`, `FOLD_CALLBACKS` (the last two become the interim provider) | FLOW-03 |
| FLOW-05 | L | `translate/src/convert.ts`; `emitExpr` applies `targetOf` once; conversion catalogue: records across declarations, variant injection (incl. a separately declared variant record, T-P2-57 `qTag`), Option/nil, element-wise arrays, Option.map, `fn` eta (contravariant params over the declared arity, covariant result), non-null unwrap at `assumeCast` (T-P2-57 `qNonNull`), single optional-slot wrap; a located `TSL-E50x` refusal for no conversion; `convert.test.ts`; T-P2-57's non-library probes build under `lake env lean`. Corpus Lean byte-identical except explicit `some …` where Lean's `Option` coercion elaborated before (each diff class listed); DRT `--profile pr` 0 divergences; spec 008 row for the refusal code; spec 005 new §6.x "Flow positions" (the rule table, normative). | all nine `coerceTo` call sites; `coerceTo` itself; `fieldValue`'s own wrap | FLOW-03; T-P2-55 merged (touches) |
| FLOW-06 | M | The production `LibraryFlowFacts` from D-03's rows; the translator uses it (library callbacks converted: T-P2-57 `pMapTyped`, `pFnValue`, `qReduce`); front exactness switches from the interim provider to the rows. | the interim provider | FLOW-04, FLOW-05, the BLT row task that exposes callback calling types |
| FLOW-07 | S | Delete `translate/test/widening-flows.test.ts`; add `conversion-point-guard.test.ts`; record mutation checks in the handoff (M1: drop a `FIELD_ROLES` entry → compile error; M2: classify a flow field `operand` → sweep fails; M3: add a rebuild outside `convert.ts` → guard fails; M4: drop a conversion rule → `convert.test.ts` fails and the declaration is refused, not ill-typed). | `widening-flows.test.ts` | FLOW-04, FLOW-05 |
| FLOW-08 | S | `lowerOpaqueCall` in `lower/call-flows.ts`: the single constructor of `libCall` / `extCall` / library `new` / adapter call nodes, always running the resolved-signature relation; the two hand-wired calls in `lower/expr.ts` removed; a test that every construction path goes through it (source guard: `k: "libCall"` / `k: "extCall"` object literals appear only in `call-flows.ts`). | the hand wiring at `lower/expr.ts:411, 439–443` | FLOW-01 (and the checker adapter task from D-09 if it has landed; otherwise keeps `withScratch`) |
| FLOW-09 | M | The SMT encoder reads `programFlows`: a site whose value sort differs from its target sort is reported unsupported (today only `let`, local `assign` and `return` are checked); tests at the encoder's interface for each rule. | the ad hoc sort checks at `smt/src/encode.ts` `let` / `assign` / `return` | FLOW-03 |

**Tests: replace, don't layer.**
- Deleted:
  - `translate/test/widening-flows.test.ts`;
  - the one-position-per-kind use of `tsir-positions.ts` in the exactness tests, which move to the per-field sweep;
  - its pin test that "`assign.value` and `spreadMerge.props` are not conversions today", which becomes false by design.
- New, at the new interfaces:
  - `tsir/test/flows.test.ts`;
  - `translate/test/convert.test.ts`;
  - `translate/test/conversion-point-guard.test.ts`;
  - `front/test/ownership-exact.test.ts` over synthetic sites.
- Kept: the fixture probes of T-P3-11, T-P3-14 and T-P3-15 (`fixtures/ownership-exact/**`), which are the observable behaviour.

**Spec, ADR and CCR impact.**
- **EL-COMP-005:** a new normative §6.x, "Flow positions": the rule per field, and "every flow converts or is refused".
- **EL-COMP-007 §6:** the widening and structural flow lists are replaced by a reference to 005 §6.x, and the *Non-record values* residual paragraph is kept for opaque sites.
- **EL-COMP-008:** a row for the translator's no-conversion refusal.
- One CCR per task that edits spec.
- No ADR changes. This implements ADR-EL-012 and restores ADR-EL-004's intent that TSIR's semantics live in `@ts-lean/tsir`. No human gate.

**Coordination.**
- FLOW-05 waits for T-P2-55 because their touches overlap.
- FLOW-04 must not start while T-P2-56 is in flight, only if it touches `lower/context.ts`, which it should not need.
- D-05's reference graph should consume `tsir/src/walk.ts` instead of its own untyped walkers.
- D-04's codec supplies the thrown-value encodability answer that FLOW-05 calls at `thrown` sites under the opaque carrier.

## Migration path

1. **FLOW-01:** move the walker and position tables into `tsir`. Pure move; all gates byte-identical.
2. **FLOW-02:** `FIELD_ROLES` replaces the field tables. The walker derives from it. No behaviour change.
3. **FLOW-03:** `programFlows` exists with no consumer yet; tested alone.
4. **FLOW-04:** exactness switches to sites. Old lists deleted. Census gate.
5. **FLOW-05:** the translator switches to one conversion point. Nine sites deleted. Corpus and DRT gates.
6. **FLOW-07:** the black-box guard is deleted, and the structural guard and interface tests take over.
7. **FLOW-08:** the opaque constructor; the lowering relation can no longer be skipped.
8. **FLOW-09:** SMT reads sites.
9. **FLOW-06:** rows replace the interim provider on both sides. Library callback conversions light up and T-P2-57 closes. This runs after BLT.

Each step keeps `pnpm check` green. Steps 4 and 5 are independent of each other once step 3 lands.

## Verification

- **Compile-time totality.** Delete one `FIELD_ROLES` entry, or add a field to a TSIR node type: `pnpm tsc -p packages/tsconfig.json` fails.
- **Enumeration totality.** The per-field sweep reaches every `flow` field of every kind, alone and under every block host, exactly once. It reaches no `operand` field. Mutations M1–M4 (FLOW-07) are recorded red.
- **No drift.** The conversion-point guard is green, and `coerceValue`/`convert` have one caller.
- **Behaviour.**
  - The T-P3-11, T-P3-14 and T-P3-15 fixture probes give the same outcomes.
  - The T-P2-57 probes convert and build, or are refused with a located code.
  - The field/index-place probe goes red-then-green.
  - `fixtures/apps` census is byte-identical, or each change is justified.
  - TSIR goldens are byte-identical, because the schema is unchanged.
  - Corpus Lean differs only by explicit `some …` where Lean's coercion was relied on.
  - `ts-lean drt --profile pr` shows 0 divergences.
- **Metric.** Hand-kept flow lists go from 5 to 0. Places a new flow must be registered go from 5 to 1.

## Open risks

- **Shared subtrees in in-process TSIR.** `targetOf` is keyed by node identity. Mitigation: `DeclFlows` throws an internal error when a node is reached at two sites with different targets. FLOW-03 adds a check that front-end extraction yields no such conflict on `fixtures/apps` and the TSIR goldens.
- **Over-refusal.** Applying `missingOnWidening` at sites the old widening list skipped could over-refuse. Such flows emit ill-typed Lean today, or type-check only when shapes coincide, where the predicate returns nothing. The census gate in FLOW-04 decides; any change is justified per declaration.
- **Callback arity.** `fn` conversions against the facade's calling type must convert only the parameters the callback declares, or a callback that ignores the index would be eta-expanded to the wrong arity. Covered by `convert.test.ts` rows for 1-, 2- and 3-parameter callbacks against `mapM`/`mapIdxM`.
- **D-03 placement.** If rows end up where the translator cannot import them, `LibraryFlowFacts` still decouples the table. FLOW-06 is the only task that waits, and the translator keeps today's opaque behaviour until then (no regression).
- **Opaque residual.** A parameter type the checker relation cannot decompose remains unrelated (spec 007 §6's residual). This decision does not widen it; D-09's adapter may narrow it.
