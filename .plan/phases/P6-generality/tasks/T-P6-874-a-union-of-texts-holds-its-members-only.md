---
id: T-P6-874
title: "The Lean type of a union of texts or numbers holds its members and nothing else"
phase: P6
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-873]
human_gate: null
touches:
  - "packages/translate/src/types.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/lean-key.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-874 — A union of texts holds its members only

> **Filed 2027-01-02 under PROTOCOL §16** (O1, O5) by obj-O7, by order of the coordinator: the second half of the choice in T-P6-873.

## Goal
No term of the Lean type of `"a" | "b"`, `1 | 2` or `"a"` is a value outside the union.

## Why
The type is `abbrev Enum_… := TsLean.JsString` today. So `∃ k, neither k = pure true` is PROVEN for `(k: "a" | "b") => k !== "a" && k !== "b"`, with the text `c`, and a premise can hold for `c` alone. T-P6-873 marks such a theorem. An exact type makes it false in Lean, and covers the premise by the same means.

## What the study measured (2027-01-02, main 59a34ef1c)
- `{ s : TsLean.JsString // s ∈ [...] }` is accepted by the kernel inside a record. A literal is `⟨…, by decide⟩`, and `Repr` and `BEq` of a record that holds it are derived. `DecidableEq` was not derived and has to be given.
- Tried by hand on `apps/combining-algorithms.ts` (`Deny | Permit`): the module builds, and its proof builds after a mechanical change of 27 added lines, in the same Lean time (0.8 s).
- Corpus: of the 231 places where a value goes from one type to another with the same Lean type, 45 have a union: 37 write a literal into one, 5 go from one to a text, 3 to a wider one. Each is the identity today (`convert.ts#plan`) and becomes a conversion.
- 47 such unions in the corpus; 3 files of `proof/` name one.
- **Not counted:** comparisons (`===`, `switch`), templates and keys of a `Map`, generics (`T extends "a" | "b"`), a text narrowed to a union by comparisons, unions of numbers, literal types, qadi.

## Instructions
1. Count what was not counted, on the corpus, the generality projects and qadi, before anything is built. Send it to the coordinator if it changes the price.
2. Write the type once for the program where two unions have the same members, as the shapes do.
3. Give each flow its conversion. One that widens is total. One that narrows after a test of the value ends in a model failure where Lean cannot see the test, as the narrowing of an `unknown` does; say how often that is.
4. Take the unions out of the list of types that carry the boundary of T-P6-873.

## Acceptance
- [ ] `∃ k, neither k = pure true` is refused by Lean, for a union of texts, one of numbers and a literal type; Node's answer stands in each row.
- [ ] A theorem "there is a value" that names a member is PROVEN without a mark.
- [ ] A premise that holds only for a value outside the union is false in Lean, in a row.
- [ ] A record, a list, an option, a key of a `Map` and a function that hold a union: a row each.
- [ ] The boundary of T-P6-873 stands at no theorem because of a union.
- [ ] The DRT finds no difference, and its codec refuses a text outside the union as before.
- [ ] The handoff gives the lines changed in `proof/` and the Lean time before and after.
