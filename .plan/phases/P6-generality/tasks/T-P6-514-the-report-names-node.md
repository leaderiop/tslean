---
id: T-P6-514
title: "the report says that the program is taken to run in Node"
phase: P6
lane: evidence
status: claimed
owner: obj-O5
claimed_at: 2026-12-30
size: S
priority: normal
depends_on: [T-P6-490]
human_gate: null
touches:
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/test/*realm*.test.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-*.md"
  - "packages/front/test/date-local-time.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/mutation-ownership-params-realm.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "packages/translate/test/recorded/**"
  - "features/step-definitions/ExtractSteps.ts"
  - "features/ts_lean_extract.feature"
  - "spec/components/013-tsl-report.md"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/invariants.md"
  - "fixtures/golden/tsir/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/census/qadi-e2e.json"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-689
---

# T-P6-514 — The report names the environment

> **Filed 2026-12-28T13:39Z under PROTOCOL §16** by obj-O5 for O9, on the coordinator's order, from T-P6-490.

## Goal
A reader of the report sees that its results are about the program as Node runs it.

## Why
T-P6-490 finds the writes to built-in objects that the source shows, the global object under its names among them. It knows the names that Node gives (`globalThis`, `global`) and `window` and `self`. In a browser the global object has more (`document.defaultView`, `top`, `parent`, `frames`), and `(top as any).Math.abs = f` would change `Math.abs` unseen. T-P6-490 states in EL-COMP-007 §10 that the program runs in Node. The results rest on it, so the report has to say it too, and today no entry of it does.

## Instructions
1. The assumptions about the realm (`packages/front/src/ownership/realm.ts`, EL-COMP-007 §10) get the entry "the program runs in Node", once for a program and not for each function.
2. The text of the assumptions stands in every recording. This lands **together with the next change that makes all recordings again**, so that it costs no regeneration of its own. Look for that change first; if there is none, leave this task waiting.
3. **The change (coordinator, 2026-12-30):** it lands with T-P6-659, in the round of the next schema version: with T-P6-680 A or 683 B, if one of them brings it, otherwise behind T-P6-456 as the last change of the recordings. The recordings are made once for all of them. The code is prepared before, without the recordings.

## Acceptance criteria
- [ ] A test holds that the assumptions of a program and the report name Node
- [ ] The handoff names the change whose regeneration it shares
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
