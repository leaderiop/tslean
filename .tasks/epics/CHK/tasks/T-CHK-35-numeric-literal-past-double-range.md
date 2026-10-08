---
id: T-CHK-35
title: "A numeric literal past the double range (`1e999`) is lowered or refused by name, not a checker panic (TSL-E241)"
phase: CHK
lane: front
status: claimed
owner: claude-chk35-implementer
claimed_at: 2026-10-08T13:41:05Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/numeric-literal-range.test.ts"
  - "packages/front/test/fixtures/numeric-literal-range/**"
  - "packages/front/src/literal-range.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/diagnostics.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-227
decision: [D-09]
findings: [C09.35]
fulfils: []
relates: [T-CHK-33]
---

# T-CHK-35 — A numeric literal past the double range does not panic the checker query

> **Filed 2026-10-08 under PROTOCOL §6.5** (`[claude-chk33-implementer]`), found while probing which numeric labels the front end admits for T-CHK-33. **Checked first:** `rg "1e999|out-of-range|Infinity literal" .tasks .plan` finds no task. `depends_on` T-CHK-33 only orders the fixture probes (no shared file); drop it if T-CHK-33 has merged.

## Goal
A numeric literal whose value is not a finite double (`1e999`, `2e308`, `-1e999`) is either lowered to the number it denotes (`Infinity`, which the model has as `JsNum.posInf`/`negInf`) or refused with a located code that names the literal, instead of failing the whole declaration with `TSL-E241` "the checker panicked on a query whose answer the lowering needs".

## Why
**Completeness (sound refusal, wrong cause).** Probed 2026-10-08 on main at fcd33bfd with `extractProgram`:

| source | outcome |
|---|---|
| `export const b = (): number => 1e308` | extracted |
| `export const a = (): number => 1e999` | refused `TSL-E241` (checker panic, `tsapi.ts` line 283) |
| `export const d = (): number => 2e308` | refused `TSL-E241` |
| `(x: number): boolean => x === 1e999` | refused `TSL-E241` |
| `case 1e999:` / `case -1e999:` in a `switch` | refused `TSL-E241` |

`TSL-E241` reads as an internal lowering failure, and the refusal is silent about the literal. `1e999` is legal JavaScript (it is `Infinity`) and `Infinity` the identifier is already supported, so the shape is rare but not wrong.

## Findings addressed
- C09.35: closed.

## Decision
- D-09 (the checker adapter answers or refuses a query by name; a contained panic is not an answer). Decide in step 1 which of the two outcomes holds, and say why.

## Read first
- `packages/front/src/tsapi.ts` around the panic counter (the `throw new Error("the checker panicked on a query whose answer the lowering needs …")`), the query the literal triggers, and `packages/front/src/lower/expr.ts` `lowerExpr` `NumericLiteral` (`Number(text)`).

## Deliverables
- The cause named (which adapter query panics on a non-finite literal type), and the fix: lower the literal as `Infinity` (a `num` literal with the infinite value, if the TSIR schema and the translator's `leanNumLiteral` already carry it: they do for `Infinity` the identifier) or a located refusal with a code from the front block and a message naming the literal.
- `packages/front/test/numeric-literal-range.test.ts` + fixture: `1e308` (extracted, control), `1e999`, `-1e999`, `2e308` in a return, a comparison and a `case` label (a label stays refused: an infinite label has no exact integer value, T-CHK-33), with Node-vs-Lean rows if the literal is lowered (reuse an existing spawning translate test with a free touches slot; check V8).

## Instructions
1. Reproduce the five rows; find the panicking query; record it.
2. Fix at the query (a guard for a non-finite literal type), not by catching the panic. The fix lands in `packages/front/src/tsapi.ts` or `packages/front/src/lower/expr.ts`, which other open tasks list (`rg tsapi.ts .tasks`): the claimant adds the path to `touches` as a PROTOCOL §6.3 amendment and orders it against those tasks with a plan commit (V8) before editing it.
3. Front and translate suites, five generators `--check`, census `cmp` (report `../qadi` writes, T-TRK-16).

## Acceptance criteria
- [ ] The five rows no longer end in `TSL-E241`; each is extracted with the right value or refused with a located code naming the literal.
- [ ] Mutation: remove the guard, drop the label refusal, lower `1e999` as `0`: each fails a named test; report killed/survivors.
- [ ] Corpus, goldens and census unchanged, or each change justified (R3); generators `--check` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- The `switch` label rules (T-CHK-33). Numeric separators, bigint literals.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
