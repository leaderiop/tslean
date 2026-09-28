---
id: T-P3-06
title: "Callbacks, captures and realm assumptions"
phase: P3
lane: front
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-28T09:57:19Z
size: M
priority: normal
depends_on: [T-P3-02]
human_gate: null
touches:
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S4]
adrs: [ADR-EL-012]
evidence: []
---

# T-P3-06 — Callbacks, captures and realm assumptions

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-02](T-P3-02-local-mutation.md)
> **Unblocks:** [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P3-08](T-P3-08-ownership-integration.md)

## Goal

Lambdas that assign to captured variables are refused (except the documented local accumulator form, if the spec allows it). Types with accessors (`get`/`set`), and uses of `Proxy`, `Reflect`, `Object.defineProperty`, prototype assignment or built-in monkey-patching, are refused. The realm assumptions are attached to every TsirProgram.

## Why

Getters, Proxies and patched built-ins make ordinary property reads and built-in calls effectful. The model assumes they don't happen, so the report must say so (review T5e, ADR-EL-012).

## Read first

- `spec/components/007-ownership-tier1.md` (realm assumptions text)

## Deliverables

- `captures.ts`, `realm.ts` + tests
- the realm assumptions in TSIR `assumptions` (k: `realm`)

## Instructions

1. Accessor detection: check property declarations of every record type used (via the checker: accessor declarations on the symbol).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/ownership-realm.test.ts` passes
- [ ] every TSIR program carries the realm assumptions (a test)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `class` getters in library `.d.ts` files (e.g. `Map.prototype.size`) are fine: they're modelled built-ins. Only **user** data types matter.

## Out of scope

- Async interleaving (P5-05)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T08:00Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/front/src/ownership/captures.ts` — the R-Capture scan: `scanCaptureMutations(lambda, capturedNames)` walks a lambda's syntax tree (parser-grade `forEachChild` over TS7 handles, the trust.ts pattern) and reports every assignment to a captured local — plain `=`, compound (`+=` etc.), and `++`/`--` updates; property/index targets are excluded (they mutate through the object, not the binding — R-Escape's lane); `captureRefusal(name)` formats the TSL-E302 refusal with the spec's snapshot counterexample rationale. `packages/front/src/ownership/realm.ts` — the five realm assumptions verbatim (REALM_ASSUMPTIONS), `realmAssumptions(span)` (stable ids `a:realm.1..5`, k: `realm`), `attachRealmAssumptions(program, span)` (idempotent per-module attachment — the extraction seam T-P3-08 wires), `reflectedOperationRefusal` (Proxy/Reflect get/set/has/ownKeys/Object.defineProperty/setPrototypeOf/`__proto__` → TSL-E310) and `accessorRefusal(record, member)` (TSL-E310 for user data types; modelled built-ins like `Map.prototype.size` never reach it — the pitfall). `packages/front/test/ownership-realm.test.ts` — 10 tests: capture scan via real tsgo projects (assignment/compound/update found; reads and shadowing ignored; non-captured names ignored), verbatim assumption text, stable ids, per-module attachment + idempotence, reflected-op and accessor refusals.
- Acceptance: `pnpm vitest run packages/front/test/ownership-realm.test.ts` → 10 passed; every TSIR program carries the realm assumptions — the attachment test drives `attachRealmAssumptions` over a two-module program and asserts 5 k:`realm` assumptions per module, idempotently; spec gates exit 0 (ccr/registries/links/plan); `pnpm check` → exit 0 (83 files / 602 tests; all gates green).
- Evidence: branch `tsl/T-P3-06-captures`; CCR-EL-134 (EL-COMP-008 1.8 + spec/README history row).
- Deviations: `spec/README.md` again the check-ccr seam (outside touches; deviation as in T-P3-03). The 008 revision was renumbered from the 1.7 high-water at claim time — Main's 1.139 note referenced spec/README's projected state; at rebase the history rows may need the usual one-line union. Integration into `extractProgram` (calling `attachRealmAssumptions` and the capture scan during lambda lowering) is T-P3-08's; this task delivers the checker surfaces and their tests.
- Open: none. T-P3-08 and T-P5-05 unblocked.
- Next: T-P3-08 wires `scanCaptureMutations` into lambda lowering and `attachRealmAssumptions` into extraction.
