---
id: T-CHK-17
title: "Pin the recorded external parameters on the shapes the source fixture cannot reach: fixed-then-rest, tuple rest, `this`, destructured and default parameters"
phase: CHK
lane: front
status: claimed
owner: implementer-T-CHK-17
claimed_at: 2026-10-05T07:41Z
size: S
priority: normal
depends_on: [T-CHK-08]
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
relates: [T-CHK-08, T-OUT-06]
---

# T-CHK-17 — Pin the recorded external parameters on the shapes the source fixture cannot reach

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-CHK-08 reviewer's report, items (a), (e), (f) (`[claude-filer20]`). Items (b), (c), (d) of the same report are folded into **T-OUT-06** (the renderer's fate), not here.
>
> **Checked first, per §6.5:** no open task touches `externals-params.test.ts` or `externalParameters` in `lower/module.ts` (`rg -l "externals-params|externalParameters" .tasks .plan`: only the done T-CHK-08 and the open T-OUT-02/05/06 for other purposes). T-CHK-08 is `done`, so its test cannot be reopened; this is the small follow-on test task.

## Goal
`externalParameters` (`packages/front/src/lower/module.ts`, T-CHK-08) is pinned on every parameter shape a TypeScript signature can have, with the surviving mutation killed and the unverified tuple-rest case decided with evidence. No change of behaviour unless a fixture proves a defect (then the fix lands here, with the fixture as its regression test).

## Why
The T-CHK-08 reviewer ran 14 mutations of the implementation: 13 killed, 1 survivor.
- **(a) Rest at the wrong index survives.** The only rest external in the source fixture, `String.prototype.concat`, has one parameter, so `rest && index === 0` is equivalent to "rest is last". A signature with fixed parameters followed by a rest parameter is unpinned.
- **(e) Tuple-typed rest is unverified.** `...args: [A, B]` is recorded as one `array` of `getParameterType(sig, index)`. The checker may expand a tuple rest into several positional parameters, or return the tuple type for the one rest slot; the arity recorded may be wrong. Never checked.
- **(f) Unreachable from a source fixture.** A source fixture (`.ts` calling a lib or package function) cannot produce an external whose signature has a `this` parameter, a destructured parameter or a default parameter: those shapes need a declaration file in a package. They are untested.

## Findings addressed
- **C09.15** (new, `FINDINGS.md`): the recorded external parameters are pinned only on the shapes of the lib/package calls in one fixture; a rest-index mutation survives; tuple-rest arity is unverified.

## Decision
- D-09 Rules 2 and 3 (parameter types come from the adapter, never from a hand-read handle member). No new decision. For the tuple rest, the task decides one of: (1) record one entry per tuple element (matches the checker's positional view); (2) keep one `array` entry and document the over-approximation in the doc comment of `externalParameters`. The choice follows from what the checker returns; the handoff records the evidence and why.

## Read first
- `packages/front/src/lower/module.ts#externalParameters`; `packages/front/test/externals-params.test.ts` and its fixture dir; the T-CHK-08 handoff log (reviewer entry, "Open (gaps for the filer)").
- `signatureShape` and `parameterType` in `packages/front/src/tsapi.ts`.

## Deliverables
- A source fixture (under `fixtures/externals-params/**`) with an external lib or package call whose signature is fixed parameters followed by a rest parameter (for example `Math.max`-like or `Array.prototype.push(...items)` is rest-only; pick a lib signature with a fixed prefix, or declare one in the package fixture), asserting the recorded list: fixed entries in order, the rest entry last as `array{elem, readonly:false}`.
- A **package `.d.ts` fixture** (a `node_modules`-style package under the fixture dir, resolved by the test's project) declaring functions with: a `this: T` parameter, a destructured parameter (`{a, b}: {a: number; b: string}`), a default parameter (`n?: number` and `n = 1` in a declaration), and a tuple rest (`...args: [number, string]`), each called from the fixture source. The test asserts the recorded `params` for each.
- The tuple-rest decision above, with the fixture as its pin; if the recorded arity was wrong, fix `externalParameters` in the same change.
- Mutation proof, recorded in the handoff: `rest && index === 0`, `this` counted as a parameter, destructured parameter dropped, default parameter dropped, tuple rest reverted; each fails the new assertions.

## Instructions
1. Write the fixtures and read what `externalParameters` records now. 2. Decide the tuple case with the evidence. 3. Pin all shapes. 4. Run the mutations. Regenerate the goldens only if the code changed (`gen-tsir-goldens --check`, `gen-corpus-lean --check`, digest: expected unchanged).

## Tests replaced (deleted / moved)
- **New at the interface:** the cases above in `externals-params.test.ts`.
- **Deleted:** none. **Kept unchanged:** `externals-register.test.ts`, the existing `externals-params.test.ts` rows.

## Acceptance criteria
- [ ] `pnpm vitest run packages/front/test/externals-params.test.ts packages/front/test/externals-register.test.ts` passes; the 'rest at the wrong index' mutation now fails it (recorded in the handoff)
- [ ] The `this`, destructured, default and tuple-rest shapes each have an assertion; the tuple-rest decision is recorded in the handoff and the doc comment of `externalParameters`
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` exit 0 (unchanged unless the handoff justifies a delta)
- [ ] `pnpm check` exits 0 (or the cheap gate of PROTOCOL §7 if no gate-listed file changes)
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

## Out of scope
- The `renderExternalTemplate` / `renderExternal` fate and the stale comment at `externals.ts:42-47` (T-OUT-06).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
