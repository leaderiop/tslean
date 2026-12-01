---
id: T-VAL-EXIT
title: "Close VAL: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: VAL
lane: process
status: in-progress
owner: wf31-impl-T-VAL-EXIT
claimed_at: 2026-12-01T21:48:58Z
size: S
priority: normal
depends_on: [T-VAL-01, T-VAL-02, T-VAL-03, T-VAL-04, T-VAL-05, T-VAL-06, T-VAL-07, T-VAL-08, T-VAL-09]
human_gate: null
touches:
  - ".tasks/reports/VAL-exit.md"
  - ".plan/GLOSSARY.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: null
decision: [D-04, D-09, D-10]
findings: []
fulfils: []
relates: [T-P4-EXIT]
---

# T-VAL-EXIT — Close VAL: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal

Every VAL task is done. D-04's Verification section is measured on `main`, and so is D-10's "one alias resolver" claim for the value path. The deletion check proves with `rg` that every workaround, walker and duplicate the epic removes is gone. The replaced tests are gone and the interface tests exist.

The new domain terms are appended to `.plan/GLOSSARY.md`: **value form**, **ValueCodec**, **canonical wire**, and the **tsl-value/0 version policy**. `.tasks/reports/VAL-exit.md` records every measurement.

Per D-01 §3, T-TRK-01 makes T-P4-EXIT (ADR-EL-014 acceptance) wait for this task, because the canonical encoding must round-trip before the ADR is accepted.

## Why

- D-01 §6: every epic ends with an exit task that measures its decision's Verification section.
- ADR-EL-014 names `tsl-value/0` as the translation-validation encoding. This exit is the evidence that the encoding is unambiguous and has one owner.

## Findings addressed

None directly. The exit verifies that C04.1–C04.7 are closed. The tracker's §5 shows each finding "closed" once its closing tasks are done.

## Decision

- **D-04 Verification:** the probes as regression tests, the grep gates, the gates, and the metrics.
- **D-10 §1:** one declaration lens, which VAL consumes.
- **D-01 §6:** the exit-task duties.

## Read first

- `.tasks/decisions/D-04-tsl-value-codec.md`, Verification.
- `.tasks/epics/VAL/README.md`, Exit gate.
- The handoff logs of T-BUG-03 and T-VAL-01…06: the baselines recorded there (TSL-E509 counts, oracle entries, PROVEN counts, the mutation score, the census).

## Deliverables

- **`.tasks/reports/VAL-exit.md`**, with:
  - the commit measured (`git rev-parse HEAD`);
  - each command and its result, in the order of the acceptance criteria below;
  - the metric table: TSL-E509 refusals (corpus, census) before and after, oracle entries before and after, PROVEN before and after, DRT `pr`/nightly case counts, and the mutation score;
  - the test-replacement ledger: every deleted test file or case, with the interface test that replaced it;
  - residual risks, if any, with the owning task.
- **`.plan/GLOSSARY.md`** gains four terms, appended in alphabetical position (plain words first, then the precise meaning, as the file does):
  - **Canonical wire (tsl-value/0)**;
  - **Value form**;
  - **ValueCodec**;
  - **tsl-value version policy**.

## Instructions

1. Check that every VAL task is `done` and that T-BUG-03 is `done`, since it is part of the VAL story: `node .tasks/tracker.mjs` §8.
2. Run each acceptance command on a clean checkout of `main` (a worktree) and paste the results into the report.
3. Run the census if the qadi checkout is available: `node scripts/tsl-census.mjs --translate --out /tmp/census`. Record the TSL-E509 count; do not commit it (T-VAL-05 owns `qadi-e2e.json`).
4. Build the test-replacement ledger from the "Tests replaced" sections of T-VAL-01…06, checking each file on `main`.
5. Append the glossary terms. The file is append-only for this purpose (D-01 §6): keep both entries on a rebase conflict.
6. Run `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:** none (an exit task writes no code).
- **Deleted as waste:** none.
- **Kept unchanged (regression guards):** everything; the exit only measures.

## Acceptance criteria

- [ ] Probes pass: `pnpm vitest run packages/tsir/test/value.codec.test.ts packages/tsir/test/value.property.test.ts packages/tsir/test/value.test.ts` → green (sentinel round trip, Map/Set encoding, option-of-union decode, alias record order, P1, P2, P3, the reject list, committed artifacts)
- [ ] Lean side: `lake build TsLean.Tests.Value TsLean.Tests.Oracle` → exit 0
- [ ] Deletion check: `rg -n 'SENTINEL_SPELLINGS|unambiguous|retype|encodingInhabits|tslValueEncoder|ValueTypeContext|stringTyped|sentinelText|UNITS_CACHE|encodeValue|decodeValue' packages/*/src` → no match
- [ ] `rg -n 'k: "utf16"|k === "utf16"' packages --glob '!packages/tsir/src/value.ts'` → no match; `rg -n '\.utf16' lean/TsLean` → no match
- [ ] `rg -n 'resolveAlias|function numLiteral|function leanStr' packages/translate/src` → no match
- [ ] `rg -n 'decl\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → no match outside `packages/tsir/src/decls.ts` (one alias walker on the value path)
- [ ] Gates: `pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"` → 0 divergences, 0 harness failures; `pnpm ts-lean drt --profile nightly --jobs 8 --out "$(mktemp -d)"` → ≥ 10⁶ cases, 0 divergences, 0 harness failures
- [ ] `node scripts/gen-corpus-lean.mjs --check` twice → byte-identical
- [ ] Metrics recorded: TSL-E509 dropped or stayed, oracle entries rose or stayed, PROVEN did not drop (else the report names the regression and the exit fails)
- [ ] `.tasks/reports/VAL-exit.md` written; four glossary terms appended
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (§5 shows C04.1–C04.7 closed)

## Pitfalls

- **Measure `main`, not a branch.** The exit reports the merged state.
- **A failing metric is a finding, not something to waive.** File a task and leave the exit open (PROTOCOL §10), or have the human owner waive it per PROTOCOL §13.

## Out of scope

- Accepting ADR-EL-014: T-P4-EXIT does that, after this task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-VAL-EXIT-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.
