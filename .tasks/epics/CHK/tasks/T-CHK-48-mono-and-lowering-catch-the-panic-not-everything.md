---
id: T-CHK-48
title: "The four catch-alls around checker reads in mono.ts and lower/module.ts catch the contained panic, not every error: a defect is thrown"
phase: CHK
lane: front
status: in-progress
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
- [ ] `rg -n -U '\} catch \{' packages/front/src/mono.ts packages/front/src/lower/module.ts` → no match around a checker-reaching body (each remaining bare catch, if any, is named in the handoff with its purpose).
- [ ] The eight mutations each fail a named test.
- [ ] `pnpm vitest run packages/front/test/catch-panic-not-defect.test.ts packages/front/test/lower-panic.test.ts packages/front/test/panic-survivors.test.ts packages/front/test/mono.test.ts` exits 0.
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0 (byte-identical).
- [ ] `node scripts/check-plan.mjs` exits 0

## Out of scope
- The typed catchers that already rethrow a defect (`types.ts` `collectTypeDecls`, `trust.ts`, `module-init.ts`, `literal-range.ts`, `adapters/effect.ts` `serviceTable`, `lower/module.ts` `contained`/`olderCauseOrNonFinite`) and the I/O catchers (`specs.ts`, `origin.ts`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
