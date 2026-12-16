---
id: T-P2-142
title: "Port the four RecordUnknownWidening theorems over the emitted stamp/resourceIdentity once T-P0-46 admits the passthrough of an unknown value"
phase: P2
lane: translate
status: review
owner: wf88-impl-T-P2-142
claimed_at: 2026-12-16T02:37:16Z
size: S
priority: normal
depends_on: [T-P0-46, T-P2-25]
human_gate: null
touches:
  - "proof/TsLeanProofs/RecordUnknownWidening.lean"
  - ".plan/reports/P2-proof-port/T-P2-142.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-001]
evidence: []
---

# T-P2-142 — RecordUnknownWidening proof port after the passthrough slice

## Goal

If T-P0-46 admits the passthrough of an `unknown` value on the carrier `TsLean.Unknown` (a parameter returned as it is,
a record field that stores one), `apps/record-unknown-widening.ts#stamp`, `#resourceIdentity` and `#Stamped` extract,
and the four legacy theorems of `proof/Proof/RecordUnknownWidening.lean` (`resourceIdentity_id`, `stamp_id`,
`stamp_attributes`, `stamp_concrete_id`) are stated and proved over the emitted definitions in
`proof/TsLeanProofs/RecordUnknownWidening.lean`. If T-P0-46 keeps the refusal, this task is `dropped` with that reason.

## Why

Filed by T-P2-25 (PROTOCOL §6.5). T-P2-25 made a checker-typed `Record<string, V>` map to the TSIR `map` its alias
declaration maps to; over `unknown` the map holds the carrier, and the `unknown` model of T-P0-45 (H-14) admits only an
inspected `unknown`: the record field `Stamped.attributes` that stores the bag and the parameter `self` that
`resourceIdentity` returns are TSL-E101 (passthrough), the code T-P0-46 decides. The module is refused by the current
design (`.plan/reports/P2-proof-port/T-P2-25.md`), not by a missing mapping.

## Read first

- `.plan/reports/P2-proof-port/T-P2-25.md`, `proof/TsLeanProofs/RecordUnknownWidening.lean`, `proof/Proof/RecordUnknownWidening.lean`.
- `.plan/phases/P0-front-end/tasks/T-P0-46-unknown-passthrough-params.md` (its outcome decides this task).

## Acceptance criteria

- [x] the four declarations are absent from `refused` in `fixtures/golden/tsir/manifest.json`, and the four theorems are proved over the emitted definitions (`rfl` is expected: identity and projection facts), or the task is dropped with T-P0-46's final-refusal reason
- [x] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- The passthrough itself (T-P0-46). Inspection of the bag's values (T-P0-45's model).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16T02:45Z · wf88-impl-T-P2-142 · in-progress → review
- Did: T-P0-46 admitted the passthrough, so the task is ported, not dropped. `proof/TsLeanProofs/RecordUnknownWidening.lean` states and proves the four legacy theorems over the emitted `TsLeanCorpus.Apps.RecordUnknownWidening.{resourceIdentity, stamp}` (`resourceIdentity_id`, `stamp_id`, `stamp_attributes`, `stamp_concrete_id`) plus `stamp_eq` (the whole record); every proof is `rfl`. Divergences D1 (`JsResult ε`: `= pure _`, projections as `∃ r, _ = pure r ∧ _`), D2 (the bag is `JsMap Unknown`, not the legacy `axiom Unknown`), D3 (concrete witness `{ k: null }` replaces the axiom-backed `Unknown.witness`). Report: `.plan/reports/P2-proof-port/T-P2-142.md`.
- Claim `6fd429f5a` (no §5.1 glob to narrow; no hub). Touches amended on `main` (§6.3, `a1b87e53b`): `+packages/cli/test/golden/corpus.report.digest.json` (regenerated artifact, R3: the new theorems enter the digest's `theorems` part).
- Not edited: `.reports/tsl/verify/report.json` (the digest generator rewrites it). It is held by T-P0-77 (`claimed`), so per §6.3(c) this task finishes without it: restored to `main`'s bytes. No gate reads the committed report (`verify.test.ts` regenerates it in a temp dir and compares the digest only); the next regeneration (T-P0-77, or the train's R4) brings it in line with the digest's `report.sha256`.
- Acceptance:
  - manifest: `jq` over `fixtures/golden/tsir/manifest.json`: no `record-unknown-widening` declaration in `refused` (`#Resource`, `#Stamped` in `typeSpans`; `#stamp`, `#resourceIdentity` extracted) → criterion 1 met
  - `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs` → exit 0 (112 jobs)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (91 source files, 8244 declarations)
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception (a)/(b): the diff touches no `scripts/**`, `package.json`, lockfile, lakefile, toolchain, schema or vitest config)
- Generators (R1/R3, in order): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → exit 0, no change; `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → exit 0, no change; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 786/786 PROVEN, TSL-C3 244/320 (76.25 %, unchanged). Claims part (`jq -S '{verdict, steps, summary, register, theorems}'`, `main` vs branch): verdict, steps, register unchanged; `summary.theorems`/`proven` 781 → 786, `summary.declarationsWithProvenTheorems` 176 → 179 (`stamp`, `resourceIdentity`, `Stamped` now carry PROVEN theorems); `theorems` += the 5 `TsLeanProofs.RecordUnknownWidening.*`, all `PROVEN`. No theorem leaves PROVEN.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (27 warnings, none about T-P2-142; stale tracker on the branch by design); `node scripts/check-plan.mjs --touches-diff T-P2-142` → exit 0 (4 paths, all inside touches on `main`).
- Pre-review gate: `npx vitest run packages/cli` → exit 0, 35 files, 885 passed (incl. `verify.test.ts` against the regenerated digest); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time → exit 0 each for `72-tsir-goldens`, `74-corpus-lean`, `75-lake-corpus`, `76-lake-proofs`, `71-tsir-determinism`, `73-assumptions`. Also `npx vitest run tests/record-unknown-widening.test.ts packages/front/test/record-unknown-widening-model.test.ts` → 14 passed.
- Mutations (no guard/branch/refusal is added; the probes check that the proofs track the emission, each applied to `lean/TsLeanCorpus/Apps/RecordUnknownWidening.lean` and restored with `git checkout`):
  - `resourceIdentity` returns `JsMap.empty` → `resourceIdentity_id` fails (`lake build TsLeanProofs.RecordUnknownWidening`, "Not a definitional equality")
  - `stamp` stores `attributes := JsMap.empty` → `stamp_eq`, `stamp_attributes` fail
  - `stamp` stores `id := ofUtf16 ""` → `stamp_eq`, `stamp_id`, `stamp_concrete_id` fail
- Deterministic outputs: both generators re-run → byte-identical to `main`.
- Load: `cat /proc/loadavg` 10–16 throughout (below 24).
- Open: none. / Next: T-P2-EXIT can count RecordUnknownWidening 4/4 ported.
