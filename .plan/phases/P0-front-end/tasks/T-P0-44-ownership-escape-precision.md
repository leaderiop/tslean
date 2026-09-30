---
id: T-P0-44
title: "Flow-insensitive escape refuses the mutate-then-publish builder (`it.n = 1; out.push(it)`) and in-place element updates (`for (const it of xs) it.n++`)"
phase: P0
lane: front
status: review
owner: claude-impl-p044
claimed_at: 2026-09-30T00:00Z
size: M
priority: normal
depends_on: [T-P0-39]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/fixtures/ownership-local/input.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/test/ownership-params.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-44 — Order-sensitive escape (loud over-refusal, precision only)

> **Status:** `review` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-39

## Goal

Spec 007 R-Escape refuses a mutation AFTER an escape. `local.ts` is flow-insensitive (v0): any escape anywhere refuses every mutation of the root, and since T-P0-39 a retaining call such as `push` counts as an escape whatever it returns. Nothing wrong is accepted; correct programs are refused with TSL-E300 (loud), which will show up when T-P3-08 wires the pass. Corpus census at T-P0-39: 0 violations over `fixtures/golden/tsir` (no such shape in the 47 apps).

## Probes (verified 2026-09-29)

```ts
export const buildThenPush = (): Item[] => { const it: Item = { n: 0 }; it.n = 1; const out: Item[] = []; out.push(it); return out }   // TSL-E300, legal per spec
export const bumpAll = (xs: Item[]): void => { for (const it of xs) { it.n = it.n + 1 } }   // TSL-E300 (name bound to a value allocated elsewhere)
```

## Deliverables

- an escape has a position: mutation is refused when some escape can PRECEDE it (source order, plus loop back-edges as in T-P0-39's E307 rule, allocation inside the loop body resets); keep every current refusal test;
- decide `bumpAll` with T-P3-05 (element mutation of a parameter array is a mutation of the parameter's interior: it should be `pending`, not E300) and record it.

## Handoff log

### 2026-09-30T12:40Z · claude-impl-p044 · in-progress → review
- Did (`packages/front/src/ownership/local.ts`): each escape now has a position. A per-function `timeline` records evaluation order, the repeated regions (a loop's cond, body and update; a for-of body), function-value bodies, and finalizers. A mutation is refused (TSL-E300) when an escape of its root **can precede** it. That means one of: (1) it comes earlier in evaluation order; (2) both sit in a repeated region the root is not declared in (the back-edge; a value allocated inside the body resets); (3) the escape is in a function-value body, where it counts from the value's creation, while a mutation in that body counts from +infinity, whatever the capture list says. Rebindings to another value and stores of shared contents (T-P0-42) are ordered the same way. `return x` inside a `try` with a finalizer is a move, and a write to `x` in that finalizer is refused. That was a hole before: the bare return was never an escape. The flow-insensitive `escaped` set is kept for the facts, parameter retention and the R-UniqueParam oracle.
- **Decision (with T-P3-05), recorded in the module header:** a write through a for-of binding over a place rooted at a local (`xs`, `p.items`, `grid[i]`, nested bindings) resolves to that local's interior. When the local is a parameter, the write is `pending` (it matches `mutatesParams` from effects.ts / T-P0-40), not E300 (`bumpAll`, `bumpGrid`). It is still E300 in these cases: the binding (an element may come round again) or the parameter escaped before the write; the root is a local array or a function value's parameter; the iterable has no local root; the binding is reassigned. An escape of a binding is an interior escape of the root it comes from, and parameter retention follows it.
- Holes found and closed in the same rule, all accepted by the old code (probes in the new describe blocks, red before the change):
  - a kept built-in result holding the receiver's values (`xs.find`, `xs.slice`, `m.get`) is an interior escape of the receiver;
  - a part of a call result keeps what the call may alias;
  - a built-in callback's parameters name its receiver's and arguments' values, and a non-literal function-value argument makes them escape;
  - iterating a copy or view (`xs.slice()`, `m.values()`) publishes the elements;
  - catch bindings are locals bound elsewhere;
  - a container holding one value in two slots (`w.b = w.a`, `xs.push(xs[0])`, `fill`, `copyWithin`) is shared contents.
  - Interior escapes only conflict with writes below the root's own slots (depth ≥ 2).
- Touches: added `packages/front/test/ownership-integration.test.ts`. `viaLoopBinding` (T-P0-47 probe) is now pending and refused by the parameter passes with TSL-E307 instead of E300. It was still refused.
- Acceptance:
  - `pnpm vitest run packages/front` → 42 files, 3212 tests passed. The new tests were red on the old local.ts (23 failed).
  - `pnpm tsc -p packages/tsconfig.json` → exit 0.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 48 goldens byte-identical, so no corpus outcome or ownership fact changed.
  - `gen-corpus-lean.mjs --check` → 129 files byte-identical, so no emitted Lean changed and the verify digest and proofs are unaffected.
  - `pnpm check` → exit 0.
  - `node scripts/check-plan.mjs` → ok.
- Deviations: no spec change. Spec 007 §2/§3 already states "precedes", so no CCR is needed.
- Open (loud over-refusals, no known silent hole):
  - order ignores branches (an escape in one arm refuses a write in the other);
  - an element write through a binding over a local array stays E300;
  - interior sharing is one boolean per root;
  - a self-copying rebuild (`out = [...out, x]`) makes later deep writes of `out` E300;
  - `const e = o.a` is still a whole escape.
