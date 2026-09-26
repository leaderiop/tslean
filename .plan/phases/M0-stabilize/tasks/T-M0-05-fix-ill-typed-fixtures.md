---
id: T-M0-05
title: "Make every fixture type-valid (empty the baseline)"
phase: M0
lane: legacy
status: claimed
owner: codex-m0-05
claimed_at: 2026-09-26T22:41:34Z
size: L
priority: normal
depends_on: [T-M0-04]
human_gate: null
touches:
  - "fixtures/apps/*.ts"
  - "fixtures/type-baseline.json"
  - "fixtures/golden/*"
  - "proof/Proof/*.lean"
  - "tests/**"
  - "spec/README.md"
  - "fixtures/README.md"
  - "spec/process/definitions-of-done.md"
kpis: [TSL-S1]
adrs: []
evidence: [EV-05]
ccr: CCR-EL-102
---

# T-M0-05 — Make every fixture type-valid (empty the baseline)

> **Status:** `claimed` · **Size:** L · **Lane:** legacy · **Priority:** normal
> **Depends on:** [T-M0-04](T-M0-04-fixture-typecheck-gate.md)
> **Unblocks:** [T-M0-07](T-M0-07-fix-utf16-sort.md), [T-M0-EXIT](T-M0-EXIT-m0-exit.md)

## Goal

`fixtures/type-baseline.json` is empty (`[]`), and every legacy gate (goldens, proofs, BDD, differential tests) is still green.

## Why

The new front-end refuses ill-typed files (ADR-EL-006). Leaving 10 ill-typed fixtures would make the P0 parity report meaningless and hide real specification bugs. For example, `class-service-port.ts` declares `Effect<string, string, never>` while it actually requires `Directory` (EV-05).

## Read first

- [EV-05 table](../../../../.research/evidence/EVIDENCE-LOG.md)
- each failing fixture and its golden triple (`fixtures/golden/<name>.{elir.json,lean,map.json}`)
- the proofs that import each golden (`grep -l <Namespace> proof/Proof/*.lean`)

## Deliverables

- the 10 fixtures corrected at the **type level** (declared types, error channels, optional fields); runtime behaviour unchanged unless a real bug is found and recorded
- regenerated legacy goldens for each changed fixture (same commands `scripts/run-check.mjs` uses), with proofs updated only where the type change forces it
- a fixtures README change-history entry, plus a CCR row **cited in `spec/process/definitions-of-done.md`** (the 'Recorded gaps'/type-baseline note), because `check-ccr` only counts citations in spec/, .harness/ and PRD.md outside spec/README.md (review B10)

## Instructions

1. Work fixture by fixture. For each, read the tsc error, decide **type bug in the fixture** vs **gap in tsconfig** (e.g. a required option), and write the decision in the handoff log.
2. Error-channel mismatches (`string` vs a literal error union): fix the declaration (`Effect.Effect<A, "AuthorizationDenied">` requires the failing value to be typed as the literal; use `as const` or a typed constant), **not** by widening the declared type, unless the intent was the wider type.
3. Requirement mismatches (`R = never` declared but `Directory` required): declare the real requirement. This changes what the verified function claims, so re-read the proof statement and adjust its hypotheses if needed.
4. Optional-vs-required property errors: align the interface with the object construction (`fields?:` vs `fields: … | undefined`). Prefer the form the qadi original uses, if the fixture mirrors qadi.
5. After each fixture: regenerate its goldens, run its `cli check` leg from `scripts/run-check.mjs`, and remove its baseline entry.
6. When all are fixed, set the baseline to `[]` and run `pnpm check`.

## Acceptance criteria

- [ ] `cat fixtures/type-baseline.json` is `[]`
- [ ] `node scripts/check-fixture-types.mjs` exits 0
- [ ] `node_modules/.bin/tsc -p fixtures/tsconfig.json --noEmit` exits 0
- [ ] every proof leg in `scripts/run-check.mjs` still reports PROVEN (paste the summary)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't make a fixture type-check by adding `as` casts or `any`. That hides the defect the gate exists to catch.
- Changing a declared Effect error or requirement type can change the ELIR golden. That's expected: regenerate and review the diff, don't hand-edit goldens.
- Several fixtures mirror real qadi code. If qadi's original is also ill-typed under strict mode, record that as a finding for the qadi owner (don't edit ../qadi).

## Out of scope

- Changing extractor/emitter behaviour (except what a type fix forces through the goldens)
- Porting proofs to the new pipeline (P2/P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
