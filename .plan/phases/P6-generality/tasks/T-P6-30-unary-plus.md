---
id: T-P6-30
title: "Unary `+` on a `string` (and on `number`) lowers to the ToNumber model shared with `Number(x)` instead of TSL-E214"
phase: P6
lane: front
status: in-progress
owner: wf43-impl-T-P6-30
claimed_at: 2026-12-11T09:12:31Z
size: S
priority: normal
depends_on: [T-P6-18]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/unary-plus.test.ts"
  - "packages/front/test/fixtures/unary-plus/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/numeric-literal-range.test.ts"
  - "packages/front/test/fixtures/numeric-literal-range/**"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/switch-negative-label.test.ts"
  - "packages/front/test/fixtures/switch-negative-label/**"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/unary-plus.test.ts"
  - "packages/translate/test/fixtures/unary-plus/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-008]
evidence: []
ccr: CCR-EL-291
---

# T-P6-30 — Unary `+` on string and number

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-18](T-P6-18-es-global-functions.md) (it defines the ToNumber model of `Number(x)` on a primitive; this task reuses it, one construct, one model)
> **Filed by:** wf17-plan-H14 (H-14 plan change 11), from the panel's extraction of `@std/semver` (D-13 §5): `TSL-E214` on unary `+` (SyntaxKind 39 in the pinned checker), 9 declarations.
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`+e` where `e` is `string` lowers to the same ToNumber function as `Number(e)` (ECMA-262 §7.1.4, StringToNumber §7.1.4.1.1), and `+e` where `e` is `number` lowers to `e`; any other operand type stays refused, located, with its detail.

## Why

`@std/semver`'s `parse_range.ts` builds comparators with `major: +leftGroup.major` (lines 53-110); every such declaration is refused `TSL-E214` today. Unary `+` is the idiomatic string-to-number conversion in TypeScript.

## Read first

- `packages/front/src/lower/expr.ts` (the prefix-unary lowering and the `TSL-E214` site)
- T-P6-18 (the `Number(x)` catalogue row and its Node grid); ADR-EL-008 (checked safe integers: a ToNumber result outside the model fails `.model`, never rounds silently)

## Deliverables

- the lowering for `string` and `number` operands, tests (including a Node agreement grid over whitespace, `""`, `"0x1F"`, `"1e3"`, `"Infinity"`, `"-0"`, `"1_000"`), the narrowed spec 008 row, the regenerated generality census

## Instructions

1. Reuse T-P6-18's ToNumber function; do not add a second string-to-number model.
2. Keep `+o` on an object, a `bigint` (a `TypeError`), a union or a `boolean` refused unless the same model already covers it.

## Acceptance criteria

- [ ] `+s` and `Number(s)` lower to the same function and agree with Node on the grid — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the moved declarations
- [ ] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- `+"  12  "` is 12, `+""` is 0, `+"1_000"` is NaN: StringToNumber, not `parseFloat`.

## Out of scope

- Unary `-` and `~` (not measured as gaps)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/unary-plus.test.ts`, `packages/front/test/fixtures/unary-plus/**`, `packages/front/test/lower-expr.test.ts`; `packages/translate/src/**` → `packages/translate/src/expr.ts`, `packages/translate/src/facade.ts`; `packages/translate/test/**` → `packages/translate/test/unary-plus.test.ts`, `packages/translate/test/fixtures/unary-plus/**`
