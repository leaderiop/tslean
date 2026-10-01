---
id: T-P3-12
title: "Enforce the realm refusals of spec 007 §10 (TSL-E310): accessors and valueOf on user data types, reflected realm operations"
phase: P3
lane: front
status: done
owner: claude-impl-bug05
claimed_at: 2026-10-01T05:30:00Z
size: M
priority: normal
depends_on: [T-P3-08]
human_gate: null
touches:
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/fixtures/ownership-realm/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P3-12 — Enforce the realm refusals (TSL-E310)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-08](T-P3-08-ownership-integration.md) (the realm assumptions ride on every module; the post-lowering refusal exists)

## Goal

Spec 007 §10 enforces two of the five realm assumptions "structurally where possible": a data type whose member requires an accessor or exposes `valueOf` is refused with `TSL-E310`, and so are the reflected realm operations (`Proxy`, `Reflect.get/set/has/ownKeys`, `Object.defineProperty`, `Object.setPrototypeOf`, `__proto__`). `ownership/realm.ts` has the refusal texts (`accessorRefusal`, `reflectedOperationRefusal`) but nothing calls them. T-P3-08 probed the lowering (scratch fixture, current main):

- `interface G { readonly a: number; get b(): number }`, `(g: G) => g.b` — **extracted** (the getter is modelled as a field);
- `Object.defineProperty({ a: 1 }, "b", { get: () => 2 })` — **extracted** (a fresh-temporary operand is exempt from `TSL-E313`);
- `new Proxy(p, {})` (`TSL-E214`), `Reflect.get` (`TSL-E101`), `Reflect.ownKeys` (`TSL-E103`), `Object.setPrototypeOf({…}, p)` (`TSL-E100`), a literal getter (`TSL-E214`), a literal `valueOf` (`TSL-E213`) — already refused for other reasons.

## Deliverables

- `TSL-E310` for a user type declaration (interface, type literal, class) with a `get`/`set` accessor member or a `valueOf`/`toString`/`Symbol.toPrimitive` member, and for every function or type that mentions it (the post-lowering refusal of T-P3-08 plus a type-mention closure);
- `TSL-E310` for a call of a reflected realm operation, whatever its operand (a fresh temporary included);
- the CODES entry, probes for each shape (negative and positive), the corpus census (the 47 apps are expected unchanged: verify).

## Acceptance criteria

- [ ] every probe above that extracts today is refused with `TSL-E310`
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-01T06:30Z · claude-impl-bug05 · claimed → done
- Delivered together with `.tasks/epics/BUG/tasks/T-BUG-05-reflective-reads-and-realm-refusals.md`
  (the `fulfils` pairing). Every acceptance criterion here is met; see that task's handoff
  log for the full command/result record. `ccr` on this file stays `null` — the single
  CCR-EL-182 reservation lives on the `.tasks` task's front matter and in `spec/README.md`'s
  Change History (the lesson from T-BUG-03/T-P4-12's claim-commit mistake).
