---
id: T-P6-143
title: "The `TSL-E509` row of the diagnostics spec names the carriers with no codec (`unknown`, `RegExp`, `Date`, an Effect value)"
phase: P6
lane: process
status: done
owner: wf146-impl-T-P6-143
claimed_at: 2026-12-24T19:05Z
size: S
priority: normal
depends_on: [T-TRK-55]
human_gate: null
touches:
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-377
---

# T-P6-143 — the `TSL-E509` row and the carriers with no codec

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf145-rev-T-TRK-55`, the reviewer of T-TRK-55, whose `touches` hold no spec file.

## Goal
The `TSL-E509` row of `spec/components/008-tsl-diagnostics.md` states every type the translator refuses to throw under the opaque error carrier.

## Why
The row lists the types with no `tsl-value/0` form and then says "Any other thrown value … is thrown as its encoding". Since T-TRK-55 (and since T-P6-07 for `RegExp`) a thrown value that holds an `unknown`, a `RegExp`, a `Date` or an Effect value is `TSL-E509` too: its form is `raw`, but its Lean carrier is no `TslValue` (`noCodecReason`, `packages/translate/src/codec.ts`). The behaviour is right; the text is behind it.

## Read first
- `noCodecReason` in `packages/translate/src/codec.ts`, `thrownValue` in `packages/translate/src/stmt.ts`
- `packages/translate/test/no-codec-agreement.test.ts`; `spec/components/009-drt-encoding.md` §7.3; `spec/components/012-jsstring-semantics.md` (the `RegExp` sentence)

## Instructions
1. Add the four carriers to the row, and say that the oracle gives the same reason.
2. Add the CCR-EL entry of PROTOCOL §8.

## Acceptance criteria
- [x] The `TSL-E509` row names `unknown`, `RegExp`, `Date` and Effect values
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- Any change of the translator.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T19:07Z · wf146-impl-T-P6-143 · claimed → in-progress → review
- Did: `spec/components/008-tsl-diagnostics.md` (revision 1.108): the `TSL-E509` row names `unknown`, `RegExp`, `Date` and Effect values (`Effect`, the adapter's `Option`, `Result`, `never`), says where they may stand, that a declaration with such a field has no codec, and that the detail is the oracle's reason for a parameter of the type; the paragraph after the table names `noCodecReason` and its test. `spec/README.md` (revision 1.382): CCR-EL-377. No code changed.
- Acceptance:
  - `grep '^| .TSL-E509' spec/components/008-tsl-diagnostics.md`, piped through a `grep` for each of the four carriers → exit 0
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries, 288 links, 372 registered and cited)
  - `pnpm check` → deferred to the sentinel (§9.2), not run, box unticked
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-143` → exit 0. No generator reads these files, no `packages/` file and no check-step input changed.
- Tests: `npx vitest run` of `packages/translate/test/no-codec-agreement.test.ts` → exit 0 (the row's claims), `throw-values.test.ts` → exit 0, `elaboration-depth-spec.test.ts` → exit 0 (5 passed; it reads the changed spec file)
- Tree: spec commit 7e8506c41, its tree 0d5c5630604c7366dd0e66026adaf937ccb8f196; base 886cd091f
- Baseline-only: no full check was run (§9.2)
- Probes: no guard or branch was added, so no mutation applies. A throwaway probe (deleted) threw each carrier at 7 positions: all are refused with the carrier's reason alone and in an array, a tuple, an option and a map value; Effect values are emitted as a set's element and a map's key. The row names only the positions that hold for all four.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commit above
- Deviations: none
- Open: T-P6-146 filed (`mentionsEffect` does not read a set's element or a map's key). T-P6-108 is active and also prepends to the two Change History cells: whoever merges second keeps both entries and bumps the revisions again (§8).
- Next: review; the change is text only

### 2026-12-24T19:10Z · wf146-rev-T-P6-143 · review → done (approved, §9.2)
- Diff: three paths, all in `touches`; tracker diff empty; text only. Read against `noCodecReason`, `mentionsEffect`, `thrownValue` and EL-COMP-009 §7.3.
- Probe (own, deleted): `unknown`, `RegExp`, `Date`, `Effect`, Effect `Option`, `Result` and `never`, thrown at 8 positions. Each is refused with the carrier's reason alone and in an array, a tuple, an option, a map value and a function's result; the detail equals the oracle parameter's reason everywhere, also for `null`, `bigint`, a function and an option of `null`. As a set's element and a map's key the first three are refused, the Effect ones are emitted (T-P6-146, confirmed).
- Changed by the reviewer (wording, §9.2 rule 2): the row did not say that an `unknown`, a `RegExp` or a `Date` is refused as a set's element and a map's key too; it does now.
- Acceptance, on the tree rebased onto 425862f3d: the row matches a `grep` for each of the four carriers → exit 0; `check-registries`, `check-links`, `check-ccr` → exit 0; `pnpm check` → deferred to the sentinel (§9.2), not run.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-143` → exit 0.
- Pre-merge gate: no package touched, so no package suite; `run-check.mjs --step 11-dod-table` → exit 0; `npx vitest run` of the 8 files the wave names plus `no-codec-agreement`, `throw-values`, `elaboration-depth-spec` and `tests/check-plan` → exit 0 (12 files, 592 tests).
- Mutations: the CCR citation in 008 renumbered → `check-ccr` exit 1; the register entry renumbered → `check-ccr` exit 1; the `Date` line of `noCodecReason` removed → `no-codec-agreement.test.ts` 4 failed. 3/3 killed.
- Regenerated artifacts (R4): none listed, none affected
- Baseline-only: no full check was run (§9.2); no failure in the runs above
- Open: the one-line `TSL-E509` text of `TRANSLATOR_CODES` (`packages/translate/src/refusal.ts`) still lists only the types with no form; the translator is out of scope here, so it is left for T-P6-146 or a later task on that file.
