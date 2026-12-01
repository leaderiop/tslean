---
id: T-P0-70
title: "A class whose later method is refused leaves its earlier methods in the program with no outcome, its type with no outcome, and the refusal unlocated"
phase: P0
lane: front
status: review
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

> **Status:** `review` · **Size:** S · **Lane:** front · **Priority:** normal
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

- [x] every function in the program has an outcome; every refused outcome has a located diagnostic
- [x] corpus byte-identical (`node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`), or the change explained
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/class-partial-method-refusal.test.ts`, `packages/front/test/fixtures/class-partial-method-refusal/**`, `packages/front/test/lower-module.test.ts`

### 2026-12-01T06:55Z · wf23-impl-T-P0-70 · in-progress → review
- Decision (Instructions 1): **per-method outcomes**, not a whole-class refusal. `lowerClass` no longer returns early when a method is refused: the refused method gets its own `refused` outcome and its returned diagnostic is pushed to `ctx.diagnostics` (so it surfaces, located, in `program.diagnostics`, exactly like `lowerFunctionDeclaration`; the program dedupes one lowering already pushed), and the loop goes on, so the methods before AND after it are lowered and the class type keeps its `extracted` outcome. An overloaded method is still refused once at its first signature (`TSL-E230`), now as one outcome, and its later signatures and implementation are skipped (`index += run.length - 1`) instead of ending the class. Justification against EL-COMP-005 / §2.1: this is the pattern the generic instances and the service accessors already follow; a caller of a refused method cannot reach the program (a method call does not resolve in v0, `TSL-E213`, and a dangling `v:` reference is closed by `closeOverRefusedDependencies`, `TSL-E217`); and a class with any refused outcome at its span is still unmodelled code for the T-P2-56 module-state pass (`module-init.ts` `unmodelledCode`: not every outcome extracted → the whole class node is scanned), so the finding's last point is closed. The early returns for member shapes (E121 heritage/fields/computed names, E122, E242, E401) are unchanged: they return before any method is pushed.
- Did: `packages/front/src/lower/module.ts` (`lowerClass` method loop); new `packages/front/test/class-partial-method-refusal.test.ts` (8 tests) + fixture `packages/front/test/fixtures/class-partial-method-refusal/{classes.ts,tsconfig.json}`: the finding's `Acc` (m2 refused E101 at its line, m1 + type extracted), first/middle/last of three refused, an overloaded middle method, a method calling its refused sibling, a clean class, and the program-wide property (every function of the program has an `extracted` outcome; every refused outcome of the fixture has a diagnostic of its code in the fixture file). Test written first: 7/8 red on the old code (commit 5500408a). `lower-module.test.ts` needed no change (in touches, untouched).
- Acceptance:
  - every function has an outcome / every refusal located → `npx vitest run packages/front/test/class-partial-method-refusal.test.ts packages/front/test/lower-module.test.ts` → exit 0, 16 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "138 corpus files byte-identical" (no corpus change)
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the diff touches no scripts/**, package.json, lockfile, lakefile, toolchain, schema.ts or vitest.config.*)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok", exit 0; `node scripts/check-plan.mjs` → exit 0 (579 tasks valid, warnings only: active touch overlaps of other tasks + this branch's stale trackers); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical.
- Pre-review gate: `npx vitest run packages/front` → exit 0, 98 files, 7210 tests passed (load 26.3 at start). Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`), all exit 0: 71-census-freshness (qadi.json fresh, 47/986), 71-tsir-determinism (2 files), 72-tsir-goldens (51 byte-identical), 73-assumptions (346, 0 undeclared), 74-corpus-lean (138 byte-identical), 75-lake-corpus (axioms clean). 76-lake-proofs not run: no Lean proof/library input changes.
- Implementer mutations (each run against `class-partial-method-refusal.test.ts`, source restored after each):
  - M1 refused method returns early again (`return [refused]` instead of push+continue) → killed: 6 tests (program-wide property, Acc, First, Middle, Last, Caller)
  - M2 drop `ctx.diagnostics.push(lowered)` → killed: 5 tests (program-wide property, Acc, First, Middle, Last: no located E101)
  - M3 drop `index += overloads.length - 1` → killed: "an overloaded middle method is refused once…" (two outcomes for Overloaded.b)
  - M4 overload refusal returns early again → killed: program-wide property + overloaded test (Overloaded.a/c absent)
- `git diff --stat main...HEAD`: module.ts, the new test, the fixture dir, this task file: all inside touches; no tracker edits.
- No spec/ change, no CCR (refusal codes unchanged; the outcome shape per method was already the documented one for service classes and generic instances).
- Open: none. Note for the reviewer: a call through `this` (`this.a(n)`) is refused TSL-E213 in v0 regardless of the callee, so the E217 route for a refused method's callers is not reachable from methods today; the `Caller` test pins only that the caller is not in the program.
