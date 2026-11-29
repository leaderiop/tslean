---
id: T-CHK-30
title: "A type with more than one call signature (an overload set) is refused by kind in the type mapper, so a later rest overload is never hidden"
phase: CHK
lane: front
status: in-progress
owner: wf4-impl-T-CHK-30
claimed_at: "2026-11-29T17:47:55Z"
size: S
priority: critical-path
depends_on: [T-CHK-29, T-CHK-24, T-CHK-13, T-CHK-25, T-CHK-26]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/overloaded-function-types.test.ts"
  - "packages/front/test/fixtures/overloaded-function-types/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.30]
fulfils: []
relates: [T-CHK-24, T-CHK-29]
---

# T-CHK-30 — Refuse overload sets in the type mapper

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-CHK-24 reviewer's gap (2). **Checked first:** no open task covers `callSignatures[0]`; `rg --hidden "callSignatures\[0\]" .tasks .plan` only hits merged handoffs. `depends_on` T-CHK-29 is the V8 order on `types.ts` and `mapType`'s signature branch (same lines); T-CHK-13/25/26 are the other open editors of `types.ts`. Pre-existing on `main`.

## Goal
`mapType` no longer maps only `callSignatures[0]`. A type with more than one call signature is refused by kind (the overload set is outside the model: TSIR has one signature per function type), so a later rest overload (or any overload) is never silently hidden behind the first.

## Why
For `type F = { (a: number): number; (...xs: number[]): number }` or a declared overloaded function used as a value, `types.ts` maps the first signature to a fixed-arity `fn` type. A call resolving to the later rest overload is refused at the call (`TSL-E230`), but the TYPE hides the overload, so a function value, parameter or field of that type is typed as if only the first signature existed (soundness-adjacent, critical-path; no silent wrong value found yet). T-CHK-24 refused every rest function type, but only the one it saw first.

## Findings addressed
- C09.30: closed (overload sets are refused; real overload support, if ever wanted, is a separate decision).

## Decision
- D-09 (a shape the mapper cannot model is refused by kind). Choice made here: refuse (not "map all and refuse any rest"), because TSIR has no overload representation, so even a non-rest second signature would be dropped. Code: `TSL-E230` as in T-CHK-24 (read spec 008 first; if a better existing row fits, use it and say so). No new code, no CCR.

## Read first
- `packages/front/src/types.ts` `mapType` call-signature branch, `mapSignature`; T-CHK-24 and T-CHK-29 handoffs and test shapes.
- How an overloaded function DECLARATION is lowered (`function f(a: number): number; function f(a: any): any {...}`): the implementation signature is not visible to callers; make sure only the call-visible overload list is counted and that existing extracted overloaded declarations (search the corpus and fixtures) are handled deliberately: if some now flip, report each as an acceptance change.

## Deliverables
- `types.ts`: in `mapType`'s call-signature branch, `callSignatures.length > 1` returns a located diagnostic naming the overload count; `length === 1` is unchanged. Reads stay `certain`.
- `packages/front/test/overloaded-function-types.test.ts` + fixture `overloaded-function-types/input.ts`: a two-signature call-signature type (fixed then rest, rest then fixed, fixed then fixed), an overloaded function used as a parameter or field value (`typeof overloaded`), an interface/alias holding an overload set, `xs.map(overloaded)`; each refused with its code and location; single-signature controls (fixed, optional, generic-refused-before) still extract and an overloaded function that is only CALLED (resolving to one overload, never used as a value) keeps its pre-existing result (pin it, whatever it is on `main`).
- Census `cmp` and generators as in T-CHK-29; library overload sets reached by the corpus (`Array.prototype.concat`, `String.prototype.replace`) are read as call signatures by `lowerOpaqueCall`/externals, not mapped here: verify with the census and report any flip.

## Interface
```ts
// No new export. Behaviour: callSignatures.length > 1 -> Diagnostic (TSL-E230), located; length 1 unchanged.
```

## Instructions
1. Fixture and tests first; record the baseline on `main` (which cases extract today).
2. Add the length check before `mapSignature`; do not change `mapSignature`.
3. Run the front and drt suites, `lower-panic` and sweep tests, generators in check form, census `cmp`.

## Tests replaced (deleted / moved)
- **New at the interface:** `overloaded-function-types.test.ts`.
- **Deleted:** none. **Kept unchanged:** `rest-function-types.test.ts`, `callable-object-types.test.ts` (T-CHK-29), goldens, corpus (unless a flip is justified).

## Acceptance criteria
- [ ] Overload sets are refused, located; controls extract — `npx vitest run packages/front/test/overloaded-function-types.test.ts` exit 0.
- [ ] Mutation: `> 1` to `> 2`, drop the check, check only when a later signature is rest, check only the first two: each fails a named test; report killed/survivors.
- [ ] Corpus, goldens and census unchanged, or each change justified (R3); generators `--check` exit 0; census `cmp` exit 0 (report `../qadi` writes, T-TRK-16).
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- Do not confuse the implementation signature of a declaration overload with a visible overload.
- Do not touch call lowering or `mapSignature`'s rest rule (T-CHK-24 owns it).

## Out of scope
- Callable object types: T-CHK-29. Real rest or overload support: T-CHK-25.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
