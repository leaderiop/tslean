---
id: T-P6-244
title: "A field that a type predicate claims of a union of literals, a `Date` or a `Set` is emitted as Lean's own projection: `x.toBool` is `TsLean.JsString.toBool`"
phase: P6
lane: translate
status: done
owner: wf183-impl-T-P6-244
claimed_at: 2026-12-25T21:50:46Z
size: S
priority: critical-path
depends_on: [T-P6-223]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/fixtures/field-added-by-predicate/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-244 — a claimed field of a value that is no record

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf180-impl-T-P6-206, from a probe of finding F5 of T-P6-206. Older than that task: `main` at 109c58265 emits the same text.

## Goal
A read of a field that only a type predicate or an intersection claims is refused, whatever the kind of the value it is claimed of.

## Why
```ts
type Lit = "a" | "b"
const isL = (x: Lit): x is Lit & { readonly toBool: boolean } => x === "a"
export function lit(x: Lit): boolean { return isL(x) ? x.toBool : false }
```

is emitted as `if isL_5 then x.toBool else false`. `Lit` is an `abbrev` of `TsLean.JsString`, so Lean elaborates `x.toBool` as `TsLean.JsString.toBool`, which is `true` for `"a"`. In Node the value is a string without that member: a silent wrong meaning.

T-P6-223 refuses this for the kinds `str`, `num`, `bool`, `bigint`, `lit` and `array` (`expr.ts`, "A string, a number, a boolean or an array that a type predicate claims has a field"). That is a list of kinds, and a union of literals is a `ref` to an enum declaration. `x.z` on a `Date` and on a `ReadonlySet<string>` escapes the list too; there Lean rejects the module (`Invalid field`), so those are loud.

## Read first
- `packages/translate/src/expr.ts`, the case `field`: the tests on the receiver, in order
- `packages/front/src/lower/expr.ts`, `ownsMember` (T-P6-206): the same question, answered from the checker's type

## Instructions
1. Red first: a union of literals, an enum, a `Date`, a `Set`, each alone, through `?.`, and with a claimed name that the Lean type has (`toBool`) and one it has not.
2. Turn the rule round: a projection is emitted only for a receiver whose Lean type is a structure that declares the field, or for a property the model gives the type (`length`, `size`). Every other read is refused `TSL-E500`. Do not add kinds to the list.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/field-added-by-predicate.test.ts` → exit 0, the new rows red before the fix
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A member the program adds to a type of the library (T-P6-206, refused by the front end).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T22:17Z · wf183-impl-T-P6-244 · in-progress → review
- Did: `packages/translate/src/expr.ts`. The list of kinds is gone. New `hasProperty(type, name)`: a record for the fields it declares, a text, a union of texts and an array for `length`, a set and a map for `size`, nothing else. The `field` case asks it of the present type of the receiver, so a plain read and one through `?.` have one rule; everything else is refused `TSL-E500`. The `length` row is chosen from the same resolved type (an alias of an array gave Lean's `List.length`). `emitIndex` has the same rule for the other spelling (`x["z"]`, `x[0]` of a `Set`): only a text and an array are read by a key, at a number. New `typeName` for the message. No emitted text of the corpus changes.
- Neighbours probed, all covered: a union of literals, one literal, a string enum, a const enum, a number, a bigint, a boolean, a `Date`, a `Set`, an interface that extends one, an array; alone, through `?.` with each nil, in a test, a conditional receiver, a closure, a loop, after `asserts`, by a string key and by a number key. Silent before the fix: `toBool` of every union of literals and enum. The others were rejected by Lean, `length` of a number, a bigint and a boolean included (the old list let that name through).
- Acceptance:
  - `npx vitest run packages/translate/test/field-added-by-predicate.test.ts` → exit 0, 5 passed. With the `expr.ts` of `main`: exit 1, 36 of the 38 new functions of refused.ts are emitted (`litOfText` and `oneTruth` were refused by the old list), and the TSIR test fails too
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: below
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0; `gen-tsir-goldens --check` → 0; `gen-loop-examples --check` → 0; `node scripts/run-check.mjs --step` of 10 11 12 13 65 66 67 74 77 79 82 83 84 85 86 → 3 (the pass of a partial run); `node scripts/tsl-census.mjs --corpus generality --check` → 0; `npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → 0
- Tests the diff affects: 154 files run by name (`mutation-expr-s01` to `s10`, the other `mutation-*` of expr, stmt, emit and model-run, the index, tuple, date, set, map, record, literal, effect, nilable, unknown and narrowing files, the source guards) → exit 0, 2288 passed. The whole package suite is the reviewer's (§9.2).
- Probes: 24 hand-applied mutants, 24 killed, all by `field-added-by-predicate.test.ts`. "refused" = the test of refused.ts, "Node" = the test of input.ts, "TSIR" = the test of an alias and a package type.
  - no property check → refused, TSIR; no record case → Node, refused
  - `size`: no set → Node; no map → Node; any type → refused
  - `length`: any type → refused; any name → refused, TSIR; no text → Node; no array → Node, refused, TSIR; no literal → Node; a number literal too → refused; no enum → Node; any ref or opaque → refused
  - key: no check → refused; receiver unchecked → refused; key unchecked → refused; no text → Node; no array → Node, refused (two of these survived the first run, and `setMember`, `setMemberChain` and `textElementClaimed` were added for them)
  - `length` row from the unresolved type, plain → TSIR; chained → TSIR
  - message: package origin → TSIR; declared name → refused; opaque → refused, TSIR; the key → refused
- hub packages/translate/src/expr.ts: clean (`git merge-tree --write-tree` with `tsl/T-P6-216-reads-of-an-absent-tuple` → exit 0)
- Baseline-only: no full check run (§9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1. The key reads are beyond the letter of instruction 2: the same claimed field in its other spelling. 2. A read the front end still emits for T-P6-235 (`xs["length"]`, `set["size"]`) and T-P6-228 (`x[0]` of a literal text) is now a located refusal in place of a module Lean rejects; both tasks stay open for the emission itself.
- Open: T-P6-251, a record that a predicate claims is a text (`{ length: number }` tested by `x is string`): every use of the value, not a field of it, has the wrong type. Loud in Lean.
- Next: the reviewer runs the pre-merge gate of §9.2.

### 2026-12-25T22:35Z · wf183-rev-T-P6-244 · review → done · approved
- Diff against Deliverables, Out of scope and touches: clean (`check-plan.mjs --touches-diff` → 0, no tracker edit). Deviation 1 (key reads) accepted: the same claim in its other spelling, and the guard admits exactly the two receivers `getIndex` and `JsString.get` take. Deviation 2 accepted: a located refusal in place of a module Lean rejects.
- Acceptance re-run: `field-added-by-predicate.test.ts` → 0, 5 passed; with the `expr.ts` of `main` → 2 of 5 fail; `gen-corpus-lean.mjs --check` → 0, 158 files byte-identical.
- Probes at the public interface, about 100 functions emitted by the branch and by `main`: no read that `main` emits and Lean accepts is refused (index by a literal, a claimed, an optional, a union-typed and a computed number; `length` and `size` through a field, a chain, a callback, a loop). A claimed member that is destructured, called, tested by `in`, written or spread is refused by the front end.
- Mutants of the reviewer: 14, 13 killed. 11 by the tests as handed off; 2 survived them (`length` of any declared type, the index type not resolved) and are killed by the two rows added here, in the TSIR test: `.length` of a union of kinds, an index of an alias of a number. 1 equivalent: "a record has every field", since `storedReceiver` refuses a field the record lacks before.
- Filed: T-P6-253, another cause and older: a place `T | undefined` claimed `string & { … }` keeps its option.
- Pre-merge gate on the rebased tree: `typecheck:packages`, `check-front-hygiene`, `check-plan`, the `--check` of goldens, corpus and loop examples, `tsl-census --corpus generality --check` → 0; the 17 static steps of §9.2 → 3 (pass); the source guards → 0; the eight named files → 0; the corpus digest test → 0; `heavy.mjs --kind suite -- npx vitest run packages/translate` → 0, 4221 passed, record 2a17ec124942101f. Later commits of `main` are plan documents only.
- hub packages/translate/src/expr.ts: clean (T-P6-216)
- Baseline-only: no full check (§9.2). Regenerated artifacts (R4): unchanged. Flakes: none.
