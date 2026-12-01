---
id: T-FLOW-34
title: "A recursive constraint whose base constraint mentions the type parameter (`T extends Sized<T>`) is taken apart by the opaque-site relation"
phase: FLOW
lane: front
status: review
owner: wf17-impl-T-FLOW-34
claimed_at: 2026-12-01T01:33:31Z
size: M
priority: critical-path
depends_on: [T-FLOW-29, T-FLOW-33]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-09]
findings: [C01.28]
fulfils: []
relates: [T-FLOW-22, T-FLOW-29]
---

# T-FLOW-34 — take a recursive constraint apart

> **Filed 2026-11-30 under PROTOCOL §6 step 5** (`[wf10-impl-T-FLOW-29]`) from the T-FLOW-29 review (finding F4, survivor R3). Pre-existing at the top (T-FLOW-22). **Checked first:** `rg -n "recursive constraint|Sized<T>|Box<T>>" .tasks/epics .plan/phases` finds only the T-FLOW-22/29 rows that pin records.

## Goal
`takesChainTop<T extends Sized<T>>(x: T)` (`interface Sized<T> { readonly length: number; readonly next?: T }`) called with `ReadonlyArray<number>`, and the nested `takesNestedChain<T extends Sized<T>>(xs: ReadonlyArray<T>)` called with `ReadonlyArray<ReadonlyArray<number>>`, are refused TSL-E305 at the argument: the callee knows the value only as a `Sized`, a record, and a spread loses `length`.

## Why
The base constraint `Sized<T>` mentions `T`: the type mapper refuses a type that mentions an unbound type parameter, so no rule takes `Sized<T>` apart and the relation finds no flow; the instantiated reading then accepts (rows `chainTopArray`, `nestedChain` pinned accepted on the T-FLOW-29 branch, "a pinned gap or its control, filed"). Relating the constraint WITH the substitution below it (T-FLOW-29 survivor R3) takes it apart no further: the declared object type is still not mapped. Node: `({ ...[1, 2] }).length === undefined`.

## Findings addressed
- C01.28: closed.

## Decision
- D-02, D-09.

## Read first
- `relate` (the substitute branch), `fieldRule`, `mappedRule` and `parameterThrough` / `substitutedThrough` in `call-flows.ts`; the T-FLOW-22 `boxedRecord` / `linkedRecord` rows (records stay accepted).

## Deliverables
- `call-flows.ts`: a constraint that mentions its own type parameter is related so that a non-record value where it declares a record is a flow (for example: a declared object type with properties is a record shape whatever its type arguments, so a non-record argument there is a flow; its properties are related with the substitution applied below).
- Rows: `chainTopArray`, `nestedChain` flipped to refusals; `boxedRecord`, `linkedRecord` and a `Sized` record control stay accepted.

## Acceptance criteria
- [x] `chainTopArray` and `nestedChain` are refused TSL-E305 at the argument, with a Node witness
- [x] The T-FLOW-22 recursive-constraint record rows stay accepted; every other T-FLOW-11/22/29 row unchanged
- [ ] `node scripts/check-plan.mjs` exits 0 (implementer: exit 0); the full `pnpm check` exits 0 with the known baseline failures only (deferred to §9 step 5: the reviewer's)

## Out of scope
- Constraints that are mapped or conditional types (residual by design).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T02:34Z · wf17-impl-T-FLOW-34 · in-progress → review
- Did: `packages/front/src/lower/call-flows.ts`: (1) `relate`'s substitute branch keeps the substitution below a constraint that itself mentions a substituted type parameter (`recursive`); (2) at the top, `recursionOf` gives a base constraint that mentions an own constrained type parameter (`T extends Sized<T>`) the substitution `substitutionOf` builds (extracted from `substitutedThrough`, unchanged there), passed to `relateArgument` for `through.k === "constraint"`; (3) `fieldRule`: a non-record argument where the parameter is a `recordShape` (object type, not mapped, with ≥1 property, any type arguments) is a flow (`shapeFlow`, `to` named by the checker text `Sized<T>`, read through `residualOf`'s contained read so no new `certain` wrap is unreached by the panic census); a library or opaque argument is NOT (see Deviations 1). Rows: `chainTopArray`, `chainTopString`, `sliceableTop` (top) and `nestedChain`, `indexedChain` (below) refused TSL-E305 with Node witnesses; controls `chainTopRecord`, `chainTopNever`, `nestedChainRecords`, `sliceableFixed` (the non-generic `Sliceable<number[]>` is refused by R1 today: the generic form now agrees), `thenableTop`, `readonlyChainTop` (mapped), `conditionalChain` (conditional): the last three accepted as instantiated (out of scope / unmapped argument). The pinned-gap `it.each` is removed (its two rows now refuse).
- Acceptance:
  - AC1: `npx vitest run packages/front/test/call-flows.test.ts` exit 0, 338 passed; rows `chainTopArray` (message `(number[]) into its parameter type Sized<T> (the constraint of its type parameter \`T\`): the value there is an array`, located at `xs`, Node `({...[1,2]}).length === undefined`) and `nestedChain` (`(number[][]) into its parameter type Sized<T> (the constraint of its type parameter \`T\`) at \`[]\``, at `xss`, Node loses length).
  - AC2: same run: `linkedRecord`, `boxedRecord` accepted; every other T-FLOW-11/22/29/33 row unchanged (only additions to the tables; red run on the test commit failed exactly chainTopArray, chainTopString, nestedChain).
  - AC3: `node scripts/check-plan.mjs` exit 0 (551 tasks valid, 2 warnings: stale trackers on a branch, by design); full `pnpm check`: deferred to §9 step 5 (reviewer).
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (ok); fixture `npx tsc --noEmit -p packages/front/test/fixtures/call-flows/tsconfig.json`: 4 errors, the same 4 as on main (no new one).
  - Pre-review gate (§7): `npx vitest run packages/front` exit 0, 7128 passed (95 files); check-steps one at a time: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0 (no regenerated artifact changes).
- Tree: code tree 6176d8928c33ef10db628e9dbc15e0b456b2f1ff before this handoff commit; base 8b463913 (main at claim time).
- Baseline-only: n/a (no full run by the implementer; §7 amended 2026-12-01).
- Probes (implementer mutations, test files call-flows + opaque-call-guard + adapter-effect + effect-adapter-golden):
  - M1 `recursive = false` (relate drops the substitution under a recursive constraint) → nestedChain fails. Killed.
  - M2 non-record at a record shape not a flow → chainTopArray, chainTopString, sliceableTop, nestedChain. Killed.
  - M3 `recordShape` always true → readonlyChainTop. Killed.
  - M4 no `object` fact guard → conditionalChain. Killed.
  - M5 no `mapped` guard → readonlyChainTop. Killed.
  - M13 `recursionOf` returns undefined → chainTopArray, chainTopString, sliceableTop. Killed.
  - M14 `libraryCallFlowRefusal` ignores `recursionOf` → same three. Killed.
  - M15 library/opaque argument not excluded → opaque-call-guard "the block owner (Effect.gen) …", effect-adapter-golden (2), adapter-effect (3): Effect.catchTag's `() => Effect` result at `Effect.Effect<A1, E1, R1>`. Killed.
  - M10 no `properties.length > 0` guard: SURVIVES, justified equivalent on reachable inputs: an object type with no property that mentions a substituted type parameter is an index-signature or call-signature type, which the index rule / keyedRule / signatureRule (R6) decide before `fieldRule` is asked (`indexedChain` shows the index case refused at `[]`, the same with and without the guard).
  - M12 `found === undefined` → flow: SURVIVES, justified equivalent: `recordsOf` is empty and `nonRecordKind` names every TSIR kind except `option` and a non-enum `ref`; a `ref` there is a record/union (then `recordsOf` is non-empty) and an option cannot reach a non-union shape under strict null checks (R2 takes `Shape | undefined` apart first); the branch exists for the type of `found`.
  - Removed during work: an option peel in `shapeFlow` (its mutation survived; unreachable by the same argument).
- Regenerated artifacts: unchanged (72-tsir-goldens, 74-corpus-lean pass on the branch).
- Flakes: none (load average 11.8-13.9 during the gate).
- Evidence: commits on tsl/T-FLOW-34-recursive-constraint (test-first red commit, then the implementation commits).
- Deviations:
  1. A library or opaque argument at a record shape is NOT a flow (the instantiated reading decides, as before): `Effect.Effect<A1, E1, R1>` is an object type with properties, so a record shape by the Deliverables' wording, and an `Effect` value there would be refused (it broke `Effect.catchTag` in the effect-adapter fixture). The relation cannot tell a library type's own declaration from a user record shape here. Keeps the Goal (arrays and strings are refused) and D-02; it only leaves a library value into a recursive user shape as accepted, as on main. Accepted/rejected: reviewer.
  2. A shape with a method (`Sliceable<T>`) counts as a record shape, consistent with the mapper (which makes a record of `Sliceable<number[]>`: `sliceableFixed` is refused by R1 on main).
  3. The panic census (lower-panic.test.ts, outside touches) pins the line `if (constraint !== undefined) return { k: "constraint", … }` by text: kept byte-identical; the recursive substitution is computed at the call (`recursionOf`) instead of inside `parameterThrough`.
- Open: none filed. Risk: a `relateUnmapped` substitute branch still drops the substitution below a recursive constraint (an argument the mapper does not map yields residuals there, which fall back to the instantiated reading: no lost refusal, no new flow).
- Next: reviewer runs the single full `pnpm check` (§9 step 5) and samples the Node witnesses; probe the record-shape guard against library interfaces with data properties.

