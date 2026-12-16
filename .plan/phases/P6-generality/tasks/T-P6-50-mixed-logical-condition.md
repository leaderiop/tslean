---
id: T-P6-50
title: "A mixed `&&`/`||` read only for its truthiness (an `if` test, `!`, another condition) translates: std-semver `checkIdentifier`"
phase: P6
lane: translate
status: claimed
owner: wf86-impl-T-P6-50
claimed_at: 2026-12-16T00:06:19Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/mixed-logical-condition.test.ts"
  - "packages/translate/test/fixtures/mixed-logical-condition*/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-318
---

# T-P6-50 — A mixed `&&`/`||` read only for its truthiness translates: std-semver `checkIdentifier`

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Filed by:** T-P6-03a (wf79-impl-T-P6-03a, 2026-12-15), from its first measurement of @std/semver.

## Goal

`if (v1.length && !v2.length) return -1;` (`fixtures/generality/std-semver@f834d02/semver/_shared.ts#checkIdentifier`) translates: an `&&`/`||` whose operands have different kinds (here a `number` and a `boolean`) is emitted when its value is read only for its truthiness (an `if`/`while`/`for` test, the operand of `!`, an operand of another such condition), where today the translator refuses the whole function `TSL-E500` "`&&` over a `num` and a `bool` value with a `ref` result has no single Lean carrier" (`packages/translate/src/expr.ts`, the two `TSL-E500` sites of the `and`/`or` lowering).

## Why

`checkIdentifier` is in the D-13 §6 core of @std/semver and carries property 4 ("a pre-release sorts below its release", `compare_test.ts` "compare() handles prerelease"). T-P6-03a proved properties 1 and 2 on `compareNumber` and `compareIdentifier` only, because `checkIdentifier` does not translate. In a test position the value of `a && b` is never observed, only ToBoolean of it (ECMA-262 §13.13.1, §14.6.2), which is `truthy(a) && truthy(b)` with `b` evaluated only when `a` is truthy: no carrier for the union value is needed.

## Read first

- `packages/translate/src/expr.ts` (the `and`/`or` lowering, the `TSL-E500` sites quoted above)
- `spec/components/008-tsl-diagnostics.md` (`TSL-E500` trigger list)

## Instructions

1. Lower a mixed-kind `&&`/`||` that is read only for its truthiness to the Boolean form (each operand's own ToBoolean, short-circuit kept); keep the refusal wherever the value itself is read (a binding, a return, an argument).
2. Re-run `pnpm -s ts-lean verify --project fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json --report .tmp/semver/report.json --gate` and record that `checkIdentifier` translates.

## Acceptance criteria

- [ ] Node-vs-Lean rows for `if (n && !b)`, `if (n || b)`, `!(s && n)` (each operand kind, each short-circuit path) in `packages/translate/test/mixed-logical-condition.test.ts`; a read of the value (`const x = n && b`) stays `TSL-E500`
- [ ] the std-semver verify above reports `v:semver/_shared.ts#checkIdentifier` translated
- [ ] the generality census is regenerated with `node scripts/tsl-census.mjs --corpus generality` and `node scripts/tsl-census.mjs --corpus generality --check` exits 0 (check-step 88, §8 R2)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- ToBoolean of a number: `0`, `-0` and `NaN` are falsy; of a string: only `""`.

## Out of scope

- `compare` itself (`TSL-E303`, `version1 === version2` on two records: R-Identity, kept by H-11).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
