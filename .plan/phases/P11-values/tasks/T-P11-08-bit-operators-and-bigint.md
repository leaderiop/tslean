---
id: T-P11-08
title: "`& | ^ ~ << >> >>>` and bigint arithmetic"
phase: P11
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332, T-P6-323, T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/front/src/lower/expr/unary.ts"
  - "packages/translate/src/facade.ts"
  - "lean/TsLean/Num.lean"
  - "packages/front/test/bit-operators-and-bigint.test.ts"
  - "packages/front/test/fixtures/bit-operators-and-bigint/**"
  - "packages/translate/test/bit-operators-and-bigint.test.ts"
  - "packages/translate/test/fixtures/bit-operators-and-bigint/**"
  - "fixtures/README.md"
  - "spec/components/006-jsnum-semantics.md"
  - "packages/cli/src/lean/audit.ts"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-08 — `& | ^ ~ << >> >>>` and bigint arithmetic

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Bitwise operators are 32-bit vectors, bigint is Lean's `Int`.

## Why
The Lean definitions exist and the front end never uses them. 22 declarations wait for them.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.8 and 8.2
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/builtins/forms.ts`
- `packages/front/src/lower/expr.ts`
- `packages/translate/src/facade.ts`
- `lean/TsLean/Num.lean`
- `packages/cli/src/lean/audit.ts`

## Instructions
1. `>>>` gives an unsigned result. The conversion to 32 bits of a value above 2^53 follows the double model when it lands.
2. bigint: division rounds to zero, `/ 0n` throws a `RangeError`, no mixing with numbers.
3. `bv_decide` adds an axiom that trusts compiled code: not used by the tool; a user proof that uses it gets its own trust class in the report.

## Acceptance criteria
- [ ] the 15 bitwise and 13 bigint forms of appendix B equal Node
- [ ] a proof with `bv_decide` is reported with its class
- [ ] `npx vitest run packages/front/test/bit-operators-and-bigint.test.ts packages/translate/test/bit-operators-and-bigint.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/binary.ts`, `expr/unary.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
