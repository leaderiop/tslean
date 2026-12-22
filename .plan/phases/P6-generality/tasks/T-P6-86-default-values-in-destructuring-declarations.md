---
id: T-P6-86
title: "A default value in a destructuring declaration is lowered: `const [, Y, M, D = d] = m`"
phase: P6
lane: front
status: in-progress
owner: wf132-impl-T-P6-86
claimed_at: 2026-12-22T23:26Z
size: S
priority: critical-path
depends_on: [T-P6-60]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/destructuring-defaults.test.ts"
  - "packages/front/test/fixtures/destructuring-defaults/**"
  - "packages/translate/test/destructuring-defaults.test.ts"
  - "packages/translate/test/fixtures/destructuring-defaults/**"
  - "packages/front/src/lower/default-params.ts"
  - "packages/front/test/destructuring-declarations.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-366
---

# T-P6-86 — default values in destructuring declarations

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by the orchestrator, from the open points of T-P6-60's review, measured on `main` `a373a39c8` with `pnpm -s ts-lean extract --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json --json` (220 declarations, 16 extracted, 113 refused).

## Goal
`const [a, b = e] = xs` and `const { k = e } = r` bind the read when it is not `undefined` and `e` otherwise, as ECMA-262 §14.3.3.3 does.

## Why
tempo's `fromISO` (`src/date.ts:14`) is refused `TSL-E230` at `D = "01"`, and `date()` calls it, so every core function is refused with it. T-P6-19 lowered patterns without defaults and T-P6-31 the defaults of parameters.

## Read first
- `packages/front/src/lower/stmt.ts` (the refusal "a default value in a destructuring"), `packages/front/src/lower/default-params.ts`; T-P6-19, T-P6-31, T-P6-45

## Instructions
1. The default is evaluated only when the read is `undefined`, in source order with the other names, and may read the names bound before it. `null` never selects it.
2. tempo has `noUncheckedIndexedAccess` off: the checker types `m[3]` as `string` although it can be `undefined` (an unmatched group, an index past the end). The read must be modelled as possibly `undefined`, otherwise the default would be dropped as dead. Test with the flag on and off.
3. `fromISO` also reads `m[8]` and binds a second pattern on `tz.match(…)!`: report what still refuses it.


## Acceptance criteria
- [ ] `npx vitest run packages/front/test/destructuring-defaults.test.ts packages/translate/test/destructuring-defaults.test.ts` → exit 0: array and object patterns, a default with an effect or a throw (evaluated only when selected), order, flag on and off, Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Defaults in a `for…of` or `catch` pattern, and in module constants.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
