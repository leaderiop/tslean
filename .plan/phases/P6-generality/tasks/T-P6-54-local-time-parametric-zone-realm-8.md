---
id: T-P6-54
title: "Local time behind a parametric `Zone` (realm.8): `TsLean.JsDate.Zone` with law fields, LocalTime and UTC per ECMA-262 §21.4.1.25-26, local get*/set*, `getTimezoneOffset` as an exact JsNum; multi-zone Node grids and a per-zone DRT"
phase: P6
lane: lean
status: in-progress
owner: wf118-impl-T-P6-54
claimed_at: 2026-12-19T04:06:51Z
size: L
priority: normal
depends_on: [T-P6-52, T-P6-53]
human_gate: null
touches:
  - "lean/TsLean/Lib/Date.lean"
  - "lean/TsLean/Lib/DateZone.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests/DateZone.lean"
  - "lean/TsLean/Tests/GridDateZones.lean"
  - "lean/TsLean/Tests/GridDate.lean"
  - "lean/TsLean/Tests.lean"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/builders.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/drt-local-time.test.ts"
  - "packages/drt/test/date-zones.test.ts"
  - "packages/drt/test/fixtures/date-zones/**"
  - "packages/front/test/date-local-time.test.ts"
  - "packages/front/test/fixtures/date-local-time/**"
  - "packages/front/test/date-objects.test.ts"
  - "packages/front/test/fixtures/date-objects/**"
  - "packages/front/test/date-intl-model.test.ts"
  - "packages/front/test/fixtures/date-intl-model/**"
  - "packages/front/test/date-setters-local.test.ts"
  - "packages/front/test/call-result-provenance.test.ts"
  - "packages/front/test/fixtures/date-setters-local/input.ts"
  - "packages/front/test/fixtures/date-setters-local/tempo-shape.ts"
  - "packages/front/test/fixtures/call-result-provenance/tempo-shape.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/mutation-ownership-params-realm.test.ts"
  - "packages/translate/test/date-local-time.test.ts"
  - "packages/translate/test/fixtures/date-local-time/**"
  - "packages/translate/test/date-setters-local.test.ts"
  - "packages/translate/test/date-objects.test.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "features/step-definitions/ExtractSteps.ts"
  - "features/ts_lean_extract.feature"
  - "scripts/grids/date.mjs"
  - "scripts/grids/date-zones.mjs"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/invariants.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "packages/cli/test/verify.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/census/generality/**"
hub_exclusive: []
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-008, ADR-EL-014]
evidence: []
ccr: CCR-EL-314
---

# T-P6-54 — Local time behind a parametric Zone (realm.8)

> **Status:** `todo` · **Size:** L · **Lane:** lean (+ translate, drt) · **Priority:** normal
> **Depends on:** [T-P6-52](T-P6-52-date-objects-realm-7.md) (the `Date` cell, realm.7), [T-P6-53](T-P6-53-date-setters-on-a-local-receiver.md) (setters on a local)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-55](T-P6-55-date-time-string-format-parse.md), [T-P6-59](T-P6-59-realm-reliance-census-column.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

The local-time members tempo's core uses (`getDate`, `getMonth`, `getFullYear`, `getDay`, `getHours`, …, `setDate`, `setMonth`, `setFullYear`, `setHours`, `getTimezoneOffset`) translate to Lean functions over a lawful, universally quantified `Zone`; spec 007 §10 gains realm.8 under CCR-EL-314; the DRT runs Date programs once per zone of a pinned TZ matrix.

## Why

H-17 / [D-17](../../../../.tasks/decisions/D-17-date-realm-assumptions.md): every tempo core function reads calendar fields in local time (ECMA-262 §21.4.1.25 `LocalTime`). The model must be parametric so every theorem holds for every zone, and only the DRT instantiates one.

## Spec text (verbatim; lands under CCR-EL-314)

Add to the verbatim block of spec 007 §10, as the eighth assumption:

> every local-time operation of a run reads one host time-zone offset function, which does not change during the run (e.g. `process.env.TZ` is not reassigned), and LocalTime and UTC are computed from it as ECMA-262 §21.4.1.25-26 specify

In the same CCR: "seven" becomes "eight" and `a:realm.1`…`a:realm.7` becomes `a:realm.1`…`a:realm.8`. The H-17 row's clause "its offset function is the one the oracle reports" is **not** part of the assumption: it is a DRT rule for building the test model, never a proof premise; state it in the DRT spec text. Extend §10's exclusions paragraph with `process.env.TZ` reassigned mid-run (unverified code in the same process; reported, not enforced), and state the parametric Zone posture and the located `a:realm.8.<name>.<n>` rule (a local-time read names its reliance like realm.6/7). Update `spec/README.md` (Change History), and run check-registries, check-links and check-ccr.

## Lean posture (binding, D-17)

- `TsLean.JsDate.Zone` is a **structure**, not a bare `Int -> Int`. It holds an offset `off` (integral ms, `|off t| < msPerDay`); whole minutes, a ±14 h range and at most one transition per day are **not** assumed.
- The local-to-UTC direction is not a free second parameter: it is derived from `off`, or tied to it by Prop law fields encoding §21.4.1.26 (in a gap, the offset before the transition; in an overlap, the earliest instant). Laws are Prop fields with no axioms (`check-lean-axioms` passes).
- `UTC(t) = t - off t` is forbidden, and so is any unhypothesised `LocalTime (UTC x) = x` lemma.
- Every theorem quantifies over all Zones; only the DRT instantiates one.
- `getTimezoneOffset` is the exact JsNum `(t - LocalTime(t)) / msPerMinute`, fractional for LMT seconds offsets, never rounded. get* on NaN gives NaN, set* on NaN keeps NaN, TimeClip after every set.

## Conformance evidence (binding, D-17)

- Grids and DRT run under a pinned TZ matrix: UTC, America/New_York, Europe/London (including pre-1970), Australia/Lord_Howe (30-minute DST), Asia/Kathmandu (+05:45), Pacific/Apia (2011 skipped day), America/Sao_Paulo (pre-2019 midnight gaps), Europe/Amsterdam (pre-1937 sub-minute LMT), Antarctica/Troll (2 h DST). Rows include instants inside gaps and overlaps.
- The offset table is exported at ms precision as `Date.UTC(local fields of t) - t`, never from `getTimezoneOffset` minutes. The Node, ICU and tzdata versions are recorded in the grid output.
- If V8 disagrees with §21.4.1.26, that is a finding against realm.8's engine-conformance half: report it; the model does not adapt. Values the engine defines itself fail `unsupported`.
- The DRT runs tempo and Date programs once per zone, instantiates `Zone` from the offset table, and reports the zones covered; canary rows cover the realm.7/realm.8 exclusions (cross-realm Date, `Object.create(Date.prototype)`, `setPrototypeOf`, `TZ` reassigned mid-run).

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLean` and `node scripts/check-lean-axioms.mjs TsLean` → exit 0; `Zone` has the law fields above and no lemma states `LocalTime (UTC x) = x` without hypotheses
- [ ] the multi-zone grid agrees with Node in every zone of the matrix, gap and overlap rows included, with versions recorded — `pnpm vitest run packages/translate/test/date-local-time.test.ts` → exit 0
- [ ] the per-zone DRT passes and lists the zones covered — `pnpm vitest run packages/drt/test/date-zones.test.ts` → exit 0
- [ ] every module carries `a:realm.1`…`a:realm.8`; a local-time read names a located `a:realm.8.<name>.<n>`
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A naive or independent UTC inverse is unsound for every DST zone (D-17 soundness risk "Gap/overlap disambiguation").
- UTC-only evidence proves nothing about realm.8: the matrix is mandatory.
- `Intl` stays refused with no assumption; realm.8 says nothing about locale data. `toString`/`toLocale*` stay refused (string hint).
- `new Date()`/`Date.now()` stay `TSL-E214` here (T-P6-60, H-18).

## Out of scope

- String parsing (T-P6-55); clock reads (T-P6-60); `Intl`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
