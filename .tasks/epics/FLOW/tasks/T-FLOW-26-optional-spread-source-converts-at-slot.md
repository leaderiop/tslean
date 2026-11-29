---
id: T-FLOW-26
title: "An optional spread source's field is not converted to the merged slot in `emitSpreadMerge` (ill-typed Lean, 0 refused)"
phase: FLOW
lane: translate
status: in-progress
owner: wf6-impl-T-FLOW-26
claimed_at: 2026-11-29T22:57:24Z
size: S
priority: normal
depends_on: [T-FLOW-20, T-FLOW-24, T-FLOW-25]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/fixtures/flow-rule-probes/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.20]
fulfils: []
relates: [T-FLOW-20, T-FLOW-05, T-OUT-08]
---

# T-FLOW-26 — an optional spread source's field converts at the merged slot

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-FLOW-20 implementation (found while pinning `spreadReadAt`) and confirmed by its reviewer (`[claude-reviewer-T-FLOW-20]`). Loud (Lean rejects the module), not a silent miscompile. Order: V8 on `packages/translate/src/expr.ts` (after T-FLOW-25, which orders it after T-FLOW-17, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34 and T-CHK-25), on `convert.ts` and `convert.test.ts` (after T-FLOW-24), and on the probe files (after T-FLOW-20).

## Goal
In a `spreadMerge`, the value an OPTIONAL source key contributes to a slot is converted to the slot's type by the same catalogue (`convert.ts`) as the REQUIRED source key already is (`spreadReadAt`, T-OUT-08/T-FLOW-05). A module of this shape elaborates in Lean and agrees with Node, or is refused with a located code (TSL-E512, the `absent` rule of `spreadReadAt`). No module with `0 refused` that Lean rejects.

## Why
- `emitSpreadMerge` (`packages/translate/src/expr.ts`, the loop over `suppliers.slice(base + 1)`): the base supplier goes through `spreadReadAt(s.read, s.source, slot, ctx)`, but every OPTIONAL supplier after the base uses `s.read` raw, in `acc = acc === undefined ? s.read : (match s.read with | some v => some v | none => acc)` (optional slot) and `acc = (match s.read with | some v => v | none => acc)` (required slot). A source field of another record type than the slot's (`NotedRule` into `Rule`) is therefore left to Lean's unification, which is D-02 Decision 6's prohibition (a value converts only at the conversion point).
- Reproduction (T-FLOW-20 implementer; verified by its reviewer with the real translator and `lake env lean`; both parameters `//@ exact`, else the front refuses TSL-E305):
  ```ts
  interface Rule { condition: string; effect: string }
  interface NotedRule { condition: string; effect: string; note?: string }
  interface RuleHolder { rule: Rule; k: number }
  interface OptNotedHolder { rule?: NotedRule; k: number }
  interface Holder { rule?: Rule; k: number }
  //@ exact a
  //@ exact o
  export function gapMulti(a: RuleHolder, o: OptNotedHolder): Holder { return { ...a, ...o } }
  ```
  extracts, `translate()` reports `emitted`, and the Lean is `rule := (match spread_2.rule with | some v => v | none => spread_1.rule)`; Lean: `Type mismatch: v has type Shape_condition_effect_note_… but is expected to have type Shape_condition_effect_…`.
- The optional-slot twin (`some v => some v`) has the same defect when the source's field type differs from the slot's.

## Findings addressed
- **C01.20** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-02 Decision 6:** one conversion point; the catalogue of `convert.ts` decides, nothing is left to Lean's unification. No new decision.

## Read first
- `packages/translate/src/expr.ts` `emitSpreadMerge` (the `suppliers` fold), `convert.ts#spreadReadAt` and its comment (the `absent` refusal: a rebuild that fills a field with `none` is refused because the spread's key set is checked at the spread, not at the field).
- `packages/translate/test/flow-conversions.test.ts` (the T-FLOW-20 `spreadRebuild*` probes), `convert.test.ts` (`spreadReadAt` rows), the fixture `fixtures/flow-rule-probes/` (`spreadRebuildMulti`).

## Deliverables
1. **`convert.ts` / `expr.ts`:** the payload of an optional source key is converted to the slot's value type through the catalogue (`conversion`, rule `slot`, path `sources.spread.<name>`), under the `match`'s `some v` arm (`some v => <conv v>` for a required slot, `some v => some <conv v>` for an optional one), with the same `absent` refusal as `spreadReadAt`. One function serves both the required and the optional source read; no second conversion path.
2. **Tests** (`flow-conversions.test.ts` + fixture functions, Node vs Lean, each in its own module through `isolate`): the repro above (agrees with Node; the note is dropped; a later optional source refines the required base), its optional-slot twin, the identity control (an optional source of the slot's own type: text unchanged), and the refusal form (`Rule` source into `NotedRule` slot: TSL-E512). `convert.test.ts` pins the new function for the rows. Mutation proof: the raw `s.read` restored in either branch is KILLED by a named probe.

## Instructions
1. Reproduce the Lean rejection first (the repro above, through `extractProgram` + `translate` + `lean`).
2. Write the probes red, then the fix; run `pnpm exec vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/convert.test.ts packages/translate/test/conversion-point-guard.test.ts`.
3. `gen-corpus-lean --check` and `gen-tsir-goldens --check` (expected unchanged), then `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** the probes above and the `convert.test.ts` rows. **Deleted:** none. **Kept unchanged:** the T-FLOW-20 `spreadReadAt` probes and every existing spread-merge row.

## Acceptance criteria
- [ ] The repro and its optional-slot twin elaborate and agree with Node — the new `flow-conversions.test.ts` probes.
- [ ] The refusal form is `TSL-E512` at the spread, located — the new refusal probe.
- [ ] Mutation proof, KILLED/SURVIVED: raw `s.read` restored in the required-slot branch -> KILLED; in the optional-slot branch -> KILLED; the `absent` refusal dropped -> KILLED.
- [ ] TSIR goldens and corpus byte-identical or each change justified.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Do not add a second conversion path** next to `spreadReadAt`: the conversion-point guard (`conversion-point-guard.test.ts`) lists the allowed `conversion(` callers; extend `spreadReadAt` or its sibling in `convert.ts`, and keep the guard's expectations honest.
- **Exact parameters.** The shape is accepted by the front only for provably exact sources; the fixture needs `//@ exact` (TSL-E305 otherwise).

## Out of scope
- The required-source read (`spreadReadAt`, done by T-OUT-08/T-FLOW-05 and probed by T-FLOW-20).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
