---
id: T-PS-26
title: "claimInvariants refuses an smt-analyze/4 REFUTED or unconfirmed row whose Lean side (`lean`) is missing or malformed, so the ADR-EL-015 audit is enforced and not only measured"
phase: PS
lane: smt
status: done
owner: wf122-impl-T-PS-26
claimed_at: 2026-12-22T03:09Z
size: S
priority: normal
depends_on: [T-PS-25]
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/report.test.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: null
---

# T-PS-26 — claimInvariants checks the Lean side of a counterexample row

> **Filed 2026-12-21 under PROTOCOL §6 step 5** by `wf121-impl-T-RUN-EXIT` on `main`, from a negative control of the T-RUN-EXIT audit. **Checked first:** no `claimed`, `in-progress` or `review` task lists any path in `touches`; T-P6-59 (`todo`) lists `packages/cli/src/**`, so whichever is claimed second waits (§3 rule 4). T-PS-EXIT (which accepts ADR-EL-015) depends on this task. It does not block T-RUN-EXIT: every report the CLI writes today carries the field (0 missing in the audit); only the check is missing.

## Goal
Spec 010 §7 says every REFUTED and unconfirmed row of an `smt-analyze/4` report carries `lean`, the `LeanReplay` of the reported attempt. `claimInvariants` reports a located violation when such a row (in `functions` or `bench.entries`) has no `lean`, or one that is not a well-formed `LeanReplay`: `agree`, `diverge` (`kind`, `ts`, `lean`), `outside` (`reason`), `harness` (`detail`) or `skipped` (a non-empty `reason`).

## Why (reproduced)
On `main` 2f82b02a8:

```sh
pnpm ts-lean analyze --bench --out .tmp/b.json
jq '(.. | objects | select(.verdict=="REFUTED")) |= del(.lean)' .tmp/b.json > .tmp/ctl.json
node --experimental-strip-types --input-type=module -e 'import {claimInvariants} from "./packages/cli/src/claims.ts"; import fs from "node:fs"; console.log(JSON.stringify(claimInvariants(JSON.parse(fs.readFileSync(".tmp/ctl.json","utf8")))))'
```

Observed: `[]`, for the bench, corpus and `--project` reports; also `[]` with `lean: {"k":"nonsense"}` (tried on the `--project` report). The corpus mode of `scripts/check-report-claims.mjs` (check-step 90) asks for `lean.k = agree` on the intended refutation, so the corpus gate would notice; a `--project` or `--bench` report has no such guard. A replay that silently stopped asking the Lean oracle would pass the report's own self-check.

## Read first
- `spec/components/010-*.md` §7 ("The report (`smt-analyze/4`)"); `packages/smt/src/replay-target.ts` `LeanReplay`
- `packages/cli/src/claims.ts` `replayStatusViolations`, `benchViolations`, the analyze-report row loop, and the `tsl-claims/0` check of `oracle[i].lean` (the shape test to reuse)
- T-PS-25 handoff: the judges check recorded facts, they do not authenticate them

## Deliverables
- `packages/cli/src/claims.ts`: one shape check of `lean`, used for function rows and bench entries.
- `packages/cli/test/claims.test.ts`: a missing `lean` and each malformed variant is a located violation; each well-formed variant is accepted. Fixture rows without `lean` (here and in `report.test.ts`) gain one.

## Instructions
1. Write the failing rows first, then the check.
2. If the spec allows a REFUTED or unconfirmed row without `lean` in some mode, stop and report it (§10): spec 010 §7 states no exception, and `--lean-replay off` records `skipped` with its reason.

## Acceptance criteria
- [x] the probe above prints one violation per tampered row, naming the row; the untampered report prints `[]`
- [x] `npx vitest run packages/cli` → exit 0
- [x] `node scripts/check-report-claims.mjs` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- No format change: `smt-analyze/4` stays (D-10 §8).
- The Lean side never changes a level: this is a shape violation, not a re-judgement.

## Out of scope
- Authenticating the recorded facts (T-PS-25). The ADR-EL-015 flip (T-PS-EXIT).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T03:32Z · wf122-impl-T-PS-26 · in-progress → review
- Did: `packages/cli/src/claims.ts` gains `leanReplayProblem` (the one shape check) and `leanSideViolations` (which rows need it), called for the function rows and the bench entries. A REFUTED or unconfirmed one without `lean`, or with a malformed one, is one located violation; no level changes. `claims.test.ts`: new "the Lean side of a counterexample row (T-PS-26)" block (5 well-formed and 14 missing/malformed values, each at both places and both verdicts; the combined report). Fixture rows without `lean` gained one there and in `report.test.ts`. The rejection tests were red (5 failed) before the check existed.
- Acceptance:
  - probe (the *Why* commands; the tamper filter also selects `unconfirmed`), on fresh reports with the real oracle: untampered bench, `--project packages/cli/test/fixtures/analyze-lean-replay/tsconfig.json` and corpus → `[]` each. `lean` deleted → bench 5 (`functions[163]` and the four bench entries), project 2, corpus 1 violation(s), one per tampered row (`functions[163]: REFUTED without its Lean side (lean)`; a bench entry also names `v:bench.ts#<fn>`). `lean: {"k":"nonsense"}` → the same rows and counts
  - `npx vitest run packages/cli` → exit 0, 42 files, 941 passed
  - `node scripts/check-report-claims.mjs` → exit 0 (409 declarations, 1 intended refutation)
  - `pnpm check` exits 0 → deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-PS-26` → 0 (4 paths, all inside); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 90-report-claims` → 0
- Tree: 8a07034a4aa373a0f16a00b0c931729c68ce5d89 (the implementation commit); base bdf53ab5c01c0b1dfae9279ba1261997fbc49731
- Baseline-only: not measured (no full check run by the implementer; the touched package has no failure)
- Probes: 18 hand-applied mutants, 18 killed, 0 survivors, by `npx vitest run packages/cli/test/claims.test.ts`. In the T-PS-26 block, "missing or malformed" kills: {k}-record guard removed; non-object guard dropped; diverge `kind` / `ts` / `lean` each unchecked; outside reason unchecked; harness detail unchecked; skipped reason type unchecked; skipped reason may be empty; unknown `k` accepted; REFUTED exempt; unconfirmed exempt; missing `lean` accepted; problem ignored; bench call removed; row call removed. "every well-formed LeanReplay passes" kills: `agree` refused. "accepts a consistent document" kills: verdict guard removed (BOUNDED/unknown rows asked for a `lean`)
- Regenerated artifacts: unchanged (none is an input or output of the diff)
- Hubs: none
- Flakes: none
- Evidence: none committed (the probe reports are scratch)
- Deviations: 1. The `oracle[i].lean` check of `tsl-claims/0` was left as it is, not moved onto the shared function: that document is `ts-lean report`'s own output, so refusing an unknown `k` there would turn a malformed smt input into "internal error … nothing written" instead of a written report whose verdict fails with `smt input: functions[i]: …` (tested). It therefore still accepts an unknown `k`, and `outside`/`skipped` without a reason; the report's verdict is already `fail` in those cases.
- Open: as before this task, a `diverge` or `harness` smt row missing its fields makes `ts-lean report` stop with that internal error; not changed and not filed.
- Next: a function row's violation locates it by index (`functions[i]`), like every other function-row message.

### 2026-12-22T03:46Z · wf122-rev-T-PS-26 · review → review (approved (train))
- Did (§9 steps 1-5): diff read against Deliverables / Out of scope / Pitfalls: one shape check, called for function rows and bench entries; no format, level or spec change; every producer path in `analyze.ts` writes `lean` with a replayed row. Tracker diff vs `main` empty; `--touches-diff T-PS-26` → 4 paths, all inside. Rebased onto `main` 506196ac3 (plan commits only, clean) before the runs below.
- Acceptance (rebased tree):
  - probe, on fresh reports with the real oracle: untampered bench / `--project` / corpus → `[]` each; `lean` deleted, `{"k":"nonsense"}`, `skipped` with an empty reason, and an array, on every REFUTED or unconfirmed row → 5 / 2 / 1 violations each (one per tampered row, naming it)
  - `npx vitest run packages/cli` → exit 0, 42 files, 941 passed
  - `node scripts/check-report-claims.mjs` → exit 0 (409 declarations, 1 intended refutation)
  - `pnpm check` exits 0 → left to the merge train (§9.1)
- Tree: 477ef8db77474d6c9fd748eda0866b17fd283035; base 506196ac3f21cb3a5202f93a5507bf137cdb21ad
- Baseline-only: not measured (no full run by the reviewer; no failure in the pre-merge gate)
- Probes: 19 hand-applied mutants of `claims.ts` against `claims.test.ts`: 17 killed, 2 survivors, both accepted. (a) "a function row is asked for `lean` only when it has a `replayStatus`": no test has a counterexample row with neither field; the code does refuse it, and the CLI always writes both. (b) "`outside` with an empty reason refused": the task asks for a non-empty reason only of `skipped`, so neither behaviour is specified.
- Pre-merge gate (rebased tree): `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `check-plan` → 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 90-report-claims` → 0; `features/ts_lean_analyze.steps.test.ts` → 6 passed; whole `packages/tsir` plus the train-bounce guards (vitest-projects, mutation-scope, t-p5-08-adapter-boundary, translate sourcemap, front adapter-effect) → exit 0, 41 files, 2211 passed
- Regenerated artifacts: none listed; R4 has nothing to regenerate
- Flakes: none
- Evidence: none committed (scratch reports)
- Deviations: 1 (the `oracle[i].lean` check of `tsl-claims/0` left as it is) accepted, reproduced with `combineClaims`: an unknown `k`, or `outside`/`skipped` without a reason, gives a report whose verdict is `fail` with the `smt input` violation and which passes its own self-check; refusing it there would stop the write. 2 (a `diverge` or `harness` row missing its fields fails that self-check, so `ts-lean report` writes nothing) confirmed, and the same with `main`'s `claims.ts`: pre-existing, exit 1 either way, not a bounce.
- Open: deviation 2 is not filed as a task.
- Verdict: approved (train)
- Next: the train runs the full gate.

train: ready

### 2026-12-22T05:17Z · wf122-train-1 · review → done (merge train §9.1)
- full gate: train wf122-train-1, `pnpm check` → exit 0 (99 steps passed; ratchet: 17657 tests, 0 unexpected failures, 3 known failures still failing)
- Stack: T-P6-78, T-PS-26 on `main` a6443ee17; gated commit 17641fdcf. Both rebased without conflict; only task-file commits follow the gated tree. R4: neither task lists a regenerated artifact.
- Flakes: this was the train's second full run. The first (same code, base 506196ac3) exited 1 at check-step 68, before steps 70 to 90 and vitest ran: `packages/front/test/lower-panic.test.ts` "panic: typeOfSymbol" was over its time budget, 25825 ms against 24141 ms allowed in the step's own rerun (load 28.94). The train changes no file of `packages/front`. Re-run alone (§11.10): 14528 ms on the stack (load 23.8), 17223 ms on `main` a6443ee17 (load 24.2), both within 20020 ms. The second run judged 14064 tests, 0 over budget.
