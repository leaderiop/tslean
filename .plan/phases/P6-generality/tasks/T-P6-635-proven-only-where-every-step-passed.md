---
id: T-P6-635
title: "A theorem is PROVEN only when no step that failed or did not run says anything about it; else the report says that nothing is established, and why"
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
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/verdict.ts"
  - "packages/cli/src/model-stops.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/src/pipeline/steps.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/every-name-has-an-owner.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/kept-library.test.ts"
  - "packages/cli/test/lean-compiled-files.test.ts"
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "packages/cli/test/locate-quoted-name.test.ts"
  - "packages/cli/test/model-stops-join.test.ts"
  - "packages/cli/test/module-isolation.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/proven-needs-every-step.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/statement-assumptions.test.ts"
  - "packages/cli/test/verdict.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/src/translation.ts"
  - ".reports/tsl/verify/report.json"
  - "spec/behaviors/003-claim-levels.md"
  - "spec/changes/CCR-EL-635.md"
  - "spec/components/004-source-maps.md"
  - "spec/components/013-tsl-report.md"
  - "vitest.config.ts"
  - "tests/source-rows-guard.test.ts"
kpis: []
adrs: []
ccr: CCR-EL-635
evidence: []
---

# T-P6-635 — PROVEN only where no failed step is about it

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's decision; it belongs to objective O9 (honest reports), which owns the claim rules. obj-O7 does it at once, on top of T-P6-615 (the same files).

## Goal
No line about a theorem, on the screen, in the JSON report, in the digest or in the combined report, says PROVEN when a step that the word rests on has failed or did not run. It says that nothing is established, and why.

## Why
`verify` reads the theorems also after a failed audit, and the level of a theorem looks at its axioms and at the kernel replay only. So the audit can say that the compiled file of `Number.isFinite` is not ours, or that the proofs changed a file while they were built, and the line below says `P.t: PROVEN`. The verdict is `fail` and the exit code 1, but who reads the line of the theorem, or takes it out of the report, takes a word that nothing supports. With `--trust-proof-build` the word is CONDITIONAL, with the same fault.

## Instructions
1. (Amended 2026-12-29, the coordinator's ruling: to take the word from a theorem that a failure says nothing about is a wrong statement too, and hides which one is broken.) One rule, in `judgeTheorem` (`claims.ts`), for the producers and for the checks of a recorded document:
   - A failure that is a finding about a named declaration of the proof library (`sorry`, an axiom that is not allowed) takes the word from that one and from every one that depends on it, by what Lean says it uses. The others keep it.
   - An annotation that cannot be read takes it from every theorem whose statement or proof reaches its function. What T-P6-578 decided stays for the others.
   - Everything else takes it from all: a step that did not run, broke off, compared unequal bytes, could not name the theorem, or failed in a way that nobody listed. The list of the failures that belong to a name is written out and closed.
2. The reason names each step that did not pass. It is beside the theorem on the screen, in the report and in the digest. Beside a PROVEN that stays, it says that the run as a whole failed, and why.
3. The exit code and the verdict stay as they are.

What can fail, each with a row:

| Step | What happens |
| --- | --- |
| extract | the committed TSIR is of an older source (corpus); an annotation is not read (project) |
| translate | the committed Lean text is not the one that the translator writes (corpus) |
| build | Lean rejects a module; the proof library is refused because there is no wall for its code |
| audit | a finding: a forbidden token, a changed file, a compiled file that its build did not make; the audit could not run |
| axioms | one theorem rests on `sorryAx` or another axiom: that one and what depends on it; the others stay, with the reason |
| kernel check | the replay rejects a declaration |
| theorems | a translated declaration is not in the environment; the theorems cannot be read |

## Acceptance criteria
- [ ] A row for each line of the table: the words on the screen, the report, the digest; and exit code and verdict as before.
- [ ] A program shows that a caller of a function whose annotation is not read does not keep the word, nor a theorem that reaches it only in its proof, nor one about another function of the same recursion.
- [ ] A recorded report or combined report that says PROVEN beside a step that did not pass is refused, with its place.
- [ ] Planted mistakes, each found by a row: the rule left out for one step; the reason left out in one of the places; the rule left out in the check of a recorded document.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
