---
id: T-P6-825
title: "`Match` of effect over a tag or over literals is refused, though it is a switch: 15 declarations of qadi's core and 2 behind them"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2027-01-01T11:43Z
size: L
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/adapters/effect-match.ts"
  - "packages/front/test/effect-match.test.ts"
  - "packages/front/test/fixtures/effect-match/**"
  - "packages/translate/test/effect-match.test.ts"
  - "scripts/effect-releases-programs.mjs"
  - "scripts/effect-releases.mjs"
  - "tests/effect-releases.test.ts"
  - "tests/import-layers.test.ts"
  - "vitest.config.ts"
  - "docs/unsupported-features.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-837.md"
  - "packages/front/src/adapters/effect-match-place.ts"
  - "packages/front/src/lower/case-label.ts"
  - "packages/front/src/lower/expr/callback-place.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/diagnostics.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/009-discriminated-unions.md"
  - "packages/translate/test/fixtures/effect-match/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-837
---

# T-P6-825 — A `Match` over a tag or literals is the switch that it says

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O7, on the order of the coordinator.

## Goal
`Match.type<T>().pipe(…)` and `Match.value(x).pipe(…)` are accepted where their meaning is exactly a `switch` over a tag or over literals, in every release of effect that was compared with our rows. Every other form stays refused, with the reason.

## Trial (2027-01-01, qadi's core at the pinned commit)
Each `Match` of 14 files written as a `switch` in a copy (32 declarations; `PortDoubles.ts`, `SinkCodec.ts` and `Walk.ts` left out): 15 are checked by Lean, and 2 that use them, 115 to 132 of 995. Lean rejects none, and no new Lean is needed. The other 17: 4 call a function in a field of a record (`cases.HasRole(p)`, `TSL-E214`), 7 meet a refused type, 4 use a refused declaration (one of them a schema as a value), 1 calls the value of a call (`TSL-E213`), 1 uses `Metric`.

## Scope
- Accepted: `tagsExhaustive({…})`, `when` and `whenOr` with literals, `exhaustive`. Each arm is a function written in place, with at most one parameter.
- `whenOr(...names, f)` only where `names` is a constant whose literals are known.
- Refused, each with a message of its own: a predicate, an object or an array as a pattern, `tags`, `tag`, `orElse`, `not`, `option`, `result`, a spread, an arm that is not written in place or has more parameters, a tag twice, `__proto__` as a written key. Where the releases differ, the message names them.
- A getter as `_tag`: by the rule of T-P6-811, one row.
- Next small step, not here: `tag("A", "B", f)`, `discriminatorsExhaustive`, and `orElse` with a function in place, which are plain switches too.

## Instructions
1. EL-COMP-011 has what `Match` does, and `scripts/effect-releases-programs.mjs` the 41 programs as rows, run on 4.0.0-rc.117, 4.1.2 and 4.2.3.
2. The lowering, without new Lean. T-P6-821 and T-P6-819 change the front at the same time: build on main after both if they are near, and ask place 1 for the round.
3. After the landing, count qadi once more: 115 against the new number.

Reviewer: ab8aa09ce4c03d8c2.

## Handoff
