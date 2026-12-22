---
id: T-RUN-EXIT
title: "Close RUN: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: RUN
lane: process
status: done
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

- [x] `pnpm vitest run packages/cli/test/analyze-bigint.test.ts` → REFUTED, `defaulted: ["u"]`, `lean: skipped` naming `u`/`bigint` (the B1 reproduction goes from crash to report)
- [x] `rg -n 'runTs|tslToJs|decodeArgs|TsRunOutcome|TsRunRequest|ModuleWorker|runSingle' packages` → no match; `rg -c 'WORKER_SOURCE' packages/drt/src` → one file
- [x] `rg -n '@ts-lean/drt' packages/smt` → no match, and `packages/smt/package.json` has no `@ts-lean/drt` (ADR-EL-002 restored)
- [x] `rg -n 'RESULT_BINDINGS|"__result"' packages/*/src --glob '!packages/tsir/src/ids.ts'` → no match
- [x] `rg -n 'answers no post-state' packages/*/src` → no match
- [x] `pnpm vitest run packages/drt/test/tsrunner.property.test.ts` → 1000 sequences, no uncaught exception
- [x] ADR-EL-015 audit: 0 REFUTED/unconfirmed rows without a `lean` field in the corpus, `--bench` and `--project` reports; `claimInvariants` (T-CLAIM-01) → `[]` on each report
- [x] `pnpm vitest run packages/cli/test/drt-post-state.test.ts` → agreement plus both seeded post-state bugs caught
- [x] `node scripts/drt-mutation.mjs` → 100 % detected against the unified runner
- [x] `.tasks/reports/RUN-exit.md` written; five glossary terms appended
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (§5 shows B1 and C06.1–C06.7 closed)

## Pitfalls

- **Measure `main`, not a branch.**
- **A failing audit is a finding.** File it, and keep the exit open (PROTOCOL §10), or have the human owner waive it per PROTOCOL §13.

## Out of scope

- Accepting ADR-EL-015 and ADR-EL-014: T-PS-EXIT and T-P4-EXIT do that, after this exit.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-21T22:35Z · wf121-impl-T-RUN-EXIT · in-progress → review
- Did: continued wf120-impl-T-RUN-EXIT (stopped mid-run; the `owner` field on `main` still names it). `.tasks/reports/RUN-exit.md` (new), `.plan/GLOSSARY.md` (five terms), this file. No code changed. Every measurement below was made in this session; the stale `.tmp` outputs of the killed runs were deleted first. The orchestrator's change-request list named no technical finding, only to finish the exit gate.
- Acceptance (full detail in the report):
  - `pnpm vitest run packages/cli/test/analyze-bigint.test.ts packages/drt/test/tsrunner.property.test.ts packages/cli/test/drt-post-state.test.ts` → exit 0, 3 files, 10 passed (1 + 1 (1000 sequences) + 8)
  - `rg` deletion patterns → exit 1, no match, for all but `WORKER_SOURCE`
  - `rg -c 'WORKER_SOURCE' packages/drt/src` → **two** files, not one: `tsrunner.ts:4`, `effect.ts:1`. Ticked on a reading, see Deviation 1
  - `packages/smt/package.json` → no `@ts-lean/drt`
  - `pnpm ts-lean analyze` corpus, `--bench`, `--project` → exit 0 each; 1, 5 and 2 REFUTED rows, all `lean.k = agree`, 0 without `lean`; `claimInvariants` → `[]` on each (weak evidence about `lean`, see Open)
  - `node scripts/drt-mutation.mjs --jobs 6 --out .tmp/mut-exit.json` → exit 0, `600 mutants: killed 413 (4 by the nightly profile), survived 0, equivalent 9, uncompared 171, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %, kill rate 70.12 %`; `cmp` with the committed report → identical
  - `node .tasks/tracker.mjs` → exit 0 on `main` (primary checkout, read-only); exit 1 on this branch only for the stale tracker (§5). B1 and C06.1 to C06.14 `closed`
  - `pnpm check` → deferred to §9 step 5 (solo: an epic exit)
- Also run: `pnpm ts-lean drt --profile pr --jobs 4` → exit 0, `pr.json` cmp-identical to committed; `pnpm vitest run packages/smt` → 19 files, 271 passed; the seven ledger test files → 331 passed; `node scripts/check-report-claims.mjs` → ok
- Cheap gates (rebased on `main` 66b233ecc, plan-only commits since the measurement): `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan.mjs` → 0 (762 valid); `--touches-diff T-RUN-EXIT` → 3 paths, all inside; check-steps 10 and 86 → ok; `npx vitest run tests/check-plan.test.ts` → 219 passed. No package is touched, so no package suite is required.
- Baseline-only: n/a (no full check by the implementer, §7)
- Probes: no implementation, so no implementer mutations. Audit control: `lean` deleted from the bench report's REFUTED rows → the jq count reports 5 missing (it can fail), `claimInvariants` still `[]`
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: `.tasks/reports/RUN-exit.md`
- Deviations:
  1. `WORKER_SOURCE`: the second match is `EFFECT_WORKER_SOURCE` (T-P5-03c), a text fragment spliced into the one worker (`tsrunner.ts:247`); `\bWORKER_SOURCE\b` matches one file and there is one `new Worker(` in `packages`. The reviewer should accept or reject this reading.
  2. D-06's "smt test time drops" is not shown by measurement (T-RUN-02: 7.4 s before, 7.7 s after, with more tests). Not an acceptance line here; recorded in report §8.
  3. The analyze, vitest and `drt pr` commands ran while the mutation run was in its long tail (§14 asks for one heavy command per worktree); the long commands were not timing-sensitive and nothing failed.
  4. The nightly DRT profile was not re-run; report §8 cites the T-RUN-01 and T-RUN-03 handoffs.
- Open: **T-PS-26** filed (66b233ecc; T-PS-EXIT depends on it): `claimInvariants` accepts a REFUTED row with no Lean side. **T-TRK-44** filed earlier (2f82b02a8).
- Next: reviewer, solo. §9 step 2 makes an epic exit re-run the full `drt-mutation` command: about 2 h 15 min at `--jobs 6`, with long silent stretches (the `iterative-role-names` and `volume-quote` mutants loop until each case times out).

### 2026-12-22T03:08Z · wf121-rev-T-RUN-EXIT · review → done
- Verdict: APPROVED, `train: solo` (epic exit). The diff is three files, all inside touches; no tracker edit; no code. The report's facts were re-checked against the tree (ledger files exist, 14 RUN tasks `done`, T-RUN-02 timings, T-RUN-01/03 nightly `cmp` lines, one `new Worker(`).
- Acceptance, re-run on f720ac771:
  - `npx vitest run` over `analyze-bigint`, `tsrunner.property` and `drt-post-state` → exit 0, 3 files, 10 passed; repeated after the first rebase, same result
  - `rg` deletion patterns → no match; `rg -c 'WORKER_SOURCE' packages/drt/src` → two files (Deviation 1); `packages/smt/package.json` → `@ts-lean/tsir`, `z3-solver` only
  - `analyze` corpus, `--bench`, `--project` → exit 0 each, byte-identical to the implementer's reports. Own row walker (not the implementer's jq): 1, 5 and 2 REFUTED rows, all `agree`, 0 without a valid `lean`; `claimInvariants` → `[]` on each. Repeated on the rebased tree: same counts
  - `node scripts/drt-mutation.mjs --jobs 6` → exit 0 (22:57Z to 01:11Z, full command, epic exit): 600 mutants, killed 413 (4 nightly), survived 0, equivalent 9, uncompared 171, outside-only 5, unreachable 2, errors 0; score 100 %, kill rate 70.12 %; `cmp` with the committed report → identical
  - `node .tasks/tracker.mjs` → exit 0 on `main`; stale-tracker error only on the branch (§5). B1 and C06.1 to C06.14 `closed`
  - `pnpm check` (once, solo, on 6a954634c, base fb7907c3e, 01:20Z to 03:02Z) → exit 0, "all steps passed"; 17625 passed, 3 failed, all three the KNOWN-FAILURE `evaluate-decision.differential` tests
- Baseline-only: yes
- Main moved twice:
  - during the mutation run, T-PIPE-11 changed `scripts/drt-mutation.mjs` (`buildTree` only: lake through the port; mutants, equivalence register and scoring unchanged). After the rebase `--list` is byte-identical, `--check-fresh` ok, and 40 mutants (all 15 `post-*` plus 25 by sha256, slow families left out) → exit 0, 0 disagreements with the full run. The full command was not repeated on the new script.
  - during the full check, T-P6-59 (cli `verify`, census). After the rebase: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, `--check-fresh`, `check-registries`/`check-links`/`check-ccr` → 0; `npx vitest run packages/cli` → 42 files, 931 passed; `census-generality`, `check-plan`, `drt-mutation-fresh` tests → pass. The full check was not repeated.
- Probes: 7 hand-applied mutants at the seams this gate vouches for, 7 killed, 0 survivors: stack overflow confirms → `replay-target`; skipped Lean side read as agree → `analyze-bigint`; divergence read as agree → `replay-target`; post-state never differs → `drt-post-state`; missing post-state agrees → `compare`; worker's pre-reply macrotask dropped → `tsrunner`; smt `outside` confirms → `replay-rules`. T-PS-26 reproduced independently: `lean` stripped from every REFUTED row, `claimInvariants` still `[]`.
- Regenerated artifacts: unchanged (R4: none listed)
- Flakes: none
- Deviations judged:
  1. `WORKER_SOURCE` in two files: **accepted**. `EFFECT_WORKER_SOURCE` is a fragment spliced at `tsrunner.ts:247`; there is one worker program and one constructor call, which is what D-06 asks for. The literal criterion does not hold and the report says so.
  2. smt test time not shown to drop: accepted. Exit-gate item 5 of the epic README is therefore **not demonstrated**; it is not an acceptance line, and the report records it openly.
  3. Short commands during the mutation run: accepted (reports reproduced byte-identical).
  4. Nightly DRT profile not re-run: accepted; not an acceptance line, cited handoffs verified.
- Open: T-PS-26, T-TRK-44 (both filed).
