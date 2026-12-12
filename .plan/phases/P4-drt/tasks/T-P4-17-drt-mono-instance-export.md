---
id: T-P4-17
title: "A monomorphized function instance (`f__<key>`) is run by DRT and the oracle test through its generic's Node export, and its source-map span is checked against the generic's name"
phase: P4
lane: drt
status: in-progress
owner: wf48-impl-T-P4-17
claimed_at: "2026-12-12T03:21:30Z"
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/generate-sample.mjs"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/tsir/test/schema.test.ts"
  - "packages/translate/src/translation.ts"
  - "spec/components/004-source-maps.md"
  - "packages/front/src/mono.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/test/mutation-names-sourcemap.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/mutation-emit-oracle.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/front/test/mono.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-297
---

# T-P4-17 — A monomorphized function instance: DRT, the oracle test and the source-map verifier use its generic's name

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Found by:** wf47-impl-T-P0-74 (2026-12-12). **Unblocks:** T-P0-74.

## Goal

`ts-lean drt` runs an exported monomorphized instance (`v:<module>#f__<key>`, T-P0-19 / T-P6-35) by calling the generic `f` that the TypeScript module actually exports, with the instance's seeded arguments, and compares it with the instance's oracle entry, so the instance is TESTED like any other exported function; `packages/translate/test/oracle.test.ts` does the same; and the source-map verifier (`packages/translate/src/sourcemap.ts`, check-step 79) accepts an instance's span when it mentions the generic's name. Today the Node runner looks up an export named `f__<key>`, which no module has, so every case is a harness failure (`node runner: export "permissionKey__str_str" is not a function`, check-step 80); `oracle.test.ts` fails the same way; and check-step 79 reports `span text does not mention \`permissionKey__str_str\`` (the span is the generic's arrow function, which spells `permissionKey`).

## Why

T-P0-74 maps template literal types to `str`, which makes `apps/permission-support.ts#permissionKey__str_str` the first corpus function that is a monomorphized instance and is extracted (until then only the type instance `Role__str` was). Measured on the T-P0-74 branch (`pnpm ts-lean drt --profile pr`, seed 1592606800): 108 functions, divergences 0, flaky 0, harness 200 — all 200 the 200 PR cases of `permissionKey__str_str`, each `export "permissionKey__str_str" is not a function`. The Lean side is fine (`ts-lean verify --gate` passes; the instance translates and builds). On the same branch `npx vitest run packages/translate` fails only `oracle.test.ts` ("agrees with Node on every exported corpus function": every mismatch is `permissionKey__str_str`) and `sourcemap.test.ts` ("every module's map verifies": the span-text problem above), and `npx vitest run packages/cli` only `drt-gate.test.ts` pin freshness (the pin cannot be re-taken while the run fails). Type arguments are erased at runtime, so calling the generic with arguments of the instance's types is exactly the instance's semantics.

The TSIR function has no link to its generic: `exported` is inherited from the generic's statement (and must stay `true`: ownership's R-UniqueParam reads `exported` as "unknown callers", `ownership/params.ts`), and the name `f__<key>` cannot be split reliably (a plain function may be called `a__b`).

## Read first

- `packages/front/src/mono.ts` (instance naming, line ~51, ~570, ~614), `packages/front/src/lower/module.ts` (`lowerFunctionLike` with `bindings`).
- `packages/translate/src/oracle.ts` (`OracleEntry.name`), `packages/cli/src/pipeline/drt-corpus.ts` (`corpusFunctions`), `packages/drt/src/run.ts` (`exportName: fn.name`, `notRun`), `packages/drt/src/tsrunner.ts` (`not-callable`).
- EL-COMP-009 §8 (spec/components/009-drt-encoding.md), ADR-EL-014, BEH-EL-021 (`spec/behaviors/006-p4-drt.md`).
- T-P0-74 handoff (`.plan/phases/P0-front-end/tasks/T-P0-74-template-literal-string-keys.md`).

## Instructions

1. Carry the source name of an instance's generic from the front end to its consumers (the DRT run, `oracle.test.ts`, the source-map verifier): for example an optional TSIR function field (the generic's own exported name, present only on an instance; a `tsir/0.x` spelling bump in `schema.ts`, EL-COMP-005), copied into the oracle entry and used as `exportName` by the runner. A plain function keeps `exportName = name`.
2. If the generic is not exported under its own name (a re-export alias, a default export), say what the runner calls, or list the instance under `notRun` with that reason; never a harness failure.
3. Tests: a DRT test whose corpus has an exported generic and an instance of it runs the instance's cases through the generic and agrees; a mutant that calls `fn.name` again turns it into harness failures. A source-map verifier test: an instance entry whose span mentions only the generic's name verifies; a plain function whose span does not mention its own name still fails.
4. Regenerate TSIR goldens → Lean corpus → digest (R3) if the schema spelling changes, and the PR pin.

## Acceptance criteria

- [ ] `pnpm ts-lean drt --profile pr` on a tree where `permissionKey__str_str` is extracted (T-P0-74's branch or `main` after it) → harness 0 for it, its cases agree
- [ ] a test covers an instance run through its generic export, and its mutation (the instance name as the export) is killed
- [ ] check-step 79 and `packages/translate/test/oracle.test.ts` pass on a tree where `permissionKey__str_str` is extracted; a verifier test covers an instance span
- [ ] regenerated goldens → Lean corpus → digest (R3) and `.reports/tsl/drt/pr.json` in the same change, as needed
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Do not set `exported: false` on instances to dodge the runner: ownership reads `exported` as "unknown callers" (R-UniqueParam), so that would weaken TSL-E301.
- Do not derive the generic's name by splitting the instance name at `__`.
- A change to the DRT harness makes the reviewer re-run the full `drt-mutation.mjs` (PROTOCOL §9, DRT mutation sampling exceptions).

## Out of scope

- The template literal mapping itself (T-P0-74).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
