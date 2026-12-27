---
id: T-P6-239
title: "The translator re-types reads of an `unknown` element that the front end now types itself"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-215, T-P13-03, T-P6-360, T-P6-362]
human_gate: null
touches:
  - "packages/translate/src/expr/absentable.ts"
  - "packages/translate/src/expr/fallible.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/model-run/expr/index-read.ts"
  - "packages/translate/test/unknown-element-nil-test.test.ts"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/unknown-tuple-member-narrowing.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-239 — off-kind reads of the carrier in the translator

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf177-impl-T-P6-215. A cleanup: no program is translated otherwise.

## Goal
One place decides that a read of an `unknown` element is the carrier.

## Why
T-P6-175 and T-P6-198 made the translator read an element, a tuple member or a name at the carrier where the front end had recorded it at the checker's `{}`. Since T-P6-215 the front end records the carrier: over the 522 fixture projects, none of the 620 reads of an `unknown` element is at another type than the carrier or one kind of it. `testedCarrier`, `readsCarrierOffKind` and `namesCarrier` (`packages/translate/src/expr.ts`, used by `stmt.ts` and `model-run.ts`) change nothing the front end produces. It was not done in T-P6-215 because two other tasks held the hub.

## Read first
- `packages/translate/src/expr.ts`: `readsCarrierOffKind`, `namesCarrier`, `testedCarrier`, `carrierAt`

## Instructions
1. Count such reads again on `main` first; a TSIR file another tool writes may still hold one, and must be refused, never emitted at a wrong type (`carrierAt`).
2. Remove the re-typing and the tests of it alone. Keep the refusal.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/unknown-element-nil-test.test.ts packages/translate/test/unknown-element-after-nil-test.test.ts packages/translate/test/unknown-tuple-member-narrowing.test.ts packages/translate/test/element-of-narrowed-unknown.test.ts` → exit 0
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The narrowing of the carrier to a kind.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-362: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T22:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `model-run.ts` was split by T-P6-362. The task now names `model-run/expr/index-read.ts`; the table old name → new module is in the handoff of T-P6-362. The claim narrows or adds as the code asks.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/absentable.ts`, `expr/fallible.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.
