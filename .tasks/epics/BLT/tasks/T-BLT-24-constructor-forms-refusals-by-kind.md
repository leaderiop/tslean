---
id: T-BLT-24
title: "Constructor forms refuse by kind: typeAt returns an explicit refusal, Set.new:array compares element types, and TSL-E205 names the argument kind"
phase: BLT
lane: front
status: claimed
owner: claude-blt24
claimed_at: 2026-11-29T09:26:54Z
size: S
priority: critical-path
depends_on: [T-BLT-08, T-FLOW-17, T-CHK-13, T-CHK-25, T-RUN-05]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/collections.ts"
  - "packages/tsir/test/builtins-forms-constructors.test.ts"
  - "packages/front/test/collection-constructor-refusals.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.22, C03.23, C03.26]
fulfils: []
relates: [T-BLT-08]
---

# T-BLT-24 — Constructor forms refuse by kind: typeAt returns an explicit refusal, Set.new:array compares element types, and TSL-E205 names the argument kind

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-BLT-08 review (approved, not yet merged). `depends_on: [T-BLT-08]` because every edit is to code that task introduces. V8 edges to other open tasks touching the same files are added by the validator's ordering below.

## Goal
Constructor forms never see a lowering `Diagnostic` where a `TsirType` is expected, never accept an array whose element type differs from the result type, and every TSL-E205 constructor refusal names the kind of argument it refused.

## Why
- **C03.22.** `lower/expr.ts#typeAt` casts a lowering `Diagnostic` to `TsirType`. A mapper-refused result type such as `new Map<string | number, number>` therefore reaches `selectForm` as a Diagnostic object, and `Set.new` and `Set.new:array` accept it. No unsoundness is reachable today because the mapper diagnostic also refuses the declaration (E103), but the safety is by accident.
- **C03.23.** `Set.new:array` does not compare the array's element type with the result type. `new Set<number | undefined>(nums)` and `new Set<string>(litUnion[])` emit Lean that does not elaborate (loud, not silent).
- **C03.26.** For an unmapped result type (`new Map(null)`, `new Map(undefined)`, `new Set(null)`, `new Map(setValue)` without explicit type arguments) the TSL-E205 reason reads "a mismatched element type ... not one the model represents" and does not name the argument kind.

## Findings addressed
- C03.22, C03.23, C03.26: closed in full.

## Decision
- D-03: forms decide acceptance by data; an unaccepted call is refused by kind. No new decision.

## Read first
- T-BLT-08's handoff (the constructor forms, `selectForm`, the `accepts` rules of `Set.new`, `Set.new:array`, `Map.new:entries`).
- `packages/front/src/lower/expr.ts` (`typeAt`, the constructor refusal).

## Deliverables
- `packages/front/src/lower/expr.ts`: `typeAt` returns a tagged result (`{ type } | { refusal: Diagnostic }`, or an equivalent that cannot be mistaken for a `TsirType`); no cast from `Diagnostic`. A refusal result makes the constructor call refused by kind (the mapper's code), never passed to `selectForm`. The TSL-E205 constructor reason names the argument kind (`null`, `undefined`, a Set where a Map is expected, a non-iterable, ...) when the result type is unmapped.
- `packages/tsir/src/builtins/forms.ts` (and `es/collections.ts` if the rule lives there): the `Set.new:array` accepts rule compares the array's element type with the result's element type (same `typeEquals` the other forms use) and refuses by kind on a mismatch.
- `packages/tsir/test/builtins-forms-constructors.test.ts`: `selectForm` cases: `Set.new:array` accepts equal element types, refuses `number[]` into `Set<number | undefined>` and a literal-union array into `Set<string>`; a Diagnostic-shaped argument is a type error (compile-time check with `// @ts-expect-error`) and is refused at runtime.
- `packages/front/test/collection-constructor-refusals.test.ts`: source cases `new Map<string | number, number>(...)`, `new Set<number | undefined>(nums)`, `new Set<string>(litUnion)`, `new Map(null)`, `new Map(undefined)`, `new Set(null)`, `new Map(setValue)`: each refused with the expected TSL code and a reason that names the argument kind.

## Instructions
1. Write the tests first (red). 2. Change `typeAt`'s result type and fix every caller (the compiler lists them). 3. Add the element-type comparison. 4. Improve the E205 reason. 5. Mutation: restore the cast, drop the element comparison, restore the generic reason: each fails a named test.

## Tests replaced (deleted / moved)
- **New at the interface:** the two files above.
- **Deleted:** none.
- **Kept unchanged:** `collection-constructors.test.ts` (front and translate) and the TSIR goldens.

## Acceptance criteria
- [ ] `pnpm vitest run packages/tsir/test/builtins-forms-constructors.test.ts packages/front/test/collection-constructor-refusals.test.ts packages/front/test/collection-constructors.test.ts` exit 0
- [ ] Mutations reported killed or survivors justified
- [ ] `rg -n "as unknown as TsirType|as TsirType" packages/front/src/lower/expr.ts` no cast of a Diagnostic
- [ ] `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; the five `gen-*.mjs --check` exit 0 (goldens unchanged unless a refusal changes a golden: justify)
- [ ] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- `lowerOpaqueCall` is the only constructor of libCall/extCall nodes (opaque-call-guard); do not add another.
- Every adapter read in the front end is `certain`-wrapped or listed in the lower-panic scan lists.
- A refusal must not widen: only calls that today either emit ill-typed Lean or go through the Diagnostic cast are newly refused; report the census delta.

## Out of scope
- Enum and literal-union keys of the entries form (T-BLT-25); the unannotated `JsMap.empty` (T-BLT-25); the standalone codec guard (T-BLT-26).


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
