---
id: T-P0-67
title: "The type mapper reads TypeScript's ElementFlags with the wrong bits: every fixed tuple type is refused as \"rest or variadic\" (TSL-E115)"
phase: P0
lane: front
status: claimed
owner: impl-T-CHK-06
claimed_at: 2026-10-05T10:06:29Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P0-67 — Tuple element flags

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** the second T-P3-15 reviewer (claude-reviewer2-p315, 2026-09-30), probing the `Map` constructor's `Iterable<readonly [K, V]>` parameter.

## Goal

`mapTuple` (`packages/front/src/types.ts`) refuses a tuple member when `(flag & 0b11) !== 0`, with the comment "rest (bit 0) and variadic (bit 1) tuple members are outside v0". In TypeScript's `ElementFlags` (`node_modules/typescript/dist/enums/elementFlags.js`), bit 0 is `Required` (1) and bit 1 is `Optional` (2); `Rest` is 4 and `Variadic` is 8. So whenever the element flags are materialized on the type handle, a REQUIRED member is refused, with a message naming rest/variadic members.

Measured on main `cade7604`: `(p: readonly [number, string]) => p[0]` and `(p: [number, string]) => p[0]` are refused `TSL-E115` "tuple with rest or variadic member"; the lib's `readonly [string, V]` (the `Map` constructor's entry type) likewise. It is an over-refusal, not a soundness gap, but the TSIR `tuple` type and its translation are effectively unreachable from source types.

Refuse exactly `Optional | Rest | Variadic` (and keep refusing when the flags cannot be read, if that is the intent), with a message that names the member's actual kind; then check what fixed tuples newly reach the translator (element reads, destructuring, `Object.entries`, `Map` entries) and that each is either modelled faithfully or refused. The census of `fixtures/apps` and the corpus goldens must be re-measured, since outcomes may change.

## Acceptance criteria

- [ ] a fixed tuple parameter is mapped to TSIR `tuple`; an optional / rest / variadic member is refused with a message naming it
- [ ] a front test that fails before the change; the emitted Lean for a tuple read elaborates and agrees with Node on a few rows
- [ ] census of `fixtures/apps` recorded; `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer2-p315 · created
- Filed by the second T-P3-15 reviewer. Pre-existing on main; not introduced by T-P3-15 (whose library-call check works around it by relating a tuple element type the mapper refuses element by element).
