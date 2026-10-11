---
id: T-P3-13
title: "A dedicated TSIR assumption kind for declared exact boundaries (`//@ exact <param>`), recorded today as `cast`"
phase: P3
lane: front
status: in-progress
owner: impl-p3-13
claimed_at: 2026-10-11T01:31Z
size: S
priority: normal
depends_on: [T-P3-11, T-P0-59, T-CLAIM-07]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/schema.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/generate-sample.mjs"
  - "fixtures/golden/tsir/**"
  - "fixtures/README.md"
  - "packages/front/src/specs.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "packages/cli/test/verify.test.ts"
  - "spec/README.md"
kpis: [TSL-S4]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-235
---

# T-P3-13 — A dedicated assumption kind for declared exact boundaries

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-11](T-P3-11-exactness-enforcement.md) (the `//@ exact` scanner), [T-P0-59](../../P0-front-end/tasks/T-P0-59-tsir-0-1-version.md) (the `tsir/0.1` spelling and the consumers' accepted ranges)

## Goal

T-P3-11 scans `//@ exact <param>` (EL-COMP-007 §6) and records each declared boundary on the module as `a:exact.<fn>.<param>` with the existing kind **`cast`**: the TSIR kinds (EL-COMP-005 §7: `cast`, `nonNull`, `any`, `tsIgnore`, `external`, `numberInput`, `realm`, `compilerOption`) have no better fit, and adding a kind would have touched `packages/tsir` while T-P0-59 held it. A report that groups assumptions by kind then lists an exact boundary among the casts. Add a kind `exact` (an additive change: EL-COMP-005 §8 under the `tsir/0.1` policy the owner chose on 2026-09-30), emit it from `collectExactBoundaries`, and list the boundaries separately in `ts-lean analyze` / the report.

## Version step and naming (plan note, 2026-10-11)

- The "`tsir/0.1` policy" wording above is stale: `main` is at `tsir/0.3` (T-BLT-06). Adding the kind is a version step per EL-COMP-005 §8, **`tsir/0.3` -> `tsir/0.4`**: `SCHEMA_VERSION`, `ACCEPTED_SCHEMA_VERSIONS` (gains `tsir/0.3`, newest first), the golden manifest's `schemaVersion` and the tests that spell the version (`form-migration.test.ts` states `tsir/0.3` in its titles and manifest check) move together. A `tsir/0.3` document reads losslessly under 0.4 (no 0.3 producer wrote `exact`; the decoder should refuse `k: "exact"` in a document declaring an older version). `packages/tsir/test/**` is deliberately narrowed to the files this change really edits (the list in `touches`); a new migration fixture directory or test file, if added, is amended under PROTOCOL §6.3.
- This task takes `tsir/0.4`. T-OUT-16 (`hoisted`) and T-CHK-25 (`rest`) are ordered after it and take the next spellings.
- `exact` here is the assumption kind for a declared `//@ exact <param>` boundary (EL-COMP-007 §6). It is unrelated to the `QueryEvidence.exact` field that T-CLAIM-07 deletes.
- The CCR number is taken at claim (CCR-EL-234 is the next free); `ccr` stays null until then.

## Acceptance criteria

- [ ] `Assumption.k` admits `exact`; the schema, EL-COMP-005 §7 marker list and `packages/tsir/test/sample.tsir.json` change as one unit (the TSIR suite's marker check passes)
- [ ] `a:exact.<fn>.<param>` carries `k: "exact"`; `ownership-exact.test.ts` pins it
- [ ] the TSIR spelling follows EL-COMP-005 §8 as amended by T-P0-59; goldens regenerated (no corpus module carries `//@ exact` today, so only a version literal may move)
- [ ] `pnpm check` exits 0; PROTOCOL §7 satisfied

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T14:00Z · omp-own-311 · (new) → todo
- Filed by T-P3-11: the `//@ exact` boundary is recorded as a `cast` assumption for want of a kind (T-P0-59 held `packages/tsir` when T-P3-11 ran).
