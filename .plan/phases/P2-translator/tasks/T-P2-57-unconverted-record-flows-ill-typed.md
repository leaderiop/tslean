---
id: T-P2-57
title: "Extracted declarations whose record flows the translator does not convert emit ill-typed Lean (callback type arguments, function values, variant injection, a non-null assertion's field read)"
phase: P2
lane: translate
status: review
owner: impl-T-FLOW-06
claimed_at: 2026-10-05T12:17:47Z
size: M
priority: normal
depends_on: [T-P3-14]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/**"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P2-57 — Record flows the translator does not convert

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P3-14](../../P3-ownership/tasks/T-P3-14-widening-flow-guard.md)

## Goal

Every declaration the front-end reports `extracted` translates to Lean that type-checks. The T-P3-14 review (reviewer scratch `review-T-P3-14/p1`, `p2`; `interface Rule { condition; effect }`, `interface NotedRule extends Rule { note?: string }`) found five shapes that are extracted today and emitted ill-typed (a LOUD `lake build` failure, not a silent wrong value; none is in the corpus):

| Probe | TypeScript | Emitted |
|---|---|---|
| `pMapTyped` | `rs.map<NotedRule>((r) => r)[0]?.note` (`rs: readonly Rule[]`) | `mapM (fun (r : Record_Rule) => pure r) rs` then `o.note` on a `Record_Rule` |
| `pFnValue` | `rs.map(hFn)` with `hFn = (n: NotedRule) => …` | `TsLean.Array.mapM hFn rs` (`List Record_Rule` against `Record_NotedRule → …`) |
| `qReduce` | `rs.reduce<NotedRule>((acc, r) => r, { condition: "a", effect: "b" })` | the lambda returns `Record_Rule` at `Record_NotedRule`; the seed is a `Record_Rule` |
| `qTag` | `const u: Tag = r` with `r: RA`, `interface RA { _tag: "A" }`, `type Tag = { _tag: "A"; note?: string } \| { _tag: "B" }` | `let u := r` (a `Record_RA`) then `Union_Tag.tsAs_A u` |
| `qNonNull` | `(r: Rule \| undefined) => r!.condition` | `return r.condition` with `r : Option Record_Rule` |

## Deliverables

1. For each shape, either a conversion in the translator (a record flow into a callback's declared parameter / result, a function value's parameter, a record into a union whose variant is another declaration, the unwrap of a non-null assertion before a field read) or a located refusal (front-end or translator), with a test per probe. A conversion that rebuilds a record is a new `coerceTo` site: `packages/translate/test/widening-flows.test.ts` must stay green, i.e. the front-end's R-Exact widening check (`exact.ts#wideningFlows`, spec 007 §6) must visit it; extend the position tables if the new flow is not one of them.
2. A census over `fixtures/apps`: no outcome changes, or each change recorded.

## Acceptance criteria

- [x] each of the five probes is refused with a located diagnostic or emits Lean that builds (`lake env lean` on the emitted module), with a test
- [ ] `pnpm check` exits 0; PROTOCOL §7 satisfied

## Out of scope

- A structural flow of a non-record value (array, string, Map, function) into a record type: T-P3-15.
- A whole-local `assign` and a `spreadMerge` `props` field (T-P3-11 review note on T-P3-14), unless the same fix covers them.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T21:00Z · claude-reviewer-p314 · (new) → todo
- Filed by the T-P3-14 review (adversarial probes of record flows through extract → translate; the silent ones are refused, these five are loud).

### 2026-10-05T15:10Z · impl-T-FLOW-06 · claimed → review (fulfilled by T-FLOW-06)
- Delivered by `T-FLOW-06` (paired claim `6f33e81e`; branch `tsl/T-FLOW-06-library-flow-facts`); see its handoff entry for the commands, probes and mutations.
- Probes: `pMapTyped`, `pFnValue`, `qReduce` are refused TSL-E305 with a located message (library-callback-flows.test.ts); their controls build under `lake env lean` and agree with Node. `qTag` and `qNonNull`: `flow-conversions.test.ts` (T-FLOW-05).
- Deliverable 2 (census): `scripts/tsl-census.mjs` exit 0; `.reports/tsl/census/qadi.json` identical to main's (cmp exit 0).
- Open: `pnpm check` heavy phase not run (disk guard, see T-FLOW-06's entry).
