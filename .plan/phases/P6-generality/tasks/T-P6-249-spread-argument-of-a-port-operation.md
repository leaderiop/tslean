---
id: T-P6-249
title: "A spread argument of a port operation with a rest parameter (`port.op(...xs)`) is refused TSL-E214"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-31T22:48Z
size: S
priority: normal
depends_on: [T-P6-240, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/lower/expr/arguments.ts"
  - "packages/front/src/lower/expr/ext-call.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/tsir/test/port-operation-flows.test.ts"
  - "packages/front/test/port-operation-spread.test.ts"
  - "packages/front/test/fixtures/port-operation-spread/**"
  - "packages/translate/test/port-operation-spread.test.ts"
  - "packages/translate/test/fixtures/port-operation-spread/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/changes/CCR-EL-803.md"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/translate/src/expr/arguments.ts"
  - "packages/translate/test/support/port-run.ts"
  - "packages/translate/test/port-operation-argument.test.ts"
  - "packages/translate/test/literal-of-many-elements.test.ts"
  - "packages/translate/test/value-printer-guard.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-803
---

# T-P6-249 — a spread argument of a port operation

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf183-impl-T-P6-240, from its probes. Loud: a located refusal.

## Goal
`port.op(a, ...xs)` is admitted where `f(a, ...xs)` is, for a function `f` of the program with the same rest parameter.

## Why
```ts
interface Port { readonly all: (...ns: readonly number[]) => Effect.Effect<string> }
export function spread(ns: readonly number[]): Effect.Effect<string, never, Port> { return Effect.gen(function* () { const p = yield* PortTag; return yield* p.all(...ns) }) }
```
is refused TSL-E214. `lowerPortOperation` (`adapters/effect.ts`) lowers each argument by itself, and a `SpreadElement` is no expression. A call of a function of the program packs its trailing arguments into one list (`lower/expr.ts#lowerRestArguments`, T-CHK-25), whose items may be spreads. T-P6-240 keeps the arguments of a port operation one by one in TSIR, as EL-COMP-011 §10 states, and the translator writes the list (`effect.ts#operationArguments`): a `libCall` argument has no spread form.

## Read first
- `packages/front/src/lower/expr.ts`: `restCallOf`, `lowerRestArguments`
- `packages/tsir/src/flows.ts`: `argumentTarget`; `packages/translate/src/effect.ts`: `operationArguments`

## Instructions
1. Red first: a spread alone, after a fixed argument, between two arguments, of a list whose elements are converted; a spread at a fixed parameter and a spread of a tuple stay refused.
2. Prefer one rule for both calls: the port operation packs its rest list as `lowerRestArguments` does, and the site of the packed argument is the rest parameter itself. The packing in `operationArguments` and the element target in `argumentTarget` then go, and EL-COMP-005 §6.1 and EL-COMP-011 §10 say so.
3. The rule for an omitted argument is written twice: `effect.ts#absentArgument` (T-P6-240, while `expr.ts` was held by two tasks) and `expr.ts#omittedArguments`. Give it one owner, which also takes `expr.ts` in the translator into `touches`.
4. R-External reads the arguments of the call: the packed list must hand it the same places.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/port-operation-spread.test.ts packages/translate/test/port-operation-spread.test.ts` → exit 0, red before the fix, with rows that run the computation in Node and in Lean
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The DRT oracle of an operation with a rest parameter (refused, EL-COMP-009 §7.6).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/arguments.ts`, `expr/ext-call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-31T22:48Z · obj-O7 · claimed
- By order of the coordinator, after T-P6-356. Reviewer: a7fb9eca0ca867727.
- `touches`: the change record, the recordings and the provenance rows in place of the two READMEs.
- Overlap in a file with an active task: `flows.ts` and spec 005 (T-P6-346), `ext-call.ts` (T-P6-356, my own), `external.ts` (T-P6-330).
