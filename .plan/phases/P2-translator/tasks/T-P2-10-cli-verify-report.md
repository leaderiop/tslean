---
id: T-P2-10
title: "`ts-lean translate` / `verify` commands and the tsl-report/0 skeleton"
phase: P2
lane: evidence
status: review
owner: omp-drt-cli
claimed_at: 2026-09-30T16:20Z
size: M
priority: normal
depends_on: [T-P2-09, T-P2-08]
human_gate: null
touches:
  - "packages/cli/src/commands/translate.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/introspect.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/gen-tsir-goldens.mjs"
  - ".plan/phases/P2-translator/tasks/T-P2-43-verify-any-project.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
kpis: [TSL-S4, TSL-S5]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-166
---

# T-P2-10 — `ts-lean translate` / `verify` commands and the tsl-report/0 skeleton

> **Status:** `todo` · **Size:** M · **Lane:** evidence · **Priority:** normal
> **Depends on:** [T-P2-09](T-P2-09-corpus-lean.md), [T-P2-08](T-P2-08-source-maps.md)
> **Unblocks:** [T-P2-12](T-P2-12-census-e2e-bdd.md), [T-PS-07](../../PS-smt/tasks/T-PS-07-claim-levels.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md)

## Goal

`ts-lean translate` writes the Lean workspace from TSIR. `ts-lean verify --gate` runs extract → translate → `lake build` → the axiom audit → theorem status, and emits `report.json` (`tsl-report/0`: per theorem PROVEN/failing with axioms, the assumption register, source-mapped failures) plus a short text summary. Exit codes gate CI.

## Why

PRD §58/§113: the verification report and source-level failure messages. It's also the anchor for claim levels (PS-07) and DRT results (P4).

## Read first

- `src/report.ts`, `spec/scripts/verification-report.ts` (the el-report/0 shape to evolve)
- [ARCHITECTURE §6 claim levels](../../../ARCHITECTURE.md)

## Deliverables

- the CLI subcommands + tests
- `spec/components/013-tsl-report.md` (schema; the PROVEN/ASSUMED levels now, the rest reserved) + a CCR row

## Instructions

1. Theorem discovery: the theorems in `proof/TsLeanProofs/**` (by namespace); status via `lake build` + `#print axioms` per theorem (reuse `check-lean-axioms.mjs`).

## Acceptance criteria

- [x] `pnpm ts-lean verify --gate` on the corpus exits 0 and writes a schema-valid `report.json`
- [x] a deliberately broken proof (scratch) makes it exit non-zero with the TS source line in the message
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never print PROVEN for a theorem whose axioms include `sorryAx`.

## Out of scope

- BOUNDED/TESTED levels (PS-07, P4)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-30T14:00Z · omp-own-311 · (note, status unchanged)
- From T-P3-11 (CCR-EL-162, H-12 option b): extraction now records, per declaration, a located reliance on the sixth realm assumption ("declared properties are own, enumerable data properties", EL-COMP-007 §10): `ExtractResult.realmReliances` (`decl`, `assumption: "a:realm.6"`, `id: "a:realm.6.<name>.<n>"`, `span`, `note`), the same entries as `realm` assumptions in the declaration's TSIR module, and `fixtures/golden/tsir/manifest.json` `realmReliances`. The report this task writes must list them per declaration, and mark every theorem about such a declaration as holding under that assumption (on the corpus: `simplify-policy#simplify`, the subject of 25 theorems in `proof/TsLeanProofs/SimplifyPolicy.lean`, and `payment-service#withStoredReceipt`, which has none). Declared exact boundaries (`//@ exact <param>`) are module assumptions `a:exact.<fn>.<param>` (kind `cast` until T-P3-13).

### 2026-09-30T18:30Z · omp-drt-cli · in-progress → review
- Did: `packages/cli/src/commands/translate.ts` (`ts-lean translate [--tsir dir] [--out dir] [--check]`: TSIR goldens → Lean workspace, strict decoder only, exit 0/1 translator refusals/2 input refused/3 `--check` stale); `packages/cli/src/commands/verify.ts` (`ts-lean verify [--gate] [--report] [--root] [--lake-root] [--proofs] [--project]`: extract → translate → build → audit → theorems, each `pass|fail|skipped`, verdict pass only if all pass, exit 0/1/2; `validateReport` checks shape + claim invariants and verify refuses to write an invalid report); `packages/cli/src/introspect.ts` (a Lean metaprogram run by `lake env lean` against the BUILT libraries: every user theorem with `collectAxioms`, hypotheses classified external — the type, proof-library definitions unfolded, constrains a `TsLeanCorpus.External` opaque — or premise, the corpus constants the statement is about, location, statement; per corpus declaration presence, dependency closure, model-fault / opaque reachability); `packages/cli/src/corpus.ts` (the golden and corpus-Lean builders, now shared by `scripts/gen-tsir-goldens.mjs` and `scripts/gen-corpus-lean.mjs`, whose outputs stay byte-identical); spec `spec/components/013-tsl-report.md` (EL-COMP-013, registered, CCR-EL-166, spec/README 1.166 after rebasing over T-P0-58's 1.165).
- Never overstates: a theorem is listed only if it exists in the built environment, PROVEN only with axioms ⊆ {propext, Classical.choice, Quot.sound} (`sorryAx` → UNPROVEN, theorems step fails); each theorem lists the register entries of every corpus declaration its statement reaches (dependency closure): module realm assumptions `a:realm.1–6`, `a:realm.6.<name>.<n>` reliances from the manifest (all 25+ theorems about `simplify-policy#simplify` carry `a:realm.6.simplify.1`; `withStoredReceipt` carries its reliance and has no theorem), `//@ exact` boundaries (`a:exact.*`, none on the corpus, unit-tested), trust points by span, the H-11 fixture deviation `d:fixture.apps/permission-provenance.ts` (parsed from the fixtures/README.md provenance row), external hypotheses `h:ExtEvery/ExtSlice/SortSpec/NumberGuardErasure.Specs`, and the `b:model-fault` boundary. Input preconditions (`colonFree`, `Renders`, `LevelGe`) are premises, not assumptions.
- Touches added (justified): `packages/cli/src/corpus.ts`, `introspect.ts`, `node-cli.d.ts` (Node stubs: spawnSync, readdirSync withFileTypes, process.env), `packages/cli/test/golden/corpus.report.json`, the two generator scripts (refactored to call the shared builders, output byte-identical), the follow-up task file. No in-flight task lists them.
- Acceptance: `pnpm ts-lean verify --gate` → exit 0, verdict pass, report schema-valid (323 declarations: 248 extracted/translated/built, 75 front-refused; 595 theorems, 595 PROVEN, 49 under external hypotheses, 125 lemmas about no declaration); broken scratch proof → exit 1 with `ScratchProofs.lean:8:2: Tactic \`rfl\` failed … [in clampDepth_nan_is_one] — at fixtures/apps/number-guard-erasure.ts:34:27 (v:apps/number-guard-erasure.ts#clampDepth)`; a `sorry` scratch proof → build pass, audit fail (`forbidden Lean token "sorry"` at the TS line), theorems fail, theorem UNPROVEN with sorryAx, exit 1. `pnpm vitest run packages/cli/test/verify.test.ts` → 9 passed (corpus golden, two runs byte-identical, broken/sorry scratch proofs, other-project skipped → exit 1, usage exit 2, translate --check/--out/stale/orphan, strict decoder refusals: version, undeclared key, orphan module; assembly attribution + validator negatives). `pnpm check` → exit 0 (142 files / 4015 tests + 7; first run failed only the front-hygiene lint on the word "covers", reworded). `pnpm tsc -p packages/tsconfig.json` → 0. `gen-corpus-lean.mjs --check` ×2 → 129 identical; `gen-tsir-goldens.mjs --check` ×2 → 48 identical; `check-determinism` pass. Spec: check-registries/links/ccr → OK (162 registered/cited). `check-plan` → 0. No Lean library file changed (the metaprogram is a temp file), so no axiom-audit delta; verify itself runs check-lean-axioms on TsLeanCorpus and TsLeanProofs (clean).
- Regenerate the golden when the corpus/proofs change: `pnpm ts-lean verify --gate --report packages/cli/test/golden/corpus.report.json` (a merge after this one that changes proofs or the corpus must regenerate it).
- Deviation: `--project` for a project other than the corpus extracts it and reports translate/build/audit/theorems `skipped` (exit 1): no committed workspace exists and the generated `TsLeanCorpus.*` namespace collides with the repository's own library. Follow-up **T-P2-43** (verify/translate any project; `extract --out` writes the manifest).
- Open: T-P2-43.

