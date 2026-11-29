---
id: T-BLT-24
title: "Constructor forms refuse by kind: typeAt returns an explicit refusal, Set.new:array compares element types, and TSL-E205 names the argument kind"
phase: BLT
lane: front
status: done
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
  - "packages/front/test/fixtures/collection-constructor-refusals/**"
  - "packages/front/test/opaque-call-guard.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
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
- [x] `pnpm vitest run packages/tsir/test/builtins-forms-constructors.test.ts packages/front/test/collection-constructor-refusals.test.ts packages/front/test/collection-constructors.test.ts` exit 0
- [x] Mutations reported killed or survivors justified
- [x] `rg -n "as unknown as TsirType|as TsirType" packages/front/src/lower/expr.ts` no cast of a Diagnostic
- [x] `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; the five `gen-*.mjs --check` exit 0 (goldens unchanged unless a refusal changes a golden: justify)
- [x] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- `lowerOpaqueCall` is the only constructor of libCall/extCall nodes (opaque-call-guard); do not add another.
- Every adapter read in the front end is `certain`-wrapped or listed in the lower-panic scan lists.
- A refusal must not widen: only calls that today either emit ill-typed Lean or go through the Diagnostic cast are newly refused; report the census delta.

## Out of scope
- Enum and literal-union keys of the entries form (T-BLT-25); the unannotated `JsMap.empty` (T-BLT-25); the standalone codec guard (T-BLT-26).


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T11:40Z · claude-blt24 · claimed → in-progress → review
- Did:
  - `lower/expr.ts`: `typeAt` returns a tagged `TypeAt = { type } | { refusal }` (a refusal anywhere inside the mapped type counts); no `as TsirType` / `as unknown as Diagnostic` cast is left in the file. The library-call path reads the tag: a refused result type never reaches `selectForm` (C03.22). A Map/Set constructor with an argument is refused TSL-E205 with `constructorRefusalReason` (names the argument's kind, C03.26); with no argument (`new Map<string | number, number>()`) it is refused with the mapper's own refusal (TSL-E103). A non-constructor library call with a refused result type is "unmodelled" and stays the opaque external, as before.
  - `tsir/builtins/forms.ts`: `Set.new:array` compares the array's element type with the Set's (`sameType`, C03.23), and `setConstructorRejection` names the array mismatch so the reason does not depend on form order; `selectForm` refuses a non-type-shaped result before trying any form (runtime defence, C03.22); new export `constructorRefusalReason(owner, args, types)`; the copy/entries forms use it for an unmapped constructed type, so `new Map(null)` names "an undefined or null argument", not "a mismatched element type" (C03.26).
- **Deviation from Instructions step 2 (PROTOCOL §10 finding, no new task):** "change typeAt's result type and fix every caller" read as "every caller refuses on a refusal" breaks 22 tests (front: lit `null`, `typeof` over an `unknown` local, `as`/`!` casts, try/catch bindings, the internal-error sweep, Effect fixtures): those sites rely on the DEFERRED refusal, where a consumer may still replace the node's type and the declaration-level guard (`findEmbeddedDiagnostic` in `lowerFunctionLike` and the module-constant path) refuses whatever still carries one. Refusing there widens refusals (Pitfalls: "a refusal must not widen"). So every caller does read the tagged result, but the generic sites hand it on through ONE named helper, `deferredType`, documented as the only place a Diagnostic stands in a TsirType slot; every site that DECIDES on a type (selectForm, the constructor forms, the conditional / spread-merge / array-literal / plain-object / local-reference fallbacks) reads the tag. The rg criterion is met for the patterns it names; the one remaining cast is `typed.refusal as unknown as TsirType` inside `deferredType`.
- Scope amendment (§6.3): added `packages/front/test/fixtures/collection-constructor-refusals/**` (new fixture of the new test), `packages/front/test/opaque-call-guard.test.ts` and `packages/front/test/ownership-exact.test.ts`: `nrExtSetConstructor` (`new Set<Len>([xs])`, line 521) was accepted as `Set.new:array` without an element comparison and refused by the relation (TSL-E305); C03.23 now refuses it by kind first (TSL-E205, "the array's element type differs from the constructed Set's"). Still refused, only the code changed; each file moves the case out of the E305 table into its own E205 test. Overlap: T-FLOW-30 (stale claim released on main in e68918d6, and ordered after T-BLT-24 there, V8), T-FLOW-31 and T-FLOW-EXIT (todo, downstream).
- Acceptance:
  - `pnpm vitest run packages/tsir/test/builtins-forms-constructors.test.ts packages/front/test/collection-constructor-refusals.test.ts packages/front/test/collection-constructors.test.ts` → exit 0 (9 + 10 + existing, all passed)
  - `pnpm vitest run packages/front packages/tsir packages/translate` → 8333/8336 before the two test amendments; after them the two files pass (577 passed). The remaining failure is `packages/translate/test/oracle.test.ts` "no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)": a timing assertion (oracle answered `sumUpTo(+Inf)` after 5000 ms); failed alone too at load 19–28 on 32 cores; this task changes no translator or oracle code. Reviewer: please re-run alone at low load (§11.10).
  - Mutations (each run against the four constructor test files, 69 tests): M1 constructor path ignores a refused result → 8 failed; M2 drop the Set.new:array element comparison → 4 failed; M3 restore the generic "mismatched element type" reason → 7 failed; M4 drop the selectForm result guard → 1 failed; M6 drop the array-mismatch reason → 4 failed; **M5 survivor (justified):** dropping the nested-refusal check in `typeAt` is equivalent at the interface: the mapper lifts every refused part to the top level (probed `Set<never>`, `Map<string, never>`, `Set<readonly never[]>`, `Map<string, ReadonlyArray<string | number>>`, `Set<ReadonlySet<string | number>>`: all top-level, no nested hit in the constructor and lower-expr suites); kept as defence, mirroring the array-literal site that already used `findEmbeddedDiagnostic`.
  - `rg -n "as unknown as TsirType|as TsirType" packages/front/src/lower/expr.ts` → one hit, inside `deferredType` (see deviation)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
  - `gen-corpus-lean`, `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples`, `gen-tsir-goldens` `--check` → all exit 0 (goldens unchanged: census delta 0 on the corpus)
  - `node scripts/check-plan.mjs` → exit 0 (518 tasks valid)
- baseline-only: n/a (full run is the reviewer's, §9)
- Open: none. / Next: T-BLT-25 (enum/literal-union keys of the entries form) builds on `constructorRefusalReason`.

### 2026-11-29T13:05Z · wf-rev-T-BLT-24 · review → done
- Did: independent review per PROTOCOL §9 (reviewer ≠ implementer claude-blt24); rebased onto main caa941ed (plan-only commits since the base; no conflict).
- Acceptance (re-run by the reviewer, clean worktree):
  - `pnpm vitest run packages/tsir/test/builtins-forms-constructors.test.ts packages/front/test/collection-constructor-refusals.test.ts packages/front/test/collection-constructors.test.ts` → exit 0, 3 files, 45 passed
  - `rg -n "as unknown as TsirType|as TsirType" packages/front/src/lower/expr.ts` → one hit, line 64, inside `deferredType` (see Deviations 1)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
  - `gen-corpus-lean`, `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples`, `gen-tsir-goldens` `--check` → all exit 0
  - `node scripts/check-plan.mjs` → exit 1 before the rebase (V8 T-FLOW-30/T-BLT-24, fixed on main in e68918d6), exit 0 after (518 tasks valid; stale-tracker warnings only, by design)
  - `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty
- Full gate: `TMPDIR=$PWD/.tmp pnpm check` on the rebased tree (HEAD c3676f89, tree 7b8cb6d2) → exit 0, "run-check: all steps passed"; vitest 10359 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests; `oracle.test.ts` passed in the full run (load 126 at start, 33 at end). Worktree clean after the run.
- Baseline-only: yes
- Probes (mutations against the 4 constructor test files incl. translate `collection-constructors.test.ts`, 51 tests):
  - killed: R1 constructor refused-result block disabled (8 failed); R2 Set.new:array without element compare (4); R3 selectForm result guard removed (1); R5 Map-shaped arg check dropped in `constructorRefusalReason` (3); R6 Set reason array check dropped (2); R7 `setConstructorRejection` array line dropped (4); R8 no-argument constructor E205 instead of the mapper code (1)
  - survivors: R4 / R9 (`Map.new:copy` / `Set.new:copy` `accepts` fall back to NOT_A_MAP / NOT_A_SET instead of `constructorRefusalReason`): unreachable from the front (lowerCall refuses a refused result type before `selectForm`; `selectForm` refuses a non-type result; the checker never gives a `new Map`/`new Set` a type-shaped non-Map/Set result), defensive only. R10 = implementer's M5 (nested refusal not lifted in `typeAt`): equivalent, as claimed.
  - test mutations: fixture `setFromNums` made mismatched → 1 failed; the `diagnostic()` helper made span-blind → 7 failed.
  - interface probe, branch vs main sources (throwaway fixture, deleted): `new Set<Lit>(["a","b"])`, `new Set([1,2,3])`, `new Set<Lit>(lits)`, `new Set<string>(strs)`, `new Set<R>(records)`, `new Set<number>(xs.map(...))`, a conditional of two Sets: extracted on both. `new Map<string, Set<string|number>>()`, `new Set<ReadonlySet<string|number>>()`: E103 on both. Newly refused E205: `setStringFromLits`, `new Set<Lit>(xs: readonly "a"[])`, `new Set<Lit3>(xs: readonly Lit[])`, `new Set<number|undefined>(nums)`, `new Set<readonly number[]>(xss: number[][])` (the last is refused later on main by extractTypeValid anyway).
  - Lean elaboration of those on MAIN sources: only `new Set<number | undefined>(nums)` is ill-typed (`List JsNum` vs `List JsString`). `new Set<string>(litUnion[])`, `new Set<Lit>("a"[])` and `new Set<Lit3>(Lit[])` elaborated (exit 0; the literal unions are `abbrev … := TsLean.JsString`). See Deviations 2.
- Regenerated artifacts: unchanged (task lists none; all generator `--check` exit 0, corpus census delta 0).
- Flakes: none in the full run (the implementer's `oracle.test.ts` timing failure did not reproduce).
- Deviations:
  1. ACCEPTED: generic sites keep the deferred refusal through the single helper `deferredType` (the one remaining `as unknown as TsirType`). Reproduced: making the 18 `const type = deferredType(typeAt(ctx, node))` sites refuse early → `pnpm vitest run packages/front` 15 failed / 5608 (adapter-effect, internal-error-sweep, lower-expr, lower-panic, collection-constructors, ownership-exact), i.e. a refusal widening the Pitfalls forbid. The Goal (constructor forms never see a Diagnostic as the result type) holds: every deciding site reads the tagged `TypeAt`; Diagnostic-shaped ARGUMENTS can still reach `selectForm` and are refused at runtime, as the Deliverables anticipate.
  2. ACCEPTED with a recorded census delta outside the corpus: the Goal and Deliverables require the same `sameType` the copy forms use, so a literal-subtype array (`"a"[]` into `Set<Lit>`, `Lit[]` into `Set<Lit3>`, `Lit[]` into `Set<string>`) is now refused TSL-E205, although main emitted Lean that elaborated for those (C03.23's "does not elaborate" holds for `Set<number | undefined>`, not for the literal-union case under the current `abbrev` encoding). Refusing is loud, not unsound; corpus delta 0. Recommended follow-up (not filed by this review): accept an array whose element type is a literal subtype with the same Lean carrier, together with T-BLT-25's literal-union key work.
  3. ACCEPTED: scope amendment (opaque-call-guard, ownership-exact): `nrExtSetConstructor` still refused, now E205 by kind instead of E305.
- Nit (no change required): the `lowerLambda` comment "A refused parameter type refuses the lambda by its kind" describes an early refusal, but the code defers it (`deferredType`), as main did.
- Open: Deviation 2 follow-up. / Next: T-FLOW-30 can be claimed (ordered after this task).
