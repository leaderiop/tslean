---
id: D-14
title: "Which shared generated reports (the generality census, the qadi census, the DRT PR pin) join the D-11 regenerated-artifact class, so that the tasks listing them stop serialising on them?"
status: decided
decided_by: human owner (approved 2026-12-01 to treat shared generated reports as non-exclusive; the admission test and its outcome below were recorded by wf-plan-touches)
date: 2026-12-01
epics: [TRK]
adrs: [ADR-EL-013]
reopens: ["D-11 Decision, 'Not in the class': `.reports/tsl/census/**` (for `.reports/tsl/census/generality/**` only)"]
human_gate: null
---

# D-14 — Shared generated reports: the generality census joins the D-11 class, behind its own staleness gate

> Supersedes D-11's closed list for **one** glob, `.reports/tsl/census/generality/**`, and only from the change that adds its `pnpm check` gate ([T-TRK-40](../epics/TRK/tasks/T-TRK-40-generality-census-staleness-gate-and-regenerated-class.md)). Every other D-11 rule (R1 to R5, the closed class, the reviewer's regeneration after rebase) is unchanged.

## Question

On 2026-12-01, 110 tasks were `todo`. 23 of them list `.reports/tsl/census/generality/**` in `touches`. 10 list `.reports/tsl/drt/pr.json`, one lists `.reports/tsl/census/**` and one lists `.reports/tsl/census/qadi.json`. Under PROTOCOL §3 rule 4, two of these tasks cannot be claimed together, even when they share no source file. The owner approved (2026-12-01) treating shared generated reports as non-exclusive. This decision applies D-11's admission test to each report, so that only reports that meet it lose their exclusivity.

## Constraints

- D-11's three conditions stay the test for every report:
  1. a pure, deterministic function of committed inputs;
  2. produced by an in-repo generator that runs offline, needs no external checkout, and fits `pnpm check`'s budget;
  3. a `pnpm check` gate that fails when the report is stale.
- The class stays closed. Each admission is named here. A report that fails a condition stays exclusive, whatever the parallelism cost.
- PROTOCOL §11.4: a gate is never weakened to admit a file.

## Findings (measured on `main` @ 19253f1f, 2026-12-01)

| Report | 1. Deterministic, committed inputs | 2. Offline in-repo generator | 3. `pnpm check` staleness gate | Verdict |
|---|---|---|---|---|
| `.reports/tsl/census/generality/{census.json,report.md}` | **yes**. `generalityCensusFiles` run twice in one process gave byte-identical files. The generator's contract (`scripts/tsl-census-generality.mjs` header) is "canonical, no clock and no absolute path". The input is `fixtures/generality/**` (vendored and committed) plus this repository's code. | **yes**. `node scripts/tsl-census.mjs --corpus generality`; `--check` takes 3.7 s wall at load 16 | **no**. No `scripts/check-steps/*` module runs `--check`. The committed files are already **stale** on `main`: `--check` exits 1 for both files, and `census.json` differs from a fresh run in 191 diff lines (for example zod `declarations` 304 committed against 302 regenerated) | admitted once T-TRK-40 adds the gate |
| `.reports/tsl/census/qadi.json`, `qadi-e2e.json` | no. The input is the external `../qadi` object database. T-TRK-29 pins one commit, but the sources stay outside this repository. | no. It needs the qadi checkout, and check-step 71 skips without one. `qadi-e2e.json` also needs a Lean build. | partial (check-step 71, skipped without qadi) | stays exclusive |
| `.reports/tsl/drt/pr.json` | **no**. Lean-side per-call timeouts (`timeoutMs: 5000`, wall clock) are recorded as `outside` `div?` outcomes (`packages/drt/src/compare.ts:419`), so the counts can depend on machine load. Today's pin happens to hold no `div?` (outside: `fail:nonIntegral` 1526, `fail:unsafeNumber` 623, `none:external` 800). | partial. It needs the `tsl-oracle` Lean build. | partial. Check-step 80 and `drt-gate.test.ts` ("the committed pin is fresh") hold module hashes and outside-count **rises**. A fall, or a Lean-only change that leaves TSIR as it is, passes with a stale pin. T-P4-14 decision (3) made it a ratchet on purpose. | stays exclusive |

## Decision

1. **`.reports/tsl/census/generality/**` becomes a regenerated artifact.** It enters `REGENERATED` (`scripts/check-plan.mjs`) and PROTOCOL §8's table with:
   - generator `node scripts/tsl-census.mjs --corpus generality`;
   - gate check-step `88-census-generality-fresh` (`--check`).

   The entry lands **in the same change** as the gate (T-TRK-40), never before. Until that change merges, the glob stays exclusive.
2. **The qadi census files and `.reports/tsl/drt/pr.json` stay outside the class.** Each would need its own superseding decision:
   - **qadi**: committed inputs (a vendored snapshot, not an export of `../qadi`) plus a gate that cannot skip;
   - **`pr.json`**: a report with no wall-clock-dependent outcome (a deterministic budget in place of the per-call timeout), plus a gate that compares a fresh run with the pin byte for byte rather than as a ratchet.

   Neither is filed here. Both are design changes to the census and the DRT, beyond this decision.
3. **Ordering of regeneration (R4).** The generality census reads the generality corpus, not the TSIR goldens, the Lean corpus or the digest. A reviewer regenerates it after those generators, last, on the rebased tree.
4. **R2 (acceptance) for the open tasks that list the glob.** Each such task carries the acceptance line ``node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)``. The line is added under the §5 lock, as a plan commit on `main`, by the agent that merges T-TRK-40, to every task in a non-active state, and through its owner (§6.3) to an active one.

## Rationale

The generality census already meets conditions 1 and 2, and it is cheap (under 4 s). What it lacks is the gate, and the stale committed copy shows that the lack is real: nothing noticed when it drifted. Adding the gate fixes that drift whatever happens to the ordering rule. The admission then removes 23 tasks' worth of serialisation. Those tasks still order themselves on the source files they share (`packages/front/src/types.ts`, `packages/front/src/lower/expr.ts`), which is the honest constraint.

`pr.json` is different. Its gate is a ratchet by design (EL-COMP-009 §8.6), and a load-dependent outcome can enter it. Making it non-exclusive without a byte-level gate would let two merged re-pins silently drop each other's counts.

## Consequences for the plan

- File T-TRK-40 (priority critical-path: it unblocks parallelism, and its gate catches a stale census that today no gate sees). It depends on T-TRK-39 (claimed; PROTOCOL.md) and on T-P6-01b (claimed; it changes the census's input). T-TRK-10 gains a `depends_on` edge on T-TRK-40, so the three tasks sharing `scripts/check-plan.mjs`, `tests/check-plan.test.ts` and `.plan/PROTOCOL.md` are ordered (T-TRK-20 and T-TRK-21 follow T-TRK-10).
- Finding T40 in `.tasks/FINDINGS.md`. T-TRK-EXIT depends on T-TRK-40.

## Verification

- After T-TRK-40: `node scripts/tsl-census.mjs --corpus generality --check` exits 0 on `main`, and check-step 88 fails on a one-byte edit of either census file.
- `tests/check-plan.test.ts` lists the seven regenerated globs and finds each one in PROTOCOL §8.
- `.tasks/TRACKER.md` §10 lists `.reports/tsl/census/generality/**` with its open tasks. `node scripts/check-plan.mjs` reports no V8/V9/V10 finding whose only shared path is that glob.

## Open risks

| Risk | Mitigation |
|---|---|
| The census becomes slow (a larger re-admitted corpus, T-P6-01b, D-13). | T-TRK-40 measures the gate's wall time on the corpus T-P6-01b lands. Above 60 s, it stops and reports under PROTOCOL §10 instead of admitting the glob. |
| Two merged tasks each regenerate the census against their own base. | R4: the reviewer regenerates it on the rebased tree, and the gate fails on any byte the generator does not reproduce (R5). |
