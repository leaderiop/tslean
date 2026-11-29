---
id: T-CLAIM-10
title: "Add a corpus module with real //@ requires/ensures (one BOUNDED, one REFUTED by a real counterexample) so the combined report, analyze, DRT and gate 90 exercise both end to end"
phase: CLAIM
lane: evidence
status: in-progress
owner: wf2-impl-T-CLAIM-10
claimed_at: 2026-11-29T11:14:40Z
size: M
priority: critical-path
depends_on: [T-CLAIM-07, T-CLAIM-08, T-CLAIM-09, T-RUN-05, T-RUN-06, T-RUN-09, T-SRC-04, T-CHK-14, T-TRK-34]
human_gate: null
touches:
  - "fixtures/apps/spec-claims.ts"
  - "fixtures/README.md"
  - "packages/cli/test/report.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/nightly.json"
  - ".reports/tsl/census/qadi.json"
  - "scripts/check-report-claims.mjs"
  - "scripts/run-check.mjs"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-240
decision: [D-08, D-11]
findings: [C08.13]
fulfils: []
relates: [T-CLAIM-EXIT, T-CLAIM-03, T-CLAIM-05, T-BLT-22]
---

# T-CLAIM-10 — Add a corpus module with real //@ requires/ensures (one BOUNDED, one REFUTED by a real counterexample) so the combined report, analyze, DRT and gate 90 exercise both end to end

> **Filed 2026-10-06** from the CLAIM exit report (`.tasks/reports/CLAIM-exit.md`, residual R6, branch `tsl/T-CLAIM-EXIT-claim-exit`). T-CLAIM-EXIT was in review when this was filed, so it was not amended: the CLAIM epic closes only when this task is `done` (see the epic README, "Known limits").

## Goal
The corpus has a small module (`fixtures/apps/spec-claims.ts`) with `//@ requires`/`//@ ensures` specs: one function whose ensures is provable within bounds (headline BOUNDED(N)) and one whose ensures is refutable by a real counterexample that the TS replay confirms and the Lean replay agrees with (headline REFUTED). `ts-lean report` on the corpus then shows `summary.BOUNDED >= 1` and `summary.REFUTED >= 1`, analyze and DRT run them, and step 90 passes with a REFUTED present.

## Why
The epic's headline claim (BOUNDED and REFUTED, TSL-S8) is exercised only by hand-built `claims-world` tests; the corpus report has BOUNDED 0, REFUTED 0 and 96 unknown (CLAIM exit R6, sections 6 and 8). A real REFUTED must not fail the gate by itself: this task decides how an intended, documented counterexample is represented so `verdict` stays `pass` (a refuted spec is a claim about the program, not a tool failure), or records in the handoff and 013 section 7 what the verdict is and why.

## Findings addressed
- C08.13: closed in full by this task.

## Decision
- D-08: D-08 (line 160): REFUTED needs `replay.confirmed` (TS and Lean agree); an unconfirmed counterexample is never a claim. The new module changes the corpus, so goldens, Lean corpus and digest regenerate in D-11 order.
- D-11: regenerated artifacts, in order: `node scripts/gen-tsir-goldens.mjs`, then `node scripts/gen-corpus-lean.mjs`, then the digest generator, then `gen-loop-examples.mjs`, `gen-lean-grids.mjs`, `gen-lean-tokens.mjs` (check form), and DRT `pr` then `nightly` LAST because the reports move. Expected digest changes: the new module's declarations in the corpus and TSIR and, in the claims part, `steps`, `summary` (BOUNDED +k, REFUTED +1, unknown -k, TESTED/untested for the new functions), `register` and `theorems` for the new declarations; every changed field is justified in the handoff and nothing else may move. Regenerate on top of T-SRC-04, T-BLT-22 and T-RUN-05 (they also move goldens, the digest or analyze; T-P5-03b is reached through T-BLT-22).

## Read first
- `fixtures/README.md`; `fixtures/apps/*.ts` for style; `packages/front/src/specs.ts` and `packages/front/test/specs.test.ts` (the `//@` grammar); `packages/cli/test/analyze-lean-replay.test.ts` and its fixture `src/m.ts` (a real Lean-oracle replay).
- `.tasks/reports/CLAIM-exit.md` sections 5, 6, 8; `scripts/check-report-claims.mjs`; D-11.

## Deliverables
- `fixtures/apps/spec-claims.ts` (new, small, inside the supported TS subset, no refusals): a function whose ensures is provable within bounds and one whose ensures is false for a concrete input the solver finds.
- `fixtures/README.md`: one line for the module.
- `packages/cli/test/report.test.ts` (the existing spawning file; if a new file is needed it goes in SPAWNING_TESTS of `vitest.config.ts` and needs an ordering edge on T-PIPE-07, V8): runs the pipeline on the module and asserts BOUNDED for one function, REFUTED with `replay.confirmed` true (TS and Lean agreeing) for the other, `summary.BOUNDED >= 1`, `summary.REFUTED >= 1`, gate exit 0.
- Regenerated artifacts as in D-11 above, never hand-edited.

## Instructions
1. Write the module; run `ts-lean analyze` on it and read the verdicts (BOUNDED needs the bound N; REFUTED needs the counterexample confirmed on real TS and on the Lean oracle).
2. Decide the gate semantics for an intentional REFUTED and keep a forged REFUTED without a replay record at exit 1.
3. Regenerate in D-11 order; run `ts-lean report` and `node scripts/check-report-claims.mjs` (no argument); if the census changes, `cmp` `.reports/tsl/census/qadi.json` against a clean main worktree and report what is written under ../qadi (known T-TRK-16).
4. Justify every digest claims-part change in the handoff.

## Tests replaced (deleted / moved)
- **New at the interface:** the BOUNDED/REFUTED end-to-end cases and corpus summary assertions in `report.test.ts`.
- **Deleted (waste once the interface tests exist):** none.
- **Kept unchanged (regression guards):** every existing `claims.test.ts` and `report.test.ts` case, the 16 default-stack child tests, `scripts/check-report-claims.mjs` on the corpus.

## Acceptance criteria
- [ ] `jq -c '.summary'` of the corpus `claims.json` shows BOUNDED >= 1 and REFUTED >= 1; `node scripts/check-report-claims.mjs` exits 0, and a forged copy with the REFUTED replay record removed exits 1.
- [ ] `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` with `--check` exit 0; the digest was regenerated by its generator and every claims-part change is justified.
- [ ] DRT `pr` then `nightly` run last and their reports are committed if they moved.
- [ ] Mutation test: each new test is killed by the mutation it names (report killed/survivors).
- [ ] Gate: run the full `pnpm check` (regenerated artifacts and the step-90 gate); when the full `pnpm check` runs, expect exactly the 3 KNOWN-FAILURE lines of the evaluate-decision differential.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- A counterexample the Lean replay disagrees with is `unconfirmed` and not a claim: the fixture needs a real, agreeing counterexample; never weaken the replay.
- The new module must stay inside the extractor's supported subset or every pipeline step refuses it.
- It interacts with T-BLT-22 (fixtures README, goldens), T-RUN-05 (analyze/smt encoding), T-SRC-04 (goldens, digest): regenerate after they merge.

## Out of scope
- Linking user theorems to `//@ ensures` (D-08 Open risks). Demo properties on the generality libraries: T-P6-03a/b/c.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-CLAIM-10-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.
