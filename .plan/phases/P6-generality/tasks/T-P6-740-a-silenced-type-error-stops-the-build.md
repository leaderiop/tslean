---
id: T-P6-740
title: "One silenced type error stops the Lean build of the whole project"
phase: P6
lane: translate
status: claimed
owner: obj-O9
claimed_at: 2026-12-30T23:09Z
size: M
priority: normal
depends_on: [T-P6-732, T-P6-739]
human_gate: null
touches:
  - "packages/translate/test/silenced-type-errors.test.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/front/src/lower/expr/syntax.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/ext-call.ts"
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/test/absent-receivers.test.ts"
  - "packages/front/test/generic-type-declarations.test.ts"
  - "packages/front/test/fixtures/generic-type-instances/**"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/supplied-function-hand-off.test.ts"
  - "packages/front/test/fixtures/supplied-function-hand-off/**"
  - "vitest.config.ts"
  - "packages/translate/src/same-calls.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/src/expr/iteration.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/fixtures/silenced-type-errors/**"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P6-740 — A silenced type error stops the Lean build

> **Filed 2026-12-30 under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order. Found by the census of T-P6-685.

## Goal
A declaration whose emitted text Lean would refuse, because a value under a silenced error does not have the type of its place, is refused at the declaration with a code. The rest of the project builds.

## Why
No theorem about such a program is false, but one line stops the build of every module that needs it. Each under `// @ts-ignore`, accepted today:
- `"3" === n`, `n !== "3"` (TS2367) and `case "1":` at a number (TS2678)
- `s.length` at `string | null`, `xs.length` at `xs?: number[]`, `a.v` at `{ v: number } | null` (TS18047, TS18048), `xs[0].v` with `noUncheckedIndexedAccess` (TS2532)
- `"a".split(1)` (TS2769), `xs.sort((a, b) => a > b)` (TS2345)

Without a silenced error: `a ?? 9` at a text or a boolean that has no nil (`Type mismatch JsNum.int 9`), found by the census of T-P6-732.

The ten programs are examples. The cause is general: an operand, an argument or a receiver is emitted at the type of its place, and nothing asks whether its own type fits.

## Instructions
1. Find the places where the translator emits an expression at a type that is not its own without a conversion. A rule at that step is better than a list of errors.
2. A census of the operators, the calls and the receivers with a value of each other type, under a silenced error, with what Lean and Node say. An accepted program has the value of Node.
3. If a rule needs the number of the silenced error, T-P6-685 has it in the front end (`silencedErrors` in `packages/front/src/project.ts`).
4. The price on the programs of `compare-outputs`. zod and tempo silence TS2322, TS2345 and TS2769, so a refusal of the whole project is too much.
5. Amend `touches` once the place of the rule is known.

## Acceptance criteria
- [ ] The programs above are refused at their declaration, or have the value of Node; the rest of their project builds
- [ ] No program of the census stops Lean
- [ ] The price is written down
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T21:58Z · obj-O9 · filed
- Taken after T-P6-739, by obj-O9.

### 2026-12-30T23:09Z · obj-O9 · todo → claimed
- Branch `tsl/T-P6-740`, on the head of T-P6-739.
