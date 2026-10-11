---
id: T-FLOW-21
title: "Exactness relates a flatMap callback result (T | readonly T[]) to the result element"
phase: FLOW
lane: front
status: in-progress
owner: impl-flow21
claimed_at: 2026-10-11T03:12:44Z
size: M
priority: critical-path
depends_on: [T-FLOW-06, T-P2-57, T-BLT-07, T-BLT-08, T-OUT-05, T-SRC-04, T-P3-13]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/tsir/src/builtins/flow-facts.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/builtins-flow-facts.test.ts"
  - "packages/translate/test/flatmap-result.test.ts"
  - "packages/translate/test/fixtures/flatmap-result/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-03]
findings: [C01.15]
fulfils: []
relates: [T-FLOW-04, T-FLOW-06, T-FLOW-11, T-BLT-02]
---

# T-FLOW-21 — the flatMap callback result lands in the result element

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-06 reviewer's report (`[claude-filer21]`). Pre-existing on main; T-FLOW-06 is claimed and is not amended: this task depends on it (V8/V10, it edits the same `exact.ts`).

> **Amended 2026-10-05 (filer, stale text only; intent unchanged):** `wideningFlows`/`lambdaResults` were deleted (T-FLOW-04, T-FLOW-13). Flow sites now come from `programFlows` (`packages/tsir/src/flows.ts`, library callback relations from `packages/tsir/src/builtins/flow-facts.ts`, calls lowered through `packages/front/src/lower/call-flows.ts`) and `exact.ts` only checks each `FlowSite`. "Relate the callback result to `R.elem`" therefore means: the `flatMap` callback's result site (currently `callback.result` for a `spread` callback, flow-facts.ts:67-68) must carry the arm-by-arm relation to the result element, so that `exact.ts`'s existing `missingOnWidening`/`nonRecordFlow` checks see it. Add `flow-facts.ts` to the files you edit if the relation is produced there.

## Goal
`rs.flatMap<NotedRule>((r) => [r])`, `rs.flatMap<NotedRule>((r) => others)` (`others: Rule[]`) and `rs.flatMap<NotedRule>((r) => r)` with `rs: Rule[]` are each either refused with the widening code exactness uses for a record flow, or converted so the emitted Lean elaborates. None is accepted silently.

## Why
The `flatMap` callback result keeps the callback's own declared type and is never related to the result element: the front reports the call `extracted`, the translator reports it `emitted`, and the emitted Lean fails to elaborate (`.note` on an unknown type). The failure is loud (not a wrong value), but it is a real hole in the widening check (C01.15). T-BLT-02 gave the `flatMap` callback `spread: "arrayOrElement"` and removed the `map` result-element rule for it (`exact.ts`, T-FLOW-04 table row "element callbacks"): a `flatMap` result is `T | readonly T[]`, flattened one level, and nothing relates either arm to the explicit result element `T`. TSIR cannot express `T | T[]` as a calling result, so the fix is in exactness (`packages/front/src/ownership/exact.ts`), not the translator.

## Findings addressed
- **C01.15** (new): closed by relating the callback result, arm by arm, to the result element.

## Decision
- D-02 (flow sites are related in exactness, one rule per position) and D-03 (the catalogue's `spread: "arrayOrElement"` fact says which callbacks flatten). No new decision.

## Read first
- `packages/front/src/lower/call-flows.ts` (the call's flow relation, T-FLOW-11) and `packages/tsir/src/builtins/flow-facts.ts` (the element-callback case: `resultElement` for `map`, the callback's own declared result otherwise, and `spread: "arrayOrElement"`), and `packages/front/src/ownership/exact.ts` (`R-Exact` over `programFlows`: `missingOnWidening`/`nonRecordFlow` at every `FlowSite`). `wideningFlows` and `lambdaResults` were deleted by T-FLOW-04/T-FLOW-13 and no longer exist.
- `packages/tsir/src/builtins/**` `flatMap` row (`CallbackFlow.spread`), `.tasks/epics/FLOW/tasks/T-FLOW-04-*.md` (the element-callbacks table row) and T-FLOW-06 (its handoff, once it lands: it edits the same function).
- `packages/front/test/ownership-exact.test.ts` and `fixtures/ownership-exact/`.

## Deliverables
- In exactness: for a callback whose catalogue flow has `spread: "arrayOrElement"`, relate the callback result type to the call's result element `R.elem`: if the result type is an array (or tuple) relate its element to `R.elem`; otherwise relate the result type itself to `R.elem`. A union result is related arm by arm. Reuse the existing flow relation (the same widening verdict and code as a `map` result), do not add a second one.
- Tests in `ownership-exact.test.ts` with fixtures: (1) `rs.flatMap<NotedRule>((r) => [r])`, (2) `rs.flatMap<NotedRule>((r) => others)` (`others: Rule[]`), (3) `rs.flatMap<NotedRule>((r) => r)` with `rs: Rule[]` (a non-array arm), each refused or converted; (4) controls that stay accepted and unchanged: `rs.flatMap((r) => [r])` (result element is `Rule`), `rs.flatMap<Rule>((r) => [r, r])`, `flatMap` over primitives, and a callback returning `readonly Rule[]`.
- If the chosen outcome is conversion rather than refusal, state in the handoff why the emitted Lean for each shape elaborates and `#guard`s against Node; otherwise the refusal code and message name `flatMap`.

## Interface
No new exports. Exactness refuses (or converts) a call it accepted before; goldens may move only if a fixture used such a call (none expected).

## Instructions
1. Reproduce the three shapes on main: extraction reports `extracted`, the translator `emitted`, `lake` fails.
2. Implement the relation; run the new tests green and the existing `ownership-exact.test.ts` unchanged.
3. Run `node scripts/gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` (expected no change; justify any).

## Tests replaced (deleted / moved)
- **New at the interface:** the three-shape refusal cases and the controls above.
- **Deleted:** none. **Kept unchanged:** the T-BLT-02 `library-callback-facts.test.ts` flatMap case (calling type result is the callback's `Rec[]`).

## Acceptance criteria
- [ ] The three shapes are refused (or convert and elaborate) — `pnpm vitest run packages/front/test/ownership-exact.test.ts` passes, the cases named in the handoff.
- [ ] Controls unchanged — same command.
- [ ] Mutations, killed/survivors reported: (a) drop the new relation for the spread arm; (b) relate only the array arm; (c) relate only the element arm; (d) relate the union's first arm only; (e) re-add `flow.spread !== undefined ||` to the `map` result-element rule (T-BLT-02 M13).
- [ ] Cheap gate: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, both generators `--check` exit 0.

## Pitfalls
- A `flatMap` callback may return a non-array value (`T`): flattening is one level and treats it as one element. Do not assume an array.
- Do not edit `packages/translate/**`: the translator cannot see `T | T[]`.
- Explicit `<NotedRule>` is the only way the result element differs from the callback's own element; an inferred call must stay accepted.

## Out of scope
- `flatMap` Lean evaluation (the library call still lowers to an opaque external for several callback shapes): see the BLT README "Known limits".
- Other library callbacks' relation to explicit type arguments: T-FLOW-18, T-FLOW-06.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
