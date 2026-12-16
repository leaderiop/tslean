---
id: T-P6-45
title: "Destructuring parameters (`([key, child]) => …`, `({ a, b }) => …`, and a declaration's `function f([a, b]: T)`) lower through T-P6-19's pattern binding at the body head instead of TSL-E230"
phase: P6
lane: front
status: in-progress
owner: wf91-impl-T-P6-45
claimed_at: 2026-12-16T12:03Z
size: M
priority: normal
depends_on: [T-P6-19, T-P6-31]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/default-params.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/destructuring-parameters.test.ts"
  - "packages/front/test/fixtures/destructuring-parameters/**"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/default-parameter-values.test.ts"
  - "packages/front/test/fixtures/default-parameter-values/refused.ts"
  - "packages/translate/test/destructuring-parameters.test.ts"
  - "packages/translate/test/fixtures/destructuring-parameters/**"
  - "packages/translate/test/literal-node-text.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-322
---

# T-P6-45 — destructuring parameters

> **Found by:** T-P2-28's implementer (wf73-impl-T-P2-28, 2026-12-13), PROTOCOL §6 step 5. `apps/field-path-project.ts#projectRec`
> is refused TSL-E230 at `Object.entries(value).map(([key, child]): … => …)` (line 102, column 48), so `project`, which calls it,
> is refused too (the next cause in its body), and T-P2-28 cannot state `project_empty_specs` over an emitted `project`.

## Goal

A parameter whose name is an array or object binding pattern, of a lambda (`packages/front/src/lower/expr.ts#lowerLambda`,
"a destructuring lambda parameter binds several names") or of a declaration or method (`packages/front/src/lower/module.ts`,
"parameter of <name> has no simple name"), lowers to one parameter under a synthesized id (T-P0-61's `'` ids, as T-P6-31's
`l:x'`) of the parameter's checker type, plus head bindings that read each name from it exactly as T-P6-19 lowers
`const [a, b] = $p` / `const { a, b } = $p`, in source order, before the body runs.

## Why

- T-P6-19 lowered destructuring `const`/`let` and explicitly left destructuring parameters out ("the parameter lowering binds a
  parameter id and has no statement prefix to put the temp in"). T-P6-31 has since built that prefix: a defaulted parameter is a
  synthesized parameter plus a head binding (`default-params.ts`), so the binding site now exists.
- `.map(([k, v]) => …)` over `Object.entries`/`Map#entries` pairs is idiomatic; it blocks `field-path-project#projectRec` /
  `#project` (T-P2-28) and the luxon rows T-P6-19's handoff names ("parameter of <name> has no simple name").

## Read first

- `.plan/phases/P6-generality/tasks/T-P6-19-destructuring-declarations.md` (instruction 4 and the reads it emits: tuple member,
  array element and `noUncheckedIndexedAccess`, string-literal keys, nested temps) and its code in `packages/front/src/lower/stmt.ts`.
- `.plan/phases/P6-generality/tasks/T-P6-31-default-parameter-values.md` and `packages/front/src/lower/default-params.ts`
  (the head binding and the synthesized parameter id).
- `spec/components/008-tsl-diagnostics.md` rows `TSL-E230` (CCR-EL-287, CCR-EL-307 narrowings).

## Deliverables

- the lowering of a binding-pattern parameter (lambda, declaration, method), reusing T-P6-19's pattern reads and T-P6-31's head binding;
- front and translate tests (new files above), each with a Node-vs-Lean or a refusal assertion;
- the `TSL-E230` row narrowed in spec 008 (CCR reserved at the claim), and the corpus artifacts regenerated.

## Instructions

1. A pattern parameter `p` of checker type `T` becomes the parameter `l:p'` of type `T`; the body is prefixed by the same bindings
   T-P6-19 emits for `const <pattern> = l:p'`. The call sites are unchanged (one argument per parameter).
2. Keep T-P6-19's refusals for what its declaration lowering refuses (a default inside the pattern, a rest element, a computed or
   numeric key, an array pattern over a non-array/non-tuple, an object pattern over a non-record/non-union), located at the element.
   A pattern parameter that also has a default (`([a, b] = d) => …`) composes with T-P6-31 or stays `TSL-E230`; decide and test it.
3. A lambda's parameter is an immutable binder: a write into a destructured name stays refused as a write into a lambda parameter
   (`TSL-E230`), and a write through it as T-P6-19's names are (`TSL-E313`/`TSL-E314`).
4. Regenerate TSIR goldens → Lean corpus → digest (D-11 R3: list every claims-part change), the DRT pin, and both censuses;
   `field-path-project#projectRec` will move to its next refusal (`never[]` of `Object.fromEntries([])`, TSL-E116, T-P6-46).

## Acceptance criteria

- [ ] a lambda `([k, v]: readonly [string, number]) => k.length + v`, an object pattern `({ a, b }: { a: number; b: number }) => a + b`, and a declaration `function f([a, b]: readonly [number, number])` extract and agree with Node on generated inputs — `npx vitest run packages/front/test/destructuring-parameters.test.ts packages/translate/test/destructuring-parameters.test.ts` → exit 0
- [ ] each kept refusal (step 2) has a negative test with its code and span
- [ ] generators: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs`, `node --experimental-strip-types scripts/gen-corpus-lean.mjs`, the digest generator (`pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`) re-run; check-steps 72, 74, 77, 80, 71-census-freshness, 88 exit 0
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The parameter's checker type, not the pattern's, is the call's type (`getTypeOfParameter`, as T-P6-31): a pattern over a tuple
  type keeps the tuple read; over an array with `noUncheckedIndexedAccess` off it is `TSL-E246` (T-P6-19).
- T-P6-36: two anonymous outcome ids in one module; a synthesized parameter id must not collide either.

## Out of scope

- `for…of` heads, `catch` bindings, module-level destructuring and destructuring assignment (T-P6-19's out of scope, unchanged).
- `Object.entries` / `Object.fromEntries` over a `Record` (T-P6-46).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 · wf73-impl-T-P2-28 · created
- Filed by T-P2-28 (PROTOCOL §6 step 5): first refusal of `apps/field-path-project.ts#projectRec` on main 01b83a29c,
  `TSL-E230` at offset 5517 ("a destructuring lambda parameter binds several names — take the value, then read its fields").

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): The goal names these files: `lowerLambda` in `expr.ts`, declaration parameters in `module.ts`, T-P6-19's pattern reads in `stmt.ts`, and T-P6-31's head binding in `default-params.ts` and `context.ts`. The `front/src/lower/**` glob and the shared `lower-expr`, `lower-module` and `lower-panic` tests are dropped; a moved row is a §6.3 amendment.
