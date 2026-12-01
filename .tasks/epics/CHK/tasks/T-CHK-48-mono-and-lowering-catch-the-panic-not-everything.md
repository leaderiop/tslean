---
id: T-CHK-48
title: "The four catch-alls around checker reads in mono.ts and lower/module.ts catch the contained panic, not every error: a defect is thrown"
phase: CHK
lane: front
status: review
owner: wf17-impl-T-CHK-48
claimed_at: "2026-12-01T01:33:33Z"
size: S
priority: normal
depends_on: [T-CHK-13, T-CHK-41]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/catch-panic-not-defect.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.51]
fulfils: []
relates: [T-CHK-41, T-CHK-EXIT]
---

# T-CHK-48 — The mono and lowering catch-alls catch the panic, not everything

> **Filed 2026-11-30 under PROTOCOL §6.5** (`[wf16-impl-T-CHK-EXIT]`) from the T-CHK-EXIT measurement of the gate "panic containment exists once" (`rg -n "catch" packages/front/src | rg -v '^packages/front/src/tsapi'`).

## Goal
The four bare `catch { … }` blocks that wrap checker-reaching code outside `tsapi.ts` catch only a contained checker panic (`CheckerPanicError`, which `InfiniteLiteralTypeError` extends) and keep their fallback for it; any other error is a defect and is thrown, as T-CHK-13 made the declaration-owning catchers do and T-CHK-41 made the trust scan do.

## Why
Since T-CHK-01 no native checker panic leaves the adapter (`tsapi.ts` `contain`: a panic is a typed miss; `certain` turns it into `CheckerPanicError` where an answer is required). Four catchers still say they contain a native panic and swallow every error:
- `packages/front/src/mono.ts:448` `planMonomorphizationSafe`: `catch { return <empty plan> }`;
- `packages/front/src/mono.ts:504` the call walk of the planner: `catch { /* The native checker panicked on this call */ }`, the call site is skipped;
- `packages/front/src/lower/module.ts:252` the planner's `mapArg`: `catch { return null }` around `mapType`;
- `packages/front/src/lower/module.ts:1031` `mapBinding`: `catch { return null }` around `mapType`.
Each fallback is safe (a generic stays uninstantiated and refuses; a binding is not inferable), but a `TypeError` of the planner or of the type mapper reads as a checker panic: the cause is lost and the run degrades silently. This is T-CHK-41's class (C09.44) at the four catchers T-CHK-13 and T-CHK-41 did not own.

## Findings addressed
- C09.51: closed.

## Decision
- D-09 Rule 2(e) and enforcement (ii), as T-CHK-41 read it: a contained read that panics is refused or degraded; a defect is not swallowed with it.

## Read first
- `packages/front/src/tsapi.ts` (`contain`, `certain`, `CheckerPanicError`, `InfiniteLiteralTypeError`); T-CHK-41 (the same change in `trust.ts`) and its test in `packages/front/test/empty-tuple.test.ts`; `packages/front/test/panic-survivors.test.ts` (how a proxy adapter injects a fault).

## Deliverables
- `mono.ts` and `lower/module.ts`: each of the four `catch` blocks binds the error, keeps its fallback for `error instanceof CheckerPanicError`, and rethrows anything else; the comments say "a contained checker panic" (not "the native checker panicked").
- `packages/front/test/catch-panic-not-defect.test.ts`: for each of the four sites, a non-panic error injected into the guarded code (a proxy adapter, or a stubbed query, as T-CHK-41 and `panic-survivors.test.ts` do) is thrown out of the extraction, with a control per site: a `CheckerPanicError` at the same read keeps today's fallback. Classify the file per `vitest.config.ts` `SPAWNING_TESTS` / `tests/vitest-projects.test.ts` rule (d) if it spawns (amend touches per §6.3 if that needs `vitest.config.ts`).

## Instructions
1. Write the eight cases first (four defect cases fail today, four controls pass).
2. Change the four catches.
3. Mutations: put each catch-all back in turn (its defect case fails); drop each fallback (its control fails). Record killed/survivors.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/front/test/catch-panic-not-defect.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `lower-panic.test.ts`, `panic-survivors.test.ts`, `mono.test.ts`, `mono-inference.test.ts`, `mono-defaults.test.ts`, the goldens and the corpus (byte-identical).

## Acceptance criteria
- [x] `rg -n -U '\} catch \{' packages/front/src/mono.ts packages/front/src/lower/module.ts` → no match around a checker-reaching body (each remaining bare catch, if any, is named in the handoff with its purpose).
- [x] The eight mutations each fail a named test.
- [x] `pnpm vitest run packages/front/test/catch-panic-not-defect.test.ts packages/front/test/lower-panic.test.ts packages/front/test/panic-survivors.test.ts packages/front/test/mono.test.ts` exits 0.
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0 (byte-identical).
- [x] `node scripts/check-plan.mjs` exits 0

## Out of scope
- The typed catchers that already rethrow a defect (`types.ts` `collectTypeDecls`, `trust.ts`, `module-init.ts`, `literal-range.ts`, `adapters/effect.ts` `serviceTable`, `lower/module.ts` `contained`/`olderCauseOrNonFinite`) and the I/O catchers (`specs.ts`, `origin.ts`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T01:57Z · wf17-impl-T-CHK-48 · in-progress → review
- Did: the four catch-alls bind the error, keep their fallback only for `error instanceof CheckerPanicError` (which `InfiniteLiteralTypeError` extends) and rethrow anything else: `mono.ts` `planMonomorphizationSafe` (empty plan) and the planner's call walk (call site skipped); `lower/module.ts` the planner's `mapArg` (null, not inferable) and `mapBinding` (null, instance refused TSL-E122). Comments say "a contained checker panic". New `packages/front/test/catch-panic-not-defect.test.ts`, eight cases (four defect, four controls): sites 1 and 2 through the exported planner (`planMonomorphizationSafe` / `planMonomorphization`) over the mono fixture (site 1: a proxy adapter whose first `symbolAt`, in the generic collection outside the call walk, throws; site 2: the `mapArg` input throws); sites 3 and 4 through `buildProgram` over the mono fixture with a proxy adapter that throws while `mapType` runs directly under `mapArg` / `mapBinding` (stack-frame match). Four defect cases failed before the change, four controls passed.
- Deviations (for the reviewer):
  1. Sites 1 and 2 are driven at the planner's exported interface, not through `extractProgram`: the extraction's adapter cannot be proxied, and a fault through `mapArg` in the extraction is caught first at site 3. Site 3's defect case is the extraction-level evidence that sites 1 and 2 let it through (it is killed by the site 1 and site 2 catch-all mutations too).
  2. Site 4's defect is not "thrown out of the extraction": `mapBinding` runs inside the lowering's per-declaration containment `contained` (`lower/module.ts`, listed Out of scope), which refuses ANY throw TSL-E241 with its message. The test pins that the TypeError leaves `mapBinding` and the declaration is refused TSL-E241 carrying "a defect of the lowering", and that no "a type argument does not map to a verified type" refusal appears. Note: the Out of scope bullet calls `contained` a typed catcher that "already rethrows a defect"; on main it catches every error (refuses E241, or E218 for `InfiniteLiteralTypeError`) and rethrows nothing. The cause is kept in the refusal message, so it is not a silent degradation, but it contradicts the `CheckerPanicError` doc comment in `tsapi.ts` ("catches THIS class, never a bare Error"). Not filed (outside touches, and possibly intended since T-CHK-37); flagged for T-CHK-EXIT / the reviewer.
  3. First attempt used `vi.mock("../src/types.ts")`; it did not apply in the whole-package run (`isolate: false`, `lower/module.ts` already loaded), so the faults are injected through a proxy adapter instead (commit 3).
- Acceptance:
  - `rg -n -U '\} catch \{' packages/front/src/mono.ts packages/front/src/lower/module.ts` → exit 1, no match (no bare catch remains in either file).
  - Mutations (each run against the new file): site1 catch-all restored → killed by "a TypeError out of the planner is thrown, not read as a panic" (+ site 3 defect); site1 fallback dropped → killed by "control: a contained panic in the planner degrades to an empty plan"; site2 catch-all → "a TypeError while resolving a call is thrown, not read as a panic" (+ site 3 defect); site2 fallback dropped → "control: a contained panic while resolving a call skips the call site"; site3 catch-all → "a TypeError mapping a type argument is thrown out of the extraction"; site3 fallback dropped → "control: a contained panic mapping a type argument leaves the generic unresolved, refused TSL-E122" (the control pins mapArg's own reason "(a type argument is not inferable or does not map to a verified type)", added after this mutation first survived because site 2 skipped the call instead); site4 catch-all → "a TypeError re-mapping a binding is thrown out of mapBinding: …"; site4 fallback dropped → "control: a contained panic re-mapping a binding refuses the instance TSL-E122". 8/8 killed, 0 survivors.
  - `pnpm vitest run packages/front/test/catch-panic-not-defect.test.ts packages/front/test/lower-panic.test.ts packages/front/test/panic-survivors.test.ts packages/front/test/mono.test.ts` → exit 0, 4 files, 327 passed.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical).
  - `node scripts/check-plan.mjs` → exit 0 (551 tasks valid; 2 stale-tracker warnings, by design on a branch).
  - `pnpm check` exits 0 → not an acceptance line of this task; the full gate is deferred to §9 step 5 (no §7 exception (a)/(b): the diff touches no scripts/**, package.json, lockfile, lakefile, toolchain, schema.ts or vitest.config.*).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `npx vitest run tests/vitest-projects.test.ts` → exit 0, 7 passed (the new file spawns nothing; rule (d) passes without a SPAWNING_TESTS entry, no vitest.config.ts change).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 96 files, 7124 passed (load 10.4); check-steps one at a time via `m.run()`: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean → each exit 0 (run on the final src; only the test file changed after). 75/76 not run: the translator output and Lean are byte-identical (74 and the corpus --check).
- Scope: `git diff --stat main...HEAD` → the task file, `packages/front/src/mono.ts`, `packages/front/src/lower/module.ts`, `packages/front/test/catch-panic-not-defect.test.ts` (all in touches); no tracker edits on the branch.
- Open: deviation 2 (the `contained` catch-all, out of scope here). baseline-only: n/a (reviewer's full run).
