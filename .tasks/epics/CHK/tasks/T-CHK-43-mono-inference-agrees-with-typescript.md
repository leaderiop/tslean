---
id: T-CHK-43
title: "Monomorphization inference differs from TypeScript's in three places (a union argument binds nothing, `T | undefined` binds the whole union, an inferred literal stays a literal)"
phase: CHK
lane: front
status: in-progress
owner: wf2-impl-T-CHK-43
claimed_at: "2026-11-29T11:39:35Z"
size: M
priority: normal
depends_on: [T-CHK-14, T-CHK-25]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/test/mono-inference.test.ts"
  - "packages/front/test/fixtures/mono-inference/**"
  - "packages/front/test/mono-defaults.test.ts"
  - "packages/front/test/lower-panic.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.46]
fulfils: []
relates: [T-CHK-14, T-CHK-05, T-P0-19]
---

# T-CHK-43 — The planner's inference agrees with TypeScript's

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-CHK-14 implementer's probes (`[impl-chk14]`). All three are pre-existing on `main` and none is a silent wrong translation today: each either over-refuses or keys a different (still well-typed) instance. T-CHK-14 guards the defaults path against them (a default is never used for a parameter that occurs in the type of a parameter receiving an argument, and the call's type must be the one the checker gave it), so they cannot make a default a wrong accept; they remain gaps in their own right.

## Goal
`unifyAgainst` (`mono.ts`) binds what TypeScript infers: (1) an argument whose type is a union is unified against the formal member by member; (2) a formal `T | undefined` with an argument `number | undefined` binds `T = number`; (3) a literal candidate is widened the way the checker widens it (T has no primitive constraint), so `d("x")` and `d("y")` are one instance `d__str`; (4) an `undefined`/`null` argument at `T | undefined` does not bind `T` to `undefined` against another argument or a constraint.

## Why
- **(1) The actual-union branch binds nothing.** It recurses with the `seen` set that already holds the formal's type id, so each member returns `true` at the top (`if (seen.has(formalId)) return true`) without binding. `function au<T>(r: { readonly v: T }): T[]` called with `{v: number} | {v: number; w: string}` resolves no tuple (over-refusal). T-CHK-14 fixtures `au`/`au2` pin that a default does not fill it.
- **(2)** `un(x: T | undefined)` with `number | undefined` gives the instance `un__opt(num,undef)` (T bound to the whole union), TypeScript gives `T = number`.
- **(4) An `undefined`/`null` argument at `T | undefined` binds `T` to `undefined`/`null`, ignoring the constraint and the other arguments (found by the T-CHK-14 reviewer, a differential run of about 3,800 accepted generic calls against the checker's resolved signature; pre-existing, the same instances on `main`).** `g<T extends string>(p: T | undefined)` with `g(undefined)` is the instance `g__undef`; TypeScript infers `undefined`, finds it violates the constraint and falls back to `T = string`. `h<T>(r: { readonly v: T }, q: T | undefined)` with a union-of-records `r` (binds nothing, item (1)) and `q = undefined` binds `T = undefined` where TypeScript infers `number` from `r`. T-CHK-14 cannot turn either into a wrong default (a parameter some argument binds never takes its default), but both pick a wrong instance. The fix: an argument whose type is exactly `undefined`/`null` binds nothing at a `T | undefined` formal when any other argument or the constraint decides, and a candidate that violates the parameter's constraint is replaced by the constraint.
- **(3)** `d("x")` is the instance `d__lit("x")`, `m(1)` is `m__lit(1)_lit(1)`; TypeScript infers `string` and `number`. Distinct literals multiply instances toward the cap (16). A string-literal key is also an instance name with quotes (`d__lit("x")`), which the translator's name-capture validator (`name-capture.test.ts`, "over every translator fixture") reports as `free identifier ... is not source, invented, closed or vocabulary`: the T-CHK-14 translator fixtures therefore avoid string-literal arguments. Widening (3) removes the case; if it stays, the validator must accept the instance spelling.

## Findings addressed
- C09.46: closed.

## Deliverables
A fixture family `mono-inference/` with one declaration per item, each asserting the instance key TypeScript's inference gives; the three fixes in `unifyAgainst` and `mergeCandidates`; the T-CHK-14 rows that pin today's behaviour (`un__opt(num,undef)`, `m__lit(1)_lit(1)`, the `au` refusal) are updated in the same change.

## Acceptance criteria
- [ ] `pnpm vitest run packages/front/test/mono-inference.test.ts packages/front/test/mono-defaults.test.ts packages/front/test/mono.test.ts` passes
- [ ] goldens, corpus and the digest regenerate in D-11 order and every delta is explained
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Out of scope
Contextual-return inference (T-CHK-14 refuses a default the call's context overrides; it does not replicate TypeScript's return-type inference).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
