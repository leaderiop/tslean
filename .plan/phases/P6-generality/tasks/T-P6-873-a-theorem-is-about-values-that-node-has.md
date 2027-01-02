---
id: T-P6-873
title: "A theorem that is proven with a value Node cannot have says so: a dictionary with a key twice, a number that no Number is, a text outside its union"
phase: P6
lane: lean
status: claimed
owner: obj-O7
claimed_at: 2027-01-02T05:40Z
size: L
priority: critical-path
depends_on: [T-P6-840]
human_gate: null
touches:
  - "lean/TsLean/Map.lean"
  - "lean/TsLean/Set.lean"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/theorem-words.ts"
  - "spec/components/013-tsl-report.md"
  - "lean/TsLean/Value.lean"
  - "packages/cli/src/lean/never.ts"
  - "packages/cli/src/lean/says-nothing.ts"
  - "packages/translate/src/model-run/library/keyed.ts"
  - "proof/TsLeanProofs/VoidAndReturnRecord.lean"
  - "proof/TsLeanProofs/IterativeRoleNames.lean"
  - "proof/TsLeanProofs/SecurityLabel.lean"
  - "proof/TsLeanProofs/VisibleFields.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/OfNode.lean"
  - "lean/TsLean/Tests.lean"
  - "lean/TsLean/Tests/GridOfNode.lean"
  - "lean/TsLeanJudge.lean"
  - "scripts/grids/of-node.mjs"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/judge-built.ts"
  - "packages/cli/src/lean/repository-built.ts"
  - "packages/cli/src/lean/shapes.ts"
  - "packages/cli/src/lean/values.ts"
  - "packages/cli/src/lean/verdict.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/support/forging-library.ts"
  - "packages/cli/test/values-of-node-report.test.ts"
  - "packages/cli/test/values-of-node.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/plain-types.ts"
  - "packages/front/test/plain-types.test.ts"
  - "packages/tsir/src/goldens.ts"
  - "fixtures/golden/tsir/manifest.json"
  - "tests/fixtures/gate0/rows.mjs"
  - "tests/fixtures/gate0/seconds.json"
  - "tests/fixtures/gate0/theorems/t46-a-value-that-no-program-has/**"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "spec/changes/CCR-EL-872.md"
  - "packages/cli/test/premises-on-the-screen.test.ts"
  - "packages/cli/test/theorem-notes-on-screen.test.ts"
  - "packages/translate/src/expr/declared-types.ts"
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/model-run/counters.ts"
  - "packages/translate/src/model-run/sorted-keys.ts"
  - "packages/translate/test/collection-constructors.test.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/fixtures/constant-kernel-budget/input.ts"
  - "spec/components/015-jscollections-semantics.md"
  - "packages/translate/test/recorded/**"
  - "packages/translate/src/model-run/costs.ts"
  - "packages/translate/test/fixtures/constant-kernel-budget/refused.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/collection-constructors-annotated.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-872
---

# T-P6-873 — A theorem is about values that Node has

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O7, by order of the coordinator. Found while T-P6-840 was built.

## Goal
No theorem is PROVEN, without a word about it, only because the Lean type of a value has terms that no value of the TypeScript type is.

## Why
A Lean type of the model can be larger than the type in TypeScript. "For every value" stays true when there are too many. "There is a value", and "not for every value", can then be true of Lean and false of Node.

```ts
export const repeats = (d: Readonly<Record<string, number>>): boolean => new Set(Object.keys(d)).size < Object.keys(d).length
export const setRepeats = (s: ReadonlySet<string>): boolean => new Set([...s]).size < s.size
export const between = (n: number): boolean => n > 9007199254740992 && n < 9007199254740994
export const neither = (k: "a" | "b"): boolean => k !== "a" && k !== "b"
export const firstKey = (d: Readonly<Record<string, number>>): string => Object.keys(d)[0] ?? ""
```

Each of these is PROVEN on the branch of T-P6-840 (046fc2684), by `rfl` with the value named:

| Theorem | Value | In Node |
|---|---|---|
| `∃ d, repeats d = pure true` | a dictionary with the key `a` twice | `false` for every dictionary: no object has a key twice |
| `¬ ∀ d, repeats d = pure false` | the same | the same. It has the boundary `stop-unseen`, for another reason |
| `∃ s, setRepeats s = pure true` | a `Set` with `a` twice | `false` for every `Set` |
| `∃ n, between n = pure true` | `.int 9007199254740993` | `false` for every Number: that integer is none |
| `∃ k, neither k = pure true` | the text `c` | `false` for `"a"` and for `"b"` |
| `firstKey ⟨[("b", 1), ("1", 2)]⟩ = pure "b"` | keys in an order that no object has | `{ b: 1, 1: 2 }` gives `"1"` |

The only words near it are those of `c:callers`, "every caller passes values of the declared types". They excuse a statement about one call. They do not make "there is a value" true.

## The study (2027-01-02, main 59a34ef1c)
All of the table, and two more, are PROVEN on main too, with the general entries `a:realm.1` to `a:realm.10` and `c:callers` (`between` also `a:trust-1`).

**The types.** `Cell`, `Clock`, `Bool`, `null` and `undefined` hold no more than Node does. A text, a list and a `bigint` longer than the engine allows are `a:realm.9`. A record, list, option, tuple and tagged union are what their parts are.

| Type | A term that Node has not | Means |
|---|---|---|
| a union of texts or numbers, a literal type | a text outside it | exact, T-P6-874; the boundary until then |
| `JsMap`, `JsSet` | a key twice, `-0` as a key, a key of another type, the order of the keys of an object | read as Node has it, and the boundary |
| `JsNum` | `.int 9007199254740993`, a `Fraction` with too many digits | the boundary |
| `Unknown` | as a dictionary | read (T-P6-840), and the boundary |
| `RegExp` | the source of one with the pattern of another | the boundary |
| a function | one that only stops, or that only the model has | the boundary |
| an instance of a class, a brand, an Effect value | not examined yet | this task |

**A key of another type:** `setRepeats ⟨[.bool true]⟩ = pure true`. The `true` is counted by `size` and never listed, as `JsSet` does not say the type of its members.

**Reading changes the answers and not Lean's equality.** `∃ d, rebuild d ≠ pure d`, for `Object.fromEntries(Object.entries(d))`, is accepted with the reading in place. So is `∃ v, back v ≠ v` on the branch of T-P6-840, for an `unknown` narrowed to a dictionary and given back. Hence the boundary for these types too.

**Prices.**
- The reading of `JsMap` and `JsSet`: the 7 proofs that touch one build, with 4 lines changed (`IterativeRoleNames` 1, `SecurityLabel` 2, `VisibleFields` 1), in the same Lean time. A table of 400 keys takes 44 s in the naive form, 3.5 s with the test of `DistinctKeys` first, and 2.7 s without a reading. `Unknown.asObj_obj_ownEntries` gets a premise. The draft is the branch `o7-873-reading-draft`, c628d7016: no grid, no DRT and no other proof was run on it.
- `JsNum` exact: refused. With `<`, `<=` and `===` stopping at an integer that is no Number, `ChainSafety`, `LabelLattice` and `LedgerAccounting` break, and nearly every statement of `LabelLattice` needs a premise more, though it is true of Node. EL-COMP-006 §4 promises the comparison without one.
- `JsMap` exact, with a proof beside its entries: impossible. The kernel refuses it in a recursive record ("nested inductive datatypes parameters cannot contain local variables").

**The theorems that exist.** Lean walked the 982 statements of `proof/`: 187 have a "there is" or a "not for all". One names a value that only the model has: `VoidAndReturnRecord.sink_throwing_inhabited`, a sink whose call is `failModel .unsupported`, which is no throw. The 17 dictionaries and sets that are named are ones of Node, and so is every whole number. Gate 0 has no theorem of this form, and that is why its study did not see the fault. Definitions used in a statement were not opened.

## Instructions
Decided by the coordinator on the study, 2027-01-02.
1. **The boundary.** It is set when a type of the table stands (a) under a "there is" that is claimed, or a "for all" that is denied or assumed, (b) in a value named outright, (c) in an inequality of two functions. The check goes by polarity through the whole statement, and through the definitions and structures used in it. What it cannot open gets the mark and is never silently clean.
2. **It is lifted** when Lean decides that a closed value is one of Node, when the author proves it, or when the variable is only the result of a call. The last holds only if the arguments of that call are values of Node or bound by an outer "for every".
3. **One predicate for each type** says "is one of Node", and it is compared with Node itself: the values that Node makes satisfy it, and those of the table do not.
4. **The text of the mark** says in plain words what the reader cannot conclude ("there is a dictionary" may mean one that no program can have) and how to lift it. `c:callers` stays as it is.
5. **The reading of `JsMap` and `JsSet`** as in the draft, in the runner of the model (`keyed.ts`) too, and `size` with the type of the key.
6. **An instance of a class, a brand and an Effect value** are examined here.
7. **The left side of `→` gets no boundary.** The report says which of three holds of a theorem with premises: a value of Node meets them (shown), nothing can (shown), or neither was shown. The third is a plain line. It uses the search of T-P6-848, with the fact added that each value is one of Node. A "for all" inside a premise is the case of 1 (a) and keeps the boundary.
8. `sink_throwing_inhabited` is stated with `throwJs`.
9. Gate 0 gets programs with "there is", "not for every" and a named value, each with the answer of Node. aa005cd24177a883f reviews this task and takes the form into the whole study.

## Acceptance
- [ ] Each theorem of the two tables, and `rebuild d ≠ pure d`, is refused, false in Lean, or marked at the theorem itself and not in the general text. One row each, with the answer of Node.
- [ ] The same value behind a definition, in a field of a structure and in a list, an option and a record: marked, a row each. A definition that cannot be opened: marked.
- [ ] A theorem "there is a value" whose value is one of Node keeps PROVEN without the mark, for a dictionary, a `Set`, a number and a union of texts.
- [ ] `∃ r, f x = pure r` has no mark; with an `x` that is no value of Node it has one.
- [ ] A theorem "for every value" gets no mark for this.
- [ ] Each predicate "is one of Node" is compared with Node in both directions.
- [ ] For each of the three answers about premises, a theorem whose report says it.
- [ ] Each type of the study has a row, and a type that is added later without one fails a test.
- [ ] No theorem of `proof/` has the mark, or the handoff names it with the reason.
