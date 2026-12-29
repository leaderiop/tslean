---
id: T-P6-635
title: "A theorem is PROVEN only in a run whose five steps all passed; else the report says that nothing is established, and why"
phase: P6
lane: evidence
status: claimed
owner: obj-O7
claimed_at: 2026-12-29T16:12Z
size: M
priority: critical-path
depends_on: [T-P6-615]
human_gate: null
touches:
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/pipeline/steps.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/kept-library.test.ts"
  - "packages/cli/test/lean-compiled-files.test.ts"
  - "packages/cli/test/module-isolation.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/proven-needs-every-step.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/cli/test/verify.test.ts"
  - ".reports/tsl/verify/report.json"
  - "spec/behaviors/003-claim-levels.md"
  - "spec/changes/CCR-EL-635.md"
  - "spec/components/013-tsl-report.md"
kpis: []
adrs: []
ccr: CCR-EL-635
evidence: []
---

# T-P6-635 — PROVEN only where every step passed

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's decision; it belongs to objective O9 (honest reports), which owns the claim rules. obj-O7 does it at once, on top of T-P6-615 (the same files).

## Goal
No line about a theorem, on the screen, in the JSON report, in the digest or in the combined report, says PROVEN when a step that the word rests on has failed or did not run. It says that nothing is established, and why.

## Why
`verify` reads the theorems also after a failed audit, and the level of a theorem looks at its axioms and at the kernel replay only. So the audit can say that the compiled file of `Number.isFinite` is not ours, or that the proofs changed a file while they were built, and the line below says `P.t: PROVEN`. The verdict is `fail` and the exit code 1, but who reads the line of the theorem, or takes it out of the report, takes a word that nothing supports. With `--trust-proof-build` the word is CONDITIONAL, with the same fault.

## Instructions
1. One rule, in `judgeTheorem` (`claims.ts`), for the producers and for the checks of a recorded document: PROVEN and CONDITIONAL need the five steps `extract`, `translate`, `build`, `audit`, `theorems` recorded as passed. A step that is absent from the record did not run.
2. The reason names each step that did not pass. It is beside the theorem on the screen, in the report and in the digest.
3. The exit code and the verdict stay as they are.

What can fail, each with a row:

| Step | What happens |
| --- | --- |
| extract | the committed TSIR is of an older source (corpus); an annotation is not read (project) |
| translate | the committed Lean text is not the one that the translator writes (corpus) |
| build | Lean rejects a module; the proof library is refused because there is no wall for its code |
| audit | a finding: a forbidden token, a changed file, a compiled file that its build did not make; the audit could not run |
| axioms | one theorem rests on `sorryAx` or another axiom: that one, and the others of the run |
| kernel check | the replay rejects a declaration |
| theorems | a translated declaration is not in the environment; the theorems cannot be read |

## Acceptance criteria
- [ ] A row for each line of the table: the words on the screen, the report, the digest; and exit code and verdict as before.
- [ ] A recorded report or combined report that says PROVEN beside a step that did not pass is refused, with its place.
- [ ] Planted mistakes, each found by a row: the rule left out for one step; the reason left out in one of the places; the rule left out in the check of a recorded document.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
