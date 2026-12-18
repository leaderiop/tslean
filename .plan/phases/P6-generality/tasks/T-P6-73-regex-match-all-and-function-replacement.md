---
id: T-P6-73
title: "Regular expressions: `String#matchAll` (an iterator of match arrays) and a function replacement of `replace`/`replaceAll` through the modelled engine"
phase: P6
lane: front
status: in-progress
owner: wf110-impl-T-P6-73
claimed_at: 2026-12-18T05:52:53Z
size: M
priority: normal
depends_on: [T-P6-44]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/tsir/test/regex.test.ts"
  - "packages/translate/src/facade.ts"
  - "lean/TsLean/Regex.lean"
  - "lean/TsLean/Tests/Regex.lean"
  - "packages/front/test/regex-match-all.test.ts"
  - "packages/front/test/fixtures/regex-match-all/**"
  - "packages/translate/test/regex-match-all.test.ts"
  - "packages/translate/test/fixtures/regex-match-all/**"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-009, ADR-EL-015]
evidence: []
ccr: CCR-EL-340
---

# T-P6-73 — `String#matchAll` and a function replacement through the modelled engine

> **Found by:** T-P6-44's implementer (wf108-impl-T-P6-44, 2026-12-18), PROTOCOL §6 step 5. T-P6-44 runs `RegExp#exec`,
> `String#match`, `String#search` and `String#replaceAll` (a `g` literal, string replacement) through the engine of
> T-P6-07 and carries a match array as `(string | undefined)[]` (`REGEXP_MATCH_ARRAY_TYPE`). Its Instructions also list
> `String.matchAll:regexp` and `String.replace:regexp:fn`; both need a carrier T-P6-44 does not build, so they stay the
> opaque external there and are filed here.

## Goal

`s.matchAll(re)` (ECMA-262 §22.1.3.14, RegExp.prototype[@@matchAll] §22.2.6.9) and `s.replace(re, fn)` /
`s.replaceAll(re, fn)` with a function replacement (GetSubstitution's function branch, §22.1.3.19 step 9 / §22.2.6.11
step 14.k) run the engine, each with its claim level stated and DRT rows against Node.

## Why

- `matchAll` returns a `RegExpStringIterator`: TSIR has no iterator value type, so the call stays the opaque external.
  Its uses in practice are `for (const m of s.matchAll(re))`, `[...s.matchAll(re)]` and `Array.from(s.matchAll(re))`,
  each of which can be lowered to the list of every match array (the `allMatches` loop of `lean/TsLean/Regex.lean`)
  without an iterator value.
- A function replacement calls user code once per match with `(match, p1, …, pn, offset, string)`, a capture that did
  not participate passed as `undefined`: the callback's arity and the per-match call protocol are not modelled.

## Instructions

1. `String.matchAll:regexp`: decide in the handoff whether the result is admitted only where it is consumed at once
   (`for…of`, spread, `Array.from`) as a list of match arrays, refusing any other use (the iterator value escaping).
   The `g` flag is required (a `TypeError` otherwise, §22.1.3.14 step 2.b.iii); the regular expression is cloned
   (`lastIndex` of the argument untouched).
2. `String.replace:regexp:fn` / `String.replaceAll:regexp:fn`: the callback's parameters are the match, the captures
   (`string | undefined`), the offset and the string; a callback declaring fewer parameters takes a prefix. Model it
   through the callback machinery of the array forms (`CallShapeFacts.callbacks`).
3. DRT every row against Node on generated inputs (non-BMP, lone surrogates, undefined captures), as
   `packages/translate/test/regex-match.test.ts` does.

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/regex-match-all.test.ts packages/translate/test/regex-match-all.test.ts` → exit 0
- [ ] `node scripts/tsl-census.mjs --corpus generality` then `--check` → exit 0; the handoff lists the groups that moved
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

## Out of scope

- The match array's `index`, `input`, `groups` and `indices` properties (T-P6-44 refuses their reads `TSL-E214`).
- Named groups, lookbehind, `\p{…}`, the `v` flag (`TSL-E247`).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
