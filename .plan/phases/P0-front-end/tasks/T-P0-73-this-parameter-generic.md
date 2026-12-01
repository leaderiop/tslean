---
id: T-P0-73
title: "A generic declaration with a `this` parameter is refused (TSL-E122) at an inferred call: skip the `this` parameter when pairing formals with the resolved signature"
phase: P0
lane: front
status: in-progress
owner: wf31-impl-T-P0-73
claimed_at: 2026-12-01T19:02:53Z
size: S
priority: normal
depends_on: [T-P0-71]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/test/this-parameter-generic.test.ts"
  - "packages/front/test/fixtures/this-parameter-generic/**"
kpis: [TSL-M2]
adrs: []
evidence: []
ccr: null
---

# T-P0-73 — `this` parameters of generic declarations

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** wf23-impl-T-P0-71 (2026-12-01), probing the generic form while fixing the declaration form.

## Goal

`export function gen<T>(this: void, x: T): T { return x }` called as `gen(n)` (type argument inferred) is refused TSL-E122 ("the checker resolved no instantiation of this generic's signature for the call"), and its caller TSL-E217, while the same declaration without the `this` parameter, or the same call with an explicit `gen<number>(n)`, is extracted. Inferred calls of a generic with a `this` parameter are monomorphized like the others.

## Why

`resolveTuple` (`packages/front/src/mono.ts`) pairs the declaration's syntactic `parameters` (which include the `this` pseudo-parameter) with the arguments and with `instantiatedParameterTypes`, whose count check compares `view.parameters.length` against the resolved signature's parameters (which omit `this`). The count differs by one, so every inferred call returns `NO_INSTANTIATION`. `suppliedMentions` slices the same syntactic list by the argument count and is off by one in the same way. It is a loud refusal (sound), not a miscompile. T-P0-71 drops the `this` parameter at lowering (`lowerFunctionLikeBound`, `packages/front/src/lower/module.ts`), so an instance, once planned, already lowers without it.

## Read first
- `.plan/phases/P0-front-end/tasks/T-P0-71-this-parameter-declarations.md` (the declaration fix and its handoff probe)
- `packages/front/src/mono.ts` `resolveTuple`, `instantiatedParameterTypes`, `suppliedMentions`

## Instructions
1. A front test first: a generic declaration with a `this` parameter (`this: void` and a non-void type), called with an inferred type argument and with an explicit one; assert both callers and the instance are extracted and the instance's params omit `this`.
2. In `mono.ts`, filter a parameter named `this` (a reserved word: only the this-parameter) out of the syntactic parameter list wherever it is paired with arguments or with the resolved signature.
3. Show the emitted Lean of the instance and a caller elaborates and agrees with Node on a few rows (the T-P0-71 handoff has the probe shape).

## Acceptance criteria
- [ ] an inferred call of a generic declaration with a `this` parameter is monomorphized; the instance's emitted Lean and the caller's elaborate and agree with Node on a few rows
- [ ] a front test that fails before the change
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- non-generic declarations and methods (T-P0-71); function expressions (T-P0-66)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf23-impl-T-P0-71 · created
- Probe (T-P0-71 worktree, `extractProgram` on a one-file project): `gen2<T>(x: T)` + `gen2(n)` → `gen2__num` extracted; `gen3<T>(this: void, x: T)` + `gen3(n)` → `gen3` refused TSL-E122 (NO_INSTANTIATION), caller TSL-E217; `gen4<T>(this: void, x: T)` + `gen4<number>(n)` → `gen4__num` extracted. Pre-existing (same outcome before T-P0-71); outside T-P0-71's touches.
