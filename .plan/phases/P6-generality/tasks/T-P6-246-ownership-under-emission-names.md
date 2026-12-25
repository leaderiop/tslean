---
id: T-P6-246
title: "A written parameter named by an emitter word (`some`) is refused as not uniquely owned: the renaming for emission leaves the ownership facts at the old id"
phase: P6
lane: translate
status: in-progress
owner: wf183-impl-T-P6-246
claimed_at: 2026-12-25T22:21Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/scoped-names.ts"
  - "packages/translate/test/ownership-under-emission-names.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-246 — the ownership facts under the emission names

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf177-impl-T-P6-216, from finding F2 of the review of T-P6-216. Older than that task. Loud: a refusal of a function that has an emission.

## Goal
Every fact of a function that names a local names it by the id its emission uses.

## Why
`withEmissionNames` gives a parameter whose name is a word of the emitter another id (`l:some` → `l:some#0`). It renames `params`, the body and `effects.mutatesParams`, and leaves `ownership.ownedLocals`, `borrowedLocals` and `escapingLocals` at the old id. Its comment says a parameter keeps its id; that is false for such a word. `backwardModeOf` reads the renamed function (`funs.ts`, `scope.ts`), so it does not find the parameter among the owned ones.

Measured on the module of `packages/translate/test/support/backward-module.ts` with the id `l:c` replaced everywhere:
- by `l:there`: `bump` and `useBump` are emitted;
- by `l:some`: `bump` is refused TSL-E501 "writes its parameter `c` (l:some#0), which is not proven uniquely owned at every call site", and `useBump` TSL-E507.

The front end refuses `there.x = 1` on a parameter today (TSL-E314), so the probe is TSIR built by hand. The same stale id makes `name-capture.test.ts` report "local `some` is emitter vocabulary" for a translator fixture with a borrowed parameter of that name (`borrowedLocals`), though its Lean is right.

## Read first
- `packages/translate/src/scoped-names.ts`: `withEmissionNames`, `bind`
- `packages/translate/src/backward-mode.ts`: `backwardModeOf`
- `packages/translate/test/name-capture.test.ts`: the scan of the renamed function

## Instructions
1. Red first: the measured case, for an owned and for an escaping parameter (its refusal must be the one of an escaping parameter), and for two parameters of which one is renamed.
2. Rename the three lists. They also name top-level locals of the body, whose emitted ids the walk of the body gives: a list with only its parameters renamed is half a fix. Correct the comment.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/ownership-under-emission-names.test.ts packages/translate/test/backward-mode.test.ts packages/translate/test/name-capture.test.ts` → exit 0, the first red before the fix
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Which writes to a parameter the front end admits (TSL-E314).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
