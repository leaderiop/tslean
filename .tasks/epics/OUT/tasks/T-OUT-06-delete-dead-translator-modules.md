---
id: T-OUT-06
title: "Delete the translator code that has no production caller after OUT-01: guard.ts, the extern-template renderers, load.ts"
phase: OUT
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-OUT-01, T-OUT-05]
human_gate: null
touches:
  - "packages/translate/src/guard.ts"
  - "packages/translate/src/load.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/test/guard.test.ts"
  - "packages/translate/test/load.test.ts"
kpis: []
adrs: [ADR-EL-013]
evidence: []
ccr: null
decision: [D-05]
findings: [C10.1]
fulfils: []
relates: [T-OUT-01, T-OUT-02]
---

# T-OUT-06 — Delete the translator code that has no production caller after OUT-01

## Goal
The code of the deleted three-file layout (ADR-EL-013) that only its own tests still call is gone: no production module, script or CLI command reads it.

## Why
Found by T-OUT-01: with the three-file layout (`FunsExternal_Template.lean`) removed from `translate()`, these have no caller outside their tests:
- `packages/translate/src/guard.ts` (`withHeader`, `splitHeader`, `bodyMatchesHeader`, `headerFor`, `HEADER_PREFIX`): the content-hash header of the template file;
- `renderExternalTemplate` and `renderExternal` in `packages/translate/src/externals.ts` (`renderTsirType` only if no one else calls it): the renderer of that template;
- `packages/translate/src/load.ts` (`loadProgram`, `loadProgramFromJson`): no consumer; the CLI reads goldens through `readTsirGoldens`.
`rg -n "withHeader|renderExternalTemplate|loadProgram" -g '*.ts' -g '*.mjs' packages scripts tests` shows only their own tests.

## Deliverables
- Delete the three modules' dead parts and `guard.test.ts` / `load.test.ts` with them (waste once nothing calls them). `externals.ts` keeps `collectExternalSignatures`, `externalSignature` and `renderExternalsFile`.

## Instructions
1. Re-run the `rg` above on main; if a consumer appeared, keep what it uses and say so in the handoff.
2. Delete, run `pnpm vitest run packages/translate/test`, `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`.

## Acceptance criteria
- [ ] Deletion check: `rg -n "withHeader|splitHeader|bodyMatchesHeader|renderExternalTemplate|loadProgram" packages scripts tests` → no match
- [ ] Corpus byte-identical: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Out of scope
- Everything else of T-OUT-02.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
