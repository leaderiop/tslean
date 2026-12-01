---
id: T-P0-70
title: "A class whose later method is refused leaves its earlier methods in the program with no outcome, its type with no outcome, and the refusal unlocated"
phase: P0
lane: front
status: in-progress
owner: wf23-impl-T-P0-70
claimed_at: "2026-12-01T06:44:05Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/class-partial-method-refusal.test.ts"
  - "packages/front/test/fixtures/class-partial-method-refusal/**"
  - "packages/front/test/lower-module.test.ts"
kpis: [TSL-S1, TSL-M3]
adrs: []
evidence: []
ccr: null
---

# T-P0-70 — Partial class-method refusal

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** claude-impl-p256 (noted, T-P2-56 handoff), confirmed by the T-P2-56 reviewer (2026-09-30).

## Goal

When one method of a class is refused, the outcomes and the program agree: either the whole class (type and every method) is refused, located, or each method has its own outcome and every function in the program has one. No function is in the program without an outcome, and every refusal carries a located diagnostic.

## Why (measured on the T-P2-56 branch)

`lowerClass` (`packages/front/src/lower/module.ts`) pushes each lowered method into `functions` and returns early with ONLY the failing method's outcome when a later one is refused:

```ts
export class Acc {
  m1(n: number): number { return n + 1 }
  m2(n: number): number { return (n as unknown as { y: number }).y }
}
```

gives the outcomes `Acc.m2` refused `TSL-E101` and nothing for `t:…#Acc` or `Acc.m1`, while `v:…#Acc.m1` is in `program.modules[].functions`; `program.diagnostics` holds no `TSL-E101` for `m2` (the refusal is unlocated — `lowered.diagnostics` are dropped). Not a silent wrong meaning (`m1`'s body is lowered correctly, and a reader of the class type is refused), but the census counts (TSL-S1) miss `m1` and the class, the translator receives a function whose owner type has no outcome, and T-P2-56's module-state pass sees a class with no refused outcome at its span as modelled code.

## Instructions

1. Decide per the class rules (EL-COMP-005): refuse the class as a whole when a method is refused (remove the already-pushed methods and externals), or keep per-method outcomes and emit the type's outcome; either way push the method's diagnostics so the refusal is located.
2. A test pins the outcomes, the program's functions and the located diagnostic for the fixture above (and for the first, middle and last method refused).

## Acceptance criteria

- [ ] every function in the program has an outcome; every refused outcome has a located diagnostic
- [ ] corpus byte-identical (`node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`), or the change explained
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/class-partial-method-refusal.test.ts`, `packages/front/test/fixtures/class-partial-method-refusal/**`, `packages/front/test/lower-module.test.ts`
