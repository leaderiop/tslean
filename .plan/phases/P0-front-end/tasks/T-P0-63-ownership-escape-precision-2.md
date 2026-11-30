---
id: T-P0-63
title: "Ownership escape precision II: branch-aware order, per-element sharing, element writes over local arrays, partial field escapes"
phase: P0
lane: front
status: in-progress
owner: wf9-impl-T-P0-63
claimed_at: 2026-11-30T02:52:48Z
size: M
priority: normal
depends_on: [T-P0-44]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/fixtures/ownership-local/input.ts"
  - "packages/front/test/ownership-integration.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-63 — Ownership escape precision II (loud over-refusals only)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Found by:** T-P0-44 (claude-impl-p044 handoff; filed by its reviewer, 2026-09-30).

## Goal

T-P0-44 made spec 007 R-Escape order-sensitive ("an escape that can PRECEDE the write"). It left five loud over-refusals (TSL-E300 on programs that are legal per spec). Nothing here is a silent hole. Remove each one that can be removed soundly, and keep a test that pins every refusal that stays.

## Why

Today the lowering refuses every in-place write (TSL-E313/E314, T-P0-47). `local.ts` is the net for when T-P2-31 / T-P0-48 relax that. Each over-refusal below becomes a user-visible TSL-E300 then.

## Read first

- `packages/front/src/ownership/local.ts`: the module header, `timeline`, `canPrecede` and `escapeFinding`.
- The T-P0-44 task file: its handoff "Open" list and the reviewer entry.
- `spec/components/007-ownership-tier1.md` §2–§3.

## Deliverables (each with a red-then-green test)

1. **Branch-aware order.** An escape in one arm of an `if` / `switch` does not precede a write in the other arm unless a loop back-edge joins them. Today order is source order over both arms.
2. **Element writes through a binding over a LOCAL array.** For example `const xs = [{ n: 0 }]; for (const it of xs) it.n = 1; return xs`. The write is accepted when `xs` holds only fresh elements, i.e. nothing was stored twice (no `fill`, `copyWithin`, `push(xs[i])` or self store) and no element escaped before the write. Today this stays TSL-E300.
3. **Per-slot or per-element interior sharing.** Today `stores` / contents are one boolean per root: a shared value stored in `w.a` refuses a deep write to `w.b.n`. Track contents per first field / slot where that is sound.
4. **Self-copying rebuild.** `out = [...out, x]` marks `out` as holding a shared value. Later deep writes of `out` are then TSL-E300 even though `x` is fresh. Make it precise.
5. **`const e = o.a` is a whole escape of `o`.** Make it an escape of `o.a`'s interior only, so a later `o.b.n = 1` is accepted and a later `o.a.n = 1` still refuses.

## Acceptance criteria

- [ ] Each deliverable has a test that was red on the T-P0-44 code, plus a control that still refuses the unsound neighbour — `pnpm vitest run packages/front` → 0 failures.
- [ ] Every T-P0-44 refusal test still passes (none removed or weakened).
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical, or any change is explained and the verify gate is re-run with its digest.
- [ ] `pnpm check` exits 0.

## Pitfalls

- Every relaxation here is a *soundness* risk (the translator gives value semantics). Before accepting a shape, write the Node counter-probe for its unsound neighbour.
- A loop joins both arms of a branch through its back-edge. `try` / `catch` is not a branch: the catch runs after a prefix of the try body.
- Live views (`values` / `keys` / `entries`, `valueOf`) see the receiver's own slots (reviewer of T-P0-44). Keep them whole escapes.

## Out of scope

- Parameter uniqueness at call sites (`params.ts`, T-P3-05 / T-P0-43).
- Lifting TSL-E313/E314 (T-P2-31, T-P0-48).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
