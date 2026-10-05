---
id: T-OUT-06
title: "Decide and delete the translator code that has no production caller after OUT-01: guard.ts, the extern-template renderers (explicit decision), load.ts"
phase: OUT
lane: translate
status: in-progress
owner: implementer-T-OUT-06
claimed_at: 2026-10-05T21:28Z
size: S
priority: normal
depends_on: [T-OUT-01, T-OUT-05, T-P2-57]
human_gate: null
touches:
  - "packages/translate/src/guard.ts"
  - "packages/translate/src/load.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/test/guard.test.ts"
  - "packages/translate/test/load.test.ts"
  - "scripts/check-regeneration.mjs"
  - "scripts/check-steps/77-regeneration.mjs"
  - "spec/README.md"
  - "spec/process/definitions-of-done.md"
kpis: []
adrs: [ADR-EL-013]
evidence: []
ccr: CCR-EL-210
decision: [D-05]
findings: [C10.1]
fulfils: []
relates: [T-OUT-01, T-OUT-02, T-CHK-08, T-CHK-17]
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

- **Explicit decision on `renderExternalTemplate` / `renderExternal` (added 2026-10-05 [claude-filer20] from the T-CHK-08 reviewer, items b, c, d).** T-CHK-08 made `renderExternal` print the recorded parameters (`A → B → R`, a rest parameter as a list type), but its only caller is `guard.test.ts`; no committed gate elaborates the rendered template with `lake env lean`. The task decides, in the claim and the handoff, between:
  1. **Delete (default):** the two renderers go, with `renderTsirType` if no one else calls it; `guard.test.ts` goes with `guard.ts`.
  2. **Keep and gate:** if a consumer has appeared since (re-run the `rg`), add a committed `externals-template.test.ts` that renders the template for the golden externals plus a fixed-then-rest and a generic case and elaborates it with `lake env lean` (skipped like the other `lake` tests where the toolchain is absent).
  Whichever is chosen, the handoff says why. Never leave a renderer that nothing calls and nothing elaborates.
- **Stale comment** at `packages/translate/src/externals.ts:42-47` (it says the goldens' `externals[].params` are empty; since T-CHK-08 they are recorded): deleted with the renderer, or rewritten to say that `externalSignature` derives from the call site for the corpus and `params` is recorded for the checker-resolved view. Folded here because the comment documents the renderer's input.
- **Accepted limit, recorded (item d):** the template maps every unmappable type of one external's origin to the same universe variable (in `map`, the callback result, `thisArg: any` and the element type all become `α0`). This is harmless for an opaque declaration (nothing is applied at the template's types) and is not fixed here; if option 2 is chosen, the doc comment of `renderExternalTemplate` states it, and the elaboration test pins that the `map` external still elaborates.

## Instructions
1. Re-run the `rg` above on main; if a consumer appeared, keep what it uses and say so in the handoff.
2. Delete, run `pnpm vitest run packages/translate/test`, `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`.

## Acceptance criteria
- [ ] The renderer decision (delete or keep-and-gate) is recorded in the handoff; with 'keep', `pnpm vitest run packages/translate/test/externals-template.test.ts` elaborates the template with `lake env lean`; the stale comment at `externals.ts:42-47` no longer exists as written
- [ ] Deletion check (option 1; with option 2 drop `renderExternalTemplate` from the pattern): `rg -n "withHeader|splitHeader|bodyMatchesHeader|renderExternalTemplate|loadProgram" packages scripts tests` → no match
- [ ] Corpus byte-identical: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Out of scope
- Everything else of T-OUT-02.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
