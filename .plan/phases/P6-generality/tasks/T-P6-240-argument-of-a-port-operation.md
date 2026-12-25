---
id: T-P6-240
title: "The argument of a port operation (`port.op(x)`) is not converted to the type the operation takes: Lean rejects the module"
phase: P6
lane: translate
status: done
owner: wf183-impl-T-P6-240
claimed_at: 2026-12-25T21:50Z
size: S
priority: normal
depends_on: [T-P6-223]
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/translate/src/effect.ts"
  - "packages/tsir/test/port-operation-flows.test.ts"
  - "packages/translate/test/port-operation-argument.test.ts"
  - "packages/translate/test/fixtures/port-operation-argument/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-399
---

# T-P6-240 — argument of a port operation

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf182-impl-T-P6-223, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
An argument of a port operation lands at the parameter type of the operation, converted or refused at its function.

## Why
```ts
import { Context, Effect } from "effect"
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "C"; readonly v: number }
interface B { readonly v: number }
interface X { readonly v: number; readonly z: number }
interface Port { readonly uni: (u: U) => Effect.Effect<string>; readonly wide: (b: B) => Effect.Effect<string> }
export const PortTag = Context.Service<Port>("t/Port")
export function uniA(a: A): Effect.Effect<string, never, Port> { return Effect.gen(function* () { const p = yield* PortTag; return yield* p.uni(a) }) }
export function wideX(x: X): Effect.Effect<string, never, Port> { return Effect.gen(function* () { const p = yield* PortTag; return yield* p.wide(x) }) }
```

Both are emitted with the argument as it is (`p.uni a`), and Lean says "Application type mismatch": every other declaration of the module is lost. The call is a `libCall` (`pkg:effect/Context#Service.op`), and the flow enumeration gives an argument of one a site only from the catalogue of built-ins (`flows.ts#parameter`), which has no row for it. The type of the operation is in the TSIR: it is the type of `expr.receiver`, a function. T-P6-223 gives a value at no site its own type, so what a predicate claims of the argument is checked; it is not converted.

## Read first
- `packages/translate/src/effect.ts`: the case `Context#Service.op`
- `packages/tsir/src/flows.ts`: `parameter`, `callableOf`; who else reads the sites (exactness, SMT)

## Instructions
1. Red first: the two functions above, an optional parameter (`(n: number | undefined)`), a function argument, two arguments, a rest parameter.
2. Prefer a flow site (`parameter`, from the function type of the receiver) over a conversion in `effect.ts`: `convert.ts` is the one place a conversion is emitted, and exactness then sees the flow too.
3. The channel of `Effect.succeed` and `Effect.fail` is refused at its function where a conversion is needed (EL-COMP-011 §4, v0). Say whether that stays.

## Acceptance criteria
- [x] `npx vitest run packages/tsir/test/port-operation-flows.test.ts packages/translate/test/port-operation-argument.test.ts` → exit 0, red before the fix, with rows that run the computation in Node and in Lean
- [x] `gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A claimed value as the argument (T-P6-223).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T22:26Z · wf183-impl-T-P6-240 · in-progress → review
- Did: an argument of `port.op(x)` is a `parameter` site of `flows.ts`: the parameter of the operation, a function value of the program (the type of `expr.receiver`), an element of the list from a rest parameter on. The conversion is the one of `emitExpr`; exactness reads the same sites. `effect.ts#operationArguments` gives the Lean function every parameter it declares: an omitted argument is the absent value of its type, the arguments of a rest parameter are one list. Spec: EL-COMP-005 §6.1, EL-COMP-011 §10 (CCR-EL-399).
- Neighbouring forms covered (all rejected by Lean before where the types differ): a variant, a wider record, an option of either nil and of both, a list, a function of fewer parameters and of a wider one, an Effect, two arguments, a branch, a literal, an index read, an optional operation, a method signature, an operation typed by an alias, a rest parameter (none, one, several, after fixed and optional ones), an omitted `x?`, `x?: T | null`, `x?: undefined` and `x: void`, `Tag.use`, a row's callback.
- Instruction 3: the channel of `Effect.succeed` / `Effect.fail` stays refused where a conversion is needed (EL-COMP-011 §4, v0). It is another question: the target is a channel of the row's result, no parameter.
- Acceptance:
  - `npx vitest run --maxWorkers=4 packages/tsir/test/port-operation-flows.test.ts packages/translate/test/port-operation-argument.test.ts` → exit 0, 14 passed. Red with the two source files reverted: 9 of 11 in tsir (the other two pin arguments that stay opaque), 3 of 3 in translate. Each row records in Node what the operation is given; the Lean port answers the same only to that argument.
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0 each
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates on the rebased tree, exit 0 each: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-240` (13 paths, all inside); `check-registries`, `check-links`, `check-ccr`; the static steps of §9.2 rule 3 with 71-tsir-determinism, 72, 73; the guards and 21 affected or neighbouring test files (38 files, 1861 passed, `field-added-by-predicate` and `mutation-expr-s*` included); `verify.test.ts -t "exits 0, writes a schema-valid report"` (digest unchanged).
  - 71-census-freshness and 88-census-generality-fresh → exit 0 before the last source commit (the absent value of an omitted argument, translator only) and before the rebase onto T-P6-245; not run again.
- Tree: ab6527b5aa936918a7f2eb1c158fe0135e7b16fc before this entry; base 82c0bb739
- Baseline-only: no full check run (§9.2)
- Probes: 29 mutants by hand, 29 killed, 0 survivors. flows.ts (9): the model test, the kind test, the whole branch, the rest element (3 forms), the null receiver, the function test, the alias → `port-operation-flows.test.ts`. effect.ts (20): the function guard, the arity guard (3 forms), the omitted arguments (dropped, not refused, position), the absent value (undef, void, both nils, null for undefined, alias, no guard), the rest list (unpacked, dropped when empty, whole), `()`, the bindings, the parentheses, the alias → `port-operation-argument.test.ts`. A first run counted kills while the tsir test had a wrong import and was red by itself; it was thrown away, and the script now asks for a green baseline.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this branch
- Deviations: 1. touches amended on main (2cf69a4d5): two spec components, spec/README.md. 2. `effect.ts#absentArgument` states the rule of `expr.ts#omittedArguments` a second time: `expr.ts` is a hub held by two tasks (T-P6-216, T-P6-244); one owner is an instruction of T-P6-249. 3. Rebase: `fixtures/README.md` (append-only), both entries kept.
- Open: T-P6-249 (a spread argument `p.all(...xs)`, TSL-E214), T-P6-250 (an operation that takes an `unknown` refuses the whole port, TSL-E101). An alias of an Effect type as the result is T-P6-237.
- Next: `packages/smt/src/encode.ts` enumerates with `NO_LIBRARY_FACTS` and now sees these sites; no Effect function is in its subset.

### 2026-12-25T23:13Z · wf183-rev-T-P6-240 · review → done
- Verdict: approved (§9.2, merge first).
- Diff read against the deliverables, the scope and the pitfalls: no tracker change, every path inside `touches` on main. The rule is the general one (the parameter of the function type of the receiver, from the one enumeration), no case of its own per type.
- Acceptance: `npx vitest run packages/tsir/test/port-operation-flows.test.ts packages/translate/test/port-operation-argument.test.ts` → exit 0, 14 passed; `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` → exit 0.
- Mutations (own, 13): 10 killed at once; 2 survived and are killed by rows added here; 1 (the bindings of the receiver after those of the arguments) is a line this task did not change, left as it is.
- Rows added by the reviewer: `inOrder` (4 cases: two arguments that may fail; the failure is the first one's) → kills "bindings of the arguments reversed"; three lines in the last tsir test (too many arguments, no function, no receiver stay opaque when the facts type them) → kills "falls back to the library facts".
- Probes of other forms, elaborated in Lean: a map, a string-keyed record, a tuple, a union of literals, a nested record with an omitted optional field, `T | null`, a value narrowed in a branch, a `let` reassigned between two calls, a call in a loop, an operation under `Effect.catch`, a call as part of an argument. A tuple rest parameter and a generic operation refuse the port (TSL-E230), an operation held by a local is refused (TSL-E309): front refusals, unchanged.
- Deviations judged: the `touches` amendment and the second statement of the omitted-argument rule are accepted (`expr.ts` was at its cap; T-P6-249 instruction 3 gives the rule one owner).
- Pre-merge gate on the rebased tree: `heavy.mjs --kind suite` packages/translate → 4235 passed (record af21b4037a3dc690), run again after T-P6-244 and T-P6-246 merged; packages/tsir → 2196 passed (record 25c021170c453e4a; no later merge touches it); the static steps of rule 3 → exit 3, their pass; every source guard and the 8 named test files → exit 0; `pnpm typecheck:packages`, front hygiene, check-plan, the registries, links and CCR checks, the three generators, 71-tsir-determinism, 72, 73, 71-census-freshness, 88-census-generality-fresh, `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0.
- Baseline-only: no full check run (§9.2). Regenerated artifacts: unchanged. Flakes: none.
- Filed: T-P6-254, a record field named like a constant Lean derives (`rec`, `casesOn`) is rejected by Lean; older than this task.
