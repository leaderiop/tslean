---
id: T-P6-101
title: "An assumption counted per module belongs to the declaration it was recorded in: the second instance of a generic, the second name of a `const` statement"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P6-91]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/counted-assumption-owner.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-101 — whose a counted assumption is when declarations share a span

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf135-impl-T-P6-91, which fixed the same fault for the ids that name their declaration.

## Goal
Every declaration's row in the report, and every theorem about it, lists the casts, non-null assertions and number inputs recorded in it, when several declarations have one span.

## Why
`assembleReport` (`packages/cli/src/commands/verify.ts`) gives an assumption to the first declaration of the smallest span that contains it. Two declarations share a span when they are instances of one generic, or names of one `const` statement. Measured on T-P6-91's branch with `ts-lean verify --project`:

```ts
export function pair<T>(x: T, n: number): T { const m = x as T; const k = [n][0]!; return k > 0 ? m : x }
export const p1 = (n: number): number => pair(1, n)
export const p2 = (n: number): string => pair("a", n)
export const xs: readonly number[] = [1], ca: number = [1][0]!, cb: number = [2][0]!
```

`a:cast.1` and `a:cast.3`, `a:nonNull.2` and `a:nonNull.4`, and the two number inputs are all `pair__lit("a")`'s; `pair__lit(1)` has none. `a:nonNull.5` and `a:nonNull.6`, of `ca` and `cb`, are `xs`'s. A theorem about the declaration that lost its entry does not list it, so the report overstates.

## Read first
- EL-COMP-013 §4, T-P6-79, T-P6-91 (`namedDeclaration`), `packages/front/src/lower/context.ts` (`freshAssumption`), `packages/front/src/trust.ts`

## Instructions
1. Decide where the owner comes from. The TSIR node of a cast or a non-null assertion names its assumption (`assumeCast.assumption`), which decides; a kind no node names (`any`, `tsIgnore`, `numberInput`, the port contract's `external`) belongs to every declaration of the smallest span when the record cannot say which. Never to one of them by order.
2. The corpus report must not change; if it does, explain each entry.
3. EL-COMP-011 §5 states what a Layer binding is assumed to do (neither write nor retain). Add what T-P6-91 records at each port operation call: that the handler answers equal calls equally (T-P6-94 held the file).

## Acceptance criteria
- [ ] `npx vitest run packages/cli/test/counted-assumption-owner.test.ts` → exit 0: two instances, two names of one statement, a kind no node names
- [ ] `npx vitest run packages/cli` → exit 0
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- New assumption kinds, and any change of the ids.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
