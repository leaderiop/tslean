---
id: T-PS-25
title: "smt-analyze/4 rows: the replay-confirmation fact is the row's own verdict word, so a row relabelled unconfirmed → REFUTED (summary re-summed) passes claimInvariants and ts-lean report headlines it REFUTED (INV-EL-011: no level from a producer's own label)"
phase: PS
lane: smt
status: review
owner: wf43-impl-T-PS-25
claimed_at: 2026-12-10T22:02:47Z
size: M
priority: normal
depends_on: [T-PS-24]
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/report.test.ts"
  - "spec/invariants.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-286
---

# T-PS-25 — smt-analyze rows: confirmation is read from the verdict word

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-24](T-PS-24-analyze-claim-scenarios.md) (its fixture `fixtures/analyze-claims/` and BDD-S51 are the probe's input)
> **Unblocks:** [T-PS-EXIT](T-PS-EXIT-ps-exit.md)
> **Found by:** wf17-impl-T-PS-24 (observation (a) of its handoff), filed under PROTOCOL §6 step 5 after review finding F2 of wf17-rev-T-PS-24, 2026-12-01. **Checked first:** no claimed, in-progress or in-review task lists any path in `touches`; T-P5-12 (`todo`) also lists `packages/cli/src/claims.ts`, so whichever is claimed second waits (§3 rule 4).

## Goal

INV-EL-011 says every recorded claim level is re-derived from the evidence the document records and "no level is derived from a producer's own label". For an `smt-analyze/4` row that is not true today: `rowEvidence` (`packages/cli/src/claims.ts`, the `REFUTED`/`unconfirmed` case) builds the replay record with `confirmed: row.verdict === "REFUTED"`, so the confirmation fact IS the verdict word. Either the row records a confirmation fact independent of its level (and the judge reads it), or INV-EL-011 states the limit explicitly. The decision is the task's, recorded in the handoff and the spec.

## Why (reproduced)

On `main` + T-PS-24, from a worktree (the probe is throwaway):

```sh
node --experimental-strip-types packages/cli/src/main.ts analyze --project fixtures/analyze-claims/tsconfig.json --out .tmp/a.json --lean-replay off
node -e 'const fs=require("fs");const d=JSON.parse(fs.readFileSync(".tmp/a.json"));const r=d.functions.find(r=>r.fn==="squareIsNonNegative"&&(r.query??"spec")==="spec");r.verdict="REFUTED";d.summary.refuted++;d.summary.unconfirmed--;d.summary.queries.refuted++;d.summary.queries.unconfirmed--;fs.writeFileSync(".tmp/a-forged.json",JSON.stringify(d,null,2))'
node --experimental-strip-types --input-type=module -e 'import {claimInvariants} from "./packages/cli/src/claims.ts"; import fs from "node:fs"; console.log(JSON.stringify(claimInvariants(JSON.parse(fs.readFileSync(".tmp/a-forged.json","utf8")))))'
```

Observed 2026-12-01: the honest and the forged document both give `[]` (no violation). The forged row keeps `replayStatus: "ok"` and its reason "not confirmed (havoc over-approximation): the real result satisfies every ensures …", and `result.actual` is `true` (the ensures `__result` holds); `ts-lean report` on it headlines `squareIsNonNegative` REFUTED. BDD-S51 catches only a forged **summary** (rows untouched); the row-level relabel is undetected.

## Read first

- `spec/invariants.md` INV-EL-011; ADR-EL-015; D-08 (`.tasks/decisions/D-08-*.md`)
- `packages/cli/src/claims.ts` `rowEvidence`, `replayStatusViolations`, `analyzeViolations`; `packages/cli/src/commands/analyze.ts` `replayedRow`, `isConfirmed`, the row writer
- `features/ts_lean_analyze.feature` BDD-S51 and its forge step (`features/step-definitions/AnalyzeSteps.ts`)

## Deliverables

One of, decided and justified in the handoff:

1. **A recorded confirmation fact the judge can check without the verdict word.** E.g. the row records what the confirmation rests on (for `spec`: the ensures the real result violated, or that the real run threw; for `no-fail`: the throw or the non-safe-integer result), and `rowEvidence` derives `confirmed` from it and from `replayStatus`, so a relabelled row whose recorded result satisfies every ensures is refused. If this changes the row format, bump `smt-analyze/4` → `/5` per the spec's format rules.
2. **Or the limit stated.** INV-EL-011 and EL-COMP-013 say that the judges re-derive levels from the recorded replay facts and cannot authenticate the facts themselves (a forged replay record is out of the invariant's scope; the defence is re-running the analysis, e.g. step 90's fresh pipeline), and the "no level from a producer's own label" sentence is narrowed accordingly.

## Acceptance criteria

- [x] the probe above: under option 1, `claimInvariants` on the forged document reports a violation naming the row; under option 2, INV-EL-011 states the limit and a CCR row records it
- [x] `npx vitest run packages/cli` → exit 0; a test in `claims.test.ts` pins the chosen behavior for a relabelled row
- [x] `npx vitest run features/ts_lean_analyze.steps.test.ts` → exit 0
- [x] spec gates (`check-registries`, `check-links`, `check-ccr`) exit 0 if `spec/` changed
- [ ] `pnpm check` exits 0 (reviewer, §9 step 5)

## Out of scope

- Authenticating evidence cryptographically. The ADR-EL-015 flip (T-PS-EXIT).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-10T22:15Z · wf43-impl-T-PS-25 · in-progress → review
- Did: **decision: option 2 (the limit stated)**, with the one place the limit lives made explicit in code. Justification: (a) option 1 cannot be checked: a returned `spec` replay is confirmed against the function's ensures clauses, which no `smt-analyze/4` (or `tsl-claims/0`) document carries; a recorded "violated clause" fact would be one more producer label the judge could not verify, so it would move the label, not remove it (the forger adds the fact with the word). (b) A row-format change is `smt-analyze/5`, which D-10 §8 excludes (its one further format change after `/3` is spent on `/4`; EL-COMP-010 rev 1.10, EL-COMP-013 rev 1.12 "D-08 does not allow [a format change] after the one smt-analyze/4 bump") and which would spread into `packages/smt/src/reify.ts`, `report.ts`, the BDD steps, `docs/cli.md` and spec 010, all outside touches. (c) The defence exists: check-step 90 with no argument re-runs verify/analyze/drt and never trusts a given document. Files: `packages/cli/src/claims.ts`: new `recordedConfirmation(row)` (the verdict word read as the replay's confirmation) with the limit in its doc comment, used by `analyzeViolations`, `rowEvidence` and `oracleReplay` in place of three inline `row.verdict === "REFUTED"`; no behaviour change. `spec/invariants.md` (EL-INV 1.14): INV-EL-011's "no level from a producer's own label" narrowed to that one exception, the limit stated in the statement (judges re-derive from recorded facts and cannot authenticate them; the relabel passes; what is still bound; the defence is step 90), Implication narrowed. `spec/components/013-tsl-report.md` (1.15): §7 "What a document alone CANNOT bind" gains (3). `spec/README.md` (1.284): CCR-EL-286 entry. Tests: `claims.test.ts` "a row relabelled unconfirmed -> REFUTED (T-PS-25)" (3 tests: the probe rows pass once re-summed; caught with the summary as recorded, with replayStatus failed, without result; combineClaims headlines REFUTED and fails); `report.test.ts` "T-PS-25: a relabelled smt row in ts-lean report" (real `runReport`: honest exit 0 / unconfirmed, relabelled exit 1 / REFUTED with the row's input and result, no `smt input:` reason; spec 013 §7 and INV-EL-011 name `recordedConfirmation` and the relabel, and the helper's source is pinned). `analyze.ts` not changed (in touches, not needed).
- Acceptance:
  - probe (task Why, in the worktree): `analyze --project fixtures/analyze-claims/tsconfig.json --lean-replay off` then the forge, `claimInvariants` → honest `[]`, forged `[]` (unchanged, as option 2 states); INV-EL-011 states the limit; CCR-EL-286 records it → ticked under option 2
  - `npx vitest run packages/cli` → exit 0, 31 files, 867 passed (run before the type-only commit bea940bc; after it `claims.test.ts` 155 passed and `report.test.ts -t T-PS-25` 2 passed)
  - `npx vitest run features/ts_lean_analyze.steps.test.ts` → exit 0, 6 passed
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 261 links OK; 280 registered, 280 cited)
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 (a)/(b) path touched)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` exit 0 (645 valid; warnings: stale tracker on the branch by design, the spec/README.md append-only overlap); no generator's input changed (no TSIR, Lean, digest or census input), so no `--check` run; check-steps 71-76 not affected (no refusal code, TSIR, translator or Lean change).
- Tree: a0ec9d0643a7570b28c4d9a33b0474a08b802544; base cc686189 (claim commit on main)
- Baseline-only: n/a (no full check by the implementer, §7)
- Probes (implementer mutations): `recordedConfirmation` → `false` → killed (20 tests, e.g. claims.test "accepts a consistent document", report.test T-CLAIM-10 end to end); `rowEvidence` `confirmed: recordedConfirmation(row)` → `false` → killed (17, incl. claims.test "is headlined REFUTED by the combined report, whose verdict then fails"); `recordedConfirmation` → `row.verdict !== "unconfirmed"` → killed only by report.test "is the limit the spec states, naming the helper" (source pin); equivalent on every reachable input of `rowEvidence`/`analyzeViolations` (only REFUTED/unconfirmed rows reach them).
- Regenerated artifacts: unchanged (none listed, none touched)
- Flakes: none
- Evidence: commits dffa43f2, 7af1efac, 062c89d2, bea940bc on tsl/T-PS-25-row-confirmation
- Deviations: none from the task (option 2 is one of its two deliverables). `packages/cli/src/commands/analyze.ts` unchanged.
- Open: none filed. If a later format change is ever allowed (a decision superseding D-10 §8), recording the violated clause would still need the judge to re-evaluate it against the TSIR spec to be more than a label.
- Next: reviewer: §9 step 5 full gate; the ADR-EL-015 flip stays T-PS-EXIT's.
