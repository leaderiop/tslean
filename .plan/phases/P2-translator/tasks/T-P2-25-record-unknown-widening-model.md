---
id: T-P2-25
title: "Open records over unknown (Readonly<Record<string, unknown>>): model them or record the permanent refusal, then port RecordUnknownWidening"
phase: P2
lane: translate
status: in-progress
owner: wf54-impl-T-P2-25
claimed_at: 2026-12-13T00:17:29Z
size: M
priority: normal
depends_on: [T-P2-11l]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/record-unknown-widening-model.test.ts"
  - "packages/front/test/fixtures/record-unknown-widening-model/**"
  - "packages/front/test/types.test.ts"
  - "packages/translate/src/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/RecordUnknownWidening.lean"
  - ".plan/reports/P2-proof-port/T-P2-25.md"
  - ".reports/tsl/drt/pr.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
  - "packages/front/test/fixtures/generic-constraint/**"
  - "packages/front/test/callable-object-types.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-005]
evidence: []
ccr: null
---

# T-P2-25 — `Record<string, unknown>` open bags

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11l](T-P2-11l-proof-port-l.md) (the blocked-theorem table)

## Goal

`apps/record-unknown-widening.ts` (`Resource = Readonly<Record<string, unknown>>`, `Stamped { id; attributes: Readonly<Record<string, unknown>> }`, `stamp`, `resourceIdentity`) is refused entirely with TSL-E106 (`fixtures/golden/tsir/manifest.json`); the generated module is empty, so T-P2-11l could port none of its four legacy theorems (`resourceIdentity_id`, `stamp_id`, `stamp_attributes`, `stamp_concrete_id`). Decide and record (ADR note or human gate if it touches the value model) whether an open record over `unknown` maps to a `TslValue`-valued dictionary (e.g. `JsMap`/`TslValue.object`, with `unknown` a `TslValue` and NO type-based facts about it), or stays refused by design with a sharper code than E106; then extract it and port the four theorems over the emitted definitions, or mark the module a permanent refusal in the report and P2 exit.

**Also owned here (found by T-CHK-03's reviewer, PROTOCOL §6.5):** a checker-typed `Record<string, V>` (an interface field or a parameter; the same on `main` before T-CHK-03) is `TSL-E106` "unresolved mapped type", because the instantiated mapped type carries no properties and `mapObject` does not map it; only the alias declaration `type R = Record<string, V>` maps (from syntax, to `{k: "map"}`). Make the checker-typed positions map to the same TSIR `map` for every mappable `V` (not only `unknown`), with a `types.test.ts` case on a field and a parameter (T-CHK-03 pins the current refusals in "Record<string, number> maps through the mapped-type fact"; update that case).

## Facts to build on

- The legacy theorems are identity/projection facts (`resourceIdentity self = self`, `(stamp id a).id = id`, `(stamp id a).attributes = a`); they are provable by `rfl` once the types exist.
- T-P1-17 finding C1: unknown-typed fields and `Record<string, unknown>` members are refused until an opaque/JSON model exists.
- Tag/brand facts must go through field values, never a record's Lean type.

## Acceptance criteria

- [ ] either the four declarations are absent from `refused` and the four theorems are stated over the emitted `stamp`/`resourceIdentity` in `proof/TsLeanProofs/RecordUnknownWidening.lean`, or the refusal is a registered, message-sharpened code with a negative test and the report lists the module as refused by design
- [ ] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0
- [ ] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff
- [ ] (§6.3 amendment, R2) the verify digest regenerated after the TSIR goldens and the Lean corpus: `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`, staleness gate `packages/cli/test/verify.test.ts`; every claims change (`jq '{verdict, steps, summary, register, theorems}'`) justified in the handoff
- [ ] (§6.3 amendment) both censuses regenerated: `node --experimental-strip-types scripts/tsl-census.mjs` (check-step 71-census-freshness) and `node scripts/tsl-census.mjs --corpus generality` (check-step 88, `--check`); the deltas explained in the handoff

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/record-unknown-widening-model.test.ts`, `packages/front/test/fixtures/record-unknown-widening-model/**`, `packages/front/test/types.test.ts`

### 2026-12-12T13:01Z · wf53-impl-T-P2-25 · claimed → todo (claim released, PROTOCOL §3.4 / §11.1)
- Released right after claiming: not eligible under §3 rule 4. T-P0-79 (owner wf52-impl-T-P0-79, `claimed` on main since 2026-12-12T11:45Z, branch `tsl/T-P0-79-unknown-stack-frame` marked blocked on T-P2-31 with no code diff yet) lists `packages/front/src/**` and `packages/translate/src/**`, which contain this task's `packages/front/src/types.ts` and `packages/translate/src/**` (check-plan warned "active touch overlap: T-P0-79 and T-P2-25" at the claim). No work was started; no branch or worktree exists.
- Unblocking condition: T-P0-79 leaves claimed/in-progress/review (done, released, or its touches narrowed by a §6.3 plan amendment so they no longer contain `packages/front/src/types.ts` and the translator files this task changes).
