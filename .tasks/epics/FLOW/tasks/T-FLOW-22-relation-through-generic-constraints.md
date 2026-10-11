---
id: T-FLOW-22
title: "The opaque-site relation relates a generic parameter through its constraint, not through the instantiated type"
phase: FLOW
lane: front
status: done
owner: impl-flow22
claimed_at: 2026-10-11T02:23:25Z
size: M
priority: critical-path
depends_on: [T-FLOW-11, T-FLOW-18, T-CHK-13, T-CHK-14, T-CHK-15, T-CHK-24]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
  - "packages/front/test/fixtures/generic-constraint/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-237
decision: [D-02, D-09]
findings: [C01.16]
fulfils: []
relates: [T-FLOW-11, T-CHK-01, T-CHK-13]
---

# T-FLOW-22 — relate a generic parameter through its constraint

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[filer-constraint]`) from the T-FLOW-11 review. T-FLOW-11 is claimed / in review and is not amended: this task depends on it (it edits `call-flows.ts` after it).

## Goal
At an opaque site whose callee parameter is a type parameter with a constraint (`<T extends Iterable<Len>>(x: T)`), the relation of T-FLOW-11 relates the argument to the CONSTRAINT as declared, not to the instantiated parameter type, so the flow rules (widening, element conversion) apply to what the callee can actually do with the value.

## Why
T-FLOW-11's relation reads the instantiated parameter (`adapter.parameterType(resolvedSignature, i)`), so for `declare function f<T extends Iterable<Len>>(x: T): void` called with `f(xs)` and `xs: ReadonlyArray<number>` it sees `ReadonlyArray<number>` and relates it as an instantiated array (rule R1) instead of a flow into `Iterable<Len>`. Closing it needs two adapter queries: (1) the UNINSTANTIATED signature (the declaration's own parameter types, with type parameters left as parameters); (2) the base constraint of a type parameter (the native API has `getBaseConstraintOfType`; the adapter's brands are closed, so both are added to `tsapi.ts` with `certain` wrappers, per the front-end invariant that every adapter read is `certain`-wrapped or listed in the lower-panic scan's BARE/UNREACHED lists). Only package callees can hit it today: no catalogue callee has a constrained parameter (verify with `rg` over the catalogue and record it).

## Findings addressed
- C01.16: closed (the relation goes through the constraint).

## Decision
- D-02 (one relation, one home for flow positions) and D-09 (every checker read goes through the adapter, `certain`-wrapped).

## Read first
- T-FLOW-11 task file and handoff (the relation, R1, the residual-parameter refusals); `packages/front/src/lower/call-flows.ts` (`parameterType` reads at lines ~87 and ~192).
- `packages/front/src/tsapi.ts` adapter interface (`signatureShape`, `parameterType`, `isAssignable`) and `tsapi.test.ts`; `packages/front/test/lower-panic.test.ts` (BARE/UNREACHED lists, sweep fixtures).

## Deliverables
- `tsapi.ts`: two new queries, e.g. `declaredSignature(signature): SignatureRef | undefined` (the uninstantiated signature of a resolved one) and `baseConstraint(type): TypeRef | undefined` (a type parameter's base constraint; `undefined` for an unconstrained one and for a panic). Both return typed misses, never throw; closed brands unchanged; pinned in `tsapi.test.ts` against real projects (constrained, unconstrained, multiple-constraint `T extends A & B`, `T extends U`, `U extends V`, recursive `T extends Box<T>`).
- `call-flows.ts`: when the declared parameter type is a type parameter, relate the argument to its base constraint; when the constraint chain cannot be answered (typed miss, recursive), refuse by the existing residual-parameter path (never silently fall back to the instantiated type).
- Lower-panic sweep: each new read is `certain`-wrapped; add sweep fixtures (a panicking constraint query) and extend the BARE/UNREACHED lists as required.
- `call-flows.test.ts` + fixtures: Node-vs-Lean witnesses. A `Iterable<Len>`-constrained package callee called with `ReadonlyArray<number>` (and with `Len[]`, `Set<Len>`, a tuple) is refused or converted exactly as the constraint demands; an unconstrained `T` and a constraint that the argument already satisfies stay accepted; each accepted row has a Node run, each refused row a located diagnostic.

## Interface
```ts
// tsapi.ts (added; typed misses, never throw)
declaredSignature(signature: SignatureRef): SignatureRef | undefined
baseConstraint(type: TypeRef): TypeRef | undefined
```

## Instructions
1. Write the fixtures and tests first; record the current (R1, instantiated) behaviour on main for each row.
2. Add the two adapter queries with tests and the panic-sweep entries.
3. Make the relation read the declared parameter and relate through the base constraint; keep every T-FLOW-11 row unchanged.
4. Re-run the census `cmp` and every `scripts/gen-*.mjs --check`; if goldens move, regenerate in D-11 order and justify each change.

## Tests replaced (deleted / moved)
- **New at the interface:** `tsapi.test.ts` rows for the two queries; `call-flows.test.ts` constraint rows; panic-sweep fixtures.
- **Deleted:** none expected.
- **Kept unchanged (regression guards):** every T-FLOW-11 row.

## Acceptance criteria
- [x] `f(xs)` for `<T extends Iterable<Len>>(x: T)` with `xs: ReadonlyArray<number>` is judged against `Iterable<Len>` — `pnpm vitest run packages/front/test/call-flows.test.ts` → pass, with the Node witness
- [x] Mutations: relating the instantiated type again, dropping the constraint-chain miss refusal, returning the constraint for an unconstrained `T`: each killed by a named test (report survivors)
- [x] `node scripts/check-plan.mjs` exits 0
- [x] The full `pnpm check` exits 0 with the 3 known evaluate-decision failures (touches `tsapi.ts`)

## Pitfalls
- Brands are closed: add the queries in `tsapi.ts` only; do not reach for the native checker in `call-flows.ts`.
- A lone `T` with no constraint has base constraint `unknown`/`{}`; do not treat it as a flow into `Iterable`.
- Do not widen what T-FLOW-11 refuses; this task may only turn an R1-accepted site into a related or refused one.

## Out of scope
- Constrained parameters of catalogue callees (none exist; T-BLT tasks own the catalogue).
- Generic function declarations in the extracted program itself (mono, T-CHK-14).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-11T06:50Z · impl-flow22 · in-progress → review
- Did: `tsapi.ts` gains `declaredSignature(signature)` (the target of an instantiated signature, else itself), `baseConstraint(type)` (the base constraint of a type parameter; `undefined` for an unconstrained one, a non-type-parameter and a panic), `declaresConstraint(type)` (a third query, not in the task: a circular `T extends U, U extends T` has NO base constraint exactly like an unconstrained `T`, and only the declaration tells them apart) and `signatureShape(...).typeParameters` (the signature's OWN type parameters, so a class's `T` of `ReadonlyArray<Len>#includes` is not one). `call-flows.ts` `parameterThrough`: a declared parameter that is an own type parameter is related to its base constraint (`Through.constraint`); a declared-but-unanswered constraint relates the type parameter itself (residual R9b, refusal); everything else is the instantiated type, so every T-FLOW-11 row is unchanged. The message names the constraint ("... into its parameter type Len (the constraint of its type parameter `T`) at `[]`").
- Premise corrected (the task and spec 007 §6 said "no catalogue callee has a constrained parameter"): `rg "<[A-Z]\w* extends"` over the ES lib shows catalogue callees with constrained parameters (`Object.assign<T extends {}, U>`, `Object.freeze` (`T extends { [idx: string]: U | null | undefined | object }, U extends string | ...`), `Promise.all<T extends readonly unknown[] | []>`, Effect's `Effect.all`/`Effect.gen` with `Effect<any, any, any>` bounds). The FIRST full check failed 6 tests because of it (`Effect.all` and `Object.freeze` refused TSL-E305 through a constraint the relation answers but cannot take apart: `Effect<any, any, any>`, a nested second type parameter `U`, `object`). Fix, and its rule: a constraint verdict that is a RESIDUAL falls back to the instantiated type, so the constraint adds FLOWS and never refuses a call T-FLOW-11 accepted; only the unanswered chain refuses. Pinned by `undecomposableBound`, `freezeFields` and the 8 `a library callee with a constrained type parameter` rows, and by the existing adapter/receiver-mutation tests that failed (mutation M21 kills them again).
- Acceptance:
  - `pnpm vitest run packages/front/test/call-flows.test.ts` → exit 0, 236 passed (includes the Node witness of every row: `({ ...[1, 2] }).length` / `({ ..."ab" }).length` are `undefined`, a `{ length }` record keeps it; the constraint rows, the 9 library rows, the circular row, the package end-to-end row)
  - `pnpm vitest run packages/front/test/tsapi.test.ts` → exit 0, 34 passed (constrained, unconstrained, `A & B`, `T extends U, U extends V`, recursive `T extends Box<T>`, circular, second parameter, rest, class `T`, nested `readonly T[]`, non-type-parameter, panic through `certain` for `getBaseConstraintOfType` and `getTarget`)
  - `pnpm vitest run packages/front/test/lower-panic.test.ts` → exit 0 (148 tests; new target `generic-constraint/package` swept; the scan's `QUERIES`/`LAZY` know the new reads; 3 `UNREACHED` entries removed because the new fixtures reach them)
  - Control (the new tests fail without the change): mutation M1 (relate the instantiated type again) fails 15 tests; M6 (`declaredSignature` = the resolved signature) fails 27
  - Mutations (22 run: 19 killed, 2 equivalent survivors, 1 redundant guard removed): M1 instantiated again; M2 unanswered-chain refusal dropped; M3 an unconstrained T answered as unanswered (12 fail); M4 own-ness check dropped (`classConstrained`); M6; M7 constraint instead of base constraint (5 fail); M8 parameter index always 0; M9 shape `typeParameters` empty (25 fail); M10/M11 `declaresConstraint` always false/true (10/16 fail); M12 constraint message dropped; M13 unanswered kind text dropped; M16 to M20 the `certain` wrap removed from `declaredSignature`, `baseConstraint`, `declaresConstraint`, `typeParameters`, the declared `parameterType` (lower-panic source scan fails each); M21 the residual fallback removed (4 fail, incl. `adapter-effect`); M22 fallback also for the unanswered chain (2 fail). SURVIVORS (equivalent): M14 (`baseConstraint` without the type-parameter flag gate: the native `getConstraintOfTypeParameter` of a non-type-parameter is `undefined`) and M15 (without the `getConstraintOfTypeParameter === undefined` pre-test: `getBaseConstraintOfType` of an unconstrained `T` is `undefined` too). M5 (a `typeParameter` fact test that the own-ness check already implies) survived, so the test was removed from the code.
  - `node scripts/check-plan.mjs` → exit 0 (512 tasks valid; on the branch trackers are advisory); `node scripts/check-front-hygiene.mjs` → ok; `pnpm typecheck:packages` → exit 0
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` → exit 0 (CCR-EL-237)
  - five generators `--check` (gen-tsir-goldens 48, gen-corpus-lean 129, gen-lean-grids, gen-lean-tokens, gen-loop-examples) → exit 0, byte-identical; no regenerated artifact moved (D-11 order not needed; digest unchanged)
  - Census: `node scripts/tsl-census.mjs` on this tree and on a clean worktree of the base `087abf17`; `cmp` of the two `.reports/tsl/census/qadi.json` → exit 0 (identical); the committed `qadi.json` was restored with `git checkout` (stale, T-TRK-29, not regenerated)
  - Full `pnpm check` on the final tree (HEAD `7efa6b92`) → exit 0, exactly the 3 KNOWN-FAILURE `evaluate-decision.differential` lines, no load-only timeouts. (The first full run failed 6 tests, the regression above; a second aborted at the disk guard, 0.8 GiB free on the volume because of other agents; the third passed. Load average 24 to 100 over the runs.)
- Scope amendment (§6.3): `touches` gained `spec/components/007-ownership-tier1.md` and `spec/README.md` (plan commit `a48b0bfb`, CCR-EL-237 reserved there); new fixtures `generic-constraint/**` (the package project lives in `generic-constraint/package/`).
- Gaps filed (plan commits on main): T-FLOW-29 / C01.23 (a constrained type parameter NESTED in a parameter type, `xs: ReadonlyArray<T>` with `T extends Len`, is still related as instantiated: pinned by the `nestedBound` row; needs the instantiation of the callee's own type parameters so an unconstrained one is not read as `unknown`), ordered after T-CHK-25, T-CHK-39 and T-CHK-40 (V8).
- Also observed, not filed (known, C09.17b): an external's recorded `params` are those of ONE call, so two calls of one generic package export with different instantiations make the recorded params depend on which call is refused; the panic sweep exposed it, so the package fixture has one export per call.
- Evidence: none outside the repo (`../qadi` read by the census only).
- Open: none. / Next: the reviewer merges per §9; T-CHK-25 can use `declaredSignature`.

### 2026-10-11T07:25Z · rev-flow22 · review → done
- Verdict: approved after one in-task fix. Rebased onto `ebbfdf49`: `spec/README.md` conflicted with CCR-EL-236 (T-PIPE-07 took revision 1.235); the T-FLOW-22 entry is now revision 1.236 (CCR-EL-237 unique on main; `check-registries`, `check-links`, `check-ccr` exit 0).
- DEFECT found and fixed (commit `c03e9e05`): soundness regression against T-FLOW-11. A constraint that finds nothing REPLACED the instantiated reading, so with an explicit type argument and a looser constraint (`declare function idE<T extends {}>(x: T): T`, called `idE<Len>(xs)` with `xs: ReadonlyArray<number>`; also `T extends unknown`) the call became accepted while T-FLOW-11 refused it (an array typed `Len`; the result is `Len`). The task's own Pitfall forbids widening what T-FLOW-11 refuses. Fix: the constraint only ADDS flows; unless it finds a flow (or, for the unanswered chain, a residual), the instantiated relation decides. Pinned by the fixture rows `explicitEmpty`, `explicitUnknown` (refused TSL-E305). Spec 007 §6 states the rule.
- Probes (24 package callees, branch vs T-FLOW-11 baseline by forcing the instantiated reading): the branch's refusals are a superset of the baseline's in every row after the fix (arrC, dflt, inter, lenOptStr, mapC, objC, ovl, second, staticMake, unionC, idE, idK newly refused; none newly accepted). `object` constraint refuses an array exactly as a plain `x: object` parameter does on main. Overloads, defaults, chains, static methods, intersection, union-with-undefined, Map constraint behave as the constraint demands.
- Not fixed, covered by a filed gap: an optional parameter `x?: T` / `T | undefined` is nested, hence still related as instantiated (accepted, as under T-FLOW-11): T-FLOW-29 lists `T | undefined`; no new filing.
- Mutations beyond the implementer's 22 (14, all KILLED on a clean tree): R0 control (parameterThrough always instantiated, 15 fail); R1 fallback only on residual (1); R2 fallback also for the unanswered residual (2); R3 fallback never (3); R4 no-op fallback (3); R5 own-ness `some`->`every` (5); R6 parameter index fixed 0 (2); R7 unanswered gate inverted (9); R8 `declaresConstraint` inverted (20); R9 `declaredSignature` = resolved (28); R10 constraint instead of base constraint (4); R11 unanswered kind text (1); R12 `via` text (13); R13 flow ignored (14); R14 empty `typeParameters` (25). Survivors: none.
- Re-run after the fix: call-flows, tsapi, lower-panic vitest files → 418 passed; gates and full run recorded below.
