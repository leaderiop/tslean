---
id: T-P6-94
title: "`JSON.stringify(v)` of a value that may be `undefined` is not an external typed `string`"
phase: P6
lane: front
status: in-progress
owner: wf135-impl-T-P6-94
claimed_at: 2026-12-23T06:14Z
size: S
priority: critical-path
depends_on: [T-P6-88]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/json-stringify-absent.test.ts"
  - "packages/front/test/fixtures/json-stringify-absent/**"
  - "packages/front/test/adapter-json.test.ts"
  - "packages/front/test/fixtures/adapter-json/input.ts"
  - "packages/front/test/fixtures/panic-survivors/input.ts"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-370
---

# T-P6-94 — `JSON.stringify` of an absent value

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf132-impl-T-P6-88`, from finding F4 of T-P6-88's review.

## Goal
No extracted program types the result of `JSON.stringify(v)` as a string where JavaScript returns `undefined`: the call is refused with a located diagnostic, or its result is typed `string | undefined`.

## Why
`JSON.stringify(undefined)` is `undefined` (ECMA-262 §25.5.2), but the ES library declares the result `string`. EL-COMP-011 §12 leaves the call the opaque external `x:es/JSON#stringify` when the argument may be `undefined`, and that external returns `TsLean.JsString`. Measured on T-P6-88's branch with `ts-lean extract` and `ts-lean translate` on a scratch project, no diagnostic:

- `export function h(v?: number): boolean { return JSON.stringify(v) === undefined }` is emitted as the external call followed by `return false`. In Node `h()` is `true`.
- `export function n(v?: number): string { return typeof JSON.stringify(v) }` is emitted as `return "string"`. In Node `n()` is `"undefined"`.
- `export function len(v?: number): number { return JSON.stringify(v).length }` is a string length. In Node `len()` throws a `TypeError`.

This is older than T-P6-88. With `noUncheckedIndexedAccess` off, T-P6-88 also makes it reachable from an index read, `JSON.stringify(xs[i])`, because the parameter is declared `any`; on `main` before it that read was `TSL-E246`.

## Read first
- `packages/front/src/lower/expr.ts` (`lowerCall`: how a `Date` call no form models is refused `TSL-E214` and never becomes an external), `packages/tsir/src/builtins/forms.ts` (`jsonStringifyRejection`), EL-COMP-011 §12

## Instructions
1. List the static types for which the call returns `undefined`: `undefined` itself, an option whose absent value is `undefined`, a union with such a member, a function or a symbol (say which code already refuses each). An array or tuple element, and a record field, that may be `undefined` are not this case: the result is a string.
2. Prefer the refusal (`TSL-E214`, naming the argument) over a new typing. A result typed `string | undefined` needs every use around the call to be typed from it, not from the checker's `string`.
3. Decide the call with a replacer or an indent by the same rule for its first argument; a replacer can also return `undefined` for the whole value, so state what becomes of it.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/json-stringify-absent.test.ts packages/front/test/adapter-json.test.ts` → exit 0: `h`, `n`, `len`, `JSON.stringify(xs[i])` with the flag off and on, one row per class of instruction 1, and a call that stays modelled (`JSON.stringify([v])`)
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed census, or the census is added to `touches` (§6 step 3), regenerated, and each changed outcome explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Other library functions whose declared result omits a value they return; list any you find in the handoff.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
