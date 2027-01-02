---
id: T-P6-873
title: "A theorem that is proven with a value Node cannot have says so: a dictionary with a key twice, a number that no Number is, a text outside its union"
phase: P6
lane: lean
status: todo
owner: null
claimed_at: null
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
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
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

## Instructions
1. **Study first, and send it to the coordinator.** List the types of the model, one row each, and what a term of each can be that no value of Node is: `JsMap` (a key twice, the order of the keys of an object, a key that is no text in an object, `-0` as a key), `JsSet`, `JsNum`, `Fraction`, a union of texts or numbers, `Cell`, `RegExp`, records that hold these. T-P6-840 did it for `Unknown`.
2. Choose, with the cost of each in the proofs that exist:
   - *read such a term as a value that Node has*, as `tidy` of T-P6-840 does for `Unknown`. It fits `JsMap` and `JsSet`. It does not fit a union of texts;
   - *say it at the theorem*: a boundary beside `stop-unseen`, given by the place of the variable in the statement (behind an `∃`, a `¬`, the left side of a `→`) and by a list of the types that hold no more than Node does;
   - *a premise that the value is one of Node*, which the author of the theorem proves.
3. Look at the left side of `→` too: a theorem whose assumption holds for such a value only says nothing of Node.

## Acceptance
- [ ] Each theorem of the table is refused, false in Lean, or marked at the theorem itself and not in the general text. One row each, with the answer of Node.
- [ ] A theorem "there is a value" whose value is one of Node keeps PROVEN without the mark, for a dictionary, a `Set`, a number and a union of texts.
- [ ] A theorem "for every value" gets no mark for this.
- [ ] Each type of the list in the study has a row, and a type that is added later without one fails a test.
