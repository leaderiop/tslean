---
id: T-P6-146
title: "`mentionsEffect` does not look inside a set's element or a map's key, unlike `mentionsUnknown`, `mentionsRegExp` and `mentionsDate`"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-143]
human_gate: null
touches:
  - "packages/translate/src/types.ts"
  - "packages/translate/test/no-codec-agreement.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-146 — a set of Effect values and the codec question

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf146-impl-T-P6-143`, who met it in a probe for T-P6-143 (a text-only task).

## Goal
`noCodecReason` gives one answer for its four carriers at every position of a type, a set's element and a map's key included.

## Why
Measured on `main` at 886cd091f with the `verdicts` helper of `no-codec-agreement.test.ts`, on hand-built TSIR (`throw x` under the opaque carrier): `unknown`, `RegExp` and `Date` are refused with their own reason alone and inside an array, a tuple, an option, a map value, a set and a map key. An `Effect`, an Effect `Option` and an Effect `Result` are refused at the first five and **emitted** as a set's element and as a map's key.

The emitted text is well typed (a set is the untyped `TsLean.JsSet`), so nothing reports it. The front end refuses such a map key (`TSL-E113`, `isMapKey`) but maps a set's element without a check, so the set is the reachable half as far as the types go; no TypeScript program was tried. The row of `TSL-E509` therefore names only an array, a tuple, an option and a map value (T-P6-143).

## Read first
- `mentionsEffect` in `packages/translate/src/types.ts`; `noCodecReason` and `mentionsDate` in `packages/translate/src/codec.ts`; every caller of `mentionsEffect`

## Instructions
1. Try a TypeScript program with a `Set<Option<number>>` parameter and a thrown one first, and record what the front end and the translator do.
2. Add the `set` element and the `map` key to `mentionsEffect`; compare its `fn` case with `mentionsDate`, which also reads `throws`.
3. Add the two positions to the rows of `no-codec-agreement.test.ts` for every carrier.
4. Name the set in the `TSL-E509` row, with the CCR-EL entry of PROTOCOL §8.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/no-codec-agreement.test.ts` → exit 0, with a set and a map key for each carrier; each new case removed is killed
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or deferred to the sentinel, §9.2)

## Out of scope
- A set of records or of other objects.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
