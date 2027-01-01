---
id: T-P6-806
title: "A schema constant is accepted without a code although one release of Effect refuses its limit or its text, or gives another text than its type says"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2027-01-01T07:33Z
size: M
priority: critical-path
depends_on: [T-P6-802]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/adapters/effect-schema.ts"
  - "packages/front/test/schema-load.test.ts"
  - "packages/front/test/fixtures/schema-load/**"
  - "fixtures/provenance/*schema-load*"
  - "scripts/effect-releases.mjs"
  - "scripts/effect-releases-programs.mjs"
  - "tests/effect-releases.test.ts"
  - "vitest.config.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-818.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-818
---

# T-P6-806 — A schema that one release of Effect refuses

> **Filed 2027-01-01 under PROTOCOL §16** (O6) by obj-O9, on the order of the coordinator. Found in the comparison of T-P6-805. It is built on T-P6-802; reviewer a4acaf9379d5cf3d7.

## Goal

A constant is schema wiring (`typeOnly`, no code) only when each function that its initializer calls is known to end, with these arguments, in every release of Effect that we compared, and to give what the type says.

## Why

Compared on 2027-01-01 at da15da2e9, `effect` 4.0.0-rc.117 and 4.1.2, each program in Node and through the front. In each case the constant is `typeOnly` without a code.

| Program | rc.117 | 4.1.2 |
|---|---|---|
| `S.String.check(S.isMaxLength(Infinity))`, the same with `NaN`, and a limit from a constant | loads | the module fails to load: `RangeError: Expected a finite number` |
| the same for `isMinLength`, `isMinSize`, `isMaxSize`, `isMinProperties`, `isMaxProperties` | loads | `RangeError` |
| `S.Literal(Str.snakeToCamel("a_"))` | the module fails to load: `TypeError` | loads |
| `S.Literal(Str.capitalize("\u{10428}x"))`, whose type is `"\u{10400}x"` | accepts only `"\u{10428}x"` | accepts only `"\u{10400}x"` |
| `S.Number.annotate({ examples: Array.range(1, 1_099_511_627_776) })` | `RangeError` | `RangeError` |
| `S.Literal(Str.trim("\u00a0a"))`, whose type is the text with the space | accepts only `"a"` | accepts only `"a"` |

`toUpperCase` and `toLowerCase` give another text than their type for a letter that only Node or only TypeScript has in its table. `uncapitalize` differs between the releases in the same way as `capitalize`. `withArrayLengthConstraints`, which was in this table, is declared in neither release, so no typed program calls it. The wider condition of `Schema.Record` belongs to T-P6-802.

## Plan

1. Every function on the quiet lists and on `ARRANGES` is called with hard arguments on both releases: empty text, lone surrogates, letters outside the basic plane, `NaN`, both infinities, `-0`, negative and fractional numbers, empty lists, double keys. What is found goes into this task.
2. A limit of a check is quiet only when it is known to be finite.
3. `snakeToCamel` is quiet only for a text that is known, and known to load in both releases.
4. For `capitalize` and `uncapitalize` no value is stated that one of the releases contradicts.
5. The comparison stays as a script that takes the folders of two releases, with tests.

## Acceptance criteria

- [ ] Each row of the table has a code, and its neighbour that loads in both releases has none
- [ ] The handoff names each function that was called with hard arguments, and what was found
- [ ] `npx vitest run packages/front/test/schema-load.test.ts` → exit 0
- [ ] `npx vitest run tests/effect-releases.test.ts` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
