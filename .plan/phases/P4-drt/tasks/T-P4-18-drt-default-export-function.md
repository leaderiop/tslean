---
id: T-P4-18
title: "DRT and the oracle test call a plain default-exported function (`export default function f`) through the module's `default` export"
phase: P4
lane: drt
status: in-progress
owner: wf49-impl-T-P4-18
claimed_at: 2026-12-12T10:14:13Z
size: S
priority: normal
depends_on: [T-P4-17]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/drt/test/run.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/translate/test/fixtures/oracle/input.ts"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-300
---

# T-P4-18 — A plain default-exported function is called through `default`

## Goal

`ts-lean drt` and `packages/translate/test/oracle.test.ts` call a non-generic function declared `export default function f(..)` through the module's `default` export, as they call a default-exported generic's instances since T-P4-17, instead of an export named `f`, which the module does not have.

## Why

Found by wf48-impl-T-P4-17 (2026-12-12). The front end marks `export default function f` `exported: true` with the name `f` (`isExported` reads the statement text); the oracle entry's `exportName` is then `f` (`exportNameOf`), and Node's module has only `default`, so every DRT case of such a function would be a harness failure (`export "f" is not a function`). T-P4-17 fixed it for instances only (`instanceOf.default`, `tsir/0.11`). The corpus has no such function today (`packages/translate/test/fixtures/constant-initialiser-16/export-default/input.ts` is a translator fixture, not DRT-run), so nothing fails yet.

## Read first

- `packages/tsir/src/schema.ts` (`TsirInstanceOf`, `exportNameOf`), `packages/front/src/lower/module.ts` (`isDefaultExport`, `instanceOf`), EL-COMP-005 §2 and §8.1 (`tsir/0.11`), EL-COMP-009 §8 (what Node calls), T-P4-17's handoff.

## Instructions

1. Carry "the module exports this function as `default`" for a plain function too (for example an optional `TsirFunction` key, a `tsir/0.x` step, or a generalisation of the T-P4-17 link), never by reading the source again in a consumer.
2. `exportNameOf` answers `default` for it; a test in `oracle.test.ts` and a DRT test with a default-exported plain function, killed by the mutation that calls it by name.

## Acceptance criteria

- [ ] a DRT test runs a plain `export default function f` through `default` and agrees; the mutation that calls `f` is killed
- [ ] regenerated artifacts (§8 R2, added with the §6.3 touches amendment): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` (check-step 72) changes only the manifest's `schemaVersion`, `gen-corpus-lean.mjs --check` (check-steps 74, 77) byte-identical, and `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (`packages/cli/test/verify.test.ts`) leaves the digest's claims part identical to `main`
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Do not change `exported`: ownership reads it as "unknown callers".

## Out of scope

- Re-export aliases (`export { f as g }`): the front marks `f` not exported (the statement has no `export`), so DRT lists it under `notRun`; changing that is a separate question.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
