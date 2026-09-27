---
id: T-P1-06
title: "JsString (UTF-16) implementation, spec and grids"
phase: P1
lane: lean
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-27T01:57:06Z
size: L
priority: normal
depends_on: [T-P1-04]
human_gate: null
touches:
  - "lean/TsLean/String.lean"
  - "lean/TsLean/Tests/GridString.lean"
  - "lean/TsLean/Tests.lean"
  - "scripts/grids/string.mjs"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
  - "lean/TsLean.lean"
kpis: [TSL-S2, TSL-S7]
adrs: [ADR-EL-009]
evidence: [EV-11]
ccr: CCR-EL-103
---

# T-P1-06 — JsString (UTF-16) implementation, spec and grids

> **Status:** `todo` · **Size:** L · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-04](T-P1-04-jsnum-impl-grid.md)
> **Unblocks:** [T-P1-08](T-P1-08-map-set-math-object.md), [T-P1-EXIT](T-P1-EXIT-p1-exit.md), [T-P4-01](../../P4-drt/tasks/T-P4-01-value-encoding.md), [T-P1-12](T-P1-12-p1-normative.md)

## Goal

`TsLean.String` models JS strings as UTF-16 code units with every operation in the reference table (incl. lone surrogates, code-unit ordering, `slice`/`substring`/`indexOf` rules, `trim` whitespace set, ASCII-only case mapping). Grids from Node verify each op, and the normative spec `012-jsstring-semantics` covers strings.

## Why

Lean `String` is code points and can't hold lone surrogates. Length, indexing and ordering all differ from JS (EV-11, review T8). ADR-EL-009.

## Read first

- [JsString/Array reference](../../../reference/JSSTRING-ARRAY-semantics.md)
- ECMA-262 §22.1 (String objects)

## Deliverables

- `String.lean` (`structure JsString where units : Array UInt16`, `ofString`, `toString?`, ops, `lt`/`le` with a total-order proof, `DecidableEq`)
- the string section of `spec/components/012-jsstring-semantics.md` + a CCR row
- a string grid in `gen-lean-grids.mjs` (inputs: `""`, ASCII, `"😀"`, a lone surrogate `"\uD800"`, mixed; ops × argument grids incl. negative/out-of-range indices)

## Instructions

1. `ofString` encodes code points to UTF-16 (the same algorithm as T-M0-07's `utf16Units`).
2. Generated literals with lone surrogates use the units constructor directly (the translator's job; provide `JsString.ofUnits`).

## Acceptance criteria

- [ ] `node scripts/gen-lean-grids.mjs --check` and `lake build TsLean` exit 0
- [ ] the grid includes the EV-11 pair and asserts JS order
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `indexOf("", from)` returns `min(max(from, 0), length)` (`"abc".indexOf("", -5) === 0`; review I2).
- `split("")` splits into **code units**, breaking surrogate pairs, exactly like JS.
- `replace`/`replaceAll` with a **string** pattern still expand `$&`, `` $` ``, `$'`, `$$` in the replacement (`"abc".replace("b","$&$&") === "abbc"`). Model GetSubstitution, or refuse replacements containing `$`.
- `repeat` throws RangeError at the engine's maximum string length (`"a".repeat(2**29)` throws in V8). Model results longer than 2^29 − 24 units as `fail unsupported` (engine-dependent), not as success.

## Out of scope

- Regex, Intl, full Unicode case mapping (refused)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
