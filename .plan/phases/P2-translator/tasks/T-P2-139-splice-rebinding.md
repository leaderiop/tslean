---
id: T-P2-139
title: "Rebind Array#splice on an owned local builder: a Lean model of splice's clamping, a REBINDINGS row, TSL-E313 narrowed"
phase: P2
lane: translate
status: in-progress
owner: wf85-impl-T-P2-139
claimed_at: 2026-12-15T21:51Z
size: M
priority: normal
depends_on: [T-P2-31]
human_gate: null
touches:
  - "lean/TsLean/Array.lean"
  - "packages/translate/src/builders.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/translate/test/splice-rebinding*.test.ts"
  - "packages/translate/test/fixtures/splice-rebinding*/**"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/fixtures/local-builder-rebinding/input.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-316
---

# T-P2-139 — `splice` on an owned local builder

> Filed by wf54-impl-T-P2-31 (PROTOCOL §6 step 5): T-P2-31's title names `splice`, which it did not deliver (handoff deviation 2: no Lean model of its clamping in `lean/TsLean`).

## Goal
`out.splice(start, deleteCount, ...items)` as a statement on an owned, non-escaping local builder (spec 007 §4a) extracts and is emitted as a rebinding `out := TsLean.Array.splice out start deleteCount items`, whose clamping of negative / out-of-range `start` and `deleteCount` (ECMA-262 §23.1.3.31) matches Node.

## Read first
- `packages/translate/src/builders.ts` (`REBINDINGS`), `packages/front/src/lower/receiver-mutation.ts` (`REBINDABLE_MEMBERS`), spec 007 §4a
- ECMA-262 §23.1.3.31 `Array.prototype.splice`

## Deliverables
- a `TsLean.Array.splice` model (number arguments as `JsNum`: `ToIntegerOrInfinity`, the relative-index clamping, an omitted `deleteCount`); `#guard`s against Node for the clamping edges (negative, NaN, ±Infinity, past the end);
- the `Array#splice` row in both tables (the test pinning them equal stays), the statement form only (a kept result stays `TSL-E313`);
- spec 007 §4a and the spec 008 `TSL-E313` row narrowed, with a CCR.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/splice-rebinding.test.ts` exit 0 with splice builders extracted and `#guard`ed against Node; a kept `splice` result stays `TSL-E313`
- [ ] `node scripts/check-lean-axioms.mjs TsLean` clean; `lake build` exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `lean/TsLean/**` changes trigger the full DRT mutation run for the reviewer (§9 exceptions).

## Out of scope
- `sort`, `reverse`, `fill`, `copyWithin` (no rebinding planned).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; acceptance test path moved to the task-prefixed file. Reason (judge): Its new tests move from the shared `local-builder-rebinding.test.ts` and its fixtures to task-prefixed files. The same plan commit updates the task body's test paths. Then only T-P2-138 edits the shared rebinding test, so T-P2-138 and T-P2-139 run in parallel.
