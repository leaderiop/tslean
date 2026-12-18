---
id: T-P5-12
title: "Wire schema input domains into the DRT run and the verify report (ASSUMED → validated)"
phase: P5
lane: adapters
status: claimed
owner: wf109-impl-T-P5-12
claimed_at: 2026-12-18T01:42:44Z
size: M
priority: normal
depends_on: [T-P5-07, T-P5-11]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/test/schema-gate.test.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/verify.ts"
  - "fixtures/apps/schema-input-domain.ts"
  - "fixtures/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - "packages/front/src/index.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/tsir/src/goldens.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/schema-domain-report.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: [TSL-S4]
adrs: [ADR-EL-016, ADR-EL-014]
evidence: []
ccr: CCR-EL-337
---

# T-P5-12 — Wire schema input domains into the DRT run and the verify report (ASSUMED → validated)

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-07](T-P5-07-schema-inputs.md), [T-P5-11](T-P5-11-effect-drt-gate-wiring.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

`pnpm ts-lean drt` draws every parameter the front end records as a schema input domain from its schema, and the verify report lists that parameter's input-domain assumption as **validated** (with the DRT evidence) instead of ASSUMED, for at least one VERIFIED corpus function.

## Why

T-P5-07 delivered the two halves inside its `touches`: `schemaInputDomains` (`packages/front/src/adapters/effect.ts`: a parameter declared `typeof S.Type`, directly or through same-module aliases: a syntax-only candidate keyed by same-module names; whether the const is an Effect Schema is checked at load by `loadSchema` (`Schema.isSchema`) in `packages/drt/src/schema.ts`) and `packages/drt/src/schema.ts` (Effect's unstable Arbitrary behind a fast-check adapter, `schemaArgumentsArbitrary`, `dischargeInputDomain` / `describeDischarge` producing `ASSUMED → validated`). It could not reach "the report": (1) no corpus function with a schema-typed parameter is extracted today (the eight the recognizer finds, `describeRole`, `describeObligation`, `describeSignature`, `eq`/`neq`/`valueRefKind`, `refText`/`isPathRef`, are refused TSL-E108/E106/E103/E101 by the type mapper, `.reports/tsl/verify/report.json`), so a corpus fixture whose schema maps (a `Schema.Struct` of scalar fields does: `typeof Order.Type` extracts as a record) is needed; (2) `caseArbitrary` lives in `packages/drt/src/run.ts`, which T-P5-11 owns; (3) the register and its claim level are `packages/cli/src/claims.ts` (`judgeAssumption` is ASSUMED for every entry) and `verify.ts` (`assembleReport`), with the `tsl-report/1` invariants of D-08.

## Read first

- `packages/drt/src/schema.ts` and `packages/drt/test/schema.test.ts` (T-P5-07)
- `packages/front/src/adapters/effect.ts` `schemaInputDomains`
- `packages/drt/src/run.ts` `caseArbitrary`, `DrtFunction`, `DrtReport`; `packages/cli/src/claims.ts` `judgeAssumption`; `packages/cli/src/commands/verify.ts` `assembleReport`
- `.tasks/decisions/D-08-claim-levels.md` (claim levels; a new level or a discharge field changes the report schemas)
- EL-COMP-011 §6 (the decode boundary is ASSUMED unless validated)

## Deliverables

- a corpus fixture with a verified function whose parameter is an exported schema's decoded type (provenance row in `fixtures/README.md`), and the regenerated TSIR goldens, Lean corpus and digest;
- `DrtFunction` carries the function's schema domains (loaded schema values); `caseArbitrary` uses `schemaArgumentsArbitrary` for them; the DRT report records one `InputDomainDischarge` per domain;
- the verify report records the input-domain assumption of that parameter and its discharge (`validated`, with the DRT evidence it rests on), with the claim-level rule and the report invariant that a `validated` entry needs a passing DRT run whose cases were drawn from the schema.

## Instructions

1. Decide with D-08 whether `validated` is a new judgement of a register entry or a discharge field beside ASSUMED; if it needs a superseding decision, follow PROTOCOL §10.

## Acceptance criteria

- [ ] `pnpm ts-lean verify --gate` on the corpus lists the fixture's schema-typed parameter with `ASSUMED → validated`; the digest's claims change is justified in the handoff (PROTOCOL §8 R3)
- [ ] a mutation that draws that parameter from its TSIR type instead of its schema leaves it ASSUMED
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [ ] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Pitfalls

- `effect/unstable/arbitrary` is imported only by `packages/drt/src/schema.ts`, pinned (`PINNED_EFFECT_VERSION`); keep it that way.
- A schema that is not exported has no runtime value the harness can reach: it stays ASSUMED (`dischargeInputDomain`).

## Out of scope

- Making the currently refused schema shapes extract (`Schema.Union`-backed `typeof X.Type`, branded refinements): type-mapper work.

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.
