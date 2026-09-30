---
id: T-P0-59
title: "Move TSIR to the tsir/0.1 spelling: additive changes since tsir/0 declared, consumers state their accepted range, unknown keys refused"
phase: P0
lane: front
status: review
owner: omp-tsir-59
claimed_at: 2026-09-30T00:00:00Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/**"
  - "packages/tsir/test/**"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/load.ts"
  - "packages/translate/src/guard.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "spec/behaviors/002-p0-extract-pipeline.md"
  - "spec/invariants.md"
  - "scripts/gen-tsir-goldens.mjs"
  - "scripts/check-corpus-sourcemaps.mjs"
  - "fixtures/README.md"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/scope.test.ts"
  - "packages/front/test/support/tsir-positions.ts"
  - "packages/front/test/write.test.ts"
  - "packages/smt/test/reify.test.ts"
  - "packages/translate/test/funs.test.ts"
  - "packages/translate/test/guard.test.ts"
  - "packages/translate/test/load.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/cli/test/analyze.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-161
---

# T-P0-59 — Move TSIR to the `tsir/0.1` spelling

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** —

## Goal

The human owner decided (2026-09-30, resolution log in `.plan/DECISIONS-NEEDED.md`) to follow spec 005 §8's own rule instead of the carve-outs added since: backward-compatible additive changes take a **minor spelling**. Since `tsir/0` the format gained `extCall.receiver` (CCR-EL-141), `spreadMerge` (CCR-EL-142), populated `ownership`/`realm` facts (CCR-EL-152) and further changes; a consumer that predates them could silently read a receiver-carrying document as receiver-less (the default decoder ignores unknown keys). Move producers to `tsir/0.1` and make every consumer state its accepted range, so no consumer silently reinterprets a document.

## Instructions

1. Reserve a CCR at claim. `SCHEMA_VERSION` becomes `tsir/0.1`; replace every hard-coded `"tsir/0"` literal (today: `packages/cli/src/commands/analyze.ts`, `packages/front/src/lower/module.ts`, `packages/translate/src/{load,guard}.ts`, `packages/tsir/src/schema.ts`, `scripts/gen-corpus-lean.mjs`; grep again at claim time — include tests and scripts) by the shared constant or an explicit accepted range.
2. Decoders: accept exactly the versions they understand (`tsir/0.1`; `tsir/0` only if it can be read without loss — decide and justify: a `tsir/0` document has no receivers/spreadMerge, so reading it as 0.1 is lossless) and **reject unknown keys** (`onExcessProperty: "error"` or equivalent) so a future additive key fails loudly in an older consumer instead of being dropped. Consumers never silently reinterpret an unknown version (spec 005 §8).
3. Rewrite spec 005 §8: remove the three "keeps the `tsir/0` spelling" carve-out paragraphs (receiver, spreadMerge, ownership) and replace them with the version history (what 0.1 adds) and the accepted-range rule; update each Change History row that cites the carve-out. Register the CCR.
4. Regenerate goldens and corpus with the generators (`node scripts/gen-tsir-goldens.mjs`, `node scripts/gen-corpus-lean.mjs`) — the content hash changes with the version string; verify only the version (and hash) change, field by field.
5. Tests: a `tsir/0.1` document with an unknown key is refused; a `tsir/0` document is accepted or refused exactly as step 2 decides; an unknown version is refused; the sample round-trips.

## Acceptance criteria

- [x] no `"tsir/0"` literal outside the version module, its tests and the spec's history (`grep`)
- [x] unknown keys and unknown versions are refused by every decoder (tests fail on the old code)
- [x] goldens/corpus differ from main only in the version string and content hash
- [x] spec 005 §8 carries no carve-out; CCR registered; `check-registries`/`check-links`/`check-ccr` exit 0
- [x] `pnpm check` exits 0

## Pitfalls

- Several in-flight branches (T-P2-32, T-P0-54, T-P0-32, T-P2-27, T-PS-11) regenerate goldens; rebase and regenerate, never hand-merge.
- The oracle, source maps and DRT runner read TSIR too — include them in the grep.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T02:40Z · omp-tsir-59 · in-progress → review
- Did: `packages/tsir/src/version.ts` is the only module that spells a version: `SCHEMA_VERSION = "tsir/0.1"`, `TSIR_0`, `ACCEPTED_SCHEMA_VERSIONS = [tsir/0.1, tsir/0]`, `assertAcceptedSchemaVersion`, `STRICT_PARSE_OPTIONS = { onExcessProperty: "error" }`. `decodeTsirProgram` refuses a version outside the range before decoding (message names the range) and refuses unknown keys at any depth; new `decodeTsirModule(version, data)` for envelope-less modules (caller states the version); `encodeTsirProgram` is strict too. `TsirProgram.schemaVersion: AcceptedSchemaVersion` (a decoded `tsir/0` keeps its spelling, so re-encoding is byte-identical).
- Replaced literals (grep at claim, `git grep '"tsir/0"'`, packages/scripts/tests/lean/fixtures): `packages/tsir/src/schema.ts:3` (constant, moved to version.ts), `packages/front/src/lower/module.ts:286` → `SCHEMA_VERSION`, `packages/translate/src/load.ts:11,13` → `assertAcceptedSchemaVersion` + strict decoder, `packages/translate/src/guard.ts:9,24` (generated-file header) → `(${SCHEMA_VERSION})`, header regex built from `ACCEPTED_SCHEMA_VERSIONS`, `packages/cli/src/commands/analyze.ts:79` → removed (bench modules carried a whole program envelope on a `TsirModule`; now exactly the module keys), `scripts/gen-corpus-lean.mjs:67` → the golden manifest's `schemaVersion`, `packages/tsir/test/generate-sample.mjs:74` → `SCHEMA_VERSION`, `packages/tsir/test/sample.tsir.json` (regenerated). Tests: program-level literals → `SCHEMA_VERSION` in `front/test/{lower-module,ownership-realm,scope,write}.test.ts`, `translate/test/{funs:147,oracle,sourcemap}.test.ts`; module-level bogus `schemaVersion` keys (not a `TsirModule` key) removed in `front/test/{ownership-params.test.ts,support/tsir-positions.ts}`, `smt/test/reify.test.ts`, `translate/test/funs.test.ts:45`; `translate/test/guard.test.ts` regex. Oracle, source maps and DRT: no literal (they get TSIR through `gen-corpus-lean` / in-memory extraction; DRT reads only tsl-value/0). Remaining `"tsir/0"` outside version.ts/version.test.ts: plan history (T-P0-01, T-P0-23 handoffs, this file), `.plan/reference/TSIR-v0-outline.md` (pre-implementation outline, superseded by spec 005), `spec/decisions/004` (illustrative sketch in an Accepted ADR; the normative contract is spec 005) — kept on purpose.
- Decoder decision: accept exactly `tsir/0.1` and `tsir/0`. Reading `tsir/0` as 0.1 is lossless: 0.1 only adds an optional key whose absence keeps its meaning (`extCall.receiver`), a node kind a `tsir/0` document never holds (`spreadMerge`), and facts in a field `tsir/0` already had (`ownership`, `realm` kind; `mutatesParams` narrowing only lets a consumer refuse less). Documents written under the `tsir/0` spelling during the carve-outs are 0.1 documents and read as such. Tests: the sample relabelled `tsir/0` decodes and re-encodes byte-identically; all 48 goldens decode to equal values under both versions.
- Persisted artifacts: module goldens are envelope-less (no version, no hash): `manifest.json` gains `schemaVersion`, passed to the decoder by `gen-corpus-lean` and `check-corpus-sourcemaps` (which validates, then keeps comparing raw JSON: the decoded value orders keys by schema). `sample.tsir.json` migrated. `.reports/**`, `tests/`, fixtures: no TSIR document (`schemaVersion` hits in `.reports` are the legacy config schema). `program.tsir.json` is written at runtime only.
- Field-by-field verification (JSON-structural diff of every file vs a snapshot of main, scratchpad `t59-fielddiff.mjs`): 178 files compared (48 module goldens + manifest, 129 corpus files incl. Lean, source maps, oracles, `TsLeanCorpus.lean`, the sample); 2 differ: `manifest.json.schemaVersion: undefined -> "tsir/0.1"`, `sample.tsir.json.schemaVersion: "tsir/0" -> "tsir/0.1"` and `.contentHash d78145de… -> e0156167…`. Nothing else.
- Old code fails the new tests: `main`'s decoder, fed the sample with an extra top-level key, an extra module key, or an extra key on a nested `extCall`, ACCEPTS all three and drops the key (probe run against `git show main:packages/tsir/src/schema.ts`); the new tests expect a refusal. The CLI bench-key test fails on main (bench modules had 11 keys).
- Acceptance: `git grep '"tsir/0"' -- packages scripts tests lean fixtures` → only `packages/tsir/src/version.ts` (and its test); `pnpm vitest run packages` → 91 files / 3668 passed; `pnpm check` → exit 0 (third run; run 1 failed on front hygiene: the word "covers" in a guard.ts comment, reworded; run 2 failed in check-corpus-sourcemaps on key order of decoded spans, fixed by validating without replacing the raw JSON; load avg 3–18 from unrelated processes, no timeout-only failure); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-tsir-goldens --check` ×2 → 48 byte-identical; `gen-corpus-lean --check` ×2 → 129 byte-identical; sample regeneration byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 0 (233 jobs); `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanCorpus.Oracle/TsLeanProofs → clean, exit 0; `check-registries`/`check-links`/`check-ccr`/`check-dod-table` → 0; `check-plan` → 0 (234 tasks).
- Spec: EL-COMP-005 rev 1.8 (§1 row; §8 rewritten: 8.1 version history, 8.2 accepted range; the three carve-out paragraphs removed; history rows 1.2/1.3/1.6 annotated "withdrawn — part of tsir/0.1", 1.4/1.7 "holds for every accepted version"); EL-BEH-002 rev 1.1 (BEH-EL-007); EL-INV rev 1.3 (INV-EL-008); spec/README rev 1.163 CCR-EL-161; fixtures/README rev 1.24.
- Touches added (reason): spec/behaviors/002 + spec/invariants.md (normative `"tsir/0"` statements), scripts/gen-tsir-goldens.mjs + scripts/check-corpus-sourcemaps.mjs + fixtures/README.md (golden version), the test files holding literals, packages/translate/test/load.test.ts (new). Overlap for the reviewer: `packages/front/test/ownership-realm.test.ts` and `spec/components/005-tsir-v0.md` are also in T-P3-11's touches, `fixtures/golden/tsir/**` in T-P0-58/T-P3-11's (neither claimed at my claim); rebases are mechanical (one literal line; regenerate goldens with the generator, which now writes `schemaVersion` in the manifest). Any in-flight branch that adds a TSIR key without updating `schema.ts` now fails loudly at decode (intended).
- Open: none. Residual: per-module `*.tsir.json` files written by `ts-lean extract` carry no version of their own (the `program.tsir.json` index next to them does); the tsl-value/0 format is separate and already rejects extra keys.
