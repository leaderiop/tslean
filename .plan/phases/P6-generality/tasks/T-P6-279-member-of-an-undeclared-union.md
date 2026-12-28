---
id: T-P6-279
title: "A member of a union that no alias of the module declares (written in place, or imported) has one record before the union is first read and another after: Lean rejects the module"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-27
size: S
priority: normal
depends_on: [T-P6-208, T-P6-212]
human_gate: null
touches:
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/model-run/places.ts"
  - "packages/front/test/member-of-an-undeclared-union.test.ts"
  - "packages/front/test/support/extracted-types.ts"
  - "packages/front/test/generic-union-mapped-once.test.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/front/test/type-parameters-in-bodies.test.ts"
  - "packages/translate/test/member-of-an-undeclared-union.test.ts"
  - "packages/translate/test/fixtures/member-of-an-undeclared-union/**"
  - "packages/translate/test/support/runs-as-node.ts"
  - "packages/translate/test/alias-variant-order.test.ts"
  - "packages/translate/test/record-claimed-as-text.test.ts"
  - "packages/translate/test/unnamed-union-across-modules.test.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/no-union.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free-guard.test.ts"
  - "vitest.config.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/test/flows.test.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/adapters/json.ts"
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/expr/tags.ts"
  - "packages/translate/test/mutation-emit-types.test.ts"
  - "packages/translate/test/constants-of-a-type.test.ts"
  - "packages/translate/test/fixtures/constants-of-a-type/**"
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/src/lower/expr/object-type.ts"
  - "packages/front/src/lower/expr/spread-merge.ts"
  - "packages/front/src/lower/expr/union-key.ts"
  - "packages/front/src/lower/expr/wider-record.ts"
  - "packages/cli/test/drt-literal-tag-unions.test.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/test/fixtures/literal-tag-unions/input.ts"
  - "packages/front/test/generic-recursive-interfaces.test.ts"
  - "packages/front/test/literal-tag-unions.test.ts"
  - "packages/front/test/schema-union-text-mapper.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/untagged-record-union.test.ts"
  - "packages/translate/src/effect-types.ts"
  - "packages/translate/src/expr/declared-types.ts"
  - "packages/translate/test/checker-string-fidelity.test.ts"
  - "packages/translate/test/claimed-rest-parameter.test.ts"
  - "packages/translate/test/constant-false-tag-cast.test.ts"
  - "packages/translate/test/fixtures/constant-false-tag-cast/input.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/fixtures/field-added-by-predicate/input.ts"
  - "packages/translate/test/json-parse-of-a-tag.test.ts"
  - "packages/translate/test/fixtures/json-parse-of-a-tag/**"
  - "packages/translate/test/literal-tag-unions.test.ts"
  - "packages/translate/test/narrowed-nilable-variant.test.ts"
  - "packages/translate/test/fixtures/narrowed-nilable-variant/refused.ts"
  - "packages/translate/test/nilable-operand-of-or.test.ts"
  - "packages/translate/test/schema-nested-record.test.ts"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/input.ts"
  - "spec/components/005-tsir-v0.md"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/drt/pr.json"
  - "packages/front/src/lower/expr/member-sources.ts"
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/checker-string-fidelity.test.ts"
  - "packages/front/test/fixtures/call-flows/input.ts"
  - "packages/front/test/fixtures/effect-adapter/rows.ts"
  - "packages/front/test/fixtures/literal-union-keyed-record-access/refused/input.ts"
  - "packages/front/test/fixtures/untagged-presence-test/input.ts"
  - "packages/front/test/literal-union-keyed-record-access.test.ts"
  - "packages/front/test/optional-tag-is-no-variant.test.ts"
  - "packages/front/test/optional-undefined-marker.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/spread-with-an-empty-array.test.ts"
  - "packages/front/test/synthesized-names.test.ts"
  - "packages/front/test/type-decl-spans.test.ts"
  - "packages/front/test/type-map-checkpoint.test.ts"
  - "packages/front/test/untagged-presence-test.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/effect-type-alias.test.ts"
  - "packages/translate/test/fixtures/effect-type-alias/input.ts"
  - "packages/translate/test/fixtures/literal-union-keyed-record-access/input.ts"
  - "packages/translate/test/fixtures/narrowed-constant/input.ts"
  - "packages/translate/test/literal-union-keyed-record-access.test.ts"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/translate/test/narrowed-constant.test.ts"
  - "packages/translate/test/support/conversion-rows.ts"
  - "packages/tsir/src/decls.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/record-constants.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/version.test.ts"
  - "spec/components/011-effect-adapter.md"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "lean/TsLeanCorpus/Apps/LedgerService.lean"
  - "lean/TsLeanCorpus/Apps/LedgerService.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/MatcherUnion.lean"
  - "lean/TsLeanCorpus/Apps/MatcherUnion.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/PaymentService.lean"
  - "lean/TsLeanCorpus/Apps/PaymentService.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/RulePolicyMutual.lean"
  - "lean/TsLeanCorpus/Apps/RulePolicyMutual.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/SchemaUnionWidening.lean"
  - "lean/TsLeanCorpus/Apps/SchemaUnionWidening.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/SimplifyPolicy.lean"
  - "lean/TsLeanCorpus/Apps/SimplifyPolicy.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/TaggedDataUnion.lean"
  - "lean/TsLeanCorpus/Apps/TaggedDataUnion.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/WorkflowEffectRows.lean"
  - "lean/TsLeanCorpus/Apps/WorkflowEffectRows.sourcemap.json"
  - "packages/cli/test/drt-thrown-constants.test.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/flow-relations-below.test.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/encode.test.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/fixtures/external-lossy-arguments/input.ts"
  - "packages/translate/test/fixtures/throw-values/input.ts"
  - "packages/translate/test/held-types-compared-once.test.ts"
  - "packages/translate/test/mutation-convert-codec.test.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/tsir/src/builtins/flow-facts.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/external-operands.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - ".reports/tsl/census/generality/census.json"
  - "packages/front/test/receiver-mutation.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-425
---

# T-P6-279 — a member of a union that no alias declares

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf180-impl-T-P6-208, from its probes. Loud: the whole module fails in Lean.

## Goal
A type is at one record in a module, also when it is a member of a union the module does not declare.

## Why
```ts
type A = { readonly k: "a"; readonly n: number }
export function mk(n: number): A { return { k: "a", n } }
export function before(x: A): number { return x.n }
export function f(n: number): A | { readonly k: "b" } { return mk(n) }
export function after(x: A): number { return x.n }
```
`mk` and `before` are at the record that holds the tag (`RecordKN-…`), and `after` is at the variant of the union of `f` (`RecordA-…`): "Application type mismatch" in `f`. A union of a type literal's field (`type H = { u: A | B }`) is mapped by the collection, so there both are the variant. The same happens in a module that imports `UA` and `UU` from another: `function mine(n: number): UA` is at `RecordKN-…`, and `function asUnion(n: number): UU { return mine(n) }` at the variant.

T-P6-208 decides the record of a member from the unions the module declares, and settles a type matched by its fields by a second pass of the collection. Neither knows a union that the lowering meets first.

## Read first
- `packages/front/src/types/map-type.ts`: `declaredVariantOf`; `packages/front/src/types/structural.ts`: `unsettledRecords`
- `packages/front/src/types/collect.ts`: `collectTypeDecls`, the loop
- `packages/front/src/lower/module.ts`: which types a module's signatures and bodies name

## Instructions
1. Red first: the functions above in both orders, a union in a parameter, a body, a constant and a call's result; an imported member with its union, and without it.
2. The record must not depend on the order of the functions. Find what the module's unions are before its first function is lowered, or settle the module as the collection is settled. Do not add a conversion that hides two records of one type.
3. List every golden that changes, with the reason.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/member-of-an-undeclared-union.test.ts packages/translate/test/member-of-an-undeclared-union.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A union an alias of the module declares (T-P6-208).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T00:57Z · orchestrator · plan amendment (PROTOCOL §6.3)
- `touches` −= `packages/front/test/lower-panic.test.ts`, `packages/front/test/panic-survivors.test.ts`, `packages/front/test/support/lower-panic-sweep.ts` for now, so that the split T-P6-361 can claim: 33 tasks wait for it. The owner goes on working on these files in its own worktree. When T-P6-361 is claimed, it adds the files it really changed back, shared by this decision: the split only renames the paths of the sites, this task changes other lines. Who merges second rebases.

### 2026-12-27T02:50Z · obj-O1-277 · plan amendment (PROTOCOL §6.3)
- `touches` −= `packages/front/src/types/map-type.ts`, `packages/front/src/types/naming.ts`, `packages/front/src/types/structural.ts`, `packages/front/test/support/lower-panic-sweep.ts` for now, by a decision of the orchestrator: T-P6-277 goes first and this task rebases over it. `obj-O5` goes on in its own worktree and adds the files back as shared after the claim of T-P6-277.

### 2026-12-27T04:10Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- One branch, `tsl/O5-one-type-of-a-union`, and one handoff, in T-P6-279, for T-P6-279, T-P6-305, T-P6-349, T-P6-398 and T-P6-341 (decision of the orchestrator after the review of slice 1).
- The rule: an object type that no declaration names leaves every required property whose type is one string or boolean literal out of its record, and says it. The type alone decides; no list of the unions of the program (`program-unions.ts` goes).
- `types/map-type.ts`, `types/naming.ts`, `types/structural.ts` come back as shared: T-P6-277 is claimed and goes first, this branch rebases over it (message of the orchestrator, 2026-12-27). T-P6-277 changes `recordKey` (the marker of an optional field); this task changes what the key says of the tag.
- `lower/expr.ts` is split by T-P6-361, which goes first: four functions change here (`kindsOf`, `keptUnion`, `variantsForRecord`, `recordElementKey`), carried to their new modules at the rebase. `expr/type-relations.ts` and `held-types.ts` are shared with T-P6-262, other functions.

### 2026-12-27T10:20Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the modules of the old front `expr.ts` that this task edits (T-P6-361); the files that look up a field of a record by its name and must see its constants too (`call-flows.ts`, `claimed-results.ts`, `adapters/effect.ts`, `effect-types.ts`); the tests whose expectation follows the rule of the constants of a type.

### 2026-12-27T02:05Z · obj-O5 · claimed → review
Slice 1 of O5: T-P6-279, T-P6-305, T-P6-349. Branch `tsl/O5-one-type-of-a-union`.
- Did: the tagged unions of the program, read before any type maps (`packages/front/src/types/program-unions.ts`), decide the property a record leaves out and the variants of a union; not what the module declares or has met. A member is one by its property names and its tag. The record of a member leaves the tag out in every module; where no union of the module has it, a union of that one variant says the tag, and it is dropped when a real one comes. A union that is written has its own variants; one that a test leaves, or literals have, is the written union that holds it, if there is one such union. The key of a record holds the tag where the name does not say it. An interface that is not generic keeps a full record. Spec: EL-COMP-018 revision 1.17, CCR-EL-425.
- Acceptance:
  - `vitest run` of the five new test files → exit 0 (on the rebased tree: 33 front tests; 3 translate tests, 38 and 11 functions compared with Node in Lean, one wrong answer rejected in each). Red before: with the front end of `main` 30 of the 33 front tests fail, the translate fixture of T-P6-279 ends in `record slot k not found`, the one of T-P6-349 in a Lean type mismatch.
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` → exit 0, no golden and no corpus file changes. `drt-mutation.mjs --check-fresh` → fresh.
  - `record-tsir.mjs --check` on the rebased tree: the 403 recordings are what the front end gives.
  - 48 translate test files (all with a moved recording, `mutation-expr-s*`) → 456 passed. 75 front files that name unions, variants or records → 3585 passed, 2 timed out at 30 s with the load at 108; the two files alone → 59 passed. `lower-panic.test.ts` → 148 passed. These ran before the last small change (written unions decide before those of an expression); after it: the four front files of the rule, `lower-panic`, both translate files, all recordings unchanged.
  - `typecheck:packages`, `check-front-hygiene`, the spec checks → exit 0.
- Probes: 63 runs of hand mutants of the guards and branches of the rule. Three live, and are equivalent because they only save reads of the checker: `view.body?.kind === Block`, `members.every(object)`, the `lit` gate of `taggedMember`. Others lived at first: seven of them got a test, the rest were redundant and the code is gone. They were not run again after the last rebase.
- Outputs: `compare-outputs: 55 of 617 programs changed (outcome 52, TSIR 55, Lean 52); 2 new, 0 gone`. By function: none goes from accepted to refused; `tagOther` of `unknown-field-by-union-key` goes from refused to emitted. The others change the names of records and unions, and the record of a member loses its tag field.
- Tests whose expectation changed with the rule: `result-annotated-variant` (members of a refused union), `type-parameters-in-bodies` (`Ok<number>` leaves its tag out), `unknown-field-by-union-key` (`tagOther` is at `Codes`), `alias-variant-order` and `unnamed-union-across-modules` (the unions of one variant), `record-claimed-as-text` (a digest). `text-cast-to-a-tag/no-union.ts` renames a field, to stay a program with no union of that record.
- Found in the work: a new object written to `shapeRecords` at each mapping forgot every answer of `mappedOnce`, and chains of records were exponential again; O7's read counts caught it. One chain is added there for members of a union.
- Regenerated artifacts: recordings only.
- Flakes: the two timeouts above.
- Deviations: 1. two test runs used 8 workers, the task allows 4. 2. `result-annotated-variant.test.ts` and `lower-panic-sweep.ts` are shared with T-P6-383.
- Open: three programs under O5, *Found on the way* (a member with the tags of two unions; a recursive union with no alias; a nested conditional told apart by another property). All were refused before.
- Next: the translator edit is its own commit (`expr/narrowing.ts`: `variantNarrowing`, `memberNarrowing`; `convert.ts` exports `tagOfRecord`).

### 2026-12-27T02:36Z · obj-O5-rev-1 · review → in-progress
Verdict on T-P6-279, T-P6-305 and T-P6-349: **changes requested**, not merged. No false result was found on the branch; programs that `main` accepts and runs right are broken by it.

Findings. Module `a.ts` has `type A = { readonly k: "a"; readonly n: number }` and `const mk = (n: number): A => ({ k: "a", n })`. The other file, `z.ts`, imports nothing, is imported by nothing, and has `export type Unrelated = { readonly k: "a"; readonly n: string } | { readonly k: "q" }`. Each line below is right on `main` in Node and in Lean with and without `z.ts`, and right on the branch without it. With `z.ts` the record of `A` leaves `k` out, and:
- [x] `const p = { q: 1 }; const w = { ...mk(n), ...p }; return w.k`, and `const x = { ...(n > 1 ? { extra: 1 } : {}), ...mk(n) }; return x.k`: `translate` throws `spreadMerge required field k has no source`, and the whole program has no output.
- [x] `interface W { k: "a"; n: number; w: number }`, `const w: W = { ...mk(n), w: 1 }`; also `{ ...mk(n), z: 1 }` and `{ x: 1, ...mk(n) }`: Lean rejects the module, ``Fields missing: `k` ``.
- [x] `mk(n)["k"]` is refused TSL-E214, "reads the key "k", which the record RecordA-… does not declare".
- [x] `JSON.stringify({ k: a.k, n: a.n })` was the modelled `TsLean.Json.stringify`, and is now an opaque external: nothing can be proven of its text. Not wrong, but a loss, and it is caused by a file that has nothing to do with it.
  The first two are T-P6-341, which was there for a variant of a union its module declares. The rule of this slice makes every member of any union of the program such a record, so T-P6-341 belongs in this slice (or merges before it), and so do the element read by a literal key and the encoding of the tag. Red first: each line with `z.ts`, in Node and in Lean.
- [x] `compare-outputs` cannot show any of this, since no fixture has the shape. The fixture of the slice needs a module that has no union of its own beside an unrelated one, with every use of a record: spreads both ways, `["k"]`, `JSON.stringify`, destructuring.
- [x] EL-COMP-018 says "the whole program", but not what follows: a file no module imports can change the record and the Lean name of a type in another file. The files are those of the project but for the default library and external packages. Say it, and that the meaning stays.
- [x] The program quoted in *Why* of T-P6-305 is no false result on `main`: the check of T-P6-243 ends it in a model fault. The false result needs a parameter: `const g = (v: A): boolean => v.k === "A"` after a union of `"a"` and `"A"` is emitted on `main` as `"a" == "A"`, so `false` for every `v`; on the branch it is `"A" == "A"`. Correct the text, the spec says it right.

Repaired here: `tagOfRecord` and `literalTag` are in `unions.ts`, below `convert.ts`, and `conversion-point-guard` needs no exception (it failed on 26b79611a). They ask a type for its tag and convert nothing. Two comments name the new place. `touches` amended on `main` (63bd27ae0). After T-P6-372 `unions.ts` is in the layer `types`, below `conversions`, so the place holds.
Also repaired: `program-unions.ts` is listed in `front-core` (`.plan/mutation-scope.json` and its pin in `tests/mutation-scope.test.ts`, 4 passed; touches 387ad2517, shared with T-P6-361).

What was run, on 26b79611a; the mutants, the test files and the recordings with the first repair:
- Own programs, Node against Lean: tags apart by case, `-`/`_`/space, empty, `é`/`É`, `ß`/`SS`; `true` beside `"true"`; `1` beside `"1"`; `kind` beside `type` with the same members (both orders, and across modules: `main` throws `record slot kind not found`); two tag properties; a member in several unions; other field types; generic, recursive and re-exported unions; interfaces that extend; optional fields; unions left by a test; literals in context; files in another order. No answer differs. `n > 1 ? { kind: "p", code: "3", n } : …` at a union told apart by two properties stays refused, as on `main`. Functions that call `map` or `join` of a list end in an opaque external on both sides and show nothing.
- `tagOther` of `unknown-field-by-union-key`: 12 of 12 calls agree with Node.
- `compare-outputs: 55 of 617 programs changed (outcome 52, TSIR 55, Lean 52); 2 new, 0 gone`. By declaration: 9554 keep their status, one goes from refused to emitted (`tagOther`), none from emitted to refused. 292 synthesized type declarations go and 338 come: other digests, records without their tag, unions of one variant.
- The changed expectations and the renamed field of `no-union.ts` follow from the rule. `translate` made that record a variant beside `input.ts` before, too: the original gives the same model faults on both sides.
- Mutants: 21 of my own run in `program-unions.ts`, `structural.ts`, `naming.ts` and `narrowing.ts`, all killed. The three of `narrowing.ts` live in the tests of this slice and die only in `claimed-rest-parameter.test.ts`: give them a row here. A mutant of the old line of `tagOfRecord` lives in the six files I ran, not judged. The three called equivalent are, by reading: each only skips reads whose answer is dropped later.
- Cost: collection of the zod fixture 57 528 → 75 135 calls of the checker, whole extraction 2.2 → 2.5 s; 100 to 400 unions in a file: the same number of calls in the collection, time within 10 % at 400.
- 117 test files (guards and source readers of front, translate and `tests/`, and the five of the slice): 6078 passed, one failed, `suite-record.test.ts` on `x!.plan`, fixed on `main` by 01949922a. `typecheck:packages`, front hygiene, both generators `--check` → exit 0.
- `record-tsir.mjs --check`: the 403 recordings are what the front end gives.
- T-P6-305 is `critical-path` and in `depends_on` of T-P6-316 on `main`.
- Not run: the gate of §9.2 (the outcome is no approval).

### 2026-12-27T13:08Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the second review asks that no text of the program goes raw into a name and that the text grows with the constants, so a record says its constants in TSIR (`tsir/0.20`): the schema, its reader, the goldens, the DRT pin, the verify report and its digest, and the tests that pin a name or a version. T-P6-382 and T-P6-302 hold some of these files too; the later one regenerates.

### 2026-12-27T13:43Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: findings B3, B4 and N2 of the review ask that every reader of a record's fields sees its constants: the operands of the library calls, the encoder of a thrown value, the SMT encoder, and their tests. The encoder changes eight modules of the Lean corpus, and a record name in the emitted loops of the proofs. The DRT mutation report is made once, on the tree with T-P6-352. T-P6-352 is built on this branch and shares `value.ts` and EL-COMP-009.

### 2026-12-27T14:09Z · obj-O5 · in-progress → review
One handoff for T-P6-279, T-P6-305, T-P6-349, T-P6-398 and T-P6-341. The entry of 02:05Z describes a rule that is gone.
- Did:
  - **The rule** (EL-COMP-018 revision 1.17, *The constants of a type*). In an object type that no declaration names, every required property whose type is one string or one boolean is a constant of the type. The record leaves each out and its declaration says it: `constants` in TSIR (`tsir/0.20`, with validator and reader of older files). The type alone decides, not a union, a module, the order or another file. A union has the variants it is written with and keeps its tag. No text of the program goes raw into a name or an id.
  - A union goes to another by the constant each record says (T-P6-398). A spread takes a constant of its source in every order (T-P6-341); so do an element read by a literal key, a default, `JSON.stringify` of a literal, `JSON.parse`, the operands of library calls, a thrown value and the SMT encoder.
- Findings of `obj-O5-rev-1` after round 1, all repaired here:
  - B1: a `#` in a constant or a tag stopped the translation of the program. Names are made of words of at most 64 characters and a digest.
  - B2: the Lean text grew with the square of the constants. 20 and 60 constants give 4,378 bytes each.
  - N1: `{ ...u, n: 1 }` over a tagged union gave Lean that does not compile: refused TSL-E500. `{ ...u }` is the value.
  - B3: `Array.from` over an object literal with constant index keys did not see them. Both readers use `allFields`, `CallsOver.keys` says which key is a constant, `listOf` writes it. Rows in `external-lossy-arguments`: known and unknown length, a constant beside a field, a flag, two callbacks that differ in a constant only.
  - B4: a value thrown under the opaque carrier was encoded without its constants, so two throws were proved equal. `constantFields` (`codec.ts`, over `tagsLeftOut` of `tsir/src/value.ts`) is the one list; each structural encoder writes it, and a union's arm is its variant's encoder. The typed encoder, the decoder and the wire form are as before. Rows: `a`/`b`, a record of constants only, a tuple, a record inside, a union with two constants, `[x]` at a declared variant; DRT: `packages/cli/test/drt-thrown-constants.test.ts`.
  - N2: the SMT encoder gives a constant's literal. `x.k === "a" ? 1 : 2` is BOUNDED (unknown on `main`).
  - `ownership-exact.test.ts` was red at aec5f44f1 without a mutant; the commit after it (7d2d32be3 before the rebases) settles it.
  - Found by `compare-outputs` after the approval of b3687389a (so not reviewed), repaired in 8c2a8fd90: a constant whose NAME holds a lone surrogate made `translate` throw (`checker-string-fidelity`). Its record has no codec now, as a field of such a name has it.
  - `mutation-convert.test.ts`, "two variants of a union, in another order": the test was right, the conversion was wrong. It asked which variant the record is; it keeps the tag now where one record is a variant of both unions (`unionIntoUnion`).
- Every reader of a record's fields. `fields` was renamed in a scratch copy, so that the type checker listed them; the rename is not in the branch.
  - Types that copy the list: `recordForm(id).fields` (read by `codec.ts` and by the DRT), `RecordDecl` of smt (has `constants` now), `CallsOver.keys` (says which are constants), the resolver `types.fields` of `forms.ts` (beside `constants`), the Lean structure of `shapes.ts`, the shape of the JSON adapter (compares constants), the class shapes of the front end (classes keep every field).
  - Needed the constants, repaired: tsir `builtins/flow-facts.ts`, `builtins/external-operands.ts`; front `adapters/effect.ts`, `lower/expr/object-type.ts`, `lower/receiver-mutation.ts`, `ownership/exact.ts` (`undeclaredField`); translate `external-operands.ts`, `held-types.ts`, `codec.ts`; smt `encode.ts`.
  - Mean the stored fields: front `call-flows`, `open-record`, `type-test`, the other reads of `ownership/exact.ts`, `structural`, `type-facts`, `wider-record`, `lower/module.ts`, `unknown-uses`, `unknown-holders`, `types/collect`, `types/context`, `types/map-type`, `types/naming`; translate `convert`, `effect`, `effect-types`, `field`, `narrowing`, `object`, `spread-merge`, `spread-update`, `tags`, `type-relations`, `tag-reads`, `element-narrowing`, `type-test`, `held`, `claims`, `logic`, `model-run/places`, `program`, `shapes`, `type-decls`, `unions`; the other reads of tsir `external-operands`, `forms.ts`, `flows.ts`, `decls`, `groups`, `schema`; smt `encode.ts` at the datatypes.
  - Belong to T-P6-352: drt `arbitrary.ts`, `compare.ts`; tsir `value.ts`; smt `reify.ts`. Sent to obj-O1 with the lines.
  - No guard. `.fields` is also a name on expressions, sources and shapes: 172 lines in 51 files. A list of them would be noise.
- Acceptance:
  - 97 test files on 2d365a5d2: every changed test file of the branch, the guards, the readers of the codec and of the emitted loops → 3449 passed, 2 failed. **Both are false divergences of this branch alone**, `drt-literal-tag-unions.test.ts` and `drt-variant-shape-collision.test.ts`: the DRT does not read or draw the constants yet. With the code of T-P6-352 on top both files pass, so the two slices must land together. The whole suites of front, tsir and translate were stopped before a result, by decision of the coordinator: the gate runs them on the upper tree. Their last whole runs were before B3 and green (11889, 2282, 4908).
  - The acceptance test files of the five tasks are in that run. Red before: the entry of 02:05Z for 279, 305 and 349; the new throwers of `throw-values` and the DRT case, by the reviewer's run on ae2b63862.
  - `record-tsir.mjs --check` → exit 0, 415 recordings. `gen-tsir-goldens --check` → 53, `gen-corpus-lean --check` → 158, `gen-loop-examples --check`, `gen-lean-grids --check`, `check-corpus-sourcemaps` → exit 0.
  - `lake build TsLeanCorpus`, `lake build TsLean`, `TsLean.Examples.EmittedLoopProofs` → exit 0.
  - `ts-lean drt --profile pr --pin` → 27604 cases, 0 divergences, 0 rises. `ts-lean verify --gate` → pass, report unchanged.
  - tsc of `packages`, front hygiene, spec checks, steps 12, 71, 73, 76, 79, 81, 82, 83, 84, 85, 89 (both), 90 → exit 0. Step 88 was red: one name in the census. It is regenerated from the same code; the check itself was not repeated.
  - **Step 86 is red on this branch alone.** `.reports/tsl/drt/mutation.json` is stale, since eight corpus modules change. The one full run is made on the tree with T-P6-352, by decision of the coordinator; the two land as one merge.
  - The reviewer's programs with the code of T-P6-352 on top (`e2e.ts`, at b3687389a): `th` 300 cases, 0 divergences; 24 more, 0 divergences.
- Tree: d10e3b59c3f8f3fadcd860e988ae3627ecc2274a (2d365a5d2); base b10d38999
- Baseline-only: no
- Outputs: `compare-outputs: 623 of 628 programs changed (outcome 161, TSIR 623, Lean 161); 5 new, 0 gone`.
  - TSIR: `constants` and the version in every program. Lean: 114 programs by the rule, 47 by the structural encoder only.
  - Names that change: a record of a type with literal properties (`RecordKN-…` → `RecordA-…`), one with two constants, digests, unions without a name; the unions of one variant are gone; a name with other characters or longer than 64 has its words and a digest, for enums and named variants too (the emitted loops of the proofs have one).
  - The eight corpus modules (`LedgerService`, `MatcherUnion`, `PaymentService`, `RulePolicyMutual`, `SchemaUnionWidening`, `SimplifyPolicy`, `TaggedDataUnion`, `WorkflowEffectRows`): one class, new `encS_` for the variants and shorter arms of the union's.
  - No function goes from accepted to refused. Refused → accepted: `untagged-presence-test` `spreadAfterTest`, `spreadBeside`, `spreadByPredicate`, `spreadConditional`, `spreadField`, `spreadInParens`, `spreadNested`, `spreadSatisfies`; `literal-tag-unions` `byMode`, `optionalMode`; `narrowed-nilable-variant` `second`; `panic-survivors` `bothKind`; `variant-shape-collision` `byKindData`, `bySuccess`, `kindToTag`; `nil-key-at-open-union` `booleansApart`, `narrowedApart`, `variantsApart`, `variantsByType`; `unknown-field-by-union-key` `tagOther`; `unsound-programs/src/r4.ts` `j8`, `j8D`. The last two end in a model failure for a false claim.
  - Fixture functions that left the refused files are accepted now: the recursive ones and `widerField` of `narrowed-to-some-variants`, `recursive` of `narrowing-filters`, `both`, `bothKinds` of `json-parse-of-a-tag`, `unionHolder` of `literal-union-keyed-record-access`.
  - Changed answer: a false claim of a constant of a type in no union (`liedNoUnionCast`, `liedNoUnionOtherCast`, `liedPlain`, `interfaceField`, the functions of `no-union.ts`, `plainLiteral` with `"off"`). `main` gave Node's value; it is a model failure or TSL-E502 now, as for the variant of a union. `c10` was a false result on `main` and is a model failure.
  - Refusal texts change for `union`, `unionMember`, `armCast`, `unionInsideNamed`, `variantInside*`, `chainedField`.
- Probes: every mutant is killed but for these. s9, a4 and n7: equivalent. h3 (`keepsFields`, the stored side): a claimed type of a constant is that constant, so both sides are the same type. o1 (`demandedRecord` without the constants, `{ n } as W`): the translator refuses the read by the type of the value, with and without it. For B3, B4 and N2: 32 mutants, of which h3 and o1 live; those of `narrowing.ts` have rows of their own.
- Regenerated artifacts: recordings, goldens, eight corpus modules, `EmittedLoops.lean`, `drt/pr.json`, one name in the generality census, verify report and its digest.
- Flakes: none
- Evidence: commits 6ee6ddb17 to 2d365a5d2 (after the last rebase).
- Deviations: 1. rebased before the second review and, as asked, once more onto b10d38999 at the end; the ids of commits named above are those before it. 2. Eight workers. 3. Three branches of mine are left, which I may not delete: `tsl/O5-before-rebase`, `tsl/O5-squash`, `tsl/O5-on-277`.
- Open: `Object.assign({ k: "a" }, x)` (O6) and a `#` in a path (O5) are in OBJECTIVES.md. A merge of a source with a constant and one that only a claim gives it is refused, also where only other fields are read (`r10`).
- Next: T-P6-352 rebases over this; `tagsLeftOut` is here with its text, and EL-COMP-009 1.38 is taken. Then slice 3, T-P6-344 and T-P6-299 (`tsl/O5-built-by-calls`, da925efaf).

### 2026-12-27T14:37Z · obj-O5 · correction to the handoff
- Two files were red on 2d365a5d2 and are repaired by the commit of this entry; no source changes. `tests/vitest-projects.test.ts`: `drt-thrown-constants.test.ts` was not in `SPAWNING_TESTS`. `packages/front/test/receiver-mutation.test.ts`: one test built the record of a variant by hand without its constant, which no program has since `tsir/0.20`; the record says it now. The first was found in slice 3, the second by its run of the affected files. The whole suites have still not run on this code.

### 2026-12-27T17:28Z · obj-O5-rev-1 · review → done (approved, the slice T-P6-279, 305, 349, 398, 341 together with T-P6-352)
- **Verdict: approved**, code of O5 judged at b3687389a, then 8c2a8fd90, 27952fbc0 and 1f2a5fe9f; T-P6-352 judged at 989ce3f7a, then its K6 commits. Both land as one merge: O5 alone gives false divergences in the DRT.
- Findings of the rounds (B1 to B4, N1, N2) are closed. Each was tried again by programs of my own: thrown values under the opaque carrier at every depth, operands of library calls, named twins, spreads, unions told apart by two properties. Where Node and Lean both answer, they agree. One divergence is left, a thrown dictionary, which `main` has too (O1, *Found on the way*).
- 8c2a8fd90: a constant whose name holds a lone surrogate, as thrown value, in an array, a holder and a union, as parameter, result, list element, option, external argument and in `JSON.parse`. Each place that needs the codec is refused with a code or has no DRT case with its reason. No silent loss.
- `compare-outputs`, c047ed886 against this code: 623 of 629 programs changed, 6 new, 0 gone. 453 change only the TSIR version. None goes from accepted to refused, 26 go from refused to accepted; programs of the same forms answer as Node does, and a false tag is a model failure. The author's classes agree with mine.
- Readers of `record.fields`: the files called *stored fields only* in front and translate read, no gap.
- Mutants of mine: translate 15 of 15 killed; front and tsir 22, of which three (F6, F7, F14) die only when the TSIR is made live and not replayed; T-P6-352 11 of 11; the repairs 24 of 27, one more live. X5 (`demandedRecord`) and H4 (the stored side of `keepsFields`) stay: no program tells them apart.
- Gate, each result with its commit. The later commits change no file of `packages`, `lean` or `fixtures` but `receiver-mutation.test.ts`:
  - 34e4fa3ce: `record-tsir --check`, Lean steps 50, 52, 53, 75, 76, 80 (DRT pr 27604 cases, 0 divergences), 89 (both), 88, 90 → green; tsir, drt, smt and cli whole, 4361 passed.
  - 9e27facb8 (on 78787491e): front whole 11896 passed, translate whole 4920 passed.
  - ee4e7cf5f: the report of the mutation run has the verdict it had before for each of its 600 mutants; `--check-fresh`, with and without `--scope program` → fresh.
  - The commit of this entry: `node scripts/gate.mjs` with the six tasks, before the merge.
- Repaired by me: nothing in the source. One test, `tests/check-builtin-ids.test.ts`, named two lines of `packages/smt/src/reify.ts` by number, which T-P6-352 moved; it finds them by their text now and still demands two (36 passed). The recording of `copied-added-member` (T-P6-266, which merged during this gate) is made again: `tsir/0.20` and the constants of two named records, nothing else.
- `pnpm check` → deferred to the sentinel (§9.2)

### 2026-12-28T23:11Z · obj-O7 · two of the accepted functions contain a false claim
- From the comparison of the landings (T-P6-562). `unsound-programs/src/r4.ts` `j8` and `j8D` went from refused to accepted here, and they are no right programs: `j8` says of parsed text that it is `{ t: "A", v: number }`, and `j8D` hands it `{"t":"Q","v":1}`. Node answers `false`. The emitted Lean reads the tag with `dTag "A"`, so this text ends in a model failure and nothing is claimed of it. `return "A" == "A"` stands behind that check only.
