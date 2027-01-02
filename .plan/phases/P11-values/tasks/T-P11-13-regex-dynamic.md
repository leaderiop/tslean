---
id: T-P11-13
title: "`new RegExp(p)`, named groups, look-behind, `\\p{…}` and the flag `y`"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-332, T-P6-361]
human_gate: null
touches:
  - "lean/TsLean/Regex.lean"
  - "packages/tsir/src/builtins/regex.ts"
  - "packages/translate/src/regex-term.ts"
  - "packages/front/src/lower/expr/regex.ts"
  - "packages/front/test/regex-dynamic.test.ts"
  - "packages/front/test/fixtures/regex-dynamic/**"
  - "packages/translate/test/regex-dynamic.test.ts"
  - "packages/translate/test/fixtures/regex-dynamic/**"
  - "fixtures/README.md"
  - "scripts/test262-subset.mjs"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-13 — `new RegExp(p)`, named groups, look-behind, `\p{…}` and the flag `y`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Patterns built at run time work when their text is known, and the missing syntax is in the engine.

## Why
65 declarations wait for it. std-semver builds its patterns from constants.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.8
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `lean/TsLean/Regex.lean`
- `packages/tsir/src/builtins/regex.ts`
- `packages/translate/src/regex-term.ts`
- `packages/front/src/lower/expr.ts`

## Instructions
1. A pattern whose text is a constant expression is parsed at extraction. A pattern of an unknown text is parsed in Lean, with the `SyntaxError`.
2. Look-behind matches backwards; captures inside it differ. Follow the standard, with Warblre and Test262 as judges.
3. `lastIndex` of `g` and `y` is state: a local pattern object is a builder.
4. Named groups `(?<name>…)` of a literal and `m.groups` are built in T-P6-845 (2027-01-02). Here remain `\k<name>`, `new RegExp`, look-behind, `\p{…}` and the flag `y`.

## Acceptance criteria
- [ ] the patterns of std-semver equal Node
- [ ] the Test262 regex cases for these features run, with the failures listed
- [ ] `npx vitest run packages/front/test/regex-dynamic.test.ts packages/translate/test/regex-dynamic.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/regex.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
