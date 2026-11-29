---
id: T-CHK-29
title: "A named interface or object type with a call or construct signature is refused by kind, never mapped to an empty record that drops the signature"
phase: CHK
lane: front
status: in-progress
owner: wf3-impl-T-CHK-29
claimed_at: "2026-11-29T13:27:02Z"
size: S
priority: critical-path
depends_on: [T-CHK-24, T-CHK-13, T-CHK-25, T-CHK-26]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/callable-object-types.test.ts"
  - "packages/front/test/fixtures/callable-object-types/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.29]
fulfils: []
relates: [T-CHK-24, T-CHK-30]
---

# T-CHK-29 — Refuse object types that carry a call or construct signature

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-CHK-24 reviewer's gap (1). **Checked first:** `rg --hidden "call signature|callSignatures" .tasks .plan` finds only the anonymous-signature path (T-CHK-01/03/24) and no open task for a NAMED type carrying a signature. `depends_on` T-CHK-13/25/26 are the V8 order on `types.ts` (open editors); T-CHK-24 is merged. Pre-existing on `main`.

## Goal
An interface or object type (named, aliased or anonymous-with-members) that has a call signature or a construct signature, with or without properties, rest or not, is refused by kind where the type is mapped or the declaration is collected. No callable type reaches TSIR as a `ref` to a record that silently omits its signature.

## Why
`interface CallSig { (...xs: number[]): number }` and `interface C2 { (a: number): number }`, used as a parameter type, extract: the named interface becomes a `ref` to an EMPTY record declaration and the signature is dropped. Calling the parameter is refused (`TSL-E230` / `TSL-E213`), but the type itself carries a callable member the IR omits, so the IR type and the supplied function value disagree (soundness-adjacent, critical-path; no silent wrong value found yet). `mapType`'s call/construct-signature branch (`types.ts` near 1606-1613) only fires when the type has no named declaration path; the named-interface path builds the record from `properties` and never consults signatures.

## Findings addressed
- C09.29: closed (callable object types are refused; T-CHK-25 or a later task may re-admit a callable record explicitly).

## Decision
- D-09 (the mapper reads shapes through the adapter; a shape it cannot model is refused by kind). Precedent: T-CHK-24 (`TSL-E230` for rest function types) and the existing construct-signature refusal `TSL-E107`. Per spec 008 reuse an existing code: `TSL-E230` for a type with a call signature (the same unsupported-shape row the rest refusal uses; message names the signature), `TSL-E107` for a construct signature. No new code, no CCR; if the implementer finds a row of spec 008 that fits better (read the type-mapper block `TSL-E100`-`TSL-E120`), use it and say so in the handoff.

## Read first
- `packages/front/src/types.ts` `mapType` call/construct-signature branch, `mapSignature`, and where a named interface or alias declaration's record is collected (the record built from `ctx.adapter.properties`, near 1616 and the declaration pass near 1999).
- T-CHK-24 handoff and `packages/front/test/rest-function-types.test.ts` (shape of the tests); `tsapi.ts` `callSignatures`/`constructSignatures` (read through `certain`).

## Deliverables
- `types.ts`: a type, wherever it is mapped or its declaration collected, whose `callSignatures` or `constructSignatures` is non-empty AND that is not a plain function type (an anonymous `(a: T) => R` still maps through `mapSignature`) is refused located at the node: object types with call signature plus properties, named interfaces and aliases of them, extends-chains that inherit a signature, intersections whose member carries one. Both reads stay `certain`-wrapped (lower-panic scan lists, extend its fixtures if a read is added).
- `packages/front/test/callable-object-types.test.ts` + fixture `callable-object-types/input.ts` (+ tsconfig as in sibling fixtures): `interface CallSig { (...xs: number[]): number }`, `interface C2 { (a: number): number }`, callable interface with extra properties, interface extending a callable one, alias of a callable object type, construct-signature interface (`new (a: number): X`), a record field and a return type of such a type; each refused with its code and location and the dependent function refused `TSL-E217` where applicable. Controls that must still extract: an ordinary interface, `(a: number) => number` parameter, a method-bearing interface (`m(a: number): number` is a property, not a call signature), `Record<string, number>`.
- Census: library or package types the corpus reaches that are callable objects (e.g. `Function`-like interfaces, `Array`'s own members are methods) must not flip; `cmp` of qadi.json against a clean main worktree, or each flip justified (report what the census wrote under `../qadi`, T-TRK-16).

## Interface
```ts
// No new export. Behaviour: an object type with call/construct signatures -> Diagnostic (TSL-E230 / TSL-E107),
// located; a plain anonymous function type is unchanged.
```

## Instructions
1. Write fixture and tests first; record that the callable interfaces EXTRACT on `main` (the baseline failures).
2. Find every path that turns an object type into a record (mapType, declaration collection, intersection merge, extends-chain) and check signatures once, in one helper, before the record is built.
3. Run the front and drt suites, `lower-panic` and sweep tests, the five generators in check form, the census `cmp`.

## Tests replaced (deleted / moved)
- **New at the interface:** `callable-object-types.test.ts`.
- **Deleted:** none. **Kept unchanged:** `rest-function-types.test.ts`, `rest-params.test.ts`, `tuple-types.test.ts`, goldens, corpus.

## Acceptance criteria
- [ ] The listed shapes are refused, located, with the stated code; controls extract — `npx vitest run packages/front/test/callable-object-types.test.ts` exit 0.
- [ ] Mutation: drop the call-signature check, drop the construct check, restrict to the no-properties case, restrict to named (non-aliased) declarations, skip the extends-chain case: each fails a named test; report killed/survivors with justification.
- [ ] Corpus, goldens and census unchanged, or each change justified (R3) — `gen-corpus-lean`, `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` exit 0; census `cmp` exit 0.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- A method (`m(a): R`) and a function-typed property (`f: (a) => R`) are properties, not call signatures: do not refuse them.
- `Function`, `ReadonlyArray` and other lib interfaces carry call or construct signatures; verify with the census that nothing the corpus reaches flips.
- Do not touch lowering of calls (`E230`/`E213` at the call stays as is) or `mapSignature`'s rest rule.

## Out of scope
- Overload sets (more than one call signature): T-CHK-30.
- Real callable records or rest support: T-CHK-25.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
