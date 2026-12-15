---
id: T-P6-58
title: "Computed `Math` member call over a literal-union key (`Math[method](value)` in tempo's `diffRound`)"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-23]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/math-computed-member.test.ts"
  - "packages/translate/test/math-computed-member.test.ts"
  - "packages/translate/test/fixtures/math-computed-member/**"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-005, ADR-EL-008]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-58 — Computed `Math` member call over a literal-union key

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-23](T-P6-23-literal-union-keyed-record-access.md) (literal-union keyed record access)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15). The panel sized it S/M; filed as M.
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`Math[method](value)` with `method: "trunc" | "round" | "floor" | "ceil"` (tempo's `diffRound`, on `diffDays`'s path) lowers to a match over the key that calls each modelled `Math` row, recognised by origin (ADR-EL-005), never by callee text.

## Why

D-17: needed for D-13 §6 property 4 (`diffDays` rounds through `diffRound`); no task covers it.

## Read first

- `fixtures/generality/tempo@e80e7f2/src/diffRound.ts`; T-P6-23's handoff; the `Math` catalogue rows

## Acceptance criteria

- [ ] Node-vs-Lean rows for each key over negative, half-way, NaN, ±0 and ±Infinity values — `pnpm vitest run packages/translate/test/math-computed-member.test.ts` → exit 0
- [ ] a key type that is `string`, or that names a member without a modelled row, stays refused with its code
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `diffRound` also returns `r == 0 ? 0 : r` (loose equality, `-0` → `0`): measure whether that line is refused and name its code in the handoff; file a task if it lies on the D-13 §6 path.
- `Math.round` rounds half toward +∞ (`Math.round(-2.5) === -2`).

## Out of scope

- Any other computed member over a namespace object.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): The Math floor, ceil, trunc and round rows already exist in `es/math.ts` (verified). `Math[m](v)` over a literal union lowers in the front end to a `cond` chain of existing `Math.*` libCalls, the same way `**` lowers to `MATH_POW`. The globs `tsir/src/builtins/**` and `translate/src/**` and the mutation-catalogue fixture are dropped. If a new form turns out to be needed, that is a §6.3 amendment on main (`forms.ts` is a hub).
