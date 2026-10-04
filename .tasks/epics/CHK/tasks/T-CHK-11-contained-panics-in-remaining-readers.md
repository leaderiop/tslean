---
id: T-CHK-11
title: "A contained checker panic never reads as 'nothing there' in the remaining adapter readers"
phase: CHK
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-CHK-04, T-CHK-05, T-CHK-06, T-CHK-07, T-CHK-08, T-FLOW-08, T-BLT-03, T-BLT-06, T-OUT-05]
human_gate: null
touches:
  - "packages/front/src/origin.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/panic/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.5]
fulfils: []
relates: [T-CHK-04, T-CHK-03]
---

# T-CHK-11 — A contained checker panic never reads as "nothing there" in the remaining adapter readers

## Goal
Every adapter query whose `undefined` or empty answer a caller reads as "nothing to refuse, nothing to record" is asked through `certain()` (`tsapi.ts`, T-CHK-04), or its caller takes the conservative path. A native panic then fails the declaration (`TSL-E241`) exactly as the raw checker's throw did before the adapter. `lower-panic.test.ts`'s sweep covers every file.

## Why
T-CHK-04's review (fault injection: a throw at the k-th call of one checker method, over a fixture, `extractProgram`) found that the adapter's panic containment (D-09: "the adapter contains panics") turned the old loud failure into a silent miss at sites that read a miss as "safe". T-CHK-04 fixed `lower/expr.ts`, `lower/call-flows.ts` and the type mapper's property, signature, index-info, union and intersection reads in `types.ts`. The same sweep still shows program changes with identical outcomes elsewhere: for instance a `getSymbolAtLocation` panic in `origin.ts` resolves `Array.of` to the model `es/ArrayConstructor#prototype.of` instead of `#of` (a wrong binding, not a refusal), and `getSignaturesOfType` panics drop a `libEffects` entry. Not yet swept: `lower/context.ts` (`localOf`/`bindLocal`), `lower/module*.ts`, `lower/stmt.ts`, `adapters/effect.ts`, `mono.ts`.

## Findings addressed
- C09.5 (part): panic containment must preserve "a panic is a refusal", not "a panic is an absence".

## Decision
- D-09: the adapter contains panics. A contained panic is a typed miss; a caller that cannot tell a miss from absence must not accept on it.

## Read first
- `packages/front/src/tsapi.ts#certain` and its `contain` counter; T-CHK-04's handoff and `packages/front/test/lower-panic.test.ts`.

## Deliverables
- Run the `lower-panic.test.ts` sweep with the fixture widened to every construct that reaches the files above (library calls, externals, Effect adapter calls, module-level constants, `for…of` heads, generators). List every `(method, index)` whose outcome becomes `extracted` or whose program changes while outcomes are equal.
- For each: `certain(...)` around the query, or a documented conservative reading (a miss that only widens a refusal), with a fault-injection case.
- The test's per-decl property stays: a panic may make a declaration refused, never accepted, and never changes a recorded capture, model id or effect.

## Instructions
1. Widen the fixture, run the sweep, record the surviving rows.
2. Fix each site; re-run the sweep until it reports nothing.
3. Byte-identity: goldens, corpus, census.

## Tests replaced (deleted / moved)
- None deleted. Extends `lower-panic.test.ts`.

## Acceptance criteria
- [ ] `pnpm vitest run packages/front/test/lower-panic.test.ts` → pass, with every fixture decl of the widened fixture covered.
- [ ] Goldens, corpus `--check` and census `cmp` byte-identical.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- A panic that is expected in normal operation (`typeArguments` of a non-reference handle, a documented miss) must stay a plain miss: do not wrap it.

## Out of scope
- Externals' parameter types (T-CHK-08).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
