---
id: T-PS-25
title: "smt-analyze/4 rows: the replay-confirmation fact is the row's own verdict word, so a row relabelled unconfirmed → REFUTED (summary re-summed) passes claimInvariants and ts-lean report headlines it REFUTED (INV-EL-011: no level from a producer's own label)"
phase: PS
lane: smt
status: in-progress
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

- [ ] the probe above: under option 1, `claimInvariants` on the forged document reports a violation naming the row; under option 2, INV-EL-011 states the limit and a CCR row records it
- [ ] `npx vitest run packages/cli` → exit 0; a test in `claims.test.ts` pins the chosen behavior for a relabelled row
- [ ] `npx vitest run features/ts_lean_analyze.steps.test.ts` → exit 0
- [ ] spec gates (`check-registries`, `check-links`, `check-ccr`) exit 0 if `spec/` changed
- [ ] `pnpm check` exits 0 (reviewer, §9 step 5)

## Out of scope

- Authenticating evidence cryptographically. The ADR-EL-015 flip (T-PS-EXIT).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
