---
id: T-P6-593
title: "The screen of `verify` leaves out that the model may have stopped where Node goes on"
phase: P6
lane: process
status: in-progress
owner: obj-O9
claimed_at: 2026-12-29T01:14Z
size: S
priority: critical-path
depends_on: []
human_gate: null
ccr: CCR-EL-593
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/commands/report.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/answers.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/test/**"
  - "docs/getting-started.md"
  - "docs/cli.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-593.md"
  - "scripts/check-lean-seam.mjs"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-593 — Every boundary of a theorem is on the screen

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order (objective O9), for a506a7f575ffdb1ad.

## Goal
Whoever reads only the screen does not take a theorem about the model for one about Node.

## Why
The program and the theorem `caught_never_one` of T-P6-592, or the same with `xs[0]!` in place of the predicate: Node answers 1, and the theorem `… ≠ some (.ok 1)` is PROVEN, because the model stops where Node throws, and Node goes on in the `catch`. The report file has `boundaries: ["model-fault", "not-compared"]` for it. The line on the screen has neither:

```
MyProofs.caught_never_one: PROVEN · rests on a:nonNull.1 a:realm.1 … c:callers · every caller of bang, caught passes values of the declared types
```

## Instructions
1. Each entry of `boundaries` is said on the line of its theorem, in plain words and not by its name alone. One table holds the words, so a new boundary without words is an error.
2. Words for `model-fault`: "in this theorem the model may have stopped where Node throws and goes on".
3. In gate mode as well, where the table is left out: the theorems with `model-fault` are counted in one line, and those of instruction 4 are named.
4. Which theorems can say something false of Node for that reason can be told from the form of the statement, if only the harmless forms are recognised and every other one gets the note. Harmless is a statement whose conclusion says that the call returned a value or threw a JavaScript error, `run (f …) = some (.ok …)` or `= some (.error (.thrown …))`, the same written `f … = pure …` or `= throwJs …`, and a conjunction of such, also behind `∃`. The model did not stop there. A premise of that form is harmless too. The note stands out for `≠`, `¬`, `→ False`, "is not returned", an inequality about `run`, a disjunction, `↔`, an equation of two calls (both may have stopped), and a call of a definition that hides any of these. `= some (.error (.model …))` says itself that the model stopped; it is noted.
5. Only a theorem that reaches a function with a place where the model may stop gets the note, whatever its form: the others stay clean, or people learn to skip the line. `model-fault` stands in the report file exactly for those today.
6. The form is read from the elaborated statement in the environment, not from its text. Where a statement cannot be read to its end, it is noted.

## Acceptance criteria
- [ ] Both programs are rows of a test that reads the screen: the note is on the line of the theorem.
- [ ] Every boundary in the report file is on the screen; a boundary taken out of the line makes a test red.
- [ ] For each form of instruction 4 a theorem that is PROVEN, with and without the note, among them one behind a definition.
- [ ] A theorem `≠` about a function that cannot stop has no note.
- [ ] How many theorems of the corpus get the note, by name, in the handoff. A rough count over the printed statements of the committed corpus report: of 956 theorems 427 reach no place that can stop, 357 of the other 529 have a harmless form, and about 172 would get the note: 62 equations of two calls, 30 whose conclusion names no call, 21 other equations, 20 that say themselves that the model stops, 14 `↔`, 8 disjunctions, 7 `≠` or `¬`, 10 others.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
(append-only)
