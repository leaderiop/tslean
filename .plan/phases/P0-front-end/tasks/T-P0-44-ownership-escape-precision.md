---
id: T-P0-44
title: "Flow-insensitive escape refuses the mutate-then-publish builder (`it.n = 1; out.push(it)`) and in-place element updates (`for (const it of xs) it.n++`)"
phase: P0
lane: front
status: done
owner: null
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

> **Status:** `done` · **Size:** M · **Lane:** front · **Priority:** normal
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

### 2026-09-30T13:45Z · claude-reviewer-p044 · review → done
- Reviewed adversarially: this task makes R-Escape more permissive. I probed about 60 shapes through `extractProgram` with `keepReceiverMutation` (the ownership passes as the net) and on synthetic TSIR. Every shape below is refused by the passes, or refused earlier by the lowering or type mapper:
  - `continue` / labelled `continue outer`, a `while` condition that pushes, short-circuit `||`, `finally` in a loop, `do...while`;
  - a local recursive function value, a `forEach` callback, a `sort` comparator, `map` keeping elements;
  - destructuring (TSL-E230), spread and optional-chain reads, generators (TSL-E238), async (TSL-E214);
  - getters (TSL-E214), a class publishing `this` (TSL-E121/E205), hoisted function declarations (TSL-E213);
  - a `switch` has literal cases only (no side-effecting tests), and TSIR has no parameter defaults.
  Correct acceptances: a write and a publication in exclusive arms of an `if`, and a write before a throw that the catch publishes.
- `bumpAll` pending decision: `pending` matches `effects.mutatesParams` for `xs`, `p.items`, `grid` rows and `p.grid` rows (probed). Every exception stays TSL-E300: an index iterable (`g[0] ?? []`), an alias (`const row = g[i]`), a function-value parameter, a local array, and an escape before the write or in the same loop. R-UniqueParam then refuses exported callees (TSL-E301) and non-last-use callers. Node-vs-Lean is not reachable yet: the lowering still refuses every in-place write (TSL-E313/E314), so no emitted Lean carries such a mutation. The corpus Lean and the TSIR goldens are byte-identical.
- Holes found and fixed (red, then green):
  1. `(o, p) => { o = p; o.n = 1 }`. The write was pending on `o` while JS writes `p`'s value, so a caller's `a` in `f({…}, a)` silently kept `n = 0` in the model. This was pre-existing for direct writes. T-P0-44 also newly accepted it through for-of bindings (`xs = ys; for (it of xs) it.n++`). Fix: a parameter write that a rebinding can precede is TSL-E300 (`local.ts`).
  2. R-UniqueParam took any object or array literal argument as owned: `touch({ inner: a })` and `bumpAll([a])` were accepted, Node `a.n` is 1, and the model drops the updated literal. The first was pre-existing; T-P0-44's pending decision exposed the second. Fix: `isFreshAllocation` requires that the literal holds nothing shared (`holdsSharedValue`, T-P0-42 contents; `params.ts`, added to touches).
  3. A kept `xs.values()` / `m.keys()` / `entries()` / `valueOf()` is the receiver's live storage, not an interior copy. A `for...of` over a live view of a local is now checked for live iteration (TSL-E306). This was pre-existing and today unreachable from TS (iterator types are TSL-E118).
- Acceptance, re-run on the branch rebased onto `59625f98`:
  - `pnpm vitest run packages/front` → 43 files, 3224 passed.
  - `pnpm tsc -p packages/tsconfig.json` → exit 0.
  - `gen-tsir-goldens --check` → 48 byte-identical; `gen-corpus-lean --check` → 129 byte-identical, so the verify gate was not needed.
  - `pnpm check` → exit 0.
  - `node scripts/check-plan.mjs` → 261 valid (2 warnings from other tasks' overlaps).
- Open: T-P0-63 (normal) files the implementer's five loud over-refusals.
