---
id: T-CHK-18
title: "Record external rest parameters exactly: empty tuple rest, union-of-tuples rest, variadic-generic rest, and a path-independent destructured-parameter id"
phase: CHK
lane: front
status: claimed
owner: impl-T-CHK-18
claimed_at: 2026-10-05T09:58Z
size: S
priority: normal
depends_on: [T-CHK-17]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/fixtures/externals-params/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.15]
fulfils: []
relates: [T-CHK-17, T-CHK-08, T-OUT-06]
---

# T-CHK-18 — Record external rest parameters exactly

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-CHK-17 reviewer's "Gaps (for the filer)". T-CHK-17 is `done`; this is the follow-on.

## Goal
`externalParameters` (`packages/front/src/lower/module.ts`) records the right arity and types for the rest shapes T-CHK-17 left on the array fallback, and the id recorded for a destructured parameter no longer depends on the file path. A shape that cannot be recorded exactly is recorded as a deliberate, documented over-approximation, never silently.

## Why
The T-CHK-17 reviewer probed through `extractProgram` with a throwaway package `.d.ts`:
1. **Empty tuple rest** `...a: []` is recorded `[array<opaque>]`; the arity is 0. `tupleElements` answers `undefined` for the empty tuple, so the array fallback fires.
2. **Union-of-tuples rest** `...a: [number] | [string, boolean]` is recorded `[array<opaque>]`; the positional arity is not one list (overload-like).
3. **Variadic-generic rest** `...a: [...T, string]` (and similar) is recorded on the fallback.
4. **Destructured-parameter id** is `ref t:input.ts#RecordAB`, a synthesized record id that depends on the file path and the temp project (T-CHK-17 handoff, Open).

## Findings addressed
- C09.15: the remaining unpinned parameter shapes.

## Decision
- D-09 Rules 2 and 3 (parameter types come from the adapter). For each of 1 to 3 the task decides with evidence: expand exactly (empty rest records no entry), or record one `array` of the explicit over-approximation and say so in the doc comment of `externalParameters`. For 4, the id must not embed the declaring file's path (follow the id grammar of D-05 and T-OUT-05).

## Read first
- `externalParameters` in `packages/front/src/lower/module.ts` and its tuple expansion (T-CHK-17); `packages/front/test/externals-params.test.ts` and its fixture dir; the T-CHK-17 reviewer entry.

## Deliverables
- Fixture functions for each of the four shapes, with assertions pinning the recorded list; any fix to `externalParameters` with the fixture as its regression.
- A test that the destructured-parameter id is identical when the same declaration lives in two differently named files or directories.
- Mutation proof in the handoff, one per shape (empty rest treated as array, union rest treated as the first member, variadic rest dropped, path re-embedded in the id); each fails the new assertions.

## Acceptance criteria
- [ ] `pnpm vitest run packages/front/test/externals-params.test.ts packages/front/test/externals-register.test.ts` passes; the mutations fail it
- [ ] `node scripts/gen-tsir-goldens.mjs --check` and `node scripts/gen-corpus-lean.mjs --check` exit 0 (unchanged unless the handoff justifies a delta)
- [ ] `pnpm vitest run packages/front` exits 0 and `pnpm typecheck:packages` exits 0
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

## Out of scope
- `renderExternal` and the external template (T-OUT-06).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
