---
id: T-RUN-EXIT
title: "Close RUN: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: RUN
lane: process
status: in-progress
owner: wf120-impl-T-RUN-EXIT
claimed_at: 2026-12-21T19:57:30Z
size: S
priority: normal
depends_on: [T-RUN-01, T-RUN-02, T-RUN-03, T-RUN-04, T-RUN-05, T-RUN-06, T-RUN-07, T-RUN-08, T-RUN-09, T-RUN-10, T-RUN-11, T-RUN-12, T-RUN-13, T-RUN-14, T-P4-07]
human_gate: null
touches:
  - ".tasks/reports/RUN-exit.md"
  - ".plan/GLOSSARY.md"
kpis: [TSL-S8, TSL-S3]
adrs: [ADR-EL-015, ADR-EL-002, ADR-EL-014]
evidence: []
ccr: null
decision: [D-06, D-07, D-08, D-10]
findings: []
fulfils: []
relates: [T-PS-EXIT, T-P4-EXIT]
---

# T-RUN-EXIT — Close RUN: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal

Every RUN task (T-RUN-01…08) is done. D-06's Verification section is measured on `main`, and T-P4-07's seeded-bug harness is re-run against the unified runner (D-01 §3). The deletion check proves that `runTs`, `tslToJs`, the second worker source, the `smt → drt` edge, the dual `__result` spelling and the "declared-mutated → harness failure" rule are gone. Test replacement is verified.

New domain terms are appended to `.plan/GLOSSARY.md`: **TS runner** (`openTsRunner`), **ReplayTarget**, **differential probe**, **translation divergence**, and **post-state channel**. `.tasks/reports/RUN-exit.md` records every measurement.

Per D-01 §3, T-TRK-01 makes T-PS-EXIT (ADR-EL-015) wait for this exit, because replay must run on the real TypeScript and the Lean oracle before the ADR is accepted.

## Why

- D-01 §6: every epic ends with an exit that measures its decision's Verification section.
- ADR-EL-015 and ADR-EL-014 are accepted in `.plan` phase exits. This exit is the evidence that the code now does what they say:
  - replay runs on both sides, with every skip reasoned;
  - ADR-EL-002's dependency rule holds;
  - DRT compares post-state.

## Findings addressed

None directly. This exit verifies that B1 (the patched path is deleted, and the regression test is kept) and C06.1–C06.7 are closed.

## Decision

- **D-06 Verification:** the bigint reproduction, the grep gates, the runner property test, DRT reports unchanged by RUN-01/03, SMT test time, and the ADR-EL-015 audit.
- **D-01 §3 (T-P4-07 row):** "The seeded-bug harness should also run against the unified runner, so the RUN exit re-runs it."
- **D-10 §8:** the one `smt-analyze/3` bump (T-RUN-03), and the wire contract (T-RUN-05).
- **D-08:** replay outcomes feed `claims`, and the exit checks that `claimInvariants` accepts the reports.

## Read first

- `.tasks/decisions/D-06-ts-runner-and-replay.md`, Verification.
- `.tasks/epics/RUN/README.md`, Exit gate.
- The handoffs of T-BUG-01 and T-RUN-01…06: baselines (analyze reports, smt test wall time, the mutation score, oracle build times).

## Deliverables

- **`.tasks/reports/RUN-exit.md`**, with:
  - the commit measured;
  - every acceptance command and its result;
  - the ADR-EL-015 audit table: counts of REFUTED/unconfirmed rows by `lean.k`, for corpus, `--project` and `--bench`;
  - the mutation-harness score;
  - smt test wall time before and after (from T-RUN-02's handoff);
  - the test-replacement ledger from each task's "Tests replaced";
  - residual risks.
- **`.plan/GLOSSARY.md`**: the five terms above, appended in alphabetical position (append-only; keep both on a rebase conflict).

## Instructions

1. `node .tasks/tracker.mjs`: confirm that T-RUN-01…06 and T-BUG-01 are `done`.
2. On a clean worktree of `main`, run every acceptance command and paste the results.
3. **ADR-EL-015 audit.** Run:
   - `pnpm ts-lean analyze --out /tmp/a.json`;
   - `pnpm ts-lean analyze --bench --out /tmp/b.json`;
   - `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-lean-replay/tsconfig.json --out /tmp/p.json`.

   Count the rows by `lean.k` with jq, and check that none is missing.
4. **T-P4-07's seeded-bug harness against the unified runner:** `node scripts/drt-mutation.mjs` gives 100 % detected. Compare its counts with the last committed `.reports/tsl/drt/mutation.json`. Any difference is explained, or it is a finding.
5. Build the test-replacement ledger, and append the glossary terms.
6. Run `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:** none. An exit task writes no code.
- **Deleted as waste:** none.
- **Kept unchanged (regression guards):** everything. The exit only measures.

## Acceptance criteria

- [ ] `pnpm vitest run packages/cli/test/analyze-bigint.test.ts` → REFUTED, `defaulted: ["u"]`, `lean: skipped` naming `u`/`bigint` (the B1 reproduction goes from crash to report)
- [ ] `rg -n 'runTs|tslToJs|decodeArgs|TsRunOutcome|TsRunRequest|ModuleWorker|runSingle' packages` → no match; `rg -c 'WORKER_SOURCE' packages/drt/src` → one file
- [ ] `rg -n '@ts-lean/drt' packages/smt` → no match, and `packages/smt/package.json` has no `@ts-lean/drt` (ADR-EL-002 restored)
- [ ] `rg -n 'RESULT_BINDINGS|"__result"' packages/*/src --glob '!packages/tsir/src/ids.ts'` → no match
- [ ] `rg -n 'answers no post-state' packages/*/src` → no match
- [ ] `pnpm vitest run packages/drt/test/tsrunner.property.test.ts` → 1000 sequences, no uncaught exception
- [ ] ADR-EL-015 audit: 0 REFUTED/unconfirmed rows without a `lean` field in the corpus, `--bench` and `--project` reports; `claimInvariants` (T-CLAIM-01) → `[]` on each report
- [ ] `pnpm vitest run packages/cli/test/drt-post-state.test.ts` → agreement plus both seeded post-state bugs caught
- [ ] `node scripts/drt-mutation.mjs` → 100 % detected against the unified runner
- [ ] `.tasks/reports/RUN-exit.md` written; five glossary terms appended
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (§5 shows B1 and C06.1–C06.7 closed)

## Pitfalls

- **Measure `main`, not a branch.**
- **A failing audit is a finding.** File it, and keep the exit open (PROTOCOL §10), or have the human owner waive it per PROTOCOL §13.

## Out of scope

- Accepting ADR-EL-015 and ADR-EL-014: T-PS-EXIT and T-P4-EXIT do that, after this exit.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
