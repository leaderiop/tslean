---
id: T-P6-44
title: "Regular-expression match results: `RegExp#exec`, `String#match`/`matchAll`/`search`, `replaceAll` and a function replacement through the modelled engine, and the `lastIndex`-free module-state scan"
phase: P6
lane: front
status: in-progress
owner: wf108-impl-T-P6-44
claimed_at: 2026-12-17T22:43:21Z
size: L
priority: normal
depends_on: [T-P6-07]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/src/builtins/regex.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/regex-term.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "lean/TsLean/Regex.lean"
  - "lean/TsLean/Tests/Regex.lean"
  - "packages/front/test/regex-match.test.ts"
  - "packages/front/test/regex-literal.test.ts"
  - "packages/front/test/fixtures/regex-match/**"
  - "packages/translate/test/regex-match.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/fixtures/regex-match/**"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-009, ADR-EL-015]
evidence: []
ccr: CCR-EL-335
---

# T-P6-44 — regular-expression match results and the `lastIndex`-free module-state scan

> **Found by:** T-P6-07's implementer (wf54-impl-T-P6-07, 2026-12-13), PROTOCOL §6 step 5. T-P6-07 models the regex
> value (`TsLean.RegExp`, `lean/TsLean/Regex.lean`, EL-COMP-012 §6.1) and the three call forms whose results the
> carriers already hold (`RegExp.test`, `String.replace:regexp` with a string replacement, `String.split:regexp`);
> its Instructions also list `exec` and `match`, deferred here with this task.

## Goal

The members whose result is a match array (`RegExp#exec`, `String#match`, `String#matchAll`) or an index
(`String#search`), `String#replaceAll` with a regular expression, and `replace` with a function replacement run the
engine T-P6-07 built, each with its claim level stated and DRT rows against Node; and the module-state scan (TSL-E244)
reads `RegExp#test` on a `const` literal without `g` as the non-writing call T-P6-07's lowering already selects.

## Why

- `exec`/`match` results are `RegExpExecArray | null`: elements possibly `undefined` (a capture that did not
  participate), plus `index`, `input` and `groups`. No TSIR carrier models that shape yet; T-P6-07 left them the
  opaque external, and the generality census refuses them through the flow relation (`TSL-E305` on the
  `{ [Symbol.match](…) }` parameter, tempo `offsetToSecs`).
- zod's ten format regexes (`cuidRegex`, `uuidRegex`, …) are `const` literals without `g`, now extracted by T-P6-07's
  lowering, but refused `TSL-E244`: the refused class `ZodString` calls `regex.test(…)`, and the module-state scan
  (`packages/front/src/lower/module-init.ts`) counts the catalogue's `writes` fact of `RegExp#test` without the
  receiver rule (`regexReceiver`, `LASTINDEX_FREE_FORMS`) the lowering applies.

## Instructions

1. Decide the result carrier in the handoff: a record `{ matched, captures : List (Option JsString), index }` with the
   `undefined` captures as `Option`, or a refusal of every use other than `!== null`/destructuring of present captures.
2. Rows `RegExp.exec` (receiver rule as `RegExp.test`), `String.match:regexp` (non-`g`: `exec`; `g`: the list of
   matched strings), `String.matchAll:regexp`, `String.search:regexp`, `String.replaceAll:regexp` (the `g` flag
   required, ECMA-262 §22.1.3.20 step 2.b), `String.replace:regexp:fn` (a callback replacement, if its call protocol
   is modelled).
3. The module-state scan: a `RegExp#test`/`exec` call whose receiver is a `const` literal without `g` writes nothing
   (the same `regexReceiver` read as the lowering, one function shared, not a copy).
4. DRT every row against Node on generated inputs (non-BMP, lone surrogates, undefined captures), as
   `packages/translate/test/regex-literal.test.ts` does.

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/regex-match.test.ts packages/translate/test/regex-match.test.ts` → exit 0
- [ ] zod's `const` format regexes no longer carry `TSL-E244` from a `RegExp#test` call (listed in the handoff)
- [ ] `node scripts/tsl-census.mjs --corpus generality` then `--check` → exit 0; the handoff lists the groups that moved
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

## Out of scope

- Lookbehind, named groups, `\p{…}`, the `v` flag and `i` with `u` (simple case folding): `TSL-E247` today; a later
  engine extension, re-ranked by the census.
- The `RegExp` constructor (`new RegExp(s)`, `RegExp(s)`): a pattern known only at run time.

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): Follows T-P6-07's precedent: facade rows, `regex-term.ts`, `types.ts` and `codec.ts` for the match-result carrier, and `oracle.ts` for DRT. `translate/src/**` is replaced by these files. It holds 4 hubs, so the orchestrator claims it when all 4 have a free slot.
