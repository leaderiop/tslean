---
id: T-P5-18
title: "An Effect Option or Result value on an Effect channel: a faithful Node capture and an oracle wire form"
phase: P5
lane: drt
status: in-progress
owner: wf107-impl-T-P5-18
claimed_at: 2026-12-17T17:26Z
size: M
priority: normal
depends_on: [T-P5-14]
human_gate: null
touches:
  - "packages/drt/src/effect.ts"
  - "packages/drt/test/effect-data*.test.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/effect-data*.test.ts"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Lib/EffectOracle.lean"
  - "packages/translate/test/effect-oracle.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/cli/test/effect-oracle-drt.test.ts"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
ccr: CCR-EL-333
---

# T-P5-18 — An Effect `Option` or `Result` value on an Effect channel: a faithful Node capture and an oracle wire form

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P5-14](T-P5-14-effect-oracle-answer.md)

## Goal

The two corpus Effect computations T-P5-14 still refuses, `v:apps/workflow-effect-rows.ts#optionRow` (`Effect<Option<number>>`) and `#resultRow` (`Effect<Result<number, LookupError>>`), get an oracle answer that Node's `runEffect` can be compared with: one wire form for an Effect `Option` and an Effect `Result`, produced by the Lean oracle from `Option A` / `TsLean.Lib.Effect.Either E A` and by the Node runner from the runtime value.

## Why

T-P5-14 refuses them with `EFFECT_DATA_NO_CODEC`: in effect 4.0.0-rc.117 an `Option`/`Result` instance keeps its `_tag` on the prototype (own keys: `value`, `success`, `failure`), so the worker's structured clone keeps only `{value: 1}` / `{}`, an ambiguous capture (Some(undefined) vs None), and `ValueCodec` reads a `lib` type as raw. Defining a Lean wire form alone would compare against nothing faithful.

## Read first

- `packages/drt/src/effect.ts` (`asRecords`, the worker's capture of tagged data), `packages/translate/src/oracle.ts` (`channelCodec`, `EFFECT_DATA_NO_CODEC`), EL-COMP-009 §7.6, EL-COMP-011 §4 (`Effect.option`, `Effect.result`)

## Deliverables

- the runner reads an Effect `Option`/`Result` inside an Effect outcome as a tagged record (`{_tag: "None"}`, `{_tag: "Some", value}`, `{_tag: "Success", success}`, `{_tag: "Failure", failure}`), as it reads tagged data (EL-COMP-011 §6);
- the oracle encodes `Option A` / `Either E A` on an Effect channel the same way; `EFFECT_DATA_NO_CODEC` retired for the channels;
- EL-COMP-009 §7.6 states the form (CCR); tests in task-prefixed files compare both sides for `optionRow` and `resultRow`.

## Acceptance criteria

- [ ] `optionRow` and `resultRow` are answered and agree with Node's `runEffect` on success and failure inputs — `packages/translate/test/effect-data*.test.ts` → exit 0
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0 after regeneration; check-steps 74, 75, 80-lake-oracle pass
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `Option.some(undefined)` and `Option.none()` must not capture alike.

## Out of scope

- Wiring Effect runs into the DRT gate (T-P5-11).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T15:30Z · wf105-impl-T-P5-14 · (new) → todo
- Did: filed from T-P5-14 (PROTOCOL §6 step 5): the two Effect rows whose success channel holds an Effect `Option`/`Result` stay refused there. Added to T-P5-EXIT `depends_on`.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → exit 0
- Deviations: none
- Open: none
- Next: eligible once T-P5-14 is `done`.
