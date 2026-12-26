---
id: T-P6-208
title: "A function whose result is annotated with a type alias that is a variant of a union gets another record than the variant, and a return of its call as the union is rejected by Lean"
phase: P6
lane: front
status: review
owner: wf189-impl-T-P6-208
claimed_at: 2026-12-26T04:08Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/context.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/front/test/fixtures/result-annotated-variant/**"
  - "packages/translate/test/result-annotated-variant.test.ts"
  - "packages/translate/test/fixtures/result-annotated-variant/**"
  - "packages/front/test/effect-type-alias.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/effect-type-alias/input.ts"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-404                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-208 — the result of a function is not the variant its annotation names

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf172-impl-T-P6-203: found by the probe of that task, in plain code with no type predicate. Loud: the whole module fails in Lean.

## Goal
One TypeScript type has one TSIR record, whether it is read at a parameter, a result, a call or a constant.

## Why
```ts
type UA = { readonly k: "a"; readonly n: number }
type UU = UA | { readonly k: "b"; readonly s: string }
function make(n: number): UA { return { k: "a", n } }
export function asUnion(n: number): UU { return make(n) }
export const a = make(1)
```
The result of `make` is recorded as a structural record that holds the tag (`RecordKN-4abc3ffd2811`), while the calls of `make`, the constant `a` and a parameter annotated `UA` are the variant's record (`UUA`, without the tag). The flow sites compare the type of the call with the target and convert nothing, so Lean gets a `RecordKN` where a `UUA` is wanted: "Application type mismatch" in `asUnion` and in `a`. With `interface UA` in place of the alias every type is the same record and both elaborate.

The same reading types a cast (added 2026-12-25 by wf182-impl-T-P6-223, from its probes): `x as UA` is the structural record that holds the tag, whatever `x` is, a true `UA` included. `Array.of(a as UA)[0]?.k` passes that record to an external declared to give back the variant's: "don't know how to synthesize implicit argument", and the module is lost. `Effect.succeed(a as UA)` is refused (`TSL-E500`, the channel is the variant's record).

## Read first
- `packages/front/src/lower/module.ts`: how the result of a function is typed, beside its parameters
- `packages/front/src/types/map-type.ts`, `collect.ts`: when a member of a union becomes a variant's record, and what a type mapped before that gets

## Instructions
1. Record it red: the two declarations above, a method, a lambda, a cast (`a as UA`) given to an external call and to `Effect.succeed`, a result inside an array, an option and a `Promise`; each with the union declared before and after its use.
2. Find why a result is typed apart from a parameter, and make both one reading. Do not add a conversion that hides two records of one type.
3. The TSIR of the corpus may change: list every golden that does, with the reason.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/result-annotated-variant.test.ts packages/translate/test/result-annotated-variant.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reference run of a constant (T-P6-203).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T06:24Z · wf180-impl-T-P6-208 · claimed → in-progress → review
- State of main at the claim: both examples of the Why still failed, after T-P6-154 and T-P6-206.
- Cause: `mapAliasTargetNode` registered the record of an alias's type literal by itself, without the identity rule that a value of the type goes through. The same second record came from every type read before its declaration was mapped: a member while its union waits or is being mapped, and an object with the fields of a variant or an interface.
- Did, in `packages/front/src/types/`:
  - `naming.ts`: an alias's type literal is read as its values are. A literal with a member that is no property, or with a computed name, is left to its uses, as before.
  - `map-type.ts`: `declaredVariantOf`. The unions the module declares, in source order, decide the variant of a member. A named union chooses the records of its variants before its fields map.
  - `structural.ts`, `context.ts`, `collect.ts`: a record that its fields alone decided is asked again once everything is mapped (`unsettledRecords`), and the collection runs again with the answer. This replaces the trial mapping of T-P2-77 (`pendingVariantRecordOf`, `onDemandTrial`), which is deleted.
  - EL-COMP-018 1.13, CCR-EL-404.
- Newly admitted: a member of a declared union that names itself (`type A = { k: "a"; next?: A }`), which was `TSL-E118`.
- Acceptance:
  - `npx vitest run packages/front/test/result-annotated-variant.test.ts packages/translate/test/result-annotated-variant.test.ts` → exit 0, 12 passed. With `packages/front/src` of main: 10 of the 10 rows written then failed. The two rows added later (a data class; a panic) were not run on main.
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical. No golden changes.
  - `pnpm check`: deferred to the sentinel (§9.2); not run.
- Gates, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-208` (33 paths); `gen-loop-examples.mjs --check`; `check-registries`, `check-links`, `check-ccr`; steps 71-tsir-determinism, 72, 73, 85. Step 88 (generality census) passed before the last source edits, and was not repeated.
- Step 71-census-freshness failed once: a declaration of `DecisionLog.ts` moved from `TSL-E102` to `TSL-E310`, because the accessor check had moved ahead of the fields. The check is back in field order. After that, `tsl-census.mjs --out` gave a file byte-identical to the committed `qadi.json`; the step itself was not run again.
- Tests on the rebased tree: 58 files (those that read a changed fixture, and the front files on types, unions, aliases, generics, recursion, classes) → 777 passed, 1 failed: the panic register lists the line of the `TSL-E310` refusal, which I had reworded. The line is restored; the four `lower-panic*` files, `effect-type-alias` and both task tests then passed, 458. The other files were not repeated after that edit, which changes no behaviour. Before the last simplification, 86 front files with inline sources: 3786 passed, 1 failed, an expectation of the new test that was wrong and is corrected.
- Every fixture project of the repository, extracted with main and with the branch (TSIR, outcomes, findings, reliances): 564 projects, 503 of them well-typed. 15 well-typed ones differ, only by the second record that is gone, or by the order of the declarations; no outcome or code changes. Of the 61 ill-typed ones, compared through `extractProgram`, 2 differ in TSIR and none in an outcome.
- Existing tests changed: the last row of `effect-type-alias.test.ts` pinned the second record of such an alias (T-P6-237), and now pins the variant. `lower-panic.test.ts` loses the entry `types.ts:882`, whose read is deleted; in its sweep list `nodeText` moves from `checker-string-fidelity` to `types`, the first target that reaches the read now.
- Baseline-only: not measured (no full check, §9.2).
- Mutants: 21, 20 killed. By `result-annotated-variant` (front): no declared variant; a waiting union not mapped first; an unclaimable union asked; the claim of a member not noted; the last union in place of the first; the records chosen but not told; a derived union not waiting; nothing settled; no interface settles; an instance settled at an interface; settled records kept after a panic; the accessor of a variant, and of a record, not refused; a literal with other members read; the record chosen twice; a data class not noted; a variant never settles; instances not collected; the alias literal with its own record. By `types-detached`: the unions asked before the collection. Survivor, equivalent: `namedInstanceRecord` answers nothing for a settled instance, and the structural record in its place is settled one pass later. A first run of the list was void, as its base was red; the list was run again with a control.
- Regenerated artifacts: unchanged. Hubs: none held.
- Flakes: one run of front tests hit its time limit at a load of 120 to 170, with 5 files red (`merged-enum-refused-part`, `named-default-export-class`, `field-named-union`, `class-member-kinds`, `class-type-positions`). The five were run again on the final tree: exit 0, 117 passed, load 52.
- Deviations: the claim replaced `lower/module.ts`, which decides nothing here, by the type mapper's files.
- Open: T-P6-279 (a member of a union no alias declares, or an imported one) and T-P6-280 (an intersection as a member of a union), filed.
- Next: the reviewer runs the pre-merge gate of §9.2, step 71-census-freshness included.
- Tree: b76a57ec4f08350aec63757f71c310e81015d10f before this entry; base 48038c8f40437386c3e0039dd95ac1a074bbec57.
