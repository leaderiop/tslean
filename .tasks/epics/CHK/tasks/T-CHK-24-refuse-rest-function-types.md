---
id: T-CHK-24
title: "A function type with a rest parameter is refused by kind in the type mapper, not mapped to a one-list function type"
phase: CHK
lane: front
status: claimed
owner: impl-T-CHK-24
claimed_at: 2026-10-06T02:23Z
size: S
priority: critical-path
depends_on: [T-CHK-21, T-CHK-06, T-CHK-11]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/rest-function-types.test.ts"
  - "packages/front/test/fixtures/rest-function-types/**"
  - "packages/front/test/rest-params.test.ts"
  - "packages/front/test/tuple-types.test.ts"
  - "packages/front/test/fixtures/tuple-types/**"
  - "packages/front/test/block-lambda.test.ts"
  - "packages/front/test/call-flows.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.25]
fulfils: []
relates: [T-CHK-21, T-CHK-25, T-CHK-06]
---

# T-CHK-24 — Refuse function types with a rest parameter by kind

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[filer-rest]`), from the T-CHK-21 round-2 reviewer (gap G3). Pre-existing on `main`. T-CHK-25 (real rest support) may later lift this refusal; this task removes the type-level mismatch now.

## Goal
`mapSignature` (`packages/front/src/types.ts`) refuses every function type whose last parameter is a rest parameter, array-typed or otherwise, with `TSL-E230`, exactly as T-CHK-06 did for tuple-typed rest. No rest-signature type reaches TSIR as a one-list `fn` type.

## Why
After T-CHK-21 every rest function, lambda and call of a rest signature is refused. A function TYPE with a rest parameter that is only used as a parameter or field type and never called still extracts: `takeRestTyped((a) => a)` extracts, and so does `xs.map(f)` with a rest-typed `f` (`f: (...xs: number[]) => number`). The rest signature maps to the one-list function type `fn([array<num>]) -> num`, while the caller supplies a fixed-arity function: the IR type and the supplied function disagree. No rest function can reach it, so no silent wrong value was found, but the mismatch is a soundness hazard (critical-path) that a refusal by kind removes at once.

## Findings addressed
- C09.25: closed (the mismatch is refused; T-CHK-25 may re-admit it with a rest flag).

## Decision
- D-09 (the type mapper reads signatures through the adapter; a shape it cannot model is refused by kind). Precedent: the tuple-rest branch of `mapSignature` (T-CHK-06, `TSL-E230`). Reuse `TSL-E230`; no new code, no CCR.

## Read first
- `packages/front/src/types.ts` `mapSignature` (the `shape.rest` read and the tuple-rest refusal at its end), the T-CHK-06 handoff for the shape of that refusal, T-CHK-21 handoff (rows `takeRestTyped`, `fnParam`).
- `packages/front/test/rest-params.test.ts` (T-CHK-21 pins) and `packages/front/test/tuple-types.test.ts`.

## Deliverables
- `types.ts#mapSignature`: when `shape.rest` (read through `certain`) is true and the signature has a last parameter, return `typeDiagnostic(ctx, "TSL-E230", at, …)` for any mapped type (array, readonly array, generic `T[]`), keeping the existing tuple message for the tuple case. Check every caller of `mapSignature` (function types, call-signature objects, method types) and that the refusal is located.
- `packages/front/test/rest-function-types.test.ts` + fixture `rest-function-types/input.ts`: a parameter typed `(...xs: number[]) => number` (`takeRestTyped`), a record/interface field of that type, a type alias of it, a `readonly number[]` rest, a leading-plus-rest signature, `xs.map(f)` with such an `f`, `Array<number>` rest, and a non-rest control (`(a: number[]) => number`, `(a: number, b?: number) => number`) that still extracts. Each refused case asserts `TSL-E230` and its location; siblings still extract.
- Library signatures: confirm no library or package signature the corpus reaches has a rest parameter that now flips from extracted to refused (`...args` in `Math.max`, `Array.prototype.push`, `String.fromCharCode` are call signatures read by `lowerOpaqueCall`/externals, not mapped through `mapSignature`; verify with the census). If something flips, report it as an acceptance change in the handoff.

## Interface
```ts
// mapSignature: no new export. Behaviour: shape.rest === true  ->  Diagnostic TSL-E230
// "a function type with a rest parameter `...xs`: …"; the tuple-rest message is preserved.
```

## Instructions
1. Write the fixture and tests first; confirm `takeRestTyped((a) => a)` and the `xs.map(f)` case extract on `main` (record it).
2. Generalise the tuple-rest branch of `mapSignature` to every rest parameter.
3. Run the front and drt suites, `lower-panic` and sweep tests, the census `cmp` of qadi.json against a clean main worktree, and the five generators in check form.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/front/test/rest-function-types.test.ts`.
- **Deleted:** none. **Kept unchanged:** `rest-params.test.ts`, `tuple-types.test.ts`, goldens, corpus, census.

## Acceptance criteria
- [ ] The listed shapes are refused `TSL-E230` and located; non-rest controls extract — `npx vitest run packages/front/test/rest-function-types.test.ts` exit 0.
- [ ] Mutation: restrict the refusal to tuple-typed rest (or drop it) and the new tests fail by name; `rest` read through `certain` (the lower-panic scan lists it) — report killed/survivors.
- [ ] Corpus, goldens and census unchanged, or each change justified (R3) — generators `--check` exit 0; census `cmp` exit 0 (report what the census wrote under ../qadi, T-TRK-16).
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- Do not touch declaration or lambda lowering (T-CHK-21 owns it) or `drt`.
- A user-declared type alias used only in a refused declaration must not turn an unrelated sibling into a refusal: pin the sibling.
- Do not add a new diagnostic code (spec 008 row + CCR).

## Out of scope
- Real rest support (TSIR rest flag, packing, spreading): T-CHK-25.
- External rest parameters: T-CHK-08, T-CHK-18, T-CHK-19.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
