---
id: T-P6-11
title: "`new RegExp(pattern, flags)` with constant arguments is the regex literal; any other argument is refused, located"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-02, T-P6-07]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/**"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-11 — `new RegExp(pattern, flags)` with constant arguments is the regex literal; any other argument is refused, located

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P6-07](T-P6-07-regex-literal.md)
> **Filed by:** T-P6-02, generality census construct gap **#8** — `TSL-E205` *new RegExp*: 2 declarations in 2 libraries (luxon 1, zod 1) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

`new RegExp(p)` / `new RegExp(p, f)` / `RegExp(p, f)` whose arguments are compile-time constant strings (literals, `const`s, templates of these) lowers to the same TSIR form as the literal `/p/f` (T-P6-07); a run-time pattern is refused with a registered code naming why.

## Why

Both libraries build a regex from constant parts (`new RegExp(`${a}|${b}`)`); after T-P6-07 the literal is modelled and the constructor is the same value. Eighth construct gap.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `luxon@4262a38` `v:src/impl/tokenParser.js#spaceOrNBSPRegExp`: Constructor call is outside the registry: new RegExp: no facade row models this call
- `zod@ca42965` `v:src/types.ts#dateRegex`: Constructor call is outside the registry: new RegExp: no facade row models this call

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- [T-P6-07](T-P6-07-regex-literal.md) (the TSIR form)
- the constructor rows of `packages/tsir/src/builtins/es/date-regexp.ts`
- the constant folding of keys (`packages/front/src/lower/expr.ts`, the TSL-E214 key rule: what counts as a compile-time constant)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- the constructor lowering and its refusal
- tests

## Instructions

1. Evaluate the arguments with the existing compile-time constant evaluator (the one element-access keys use); escape the pattern text exactly as `new RegExp` would (a `/` in the string is not a delimiter).
2. An invalid pattern (a SyntaxError in Node) is refused, never emitted.
3. `new RegExp(regexValue)` (copying a RegExp) is refused unless T-P6-07's model carries it.

## Acceptance criteria

- [ ] tests on both census shapes — `pnpm vitest run packages/front/test/<the RegExp-constructor test>` → exit 0
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The string `"\\d"` and the literal `/\d/` are the same pattern; `"\d"` (an unnecessary string escape) is `d`.

## Out of scope

- Run-time patterns

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
