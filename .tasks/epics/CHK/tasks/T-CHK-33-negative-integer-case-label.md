---
id: T-CHK-33
title: "A negative integer `case` label (`case -1:`) is accepted as the label -1, not refused as a non-literal"
phase: CHK
lane: front
status: in-progress
owner: claude-chk33-implementer
claimed_at: 2026-10-08T12:25:11Z
size: S
priority: normal
depends_on: [T-CHK-32]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/switch-negative-label.test.ts"
  - "packages/front/test/fixtures/switch-negative-label/**"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/fixtures/switch-default-only/input.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C09.33]
fulfils: []
relates: [T-CHK-31, T-CHK-32]
---

# T-CHK-33 — A negative integer `case` label is a label

> **Filed 2026-10-08 under PROTOCOL §6.5** (`[claude-chk31-implementer]`), found while probing which case labels the front end admits for T-CHK-31. **Checked first:** `rg "negative.*label|case -1" .tasks .plan` finds no task; `depends_on` T-CHK-32 orders the two edits of `lowerSwitchCases` (V8).

## Goal
`lowerSwitchCases` (`packages/front/src/lower/stmt.ts`) accepts `case -n:` for a non-negative integer literal `n` as the integer label `-n` (`JsNum.int (-n)` in the translator), so a `switch` over a signed integer (an error code, a sign, a delta) is translated instead of refused.

## Why
`literalValue` returns a label only when `lowerExpr` yields a `lit`. `case -1:` lowers to a unary minus over `1`, so it is refused `TSL-E235` with the message "switch cases must be string/number/boolean literals", which `-1` is. Probed on `main` at 3059461d: `case NaN`, `case Infinity`, `case -0`, `case undefined` and a `bigint` label are refused (correct: they have no exact integer label), `case 1e21` and `case 9007199254740993` are accepted, `case -1` is refused. The refusal is sound (no wrong value), so the priority is `normal`; the cost is a missing, common JavaScript shape and a misleading message.

## Findings addressed
- C09.33: closed.

## Decision
- D-05. A negative INTEGER label compares like any other integer label: `JsNum` `==` against `JsNum.int (-n)` is JavaScript's `===` (T-CHK-31 settled that `==` is exact for integer labels: `nan`, `frac` and the infinities equal no `int`). `-0` stays refused (or folds to the label `0`: decide and test, `-0 === 0`); `NaN`, `Infinity`, `-Infinity` and `undefined` stay refused. A fractional negative label stays refused (the existing fractional rule).

## Deliverables
- `literalValue`: fold a prefix minus over a numeric literal (after the existing `Number.isInteger` rule) into the negative label; the message of the remaining refusal names what is actually unsupported.
- `packages/front/test/switch-negative-label.test.ts` + fixture: `case -1`, `case -1: case 0:`, a negative label next to positive ones, `-0`, `-0.5`, `-Infinity` (refused), a double negation `- -1` (refused), and Node-vs-Lean rows (spawning test: add it to SPAWNING_TESTS and order against open tasks that list `vitest.config.ts`) for scrutinees `-2`, `-1`, `0`, `1`, `NaN`, `±Infinity`, `-0`.

## Instructions
1. Reproduce the refusal for `case -1:`; record the message.
2. Change the label fold only; leave the case, default and fall-through checks alone.
3. Front and translate suites, the five generators `--check`, census `cmp` (report `../qadi` writes, T-TRK-16).

## Acceptance criteria
- [ ] `case -1:` extracts and agrees with Node in real Lean; the refused shapes stay refused with a message that names them.
- [ ] Mutation: drop the fold, fold a double negation, fold a fractional label, fold `-Infinity`: each fails a named test; report killed/survivors.
- [ ] Corpus, goldens and census unchanged, or each change justified (R3); generators `--check` exit 0.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- A non-literal label (a `const`, an enum member): refused `TSL-E235`. Fall-through (T-CHK-32). The scrutinee evaluation (T-CHK-31).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
