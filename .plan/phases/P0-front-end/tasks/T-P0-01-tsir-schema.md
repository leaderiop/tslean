---
id: T-P0-01
title: "TSIR v0 schema package and normative spec"
phase: P0
lane: front
status: review
owner: codex-root
claimed_at: 2026-09-26T08:08:29Z
size: L
priority: critical-path
depends_on: [T-M0-11, T-M0-10a]
human_gate: null
touches:
  - "packages/tsir/src/**"
  - "packages/tsir/test/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
kpis: [TSL-S6]
adrs: [ADR-EL-004]
evidence: [EV-06]
ccr: CCR-EL-095
---

# T-P0-01 — TSIR v0 schema package and normative spec

> **Status:** `review` · **Size:** L · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-M0-11](../../M0-stabilize/tasks/T-M0-11-workspace-skeleton.md), [T-M0-10a](../../M0-stabilize/tasks/T-M0-10a-adrs-batch-a.md)
> **Unblocks:** [T-P0-02](T-P0-02-diagnostics-spans.md), [T-P4-01](../../P4-drt/tasks/T-P4-01-value-encoding.md)

## Goal

`@ts-lean/tsir` defines TSIR v0 with Effect Schema: every node kind in the outline, plus decode/validate, canonical JSON (sorted keys, trailing newline) and a `contentHash`. `spec/components/005-tsir-v0.md` is the normative description.

## Why

TSIR is the contract between the front-end and every consumer: translator, DRT, SMT (ADR-EL-004, the Charon lesson). Defining it once, as a schema, gives validation at package boundaries and later DRT arbitraries for free.

## Read first

- [reference/TSIR-v0-outline.md](../../../reference/TSIR-v0-outline.md)
- `src/elir.ts` (the `k`-tag convention; what ELIR could and couldn't express)
- `node_modules/effect/dist/Schema.d.ts` (Effect 4 RC API: `Struct`, `Union`, `Literal`/`Literals`, `suspend`, `decodeUnknownSync`, `encodeSync`)
- `spec/components/002-effect-ir-v1.md` (the doc style to follow)

## Deliverables

- `packages/tsir/src/schema.ts`: Schemas + TS types for TsirProgram, TsirModule, TsirFunction, TsirTypeDecl, TsirType, TsirStmt, TsirExpr, EffectSummary, Assumption, Diagnostic, SourceSpan, Origin, LibModelId
- **Separate id spaces** for types and values: `TypeId = t:<relpath>#<name>` and `DeclId = v:<relpath>#<name>`. TS lets a type and a value share a name, and the corpus does it 6 times (`RoleName`, `Combining`, `ValueRef`, `Obligation`, `Signature`; review B13).
- Program-level `dependencies: {pkg → version}` map. `Origin` inside nodes carries **no version** (otherwise every dependency bump churns every golden; review I10).
- `packages/tsir/src/canonical.ts`: `toCanonicalJson(value)` (recursively sorted keys, 2-space, `\n`), `contentHash(program)` (sha256 hex of the canonical JSON without `contentHash`)
- `packages/tsir/src/index.ts` exports; `SCHEMA_VERSION = "tsir/0"`
- tests: a round-trip (decode∘encode = id) on a hand-written sample program covering every node kind; malformed inputs rejected with a path in the error; canonical JSON stable under key-order permutation
- `spec/components/005-tsir-v0.md` (Document Control header, one section per node family, version policy: additive changes bump the minor `tsir/0.x`, breaking changes bump to `tsir/1`) registered in `spec/components/index.yaml`, plus a CCR row

## Instructions

1. Transcribe the outline into Effect Schema. Recursive types (`TsirExpr`, `TsirStmt`, `TsirType`) use `Schema.suspend`. Keep every field `readonly`.
2. Write a `sample.tsir.json` in `packages/tsir/test/` that uses every `k` at least once. The round-trip test asserts decode→encode→canonical equals the input's canonical form.
3. Implement canonical JSON without dependencies (`JSON.stringify` with a sorted-key replacer, which must also sort nested objects). Use `node:crypto` `createHash('sha256')`.
4. Write the spec doc from the schema (not the other way round) and keep the two in sync: the doc lists every `k` and every refusal policy from the outline.

## Acceptance criteria

- [x] `pnpm vitest run packages/tsir` passes (round-trip, negative, canonical tests)
- [x] `pnpm typecheck:packages` exits 0
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] the spec lists all node kinds: a test compares the set of `k` literals in the schema with the headings in the doc
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Effect 4 is a release candidate (`4.0.0-rc.117`). Check the exact Schema API names in `node_modules/effect/dist/Schema.d.ts` before writing code (e.g. `Schema.Literals` exists in this version, per the repo's fixtures).
- Don't encode absolute paths or timestamps anywhere in the schema.

## Out of scope

- Producing TSIR from TypeScript (T-P0-06…)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T08:19Z · codex-root/p0_01_tsir · claimed → review
- Did: implemented the complete recursive `tsir/0` Effect Schema contract, typed ids/paths, boundary decode/encode, canonical JSON and SHA-256 content hashing; added an exhaustive deterministic sample/generator, schema-derived node-inventory and malformed-path tests, normative EL-COMP-005, registry entry, and CCR-EL-095.
- Acceptance: `pnpm vitest run packages/tsir` → 2 files / 7 tests passed; `pnpm typecheck:packages` → exit 0; `node spec/scripts/check-registries.mjs` → 5 registries OK; `node spec/scripts/check-links.mjs` → 104 active links OK; `node spec/scripts/check-ccr.mjs` → 95 registered / 95 cited; schema/spec `k` inventory test → passed; `pnpm check` → 53 files / 261 tests passed and all proof/package gates passed; `node scripts/check-plan.mjs` → 146 tasks valid.
- Evidence: `packages/tsir/test/sample.tsir.json`; two consecutive generator runs retained SHA-256 `7e3de1567d3907be0c6371cced94db9e850e5b85d1aed8afbaa1c612ec11234c`.
- Deviations: task-status/handoff edits add this task file to the declared implementation paths as required by PROTOCOL §§6–7; no product-scope deviation.
- Open: none.
- Next: independent reviewer re-runs the acceptance commands and checks the contract against the TSIR outline; T-P0-02 can consume the exported schema and ids after merge.

### 2026-09-26T08:25Z · review-p0-01 · review → in-progress
- Decision: changes requested. The recursive node families, separate `t:`/`v:` id prefixes, program-level dependency versions, version-free origins, canonical/hash behavior, exhaustive sample/spec inventory, normative version policy, registry, CCR-EL-095, and declared scope otherwise match the task.
- Acceptance rerun under Node 22.22.0: `pnpm vitest run packages/tsir` → 2 files / 7 tests passed; `pnpm typecheck:packages` → exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → 5 registries / 104 links / 95 CCRs passed; `node scripts/check-plan.mjs` → 146 tasks valid; `pnpm check` → 53 files / 261 tests passed; two generator runs retained SHA-256 `7e3de1567d3907be0c6371cced94db9e850e5b85d1aed8afbaa1c612ec11234c`.
- Finding:
  - [ ] Enforce the `<relpath>` segment of `TypeId` and `DeclId`. The current regexes accept `t:/abs.ts#X`, `t:../src/x.ts#X`, `v:/abs.ts#f`, and `v:../src/x.ts#f`, contradicting the deliverables and EL-COMP-005 §1–2. Reuse the `RelPath` rules (non-empty, repository-relative, `/` separators, no `..` segment or drive prefix) and add negative decoder tests covering absolute, traversal, backslash, and drive-prefixed embedded paths for both id spaces.
- Evidence: direct `Schema.decodeUnknownSync(TypeId/DeclId)` probes returned all four invalid ids unchanged.
- Open: the finding above blocks approval. / Next: fix the id codecs and negative tests, rerun every acceptance command, and return the task to `review`.

### 2026-09-26T08:30Z · codex-root/p0_01_tsir · in-progress → review
- Did: resolved the review finding by extracting each `TypeId`/`DeclId` module segment and validating it with the same predicate as `RelPath`; aligned EL-COMP-005 and added direct decoder regressions for absolute paths, leading/interior traversal, backslashes, uppercase/lowercase drive prefixes, empty path/name, duplicate separators, and valid nested relative paths in both id spaces.
- Acceptance: pinned `node --version` → `v22.22.0`; `pnpm vitest run packages/tsir` → 2 files / 26 tests passed; `pnpm typecheck:packages` → exit 0; `node spec/scripts/check-registries.mjs` → 5 registries OK; `node spec/scripts/check-links.mjs` → 104 active links OK; `node spec/scripts/check-ccr.mjs` → 95 registered / 95 cited; `node scripts/check-plan.mjs` → 146 tasks valid; pinned-Node-22.22.0 `pnpm check` → 53 files / 280 tests passed and all proof/package gates passed.
- Evidence: the four reviewer probes (`t:/abs.ts#X`, `t:../src/x.ts#X`, `v:/abs.ts#f`, `v:../src/x.ts#f`) and the extended invalid-path matrix now throw at decode.
- Deviations: none.
- Open: none.
- Next: independent reviewer verifies the finding and approves or requests further changes.

### 2026-09-26T08:34Z · review-p0-01 · review → approved
- Decision: approved. The corrected codecs enforce the normative embedded `RelPath` rules for both disjoint id spaces; the full recursive schema, program-level dependency versions, version-free origins, canonical/hash contract, exhaustive `k` inventory, malformed-path diagnostics, version policy, registry entry, CCR-EL-095, and change scope satisfy the task.
- Acceptance under Node 22.22.0: direct decoder matrix → absolute, leading/interior traversal, backslash, drive-prefixed, empty, and duplicate-`#` ids rejected while nested relative ids decoded; `pnpm vitest run packages/tsir` → 2 files / 26 tests passed; `pnpm typecheck:packages` → exit 0; registry/link/CCR checks → 5 registries / 104 links / 95 CCRs passed; `node scripts/check-plan.mjs` → 146 tasks valid; two generator runs retained SHA-256 `7e3de1567d3907be0c6371cced94db9e850e5b85d1aed8afbaa1c612ec11234c`.
- Post-rebase: rebased onto `main` at `1c91962`, preserving the active T-M0-10c claim and CCR-EL-095 ordering; `pnpm check` → 53 files / 280 tests passed. Plan lint emitted only the expected append-only `spec/README.md` overlap warning for active T-M0-10c.
- Open: none. / Next: merge under the main mutex, mark T-P0-01 done, regenerate TRACKER, and unblock T-P0-02 and T-P4-01.
