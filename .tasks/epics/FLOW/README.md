# FLOW — One home for flow positions

**Goal.** A field-role table and one flow-site enumeration in `@ts-lean/tsir`. They are read by three consumers:
- front exactness (R-Exact);
- the translator's single conversion point;
- the SMT encoder.

Opaque call sites (arguments of callees TSIR cannot see into) are built by one constructor and checked by a total relation. When the epic is done:
- a new flow position is registered in exactly one place, and the compiler forces it;
- every flow either converts or is refused with a located diagnostic;
- the five hand-kept lists and the cross-package black-box guard are gone.

**Decision:** [D-02](../../decisions/D-02-flow-positions.md), plus [D-10](../../decisions/D-10-reconciliation-and-task-graph.md):
- §2: the `@ts-lean/tsir` layout (`walk.ts`, `flows.ts`, `decls.ts`, `builtins/flow-facts.ts`);
- §5: no TSIR schema change in FLOW;
- §6: the translator column;
- §7: the front column, and the new T-FLOW-10/T-FLOW-11;
- §10: T-P2-57 is fulfilled by T-FLOW-06.

It also uses [D-09](../../decisions/D-09-checker-adapter-and-value-sources.md) (`identitySources`, the checker adapter's `isAssignable`) and [D-03](../../decisions/D-03-builtin-rows.md) (catalogue callback facts, `libTypeFacts`).

D-02 **reopens a task-level choice, not an ADR**: T-P3-14 picked a black-box guard over "a shared flow table both packages import". That choice was followed by two more T-P3-15 review rounds of missed positions.

## Findings

| Finding | Summary | Closed by |
|---|---|---|
| C01.1 | Five hand-kept lists of flow positions (translator `coerceTo` sites, `wideningFlows`, `structuralFlows`, `libraryFlows`, `call-flows.ts`) | T-FLOW-03 (the one enumeration), T-FLOW-04 (front lists), T-FLOW-05 (translator list), T-FLOW-09 (SMT checks) |
| C01.2 | `wideningFlows`/`lambdaResults` hand-copy the translator's context inheritance | T-FLOW-03, T-FLOW-04 |
| C01.3 | The walker records no flow role; a new flow field compiles silently | T-FLOW-01, T-FLOW-02 |
| C01.4 | Argument flows are checked in two places depending on the callee | T-FLOW-04, T-FLOW-06 |
| C01.5 | Only a cross-package Lean-text guard ties the lists together | T-FLOW-07 |
| C01.6 | Record flows the translator neither converts nor refuses emit ill-typed Lean (T-P2-57) | T-FLOW-05 (non-library), T-FLOW-06 (library; fulfils T-P2-57) |
| C01.7 | `call-flows.ts` rebuilds assignability constructor by constructor; the spec 007 §6 residual is open | T-FLOW-11 |
| C01.8 | `libraryCallFlowRefusal` is wired by hand at two sites | T-FLOW-08 |
| C01.9 | Assignment into a record-typed field or index place is unchecked (suspected by D-02) | T-FLOW-04 (red, then green) |
| C01.10 | The non-null assertion `x!` lowers to a comment, so `a[xs[0]!]` leaves an `Option` in an index position; the unwrap is total (`getDM`, model failure on `none`) | T-FLOW-05 (found by the T-BLT-10 reviewer) |
| C01.11 | A call of a narrowed optional function local throws `ts-lean internal error` out of `extractProgram` (a crash on valid TS, not a refusal); the walk's internal-error sites are pinned by a sweep | T-FLOW-15 (found by the T-FLOW-05 reviewer) |
| C01.12 | `xs[i] as number` (option to payload by `as`) is refused TSL-E512 after T-FLOW-05; lower it with the `!` semantics (model failure on none) | T-FLOW-16 (found by the T-FLOW-05 review) |
| C01.13 | A call whose callee has an `Option` type (narrowed local, optional parameter, `for…of` binding, module constant, `g?.(x)`) emits ill-typed Lean with `0 refused`; unwrap with `getDM NARROW_FAIL`, short-circuit `g?.(x)`, refuse a detached library method, add a guard and the `flows.ts` opaque-callee symmetry | T-FLOW-17 (found by the T-FLOW-15 reviewer) |
| C01.14 | Explicit type arguments and declared return types of `Effect.gen` blocks are not flow sites: `Effect.gen<never, Len>(function* () { return xs })` with `xs: ReadonlyArray<number>` and `Len` a record is checked by neither the library relation nor exactness; found by the T-FLOW-08 reviewer | T-FLOW-18 |
| C01.15 | A `flatMap` callback result (`T | readonly T[]`) is never related to the explicit result element: `rs.flatMap<NotedRule>((r) => [r])` is accepted and emits ill-typed Lean; found by the T-FLOW-06 reviewer | T-FLOW-21 |
| C01.16 | A generic parameter `<T extends Iterable<Len>>(x: T)` is related as the instantiated type (R1), not through its constraint; found by the T-FLOW-11 review | T-FLOW-22 |
| C01.17 | `<number>x` (`TypeAssertionExpression`) is `modelled` in spec 016 but `lowerExpr` refuses it TSL-E214; lower it through `lowerAsCast`; found by the T-FLOW-16 implementer | T-FLOW-23 |
| C01.18 | The union-arm projection `u as Circle` is extracted and then refused at the translator (TSL-E512, `Shape → ShapeCircle has no conversion`); convert it with the total unwrap of `x!`; found by the T-FLOW-16 implementer | T-FLOW-24 |
| C01.19 | `n ?? xs[i]!` with a non-option left operand and a fallible right operand emits `match n with \| some v` on a non-option (ill-typed Lean, 0 refused); found by the T-FLOW-16 reviewer | T-FLOW-25 |
| C01.20 | An optional spread source's field is used raw at the merged slot in `emitSpreadMerge` (`match s.read with \| some v => v`), not converted: `{ ...a, ...o }` with `o.rule?: NotedRule` into `rule?: Rule` emits ill-typed Lean, 0 refused; found by the T-FLOW-20 implementer | T-FLOW-26 |
| C01.21 | A call that omits a trailing optional parameter (`optParam(n)`) is emitted without the `none` padding (ill-typed Lean, 0 refused); found by the T-FLOW-17 reviewer | T-FLOW-27 |
| C01.22 | `(cb?: () => void): void => cb?.()` is refused `TSL-E512` (`void \| undefined → void` has no conversion) though a `void` target cannot observe the value; found by the T-FLOW-17 reviewer | T-FLOW-28 |
| C01.23 | A constrained type parameter NESTED in a parameter type (`xs: ReadonlyArray<T>`, `T extends Len`) is related as the instantiated type (R1), not through the constraint; T-FLOW-22 covers the bare parameter; found by the T-FLOW-22 implementer | T-FLOW-29 |
| C01.24 | A callback that returns an exact fresh value and lands in a wider function result (`rs.map<NotedRule>((r) => ({ ... }))`) is refused TSL-E305 because the lambda expression is never exact; found by the T-FLOW-21 implementer | T-FLOW-30 |
| C01.25 | `libraryArgTypes` reads a library callback's calling type without the declaration table: a `flatMap` callback returning a declared reference is declared at its own result while the emitted callback is converted to the element (ill-typed Lean, 0 refused); found by the T-FLOW-30 implementer | T-FLOW-31 |
| C01.26 | `c && p` (`c: boolean`, `p: boolean \| undefined`) is refused TSL-E500 because the `&&` left operand is no flow site (its falsy Bool cannot reach the one conversion point), and `n \|\| p` tests the converted `(some n)` at `n`'s own type (ill-typed Lean, 0 refused); found by the T-BLT-32 implementer | T-FLOW-32 |
| C01.27 | An opaque-site argument the mapper does not map is skipped, never related: `Readonly<Record<string, ReadonlyArray<number>>>` into `Readonly<Record<string, Len>>` is accepted; found by the T-FLOW-29 reviewer | T-FLOW-33 |
| C01.28 | A recursive constraint whose base constraint mentions its type parameter (`T extends Sized<T>`) is not taken apart, so an array argument is accepted; found by the T-FLOW-29 reviewer | T-FLOW-34 |
| C01.29 | An empty array literal under an optional or nullable contextual type (`const xs: number[] \| undefined = []`) is typed by the whole option, so no `some` is emitted and Lean rejects it (`= [n]` works); found by the T-BLT-35 reviewer | T-FLOW-35 |
| C01.30 | R7 relates a mapped record argument only against the parameter's index signatures, not its properties: `takesOptLenIdx({ a: [1, 2] })` (`{ readonly a?: Len; readonly [k: string]: unknown }`) is accepted; found by the T-FLOW-33 reviewer | T-FLOW-36 |
| C10.24 | D-05 Decision 6 "no test builds a scope by hand" is broken by `convert.test.ts` and `alias-lens.test.ts`; the D-05 `fresh: (` test gate and T-OUT-EXIT's `moduleIdentity` deletion pattern have literal residuals | T-FLOW-37 (found by the T-OUT-EXIT review) |
| C03.1 (part) | `ELEMENT_CONTAINERS` is one of the built-in fact tables | T-FLOW-11 |
| C11.1 (part) | `flowExact` keeps its own pass-through list | T-FLOW-10 |

## Task graph

```mermaid
flowchart TD
  subgraph plan[".plan (in flight / todo)"]
    P256["T-P2-56"]:::plan
    P255["T-P2-55"]:::plan
    PS17["T-PS-17"]:::plan
    P257["T-P2-57 (fulfilled by FLOW-06)"]:::plan
    P3X["T-P3-EXIT (ADR-EL-012)"]:::plan
  end
  subgraph ext["other epics"]
    BUG05["T-BUG-05"]; BUG06["T-BUG-06"]
    SRC01["T-SRC-01"]; SRC02["T-SRC-02"]; SRC03["T-SRC-03"]
    OUT01["T-OUT-01"]; VAL04["T-VAL-04"]
    CHK05["T-CHK-05"]; CHK06["T-CHK-06"]
    BLT01["T-BLT-01"]; BLT05["T-BLT-05"]
  end
  F01["FLOW-01 walker → tsir"] --> F02["FLOW-02 FIELD_ROLES"] --> F03["FLOW-03 programFlows + spec 005"]
  BUG05 --> F01; BUG06 --> F01; P256 --> F01
  SRC01 --> F03
  F03 --> F04["FLOW-04 exactness at every site ★"]; SRC02 --> F04
  F03 --> F05["FLOW-05 one conversion point ★"]; OUT01 --> F05; P255 --> F05
  F04 --> F05
  F04 --> F06["FLOW-06 library flow facts"]; F05 --> F06; BLT01 --> F06; BLT05 --> F06; CHK06 --> F06; P255 --> F06
  F06 == fulfils ==> P257
  F04 --> F07["FLOW-07 conversion-point guard"]; F05 --> F07
  CHK05 --> F08["FLOW-08 lowerOpaqueCall"]
  F03 --> F09["FLOW-09 SMT sorts at sites ★"]; VAL04 --> F09; PS17 --> F09
  F04 --> F10["FLOW-10 flowExact via value sources"]; SRC03 --> F10
  F08 --> F11["FLOW-11 total opaque relation ★"]; CHK06 --> F11; BLT05 --> F11; BLT01 --> F11
  F01 & F02 & F03 & F04 & F05 & F06 & F07 & F08 & F09 & F10 & F11 --> FX["FLOW-EXIT"]
  FX -. "T-TRK-01 adds" .-> P3X
  classDef plan fill:#f5f5f4,stroke:#a8a29e,color:#44403c
```

★ = `priority: critical-path` (soundness-bearing). The edges SRC-01 → FLOW-03 and FLOW-04 → FLOW-05 were reported by the epic writer and added by the planner.

Later tasks that depend on FLOW:

| Other task | Depends on | Why |
|---|---|---|
| T-SRC-02, T-CHK-01, T-OUT-01, T-RUN-05, T-BLT-04 | T-FLOW-01 | the walker in tsir |
| T-BLT-06 | T-FLOW-03 | the `form` field must be classified in `FIELD_ROLES` |
| T-VAL-05, T-CHK-06 | T-FLOW-05 | translator column |
| T-BLT-10 | T-FLOW-05 | `translate/src/expr.ts` order (T-BLT-10 first) |
| T-BLT-02 | T-FLOW-10 | `exact.ts` order |
| T-BLT-03 | T-FLOW-08 | the lowering must use `lowerOpaqueCall` |
| T-BLT-07 | T-FLOW-09 | `encode.ts` order |
| T-BLT-08 | T-FLOW-06 | constructor forms after library facts |
| T-SRC-04 | T-FLOW-11 | census and spec 007 order |
| T-PIPE-06 | T-FLOW-07 | |
| T-TRK-EXIT | T-FLOW-EXIT | |

**Later FLOW tasks** (filed under PROTOCOL §6.5 on 2026-10-05, `[claude-filer8]`, from the T-FLOW-05 reviews): **T-FLOW-15** (finding C01.11) has no dependency: it touches `packages/tsir/src/flows.ts` and new test files, which no other open `.tasks` task lists. **T-FLOW-16** (finding C01.12) is ordered after T-FLOW-05, T-FLOW-06 and T-OUT-08 (V8: `convert.ts`, `expr.ts`, `flow-conversions.test.ts`). The library-callback arity rule (a library `parameter` site does not eta-expand to the calling type; a callback with more parameters than the target is refused TSL-E512) was folded into **T-FLOW-06** (extends C01.4/C01.6; no new task, no new finding).

**T-FLOW-17** (finding C01.13; filed under PROTOCOL §6.5 on 2026-10-05, `[claude-filer10]`, from the T-FLOW-15 reviewer) lowers a call on an `Option`-typed callee with the narrowing unwrap. It touches `packages/translate/src/expr.ts` and `packages/front/src/lower/expr.ts`, so it is ordered after T-FLOW-16, T-OUT-08, T-FLOW-07, T-BLT-14 and T-BLT-15 (V8). The reviewer's items (c) (detached `xs.indexOf`) and (d) (`flows.ts` opaque module-constant callee) are deliverables of this task: no open task owns a library method read as a value, and no open task touches `flows.ts`.

**T-FLOW-18** (finding C01.14; filed under PROTOCOL §6.5 on 2026-10-05, `[claude-filer18]`, from the T-FLOW-08 review) makes explicit type arguments and declared return types of `Effect.gen` blocks flow sites. A new task rather than an extension of T-FLOW-11 (parameters of a resolved signature) or T-FLOW-06 (library callbacks): the target is a type the author wrote on the call. Ordered after T-FLOW-08, T-FLOW-11, T-FLOW-13, T-FLOW-17, T-CHK-13 and T-BLT-06 (V8: `call-flows.ts`, `lower/gen.ts`, `tsir/src/flows.ts`).

**T-FLOW-20** (finding C01.5; filed 2026-10-05, `[claude-filer20]`, from the T-FLOW-19 review): probes that kill a `castTo` rule-skip and a `spreadReadAt` identity-skip, plus a TSL-E240 tripwire for the `thrown` rule (its real-TS probe is owed once throw sums land; no task plans them). Tests only; after T-FLOW-19 and T-OUT-08.

**T-FLOW-21** (finding C01.15; filed 2026-10-05, `[claude-filer21]`, from the T-FLOW-06 review): relates a `flatMap` callback result (`T | readonly T[]`) to the explicit result element in exactness, so `rs.flatMap<NotedRule>((r) => [r])` and its two siblings are refused or converted instead of emitting ill-typed Lean. Touches `exact.ts`, so it is ordered after T-FLOW-06, T-P2-57, T-BLT-07, T-BLT-08, T-OUT-05, T-SRC-04 and T-P3-13 (V8).

**T-FLOW-22** (finding C01.16; filed 2026-10-05, `[filer-constraint]`, from the T-FLOW-11 review): two new adapter queries (uninstantiated signature, base constraint of a type parameter, `certain`-wrapped, sweep fixtures) so the opaque-site relation relates a constrained generic parameter through its constraint. Depends on T-FLOW-11 (in flight on `call-flows.ts`), T-FLOW-18 and T-CHK-13/14/15 (`call-flows.ts` and `tsapi.ts` order, V8); T-CHK-25 waits on it.

**T-FLOW-23, T-FLOW-24, T-FLOW-25** (findings C01.17, C01.18, C01.19; filed 2026-10-08, `[claude-reviewer-T-FLOW-16]`, from the T-FLOW-16 implementation and review). None of the three blocks T-FLOW-17 (a call on an `Option`-typed callee involves neither a type assertion, a union-arm projection nor a `??` over a non-option); each is ordered after it because each shares a file with it (V8: `packages/front/src/lower/expr.ts` for T-FLOW-23, `packages/translate/src/expr.ts` and `convert.ts` for T-FLOW-24 and T-FLOW-25). **T-FLOW-23** lowers the angle-bracket assertion `<T>x` through `lowerAsCast` (spec 016 lists it modelled; the front refuses it TSL-E214). **T-FLOW-24** converts `u as Circle` (a union-arm projection, `tsAs_Circle` through `getDM`, ASSUMED; a CCR is reserved at claim). **T-FLOW-25** fixes the loud ill-typed `match` of `n ?? e` for a non-option `n` with a fallible `e`.

**T-FLOW-26** (finding C01.20; filed 2026-10-10, `[claude-reviewer-T-FLOW-20]`, from the T-FLOW-20 implementation and review): converts the value an OPTIONAL spread-source key contributes to a merged slot through the catalogue (as `spreadReadAt` already does for a required key), so `{ ...a, ...o }` with `o.rule?: NotedRule` into `rule?: Rule` elaborates or is refused TSL-E512 instead of emitting ill-typed Lean. Ordered after T-FLOW-20 (probe files, V8), T-FLOW-24 (`convert.ts`, `convert.test.ts`) and T-FLOW-25 (`packages/translate/src/expr.ts`, which already follows T-FLOW-17, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34 and T-CHK-25).

**T-FLOW-27, T-FLOW-28** (findings C01.21, C01.22; filed 2026-10-10, `[claude-filer-flow17-chk35-gaps]`, from the T-FLOW-17 review handoff, "Gaps found"). T-FLOW-27 pads an omitted trailing optional argument with `none`; T-FLOW-28 adds the `void | undefined -> void` catalogue rule. Both are ordered after T-FLOW-26 (`packages/translate/src/expr.ts`, `convert.ts`, which already follows T-FLOW-24, T-FLOW-25, T-FLOW-17).

**T-FLOW-29** (finding C01.23; filed 2026-10-11, `[impl-flow22]`, from the T-FLOW-22 implementation): relates a constrained type parameter nested in a parameter type (`ReadonlyArray<T>`, `Box<T>`, `[T, T]`) through its constraint; needs the instantiation of the callee's own type parameters so an unconstrained one is not read as `unknown`. Ordered after T-FLOW-22 (same files, V8).

**T-FLOW-30** (finding C01.24; filed 2026-10-11, `[impl-flow21]`, from the T-FLOW-21 implementation): judges a lambda by the values it returns, so an exact fresh literal returned by a `map`/`flatMap` callback into a wider element is accepted (sound refusal today). Ordered after T-FLOW-21 (same files, V8).

**T-FLOW-31** (finding C01.25; filed 2026-10-11, `[impl-flow30]`, from the T-FLOW-30 implementation): the translator reads a library callback's calling type with the declaration table, so a `flatMap` callback returning a declared reference is declared at the element; then T-FLOW-30's front-end guard is dropped. Ordered after T-FLOW-30 (same files, V8).

**T-FLOW-32** (finding C01.26; filed 2026-11-29, `[wf4-impl-T-BLT-32]`, from the T-BLT-32 implementation under its Decision's §10 clause): the `&&` left operand is a flow site when it is a `boolean` and the result is optional, so `c && p` lowers through the one conversion point; the value-logic truthiness test reads the type a left operand landed at (`n \|\| p`). Ordered after every open task that touches `expr.ts` (V8).

**T-FLOW-33, T-FLOW-34** (findings C01.27, C01.28; filed 2026-11-30, `[wf10-impl-T-FLOW-29]`, from the T-FLOW-29 review, findings F3 and F4): T-FLOW-33 relates an argument the type mapper does not map (`Readonly<Record<string, …>>`, a Map with record keys) instead of skipping it; T-FLOW-34 takes apart a recursive constraint (`T extends Sized<T>`) at the top and below it. Both pinned accepted on T-FLOW-29's rows; ordered after T-FLOW-29 and each other (`call-flows.ts`, V8).

**T-FLOW-35** (finding C01.29; filed 2026-11-30, `[wf14-hygiene]`, from the T-BLT-35 review observation): an empty array literal under an optional or nullable contextual type is typed by the non-nullish constituent in `lowerArrayLiteral`, so it lands through the one conversion point as `some …` like `= [n]`; an ambiguous context stays the located `TSL-E116`. No open `.tasks` task shares its touches (V8); the rows extend T-BLT-35's test and fixture.

**T-FLOW-36** (finding C01.30; filed 2026-12-01, `[wf16-impl-T-FLOW-33]`, from the T-FLOW-33 review, finding F3): R7 relates a mapped record argument against every property of an index-signature parameter as well as its index signatures. Ordered after T-FLOW-33 and T-FLOW-34 (`call-flows.ts`, V8).

**T-FLOW-37** (finding C10.24; filed 2026-12-02, `[wf34-impl-T-OUT-EXIT]`, from the T-OUT-EXIT review, findings F1 and F2): no translator test builds a `DeclarationScope` by hand (D-05 Decision 6; `convert.test.ts` is FLOW's through T-FLOW-05), and D-05's literal deletion gates (`fresh: (` in `packages/translate/test`, T-OUT-EXIT's `moduleIdentity|…` pattern) hold, or a clarifying D-15 corrects their wording with the evidence. Ordered after the in-flight T-P6-08 (`packages/translate/src/**`, V10); no open `.tasks` task shares its touches (V8).

## Known limits

- **`JSON.parse` reviver controls (after T-FLOW-11).** `JSON.parse` of any form is `TSL-E101` on its `any` result, so the F1 numeric-reviver controls can only be pinned at relation level (`call-flows.test.ts`), not end to end. An end-to-end control needs a non-`any` callee that takes a reviver; none exists in the catalogue today. If one is added, add the end-to-end row then.

## Sequencing relative to other epics (D-10 §6–§8)

- **tsir column:**
  - T-FLOW-01 → T-FLOW-02 → T-FLOW-03 run early, right after the wave-0 bug fixes BUG-05/BUG-06 and the in-flight T-P2-56. They are pure additions with no consumer change.
  - `decls.ts` (T-SRC-01) must exist before T-FLOW-03.
- **Front column** (`exact.ts`): BUG-05 → FLOW-01 → SRC-02 → **FLOW-04** → **FLOW-10** → BLT-02 → BLT-05 → **FLOW-06**.
- **`call-flows.ts`:** SRC-02 → CHK-02 → CHK-04 → **FLOW-08** → **FLOW-11**. The CHK migration comes first, so FLOW never touches raw checker calls.
- **Translator column:** T-P2-55 → BUG-04 → REF-01 → NAME-01 → OUT-01 → { OUT-02 ∥ **FLOW-05** → VAL-05 → CHK-06 → BLT-07 → **FLOW-06** → BLT-08 → OUT-03 }. FLOW-05 is the first non-D-05 translator change after `translate()` exists.
- **SMT column** (`encode.ts`): T-PS-17 → VAL-04 → **FLOW-09** → BLT-07 → RUN-05.
- **Spec 005:** **FLOW-03** → BLT-06 → CHK-06.
- **Spec 007:** BUG-05 → **FLOW-04** → BLT-05 → **FLOW-11** → SRC-04.
- **Goldens:** … BUG-06 → **FLOW-04** → BLT-03 → BLT-05 → BLT-06 → CHK-06 → **FLOW-11** → SRC-04.
- **qadi census:** … CHK-06 → **FLOW-11** → SRC-04. T-FLOW-04 measures its delta without committing it.

## Expected CCRs

| Task | Spec | Change |
|---|---|---|
| T-FLOW-03 | EL-COMP-005 | new normative §6.x "Flow positions": the rule table, "every flow converts or is refused", the shared-node rule |
| T-FLOW-04 | EL-COMP-007 §6 | the widening and structural flow lists are replaced by a reference to 005 §6.x; `missingOnWidening`'s conversion list gains `fn` variance and union targets |
| T-FLOW-05 | EL-COMP-008 | one new translator row (next free code in `TSL-E511`–`TSL-E599`; D-05 takes E511), append-only |
| T-FLOW-11 | EL-COMP-007 §6 | the residual paragraph is replaced by the relation's rule table R1–R9 and the residual outcomes |

There are no ADR changes and no human gate. FLOW implements ADR-EL-012, and restores ADR-EL-004's intent that TSIR's semantics live in `@ts-lean/tsir`.

## Exit gate (T-FLOW-EXIT; D-02 "Verification")

- **Compile-time totality:** deleting a `FIELD_ROLES` entry, or adding a field to a TSIR node type, fails `pnpm tsc -p packages/tsconfig.json`.
- **Enumeration totality:** the per-field sweep reaches every `flow` field of every kind, alone and under every block host, exactly once, and no `operand` field. Mutations M1–M4 (T-FLOW-07) are recorded red.
- **No drift:** the conversion-point guard and the opaque-call guard are green; `conversion`/`applyConversion` have one caller.
- **Behaviour:**
  - the T-P3-11/14/15 fixture probes keep their outcomes;
  - the T-P2-57 probes convert and build, or are refused with a located code;
  - C01.9 goes red, then green;
  - the census changes are justified;
  - the corpus Lean differs only by explicit `some …` and site conversions;
  - `ts-lean drt --profile pr` shows 0 divergences.
- **Metric:** hand-kept flow lists go from 5 to 0; places a new flow must be registered go from 5 to 1.
- **Deletion check:** `wideningFlows`, `lambdaResults`, `structuralFlows`, `libraryFlows`, `ELEMENT_CALLBACKS`, `FOLD_CALLBACKS`, `ELEMENT_CONTAINERS`, `interimLibraryFlowFacts`, `coerceTo`, `coerceValue`, the `*_FIELDS` tables, `front/src/tsir-walk.ts` and `translate/test/widening-flows.test.ts` are all gone.

## Risks

| Risk | Mitigation |
|---|---|
| **Soundness window.** T-FLOW-05 converts at sites the old front lists do not check, before T-FLOW-04 lands. | Closed by the edge T-FLOW-04 → T-FLOW-05 (added by the planner). Before it existed, the risk was that T-FLOW-05 landed before T-FLOW-04 was `done`, and `widening-flows.test.ts` (still alive until T-FLOW-07) would go red. |
| **`missingOnWidening` and `convert.ts` drift apart.** A conversion that fills `none` without a matching predicate case is a silent hole. | T-FLOW-04 adds union targets and `fn` variance before the translator converts there. T-FLOW-05's `convert.test.ts` pairs every absent-field fill with the exported predicate. |
| **Over-refusal** from checking both predicates at sites the old widening list skipped. | Census gates in T-FLOW-04 and T-FLOW-11; every change is justified per declaration with a Node witness. |
| **Shared subtrees** in in-process TSIR break `targetOf`. | The internal error on conflicting positions, and T-FLOW-03's no-conflict test over every TSIR golden. |
| **Callback arity** under `fn` eta. | `convert.test.ts` rows for 1-, 2- and 3-parameter callbacks, and the facade form check in T-FLOW-06. |
| **Value-argument flows** (`reduce` seed, `concat` arguments) have no catalogue fact in D-03's sketch. | T-BLT-01 carries `valueArgs` (added at the planner's request); T-FLOW-06 consumes it and extends it only for a parity-test gap. |
| **Residual reliances** would need a lowering → `extract.ts` channel through files other tasks own. | T-FLOW-11 refuses residuals by default. The channel (and its touches amendment) is built only if the census shows a justified ASSUMED case. |
