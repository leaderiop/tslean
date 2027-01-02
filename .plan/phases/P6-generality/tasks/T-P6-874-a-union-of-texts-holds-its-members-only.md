---
id: T-P6-874
title: "The Lean type of a union of texts or numbers, and of a literal type, holds its members and nothing else"
phase: P6
lane: lean
status: claimed
owner: obj-O1-gate0
claimed_at: 2027-01-02T06:12Z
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
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/LiteralTypes.lean"
  - "lean/TsLean/Tests.lean"
  - "packages/translate/src/literal-types.ts"
  - "packages/translate/src/expr/lit.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/src/expr/str-concat.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/test/literal-types.test.ts"
  - "packages/tsir/src/decls.ts"
  - "packages/drt/src/arbitrary.ts"
  - "spec/changes/CCR-EL-871.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-871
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

## The count (2027-01-02, main 07528d2d5)
Extracted functions only; a refused one shows nothing. `luxon` is refused as a whole, `compare-versions` declares 5 unions and uses none.

| | corpus | qadi | semver | tempo | zod |
|---|---|---|---|---|---|
| unions of texts declared | 47 | 169 | 28 | 77 | 11 |
| `===` with a written text | 14 | 43 | 0 | 5 | 2 |
| `===` of two values of one union | 3 | 1 | 0 | 0 | 0 |
| `switch` / its labels | 4 / 22 | 15 / 126 | 0 | 0 | 0 |
| in a template or `+` | 1 | 2 | 20 | 4 | 0 |
| written text into a union | 36 | 30 | 7 | 19 | 0 |
| union to `string` | 9 | 1 | 0 | 0 | 0 |
| union to a wider union | 3 | 7 | 1 | 0 | 0 |

- None: `===` of two different unions, a member of such a text (`.length`), a `Map`, an object or a `Set` keyed by a union, an instance of a generic function with such a parameter.
- Narrowing back: nothing lands in a narrower union in the corpus. The narrowed reads (5, and 1 in qadi) stand in an `===`. One text comes from `unknown` (`letterA`). Two casts of qadi are not traced (`Errors.ts` 461 and 549).
- Numbers: the TSIR writes `1 | 2` as `num`. Such unions: 4 fields of tempo. Literal number types: 4 in qadi, 1 in semver, 1 in tempo.
- `proof/`: 196 lines in 17 files name a text that is also a member, at most; some are tags.

## The design (yes of the coordinator, 2027-01-02)
```lean
inductive Text_Deny_Permit where | Deny | Permit   -- once for the program, in Shapes
  deriving Repr, DecidableEq
def Text_Deny_Permit.text : Text_Deny_Permit → JsString
abbrev Enum_EnumDenyPermit := Text_Deny_Permit
```
1. A literal is `.Deny`, a member that is no identifier is quoted (`.«<=»`), and one whose name Lean takes gets a `'`. A literal type has one member; `true` and `false` as types too.
2. `===` and `switch` compare members; two different unions by `.text`. To `string`, in a template and for a member of the text: `.text`. To a wider union: a total `match`.
3. A narrowed read keeps the type of its place and is converted where it lands. A real narrowing (a cast, a predicate, `unknown`) goes through `ofText?` and ends in a model failure for another text.
4. The tag function of a tagged union stays a text. A tag that lands in a union gets a total function.
5. Against `{ s // s ∈ [...] }`: as exact, but a literal is `⟨…, by decide⟩`, and the statement no longer reads like the TypeScript.

Two slices: **A** texts, text literals, `true` and `false`; **B** numbers, where the `enum` of the TSIR takes numbers too, in a new schema version. The task closes after both.

## Points to hold (order of the coordinator)
- **-0.** TypeScript takes `-0` where the type is `0`, and `if (n === 0) return n` gives it with the type `0`: tried, the model returns `n`. So the type of `0` has both values, `«0»` and `«-0»`. A row against Node (`1 / x`). Other computed values with a literal type they may not have are looked for; the `length` of a tuple is the first candidate (`push` on a tuple is refused today, `TSL-E313`).
- **From outside.** An exact type cannot say that a caller or an external function lied. Every entry that says "the value has its declared type" stays where it stands today. Row: the text `c` handed in from outside.
- **DRT and codec.** A text that is no member is an error that names it, also in `ofText?`, never another member. The read of a `Set` or of the keys of a `Map` drops a key of another kind today (`List.filterMap`); a text that is no member must not be dropped so.
- **Names.** Two members never have one Lean name: quotes, `»`, two spellings of an accent, a lone surrogate, reserved names. A row with the worst of them, and `.text` shown injective there.
- **Open texts.** `` `a${string}` ``, `string & {}` and a union with `string` keep the text, and the boundary of T-P6-873.
- **TypeScript's own `enum`.** With texts: the type is an `enum` of the TSIR and comes under this form; the read of a member (`Dir.Up`) was refused in the program tried (`TSL-E213`). With numbers: refused (`TSL-E114`), and stays so.
- **Size.** Only a union that an extracted function reaches is written. 1,000 members take 22 s in Lean for the bare declaration. No derived instance is the cause: Lean writes an eliminator for each constructor (`mkCtorElim`), each with the whole list, and no option turns that off alone. A structure over `Fin n` with the same names (`.m7`) took 3.2 s for 1,000 and about 1.3 s for 300 in a first trial, where one row did not yet pass. So a large union gets that form, with the same text in a statement; the number from which is measured.
- **Keys.** `Record<"a" | "b", V>` is a record with the two fields today, so it is exact. Its read by a parameter of that union is refused (`TSL-E214`). A `Map` with such keys is read through `JsKey.str`, and keeps the boundary of T-P6-873. A row each.

## Instructions
1. Count what was not counted, on the corpus, the generality projects and qadi, before anything is built. Send it to the coordinator if it changes the price.
2. Write the type once for the program where two unions have the same members, as the shapes do.
3. Give each flow its conversion. One that widens is total. One that narrows after a test of the value ends in a model failure where Lean cannot see the test, as the narrowing of an `unknown` does; say how often that is.
4. Take the unions out of the list of types that carry the boundary of T-P6-873.

## Acceptance
- [ ] `-0` at the type `0`, a text from outside, a text that is no member in the codec and in `ofText?`, the worst names, an open text, a TypeScript `enum`, a large union, a `Record` and a `Map` keyed by a union: a row each, with Node's answer where Node has one.
- [ ] No entry of a report goes away because of the exact type.
- [ ] `∃ k, neither k = pure true` is refused by Lean, for a union of texts, one of numbers and a literal type; Node's answer stands in each row.
- [ ] A theorem "there is a value" that names a member is PROVEN without a mark.
- [ ] A premise that holds only for a value outside the union is false in Lean, in a row.
- [ ] A record, a list, an option, a key of a `Map` and a function that hold a union: a row each.
- [ ] The boundary of T-P6-873 stands at no theorem because of a union.
- [ ] The DRT finds no difference, and its codec refuses a text outside the union as before.
- [ ] The handoff gives the lines changed in `proof/` and the Lean time before and after.
