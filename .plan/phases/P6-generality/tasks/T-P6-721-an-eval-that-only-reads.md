---
id: T-P6-721
title: "An eval whose text only reads a name does not refuse the functions of its file"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-30T20:22Z
size: S
priority: normal
depends_on: [T-P6-682]
human_gate: null
touches:
  - "packages/front/src/lower/written-names.ts"
  - "packages/front/test/written-name.test.ts"
  - "packages/front/test/exports-object.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-721.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-721
---

# T-P6-721 — An eval that only reads

> **Filed 2026-12-30T18:52Z under PROTOCOL §16** (O9) by landing-2, on the coordinator's order. For obj-O9, the author of T-P6-682.

## Goal
`eval("n")` in one function refuses that function, and the other functions of the file stay in the program, where that is shown to be safe.

## Why
Since T-P6-682 (`TSL-E253`) a direct `eval` makes the name of each function and class of its file one that can be written. Only a text that names nothing is exempt (`inertEvalCall`). On 2026-12-30 this turned a row of `packages/cli/test/pipeline.test.ts` red: its program had `eval("n")`, and every function of the file was refused. The rule refuses too much there, which is safe. So the landing changed the test and not the rule.

## Scope
1. Say which texts write nothing and hand out nothing by which other code can write a name of the program.
2. Exempt those and no others. What cannot be shown stays refused.

## What applies
- **A wrong exemption is a false theorem.** This is a change of a safety rule and gets the full review, not one during a landing.
- A text that only reads can still hand something out. Each of these needs an answer, for an ES module and for a file compiled to CommonJS: `module`, `exports`, `require`, `arguments`, `globalThis`, a function or a class of the program, an object of the program, and a name with a getter.
- The author's first trial (2026-12-30) accepted nothing false in an ES module. In a CommonJS file `eval("module")` reaches the exports, and there the readers were refused by the rule on module state (`TSL-E244`). That was a trial and no proof.

## Acceptance criteria
- [ ] A row for each name above, in both module forms: refused, or accepted with the reason.
- [ ] Programs that write through what such a text handed out, run in Node: none of their theorems is false.
- [ ] The row of T-P6-682 that says the whole file is refused changes with this task.
- [ ] The specification of `TSL-E253` says which texts are exempt, and why.

## Log

### 2026-12-30T20:22Z · obj-O9 · todo → claimed
- Branch `tsl/T-P6-721`. The first trials were made on 2026-12-30 beside T-P6-682, so the branch has commits already.
