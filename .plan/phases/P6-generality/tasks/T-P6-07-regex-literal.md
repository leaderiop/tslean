---
id: T-P6-07
title: "Regular-expression literals: a RegExp value and its `test`/`exec` (and the string methods that take one) through the built-in catalogue"
phase: P6
lane: front
status: in-progress
owner: wf54-impl-T-P6-07
claimed_at: 2026-12-13T13:24:15Z
size: L
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/translate/src/**"
  - "packages/front/test/regex-literal.test.ts"
  - "packages/front/test/fixtures/regex-literal/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/diagnostics.test.ts"
  - "packages/translate/test/regex-literal.test.ts"
  - "packages/translate/test/fixtures/regex-literal/**"
  - "lean/TsLean/**"
  - "spec/components/008-tsl-diagnostics.md"
  - ".reports/tsl/census/generality/**"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/regex.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/test/regex.test.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/front/src/types.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/opaque-entries.test.ts"
  - "lean/TsLean.lean"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/unary-plus.test.ts"
  - "packages/front/test/recursive-types.test.ts"
  - "packages/front/test/fixtures/recursive/input.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "fixtures/golden/tsir/manifest.json"
  - ".reports/tsl/census/qadi.json"
  - "lean/TsLeanCorpus/Apps/SchemaAliasWidening.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/SchemaStructWidening.sourcemap.json"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-004, ADR-EL-009, ADR-EL-015]
evidence: []
ccr: CCR-EL-308
---

# T-P6-07 — Regular-expression literals: a RegExp value and its `test`/`exec` (and the string methods that take one) through the built-in catalogue

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** T-P6-02, generality census construct gap **#6** — `TSL-E208` *regular expression literal*: 25 declarations in all 3 libraries (compare-versions 4, luxon 11, zod 10) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

A regular-expression literal lowers to a TSIR value of the `RegExp` built-in, and the members real code uses on it (`RegExp#test`, `RegExp#exec`, `String#match`, `String#replace`, `String#split` with a RegExp argument) have catalogue rows and translator emissions whose claim level is stated (a modelled engine, or an opaque external with a declared assumption).

## Why

The only construct gap present in all three libraries (25 declarations; version parsing, date-token parsing, format validation). `packages/front/src/lower/expr.ts` refuses every literal (TSL-E208). The catalogue already lists the RegExp members with no facade row (`packages/tsir/src/builtins/es/date-regexp.ts`). A `g`/`y` regex is stateful (`lastIndex`): `RegExp#test` on a module constant is TSL-E313 today (zod `isValidIP`), and must stay so.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `compare-versions@497a7e0` `v:src/satisfies.ts#satisfies`: Regular expressions are outside the verified subset: regular expression literal
- `luxon@4262a38` `v:src/impl/digits.js#hanidecChars`: Regular expressions are outside the verified subset: regular expression literal
- `zod@ca42965` `v:src/types.ts#base64Regex`: Regular expressions are outside the verified subset: regular expression literal

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- `packages/tsir/src/builtins/es/date-regexp.ts` (the RegExp rows and their mutation notes)
- `packages/front/src/lower/expr.ts` (the TSL-E208 site)
- [ADR-EL-015](../../../../spec/decisions/015-claim-levels-and-untrusted-z3.md) (claim levels: an opaque external makes the claim ASSUMED)
- [ADR-EL-009](../../../../spec/decisions/009-jsstring-utf16-code-units.md) (strings are UTF-16 code units: a regex model must match on code units, or on code points under `u`/`v`)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- a TSIR form for a regex literal (source, flags) and its lowering
- catalogue rows and translator emissions for the listed members, each with its claim level
- tests and DRT rows against Node

## Instructions

1. Decide the model in the handoff, with evidence: (a) an opaque external `TsLean.RegExp` whose operations are declared assumptions (ASSUMED claims, DRT-tested against Node), or (b) a Lean regex engine over UTF-16 code units for the flag-free, non-backreference subset (PROVEN claims). (a) first is acceptable if (b) is filed as a follow-up task; a change to the TSIR schema follows ADR-EL-004 (versioned contract) and needs a CCR.
2. Lower the literal (pattern text and flags as written) to the new TSIR form; refuse flags the model does not carry (`d`, `y`, `v` as needed), located, with a registered code.
3. Rows for `RegExp#test`, `RegExp#exec`, `String#match`, `String#replace` (string replacement only, not a function replacement unless modelled), `String#split` with a RegExp; `g`/`y` regex on a non-fresh value stays TSL-E313 (lastIndex).
4. DRT every row against Node on generated inputs, including non-BMP strings.

## Acceptance criteria

- [ ] the 25 census declarations no longer carry TSL-E208 for the literal (they may carry other codes; listed in the handoff)
- [ ] DRT rows for each member agree with Node — `pnpm ts-lean drt …` (or the vitest DRT test added) → exit 0
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- `lastIndex` makes a global regex stateful: a shared `g` regex is not a value (TSL-E313).
- JavaScript regex semantics differ from POSIX/PCRE (backtracking order, `\\d` vs Unicode digits, `^`/`$` under `m`); an engine must be DRT-tested on adversarial inputs.
- The TSIR schema change ripples into `fixtures/golden/tsir/**`: follow PROTOCOL §8 R1–R3.

## Out of scope

- The `RegExp` constructor. The census sees it under two codes because the front end refuses the two spellings at different stages: `new RegExp(…)` reaches the constructor registry (TSL-E205 *new RegExp*, 2 declarations: luxon 1, zod 1), while a bare call `RegExp(…)` resolves its callee first and stops at the ambient declaration (TSL-E213 *callee RegExp names an ambient declaration*, 5 declarations, luxon). Both are the same built-in and the census classes both as constructs (ranks 20 and 15); together they are 7 declarations, below rank 10 (10 declarations), so T-P6-02 files no task for them. A later census re-ranks them once this task has modelled the regex value the constructor would produce.
- Named groups, lookbehind, backreferences beyond what the chosen model carries (refused, located)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/regex-literal.test.ts`, `packages/front/test/fixtures/regex-literal/**`, `packages/front/test/lower-expr.test.ts`, `packages/front/test/diagnostics.test.ts`; `packages/translate/test/**` → `packages/translate/test/regex-literal.test.ts`, `packages/translate/test/fixtures/regex-literal/**`

### 2026-12-01 · orchestrator · touches amended
- §6.3: added `packages/tsir/test/fixtures/mutation-catalogue/**`. T-P2-63's catalogue golden pins every built-in row; a catalogue change regenerates it with `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts` (byte-stable).

### 2026-12-13T13:50Z · wf54-impl-T-P6-07 · claimed (scope amendment, PROTOCOL §6.3, plan commit on main)
- `touches` += `packages/tsir/src/builtins/forms.ts` (the new call forms need `FormId`s and `accepts` rules), `packages/tsir/src/builtins/catalogue.ts` (a form selected only where the member's `lastIndex` write is unobservable must not read as a receiver write), `packages/tsir/src/builtins/regex.ts` (new: the one pattern parser the front end refuses with and the translator compiles from) and `packages/tsir/src/builtins/index.ts` (its export), `packages/tsir/src/builtins/es/string.ts` (the `String#replace`/`#split` rows gain the RegExp forms), `packages/tsir/test/regex.test.ts`, `builtins-forms.test.ts`, `mutation-forms.test.ts` (parser and form tests), `packages/front/src/types.ts` (the type mapper maps `RegExp` to the regex value type; it refused it `TSL-E104`), `packages/translate/test/facade.test.ts` and `opaque-entries.test.ts` (rows and opaque-table pins), `lean/TsLean.lean` (append-only import of the new `TsLean.Regex` module), `spec/components/012-jsstring-semantics.md` and `spec/README.md` (check-step 83 `form-id` requires every `FormId` to be named in EL-COMP-012 §6; `CCR-EL-308` reserved at the claim).
- Overlap check (§3.4): no claimed/in-progress/review/blocked task lists any of these paths; `spec/README.md` Change History and the `lean/TsLean.lean` import block are append-only.
