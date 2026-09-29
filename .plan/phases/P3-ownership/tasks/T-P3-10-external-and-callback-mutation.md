---
id: T-P3-10
title: "Mutation the built-in table cannot see: package externals that write their arguments (Ref.set, HashMap in place), non-ES receivers (URLSearchParams, Error.captureStackTrace, structuredClone transfer), and function VALUES that write their arguments"
phase: P3
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P0-47, T-P3-06]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/ownership/**"
  - "packages/front/test/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P3-10 — Mutation outside the ECMA-262 table

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-47 (TSL-E313 over the ES built-ins), T-P3-06 (callbacks and realm)

## Goal

T-P0-47's check is exact for the ES built-ins the table names. Three sources of the same silent vanish are outside it:

1. **package externals** (`x:effect/...`, any `pkg:` origin): `parseBuiltinMember` returns `undefined` for them by design, so a package call that writes its argument is judged by its contract (spec 007 R-External, TSL-E309), which is not wired into extraction either;
2. **non-ES receivers** the lib reaches through `@types/node`/DOM (`URLSearchParams#append/delete/set/sort`, `Error.captureStackTrace(target)`, `structuredClone(v, { transfer })`, `AbortController#abort`): not `es/` origins;
3. **function values**: `f(xs)` where `f` is a parameter or local of function type may write `xs` (the call is a `call` with a local callee, not an `extCall`), and a callback `(xs) => xs.push(1)` handed to an external.

## Deliverables

- wire R-External (E309) for package externals: an uncontracted external that receives a non-fresh mutable value is refused; contracted `modifies` clauses feed the backward function;
- a decision per non-ES receiver (add to the table with its lib origin, or refuse as unmodelled);
- a call whose callee is a function value receives its arguments as escaping/possibly-mutated unless the value is statically known (T-P3-06);
- probes for each, a corpus census (the 47 apps have no such call: verify).

## Acceptance criteria

- [ ] each probe is refused with a registered code or carried by a backward function
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
