---
id: T-TRK-44
title: "Record the DRT mutation report (`.reports/tsl/drt/mutation.json`, generator `scripts/drt-mutation.mjs`, gate check-step 86) in the D-11 regenerated class, or rule it out, by a superseding decision"
phase: TRK
lane: process
status: in-progress
owner: wf122-impl-T-TRK-44
claimed_at: 2026-12-22T03:10Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - ".tasks/decisions/D-22-drt-mutation-report-class.md"
  - "scripts/check-plan.mjs"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
  - ".tasks/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: null
decision: [D-11, D-14]
findings: [T44]
fulfils: []
relates: [T-RUN-07, T-RUN-EXIT, T-TRK-40, T-P4-28]
---

# T-TRK-44 — Record the DRT mutation report in the regenerated class, or rule it out (superseding decision)

> **Filed 2026-12-21 under PROTOCOL §6 step 5** by `wf120-impl-T-RUN-EXIT` on `main`, carrying the open item of T-RUN-07 (implementer and reviewer handoffs, "Open (for a planner)"). **Checked first (V8/V10):** `scripts/check-plan.mjs`, `tests/check-plan.test.ts` and `.plan/PROTOCOL.md` are listed by the open tasks T-TRK-10, T-TRK-20 and T-TRK-21 (all `todo`); T-TRK-10 gains a `depends_on` edge on this task in the filing commit, and T-TRK-20 and T-TRK-21 already depend on T-TRK-10. `.tasks/README.md` is listed by T-TRK-10 only. No `claimed`, `in-progress` or `review` task lists any of the five paths. T-TRK-EXIT depends on this task. It does not block T-RUN-EXIT (the RUN gate measures the report; this task only classifies it).

## Goal
A decision `D-22` says whether `.reports/tsl/drt/mutation.json` is a D-11 regenerated artifact. If it is, the report joins `REGENERATED` in `scripts/check-plan.mjs`, PROTOCOL §8's table and the `.tasks/README.md` regenerated row, with generator `node scripts/drt-mutation.mjs --jobs 3` and staleness gate check-step 86 (`--check-fresh`). If it is not, D-22 says why and what rule a corpus-text change follows instead.

## Why
- T-RUN-07 added check-step 86 (`scripts/check-steps/86-drt-mutation-fresh.mjs`, `node scripts/drt-mutation.mjs --check-fresh`). Since its merge (82708ab17), any change to the corpus text (`lean/TsLeanCorpus/Apps/**`, or the sources of the synthetic backward program `packages/cli/test/support/drt-post-state-program.ts`) fails `pnpm check` until the report is regenerated (about 4 h per run on this machine at `--jobs 3`).
- The report is not in D-11's closed class, so §3 rule 4 treats it as an ordinary exclusive file, and R1 to R5 (list it, name the generator, the reviewer regenerates after rebase) do not apply to it. D-11 is closed: a new entry needs a superseding decision, as D-14 was for the generality census (T-TRK-40). T-RUN-07 could not record it (PROTOCOL and D-11 were outside its touches) and asked a planner to.
- The class conditions need a ruling, not a copy: the report is a deterministic function of committed inputs (two runs `cmp`-identical, T-RUN-07 and T-RUN-EXIT) and its generator runs offline in the repo, but step 86 compares only the corpus hash, not the report bytes, and the generator costs hours, not seconds. D-11 R4 (the reviewer regenerates after a rebase) would then put a 4 h run on every rebase that changes the corpus text.

## Findings addressed
- T44 (new): closed in full.

## Decision
- D-11 (the regenerated class; closed, entries only by a superseding decision) and D-14 (the precedent: a report enters the class only in the change that adds its gate). This task writes D-22.

## Read first
- `.tasks/epics/RUN/tasks/T-RUN-07-regenerate-drt-mutation-report.md`: Deliverables ("Policy this introduces"), the implementer's "Policy for the human / a planner" and the reviewer's "Open" lines.
- `.tasks/decisions/D-11-regenerated-artifacts.md`, `.tasks/decisions/D-14-shared-generated-reports.md`.
- `scripts/check-plan.mjs` `REGENERATED`; `tests/check-plan.test.ts` "lists exactly the seven regenerated globs of D-11 and D-14 and names each glob and generator in §8".
- `.plan/PROTOCOL.md` §8 "Regenerated artifacts" and §9 step 2 "DRT mutation sampling"; `scripts/check-steps/86-drt-mutation-fresh.mjs`.

## Deliverables
- `.tasks/decisions/D-22-drt-mutation-report-class.md`: the ruling, decided by the agent panel on the owner's behalf (standing instruction, 2026-12-02), with the options weighed (join the class with R4 relaxed to "the train or a dedicated job regenerates"; stay exclusive with a `depends_on` rule for corpus-text tasks; step 86 a warning outside a nightly profile, T-RUN-07's recorded fallback).
- If the ruling admits the report: the `REGENERATED` entry, the test row updated to eight globs, the PROTOCOL §8 table row (generator, gate), and the `.tasks/README.md` regenerated-artifacts row.
- If it does not: the PROTOCOL §8 note naming the report as exclusive and the rule a corpus-text task follows.

## Instructions
1. Write D-22 first (status Decided, with the panel record), then make the code and the documents say the same.
2. `node scripts/check-plan.mjs` and `npx vitest run tests/check-plan.test.ts` exit 0.

## Tests replaced (deleted / moved)
- **New at the interface:** none, or the updated `REGENERATED` row of `tests/check-plan.test.ts`.
- **Deleted:** none. **Kept unchanged:** `tests/drt-mutation-fresh.test.ts` and check-step 86.

## Acceptance criteria
- [ ] `.tasks/decisions/D-22-drt-mutation-report-class.md` exists, is Decided, and names the report, its generator and check-step 86
- [ ] `node scripts/check-plan.mjs` exits 0; `npx vitest run tests/check-plan.test.ts` exits 0
- [ ] PROTOCOL §8 and `.tasks/README.md` agree with D-22 (`rg -n 'drt/mutation.json' .plan/PROTOCOL.md .tasks/README.md`)
- [ ] `pnpm check` exits 0 (§7 exception (a): the diff touches `scripts/**`)

## Pitfalls
- Do not change `scripts/drt-mutation.mjs`, the report or check-step 86 here.
- Do not soften step 86 without D-22 saying so.

## Out of scope
- Regenerating the report.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
