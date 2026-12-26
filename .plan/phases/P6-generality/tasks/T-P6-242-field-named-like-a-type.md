---
id: T-P6-242
title: "A field named like a type the emission writes (`Option`, `List`, `Bool`, `TsLean`) captures it in the structure that declares the field: Lean rejects the module"
phase: P6
lane: translate
status: done
owner: wf185-impl-T-P6-242
claimed_at: 2026-12-25T23:39Z
size: S
priority: normal
depends_on: [T-P6-211]
human_gate: null
touches:
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/field-name-capture.test.ts"
  - "packages/translate/test/support/core-heads.ts"
  - "packages/translate/test/fixtures/field-name-capture/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-242 — a field that captures the type of the next field

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-rev-T-P6-211, from a probe of the review of T-P6-211. Older than that task. Loud in every probe: Lean rejects the module.

## Goal
A record may have a field of any name: the fields after it keep their types.

## Why
```ts
export interface R { readonly Option: number; readonly z?: string }
```

is emitted as a `structure` with `Option : TsLean.JsNum`, then `z : (Option TsLean.JsString)`. A field of a Lean structure is a local name in the types of the fields after it, so `Option` there is the number: "Function expected at Option". Measured with the same result: `List` before an array, `Bool` before a boolean, `Int` before a bigint, `TsLean` before any library type, and a recursive record, whose structure is in the module file and not in `Shapes.lean`. `Empty` and `_root_` with a string field after them were accepted. Not measured: `Unit` before an `undefined`, `TsLeanCorpus` as the only fault.

The cause is not T-P6-211's: there a declaration of an enclosing namespace captures the name, and renaming that declaration (`EMITTER_VOCABULARY`) is the fix. A field's name is what the codec, the projections and the literals write.

## Read first
- `packages/translate/src/shapes.ts` (`shapeOfRecord`) and `packages/translate/src/type-decls.ts` (`structureLines`): the two places a structure is written
- `packages/translate/src/unions.ts`: how a constructor of that name is kept from capturing (`_root_.Option`)
- `packages/translate/src/lean-names.ts`: `EMITTER_VOCABULARY`

## Instructions
1. Red first: each name of the vocabulary as a field, before a field whose type writes it, in a shape and in a recursive record; the names that are not capturable too.
2. One rule for both places. A type written from `_root_` cannot be captured by a field (a field named `_root_` apart: say what happens with it). Write it so only where a field of the structure has the name, or the corpus text changes and D-22 M1 to M5 apply.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/field-name-capture.test.ts` → exit 0, red before the fix, with rows that run in Node and in Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A declaration of a module that captures a core name (T-P6-211).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T23:57Z · wf185-impl-T-P6-242 · claimed → in-progress → review
- **Rule.** `shapes.ts#structureFields` is now the one writer of the fields of a `structure`, for a canonical shape and for a nominal (recursive, union-holding) record. It gives the type of each field the names of the fields before it (`TypeContext.captured`), and `types.ts` writes every global name one of them captures from `_root_` (`globalName`). Only a captured name changes, so the corpus text does not. T-P6-254 has its place there: `line` is where a field's name is spelled.
- **What `_root_` does not reach** (measured in Lean 4.34):
  - a type that is being declared is a local: `_root_.App.M.Record_R` inside `Record_R` is an unknown identifier. So a field named like the root namespace is declared after the others, where it captures nothing;
  - a field named `_root_` captures the prefix itself (the filed task had measured it only where nothing wrote the prefix). It is declared last. If its type names a type of the module after a field named like the root, that type is written by its own name (`Record_Late`), which the module's namespace answers first.
  The order of a structure's fields is read by nothing: literals, updates and codecs name them.
- **Same goal, found on the way:** a shape with a field named like a reference to a shape (`"TsLeanCorpus.Shapes.Shape_none"`) made the translator throw (`Cannot read properties of undefined (reading 'deps')`), because the shapes a shape depends on were read from its key, names included. They are read from the types.
- **Guard changed** (`test/support/core-heads.ts`, touches amended on main first): `capturableTypeNames` no longer reports a type the module itself declares. An enclosing module cannot capture it. A test shows that it still reports another one.
- **Left, loud, in T-P6-254** (extended, and it now waits on this task): one record with a field named like the root, one named like its own Lean type and one named `_root_` that mentions the record. No order and no spelling of the type covers all such records; it needs a field spelled apart.
- **Not measured in the task, now measured:** `Unit` before an `undefined`, and the root namespace alone: both are rows. A name the emission does not write in a type (`Empty`, `Nat`, `JsNum`, `String`) captures nothing: a row.
- Acceptance:
  - `npx vitest run packages/translate/test/field-name-capture.test.ts` → exit 0, 7 passed (19 functions, 34 calls in Node and in Lean). Red on the sources of `main`: the translator throws on the quoted name (exit 1); with only that cause repaired in them, Lean rejects the text (exit 1, 100 errors)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical (D-22 M1 to M5 do not apply; `86-drt-mutation-fresh` ok)
  - `pnpm check`: deferred to the sentinel (§9.2)
- Mutants, 37 by hand, all killed by `field-name-capture.test.ts` (4 survived the first run, and got rows):
  - `isCaptured` always false; the whole name compared in place of its first component; the own name of a type of the module dropped, given to another module's type, or given without a capture → the Lean row, the row on references
  - the order without the root, without `_root_`, or with the two swapped → the Lean row, the row on the order
  - a field's name added never, or before its own type; `Option` of an optional field plain → the Lean row, the unit rows
  - in a shape: enum, nested shape or alias without the captured names; the captured names not passed; the dependencies read from the names too → the Lean row, the alias row
  - a nominal record without the captured names → the Lean row
  - each `global(…)` of `leanType` and `effectLeanType` removed (20) → the row on every global name (`global(ref)`: the row on references)
  - the own types of `capturableTypeNames` not excepted → `name-capture.test.ts` over every translator fixture (this was the failing run before the change)
- Affected tests: the 35 test files of `packages/translate` that name a structure, a shape or `leanType`, `mutation-expr-s*`, `effect*`, the guards of `packages/translate` and `tests`, `claims.test.ts`: 59 of 60 files green, 1 failure (`name-capture.test.ts`, the guard above); after the guard's change `field-name-capture`, `name-capture`, `core-name-guard`, `cross-module-ref` → exit 0, 35 passed. `tests/vitest-projects.test.ts` → exit 0 (the new file is in `SPAWNING_TESTS`)
- Cheap gates, after the rebase onto `main` e240e91ab: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-242`, `gen-loop-examples --check` → exit 0; `run-check --step` 11, 12, 13, 70, 74, 77, 79, 82, 83, 84, 85, 86 → exit 0
- Deviations: no whole package suite and no full check (§9.2). No §8.1 hub held. No `spec/` change. baseline-only: not run.

### 2026-12-26T00:06Z · wf185-rev-T-P6-242 · review → in-progress (changes requested)
- [ ] **1. A type of the module is written by its own name even when a field captures that name** (`packages/translate/src/types.ts`, `leanType`, case `ref`). The condition asks whether the qualified name is captured, not whether the own name is. Where the type is not being declared, `_root_.<qualified>` works, and the emission does not use it. Lean rejects each of these (root `App`; the same with `TsLeanCorpus`), loudly:
  ```ts
  export type LU = { readonly kind: "p"; readonly n: number } | { readonly kind: "q"; readonly s: string }
  export type LM = "u" | "v"
  export interface Z1 { readonly App: number; readonly Union_LU: number; readonly _root_: LU }
  export interface Z2 { readonly App: number; readonly Union_LU: number; readonly u: LU; readonly kids: readonly Z2[]; readonly _root_: readonly LU[] }
  export interface Z3 { readonly App: number; readonly Enum_EnumUV: number; readonly u: LU; readonly _root_: LM }
  ```
  `_root_ : Union_LU` after the field `Union_LU` → "type expected, got". It is the same cause as this task, and it is not the case left to T-P6-254, where the type is the record itself. Measured fix: the own name only where no field captures it, else `global(ref)`. With it Z1, Z2 and Z3 are accepted by Lean and `field-name-capture.test.ts` stays green (7 passed). Only a type that is still being declared then stays in T-P6-254, as its text says.
- [ ] **2. Rows for finding 1**: a record of the fixture that runs in Node and in Lean, and the case "own name captured too" in the unit row on references; each kills the mutant that drops the new condition.
- Everything else is accepted: the diff against the task, `check-plan --touches-diff T-P6-242` (exit 0), no tracker change, the deviations, the change to `capturableTypeNames`.
- Acceptance, re-run: `npx vitest run packages/translate/test/field-name-capture.test.ts` → exit 0, 7 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
- Own mutants: 11, 10 killed. The survivor (a captured name read from the mangled field, first component) is equivalent: a quoted name starts with `«`, which no global name does.
- Own probes in Lean, roots `TsLeanCorpus` and `App`, all accepted, with values equal to Node: `_root_` after the root field with a union, an enum, a record, an alias, a sum type and another module's union; recursion through an alias; a port whose operations are named `Option`, `TsLean`, `List`, `Unit`; generics; parameters and locals of these names. Codecs and oracle elaborated under `App`.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `gen-loop-examples --check` → exit 0; `name-capture`, `core-name-guard`, `cross-module-ref`, `recursive`, `tests/vitest-projects` → 55 passed; every `*guard*` test → 267 passed. The pre-merge gate was not run (§9 step 5: only when approving). baseline-only: not run.

### 2026-12-26T00:12Z · wf185-impl-T-P6-242 · in-progress → review (both findings fixed)
- **1.** `types.ts`, `leanType`, case `ref`: a type of the module is written by its own name only where the qualified name is captured and the own name is not; else `global(ref)`. What is left for T-P6-254 is only a type that is still being declared (the record, or another type of its recursive group), as its text says.
- **2.** Two records in `recursive.ts`, each run in Node and in Lean: `OwnNames` (recursive; fields `TsLeanCorpus`, `Union_Choice`, `Enum_EnumHighLow`, `Record_Tree`; its `_root_` holds the union, the enum, the other record and the record itself, so both spellings stand in one type) and `OwnName` (not recursive). The unit row on references has the own name captured too, the own name captured alone, and another own name captured.
- Mutants of the new code, 5 by hand, all killed by `field-name-capture.test.ts`:
  - own name never tested (the state before this fix) → the Lean row ("type expected, got"), the row on references
  - own name never written; the test of the own name inverted → the same two rows and the row on enclosing modules
  - the test of the qualified name dropped; a type of another module not excepted → the row on references
- `npx vitest run packages/translate/test/field-name-capture.test.ts` → exit 0, 7 passed (21 functions, 38 calls in Node and in Lean)
- After the rebase onto `main` 478833db1: `core-name-guard`, `cross-module-ref`, `field-name-capture`, `lean-names`, `name-capture`, `recursive`, `shapes` and `tests/vitest-projects` → exit 0, 87 passed; `npx vitest run tests/*guard*.test.ts packages/*/test/*guard*.test.ts` → exit 0, 267 passed
- `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check`, `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-242` → exit 0; `run-check --step` 11, 12, 13, 70, 74, 77, 79, 82, 83, 84, 85, 86 → exit 0
- `pnpm check`: deferred to the sentinel (§9.2). No §8.1 hub held. baseline-only: not run.
- Seen on the way, another cause, filed as T-P6-263: a record literal with a spread and an empty array anywhere in it (`{ ...r, kids: [] }`) is refused with TSL-E116. The fixture names the parts first.

### 2026-12-26T00:27Z · wf185-rev-T-P6-242 · review → done (approved, merged alone under §9.2)
- Findings 1 and 2 of the first review are both fixed; no new finding. No tracker change on the branch; `check-plan --touches-diff T-P6-242` → exit 0. The unticked boxes of the first review are history: this entry closes them. The deviations are accepted (no whole suite and no full check by the implementer is the rule of §9.2).
- Acceptance, re-run: `npx vitest run packages/translate/test/field-name-capture.test.ts` → exit 0, 7 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical (no regenerated artifact is listed, so R4 has nothing to run).
- Own probes in Lean, roots `TsLeanCorpus` and `App`, all accepted, with four `#guard`s for each root: Z1, Z2 and Z3 of finding 1; the same with a record that has a canonical shape (`Record_Rc`) and with a sum type, recursive, beside fields named `TsLean` and `Option`. Codecs elaborated too.
- Own mutants: 8, all killed by `field-name-capture.test.ts`: own name always; own name never; the captured qualified name without the root; the own name's test on the qualified name; the test of the qualified name dropped; the module test dropped; `_root_` not ranked; a field's name added before its own type.
- Pre-merge gate on the tree rebased onto `main` 7032ab90f (after T-P6-232):
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 306 files, 4253 passed (record ffbac032d3334f9f)
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0
  - the static steps of §9.2 rule 3 (10 to 86) → exit 3 (their pass), all ok
  - every `*guard*` test; the eight cross-package test files of the wave prompt; `packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0
  - `main` moved after it by plan-only commits; `check-plan` was run again on the final tree → exit 0
- `pnpm check`: deferred to the sentinel (§9.2). baseline-only: not run.
