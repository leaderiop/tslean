---
id: T-CHK-18
title: "Record external rest parameters exactly: empty tuple rest, union-of-tuples rest, variadic-generic rest, and a path-independent destructured-parameter id"
phase: CHK
lane: front
status: review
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

### 2026-10-05T12:20Z · impl-T-CHK-18 · claimed → review
- Did: `packages/front/src/lower/module.ts#externalParameters`: (1) empty tuple rest `...a: []` records NO entry (zero-argument tuple fact; `tupleElements` has no flags for it); (2) a rest typed as a union of tuples records ONE `array<opaque>` as an explicit, documented over-approximation (never the first member's list); (3) variadic-generic rest is already exact because the call's RESOLVED signature instantiates `T` (`variadicRest<[number, boolean]>(1, true, "s")` records `[num, bool, str]`, `genericRest(1, "x", true)` records `[num, str, bool]`); a spread or uninstantiated `T` is never lowered to an `extCall`, so it has no external (probed); a surviving `variadic` tuple element (not reachable by any probe) is defensively a trailing `array<opaque>`, not a scalar; (4) the destructured-parameter id `t:<module>#RecordAB` is `t:<owner module>#<shape name>` by the id grammar (`idModule`/`idName`); probes show it never embedded the callee's declaring `.d.ts` path (named package interfaces, enums and unions are all synthesized into the calling module the same way). It is pinned: same id for the declaration file at `index.d.ts` and `dist/types/other-name.d.ts`; moving the importing module changes only the module slot (`src/nested/renamed.ts`), never the name, and no `node_modules`/declaring-file/temp-dir text enters the id. All four decisions are in the doc comment of `externalParameters`. Fixtures: `pkg-src/index.d.ts` (+emptyRest, unionRest, variadicRest, genericRest), `pkg-input.ts` (+4 calls). Tests: two new `it`s in `externals-params.test.ts` (rest shapes; id independence across declaration and importing-module locations). Every read added is `certain` and made for any rest type, so the lower-panic sweep reaches it with no BARE/UNREACHED entry.
- Acceptance: `pnpm vitest run packages/front/test/externals-params.test.ts packages/front/test/externals-register.test.ts` exit 0 (8 tests); `node scripts/gen-tsir-goldens.mjs --check` exit 0 (48 byte-identical); `node scripts/gen-corpus-lean.mjs --check` exit 0 (129 byte-identical); `pnpm vitest run packages/front` exit 0 (60 files, 4176 tests); `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (418 tasks valid); `node scripts/check-plan.mjs --check-trackers` after the merge: not yet run (reviewer).
- Tree: see the commit; base f85635555dff308183f3e4db1814de8144e9473f (claim commit). Diff touches no scripts/**, vitest.config, package.json, lockfile, lakefile, toolchain or schema.ts, so the cheap gate applies (full `pnpm check` not run).
- Baseline-only: no (cheap gate only; reviewer's full run pending).
- Probes: 4 mutations, all killed by `externals-params.test.ts`: M1 empty rest treated as array (1 test failed); M2 union rest treated as the first member's expansion (1 failed); M3 variadic/tuple element dropped (1 failed); M4 path re-embedded (`declIdFor` returns `t:${sourceFile.fileName}#name`, in types.ts, reverted; 2 failed). Survivors: none. The defensive `variadic`-element branch is unreachable by any fixture and has no mutation test.
- Regenerated artifacts: unchanged (goldens and corpus byte-identical; digest not touched).
- Flakes: none (load average 14 to 18).
- Evidence: this commit.
- Deviations: (1) the task's "path-independent id" needed no code change: the id was already free of the declaring file's path; the module slot is the owner module by grammar and cannot be dropped (`TypeId` requires a path). Pinned instead, with the rationale in the doc comment. (2) Shape 3 (variadic rest) needed no code change either, for the reason above. Both accepted by the implementer; reviewer to confirm.
- Open: (a) a `t:` id whose repo-root prefix does not match the file's real path (a symlinked temp dir, `/var` vs `/private/var`) falls back to an absolute path in `declIdFor` (`types.ts`); not reachable in the repo's own runs, not in `touches`; needs filing if wanted. (b) `lower-panic` sweep has no fixture with an empty or union tuple rest, so those two branches are reached only by `externals-params.test.ts`, not by fault injection (their reads are `certain` and are the same reads an array rest makes).
- Next: nothing blocks. Reviewer re-runs the acceptance commands and `--check-trackers` on main.
