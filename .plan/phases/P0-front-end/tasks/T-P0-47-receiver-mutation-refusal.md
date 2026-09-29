---
id: T-P0-47
title: "Receiver-mutating calls (`groups.set(k, v)`, `out.push(x)`, `xs.sort()`, `Object.assign(t, …)`) on a local or parameter silently vanish from the emitted Lean: refuse them at lowering (TSL-E313)"
phase: P0
lane: front
status: claimed
owner: omp-front-mut
claimed_at: 2026-09-29T00:00:00Z
size: M
priority: critical-path
depends_on: [T-P0-38, T-P0-39]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/fixtures/receiver-mutation/**"
  - "packages/front/test/corpus-accounting.test.ts"
  - "fixtures/golden/**"
  - "lean/TsLeanCorpus/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".plan/reports/P0-front-end/T-P0-47.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-151
---

# T-P0-47 — Receiver-mutation is never silently dropped

> **Status:** `claimed` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-38, T-P0-39 · **Origin:** T-P2-11k / T-P2-11m proof ports (`groupByHead` returns only `JsMap.empty`)

## Goal

`fixtures/apps/group-by-head.ts#groupByHead` (and its copy in `field-path-project.ts`) mutates a local builder through `Map#set` / `Array#push`. The lowering emits an `extCall` whose result is bound to `_`, the builder is an immutable `let`, so the Lean function can only return the empty map while TypeScript returns the grouped map: a silently wrong extraction that builds. The ownership passes are not wired into extraction, so nothing refused it. Until receiver mutation is threaded as a backward function (T-P3-05/T-P3-08), the lowering must refuse every declaration that mutates a receiver the value semantics cannot carry.

## Deliverables

- one shared, ECMA-262-verified table of receiver-mutating members (arrays, Map, Set, Weak*, typed arrays, DataView, Date, RegExp `lastIndex`, iterators, `Object`/`Reflect`/`Atomics` statics) with an accounting test against the TypeScript lib declarations;
- a lowering-time check on the total walker (`tsir-walk.ts`): a mutating call whose mutated operand (receiver, or first argument of a static) is not a provably fresh temporary refuses the enclosing declaration with the new code `TSL-E313` (registered via CCR-EL-151);
- failing-first probes, a corpus-accounting assertion, regenerated goldens/corpus, and a census in the report;
- follow-ups filed for what is found and not fixed.

## Acceptance criteria

- [ ] every mutating member x receiver kind probe passes; the groupByHead fixture is refused with `TSL-E313`
- [ ] corpus accounting: no extracted function contains an unmodelled receiver-mutating call on a non-fresh operand
- [ ] generators `--check` twice; 47/47 `lake build TsLeanCorpus.Apps.<M>`; `lake build TsLeanCorpus TsLeanProofs`; `check-lean-axioms` x3; `pnpm check`; `pnpm tsc -p packages/tsconfig.json`

## Out of scope

- Modelling the mutation (backward functions): T-P3-05 / T-P3-08.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
