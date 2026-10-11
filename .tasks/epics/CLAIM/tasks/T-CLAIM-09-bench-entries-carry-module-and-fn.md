---
id: T-CLAIM-09
title: "Name every analyze bench entry (module and function) so the combined report and claimInvariants can address it, or record that bench stays outside the report"
phase: CLAIM
lane: smt
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-CLAIM-07, T-CLAIM-08, T-RUN-05, T-RUN-09, T-TRK-19, T-TRK-25, T-TRK-34, T-CHK-16, T-P3-13]
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/cli/test/report.test.ts"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/013-tsl-report.md"
  - "docs/cli.md"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: null                     # reserve the next free CCR-EL-NNN in the claim commit (specs 010 and 013 change)
decision: [D-08, D-11]
findings: [C08.11, C08.14]
fulfils: []
relates: [T-CLAIM-EXIT, T-CLAIM-03, T-CLAIM-05]
---

# T-CLAIM-09 — Name every analyze bench entry (module and function) so the combined report and claimInvariants can address it, or record that bench stays outside the report

> **Filed 2026-10-06** from the CLAIM exit report (`.tasks/reports/CLAIM-exit.md`, residual R3, branch `tsl/T-CLAIM-EXIT-claim-exit`). T-CLAIM-EXIT was in review when this was filed, so it was not amended: the CLAIM epic closes only when this task is `done` (see the epic README, "Known limits").

## Goal
Each `bench.entries[i]` of the analyze report names its module and function, `claimInvariants` locates a bench violation by that name, and the combined report either lists the bench verdict beside the function's spec headline or states in 013 section 7 why bench is excluded (decided and recorded here; D-08 is not reopened).

## Why
`smt-analyze/3` bench entries are anonymous, so the combined report ignores them and a violation can only be named `bench.entries[i]` (T-CLAIM-03 gap, T-CLAIM-05 gap c, CLAIM exit R3). T-RUN-05 and T-RUN-09 also edit `commands/analyze.ts` and T-CLAIM-07 edits `claims.ts`, hence the ordering edges (V8).

## Findings addressed
- C08.11: closed in full by this task.
- C08.14: closed in full by this task (added 2026-10-07 by the T-TRK-25 reviewer's gap; this task is the next editor of `report.test.ts` and already depends on T-TRK-25, so the pin rides here instead of a second task on the same file).

## Decision
- D-08: Decision 1 and the one-bump rule of D-10 section 8: this is the single further format change (`smt-analyze/4`, the old document refused with a regenerate hint); if the owner decides bench stays outside the report, no format changes and the task is a spec/docs statement plus a test that the report ignores bench on purpose.
- D-11: the corpus digest claims part must not change unless bench entries enter the combined report; if it does, justify each changed field in the handoff.

## Read first
- `packages/cli/src/commands/analyze.ts` (bench rows), `packages/cli/src/claims.ts` (bench view and invariants), `analyze.test.ts:392` (`describe("bench entry verdict")`).
- `spec/components/010-smt-analyzer.md` bench sections, 013 section 7.

## Deliverables
- `analyze.ts`: bench entries carry `module` and `fn` (`smt-analyze/4`, every consumer updated), or the documented exclusion.
- `claims.ts`: bench view with ids; violations named by module and fn; combined-report wiring (or the exclusion test).
- Tests in `claims.test.ts`, `analyze.test.ts`, `report.test.ts`; specs 010/013 and `docs/cli.md` wording (one CCR).
- `report.test.ts` (C08.14, test-only, no `src` seam): a wide-VALID-rows case in the F6 group that reuses `counting(...)` and `PASS_BUDGET` (never a clock). Build a combined-report input (`smt.functions`, and with bench ids the bench entries, plus the declarations and DRT rows the combiner joins) with about 150,000 or more rows that each pass the row shape check, with the first, the middle and the last row carrying counting getters on every property the per-row loops read (`module`, `fn`, `id`, and the verdict fields the judgement reads). Run `combineClaims` and `claimInvariants` on it and assert (a) no throw and no RangeError, (b) each sentinel property was read at most `PASS_BUDGET` times, (c) liveness: the sentinels were read at least once (a count that never moves proves nothing). A walk over a copy that compares rows by property (`copy.indexOf`, `find`, `includes` on rows, a re-scan per row) reads one row's property about width times and is killed by the same budget; a walk that compares a copied array's elements by identity is out of reach of any getter and is not claimed.

## Instructions
1. Decide (record why) between ids and exclusion.
2. With ids: producer, view, invariants, combined wiring, forged-document tests (ghost function, duplicate entry, swapped module).
3. Regenerate nothing by hand; run the report pipeline and `check-report-claims`.

## Tests replaced (deleted / moved)
- **New at the interface:** bench-id tests in `claims.test.ts`, `analyze.test.ts`, `report.test.ts`; the C08.14 wide-valid-rows case in `report.test.ts`.
- **Deleted (waste once the interface tests exist):** none.
- **Kept unchanged (regression guards):** every existing `claims.test.ts` and `report.test.ts` case, the 16 default-stack child tests, `scripts/check-report-claims.mjs` on the corpus.

## Acceptance criteria
- [ ] `node scripts/check-report-claims.mjs` exits 0 on the corpus.
- [ ] A forged bench entry (ghost function) makes the gate exit 1.
- [ ] `node spec/scripts/check-ccr.mjs` and `node spec/scripts/check-registries.mjs` exit 0.
- [ ] Mutation test: each new test is killed by the mutation it names (report killed/survivors).
- [ ] C08.14 wide-valid-rows case: killed, with the failure message cited, by each of (M5) a per-row `copy.indexOf(row)` or `copy.find((r) => r.module === row.module && r.fn === row.fn)` over a `.slice()` of `smt.functions` in `combineClaims` (`smtRows`), (M5b) the same over the rows of `rowsOf` or in the `verdictReasons` assembly, and (M5c) the same over the bench entries once they carry ids; the case is not killed by a linear extra pass (an added `.map`/`.filter` stays within `PASS_BUDGET`); the file passes 3 of 3 runs at 1-minute load above 100 (record the loads).
- [ ] Gate: run the full `pnpm check`: the smt-analyze format is consumed by scripts and specs change; when the full `pnpm check` runs, expect exactly the 3 KNOWN-FAILURE lines of the evaluate-decision differential.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- The wide-valid-rows case must build rows that PASS the first shape check (copy a real row of the corpus report or of `claims-world`), or the walk is refused before any per-row loop runs and the case proves nothing; assert the combined report really holds the rows (for example `summary` counts or the number of per-function entries) so a refused input cannot pass vacuously.
- Do not time the case: the bound is on reads (T-TRK-25, D-01).
- One bump only: do not stack a second format change.
- `bench.entries` order must stay deterministic (byte-identical reruns).

## Out of scope
- Spec properties on the corpus: T-CLAIM-10. `exact`: T-CLAIM-07.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
