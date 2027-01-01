---
id: T-P6-450
title: "A tuple type that many paths lead through is a product in Lean, whose compiler writes it out: a chain of 18 levels takes seconds and one of 30 does not end"
phase: P6
lane: translate
status: done
owner: obj-O1
claimed_at: 2027-01-01T08:38Z
size: L
priority: normal
ccr: CCR-EL-833
depends_on: [T-P6-382, T-P6-412, T-P6-413, T-P6-426, T-P6-448]
human_gate: null
touches:
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/large-types.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/tsir/src/value.ts"
  - "packages/translate/test/large-types.test.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/src/adapters/json.ts"
  - "packages/translate/src/expr/tuple.ts"
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/src/expr/iteration.ts"
  - "packages/translate/test/shared-types.test.ts"
  - "packages/translate/src/tuple-forms.ts"
  - "packages/translate/src/term-once.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/test/external-operands.test.ts"
  - "tests/import-layers-translate.test.ts"
  - "vitest.config.ts"
  - "fixtures/provenance/packages_translate_test_fixtures_tuple-structures_tsconfig.json_input.ts_values.ts_externals.ts.md"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/changes/CCR-EL-833.md"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/test/tuple-structures.test.ts"
  - "packages/translate/test/support/core-heads.ts"
  - "packages/translate/test/core-name-guard.test.ts"
  - "packages/translate/test/fixtures/tuple-structures/**"
  - "packages/translate/test/mutation-convert-codec.test.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/translate/src/lean-parts.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/support/throw-free-library.ts"
  - "packages/translate/test/support/throw-free-results.ts"
  - "packages/translate/test/support/value-printer.ts"
  - "packages/translate/test/support/small-structures.ts"
  - "scripts/lean-of-recordings.mjs"
  - "tests/t-p5-08-adapter-boundary.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-450 — A tuple type that Lean's compiler does not write out

> **Filed 2026-12-28T01:00Z under PROTOCOL §16** by obj-O7, on the coordinator's order, from T-P6-448.

## Goal
A program with a type that many paths lead through is accepted and builds in Lean in a time that grows with its text. The refusal of T-P6-448 is gone for tuples.

## Why
Hand-written files with a chain of pairs, `lean` 4.34.0 alone, one measurement each on a busy machine (T-P6-448). Times in seconds at 10 / 14 / 18 levels; a start of Lean takes 0.3.

| Form of a level | Used by | Time |
| --- | --- | --- |
| `abbrev` of a product, as we emit it | no function | 0.3 / 0.3 / 0.3 |
| the same | a `noncomputable` function, or a theorem | 0.3 / 0.3 / 0.3 |
| the same | a function that is compiled, `fun x => x` | 0.3 / 0.5 / 3.5 |
| the same | a structure with a field of it | 0.3 / 0.6 / 4.2 |
| `def`, `@[irreducible] def`, `Except`, a pair of our own with type parameters, a structure with one field | the same function | 0.2 to 0.3 / 0.4 to 0.6 / 3.3 to 5.0 |
| a structure without type parameters and with two fields | the same function | 0.3 / 0.3 / 0.4 |
| `abbrev` of a function type | the same function | 0.3 / 1.2 / error, heartbeats in `whnf` |

- The cause is the compiler of Lean (LCNF), not the elaborator. It writes the arguments of a type constructor out, through `abbrev`, `def` and a structure of one field, and stops only at the name of a type without parameters. So the text of T-P6-382 cannot work and another one can.
- A structure at each 8th level with products between is enough: 14 / 30 / 60 levels take 0.3 / 0.3 / 0.35.
- With structures, 10 / 14 / 30 levels: deriving `Repr` 0.4 / 0.5 / 0.6, `BEq` 0.3 / 0.4 / 0.5, `Inhabited` 0.3 / 0.3 / 0.4, a codec as a named function 0.3 / 0.4 / 0.5, build, swap, `Array.map`, `Option` and a proof by `rfl` 0.3 / 0.3 / 0.35. A codec as an instance of a class does not end: the compiler puts instances in line. We emit named functions.
- A function type behind a structure with two fields takes 0.2 / 0.2 / 0.3, but with one field 1.8 at 18 levels.

**No program we know needs it today**, so the priority is normal. The count that shows it is still open: the largest tree of a type in qadi and in the foreign projects. It is instruction 1.

## Instructions
1. Count the largest tree of a type, as the limit of T-P6-448 counts it, in the recordings of qadi and of the foreign projects, and write it here.
2. **A design note before any code.** Its question: one form for all tuples, or two forms with a limit? With two forms one type can be a product in a generic function (`[A, A]`) and a structure at its call, so each such place needs a conversion, which is not free inside a list or a callback. One form changes every output once. Compare both on:
   - the cost of the change and what it leaves in the code;
   - the proofs of users, which read `.1` and `.2.1`;
   - the speed of Lean, on the corpus and on the chains.
3. A structure whose second field is the product of the remaining members would keep `.2.1`. This is expected, not tried.
4. Function types have the same fault. A structure with two fields works for them too, and changes each call of such a value: the note says whether they are in.

## Acceptance criteria
- [ ] The count of 1 and the design note of 2, accepted before code
- [ ] A chain of 30 levels builds in real Lean, answers as Node does and has a proof that reads a member
- [ ] Generic functions, lists, callbacks, codecs, externals and spreads over such a type, in real Lean against Node
- [ ] `compare-outputs`: the changes are those that the note names
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T00:15Z · obj-O7 · a first count, from what is in the repository
Largest type of each module, in parts as TSIR has them, a record as one: 52 modules of `fixtures/golden/tsir`: 9, then 8, 7, 7. 693 modules in the recordings of `packages/translate/test/recorded`: `shared-types` (written for this) up to 6 · 10^9; the next one 12, then 11, 9, 9. No recording of another project is in the repository, so nothing is said of those.

### 2027-01-01T08:58Z · obj-O1 · claimed; the design note, no code yet
**The table still holds.** Lean 4.34.0, processor time in seconds with the start of Lean (0.25), one run each on a busy machine. `-`: no end in 40 s. `x`: Lean's error of heartbeats. Lean 4.38.0-rc2 has the same fault: a list of pairs with 18 levels fails there too, and of today's text a function, a list and a record field with 30 levels did not end. So the upgrade does not help.

| Form of a level, at 10 / 18 / 30 levels | a function that is compiled | a list and `map` | a field of a record | what a user writes about it |
| --- | --- | --- | --- | --- |
| a product, as today | 0.2 / 4.3 / not run | 0.3 / x / not run | 0.3 / 4.3 / not run | all of it |
| a structure at each level | 0.3 / 0.3 / 0.4 | 0.3 / 0.4 / 0.4 | 0.3 / 0.4 / 0.4 | `.1`, `.2`, `⟨a, b⟩` |
| a structure at each 8th level | 0.3 / 0.3 / 0.3 | 0.3 / 0.3 / 0.3 | 0.3 / 0.3 / 0.3 | the same |
| (c) `@[irreducible] def` | 0.3 / 4.5 / not run | 0.3 / - / not run | 0.3 / 4.4 / not run | neither `.1` nor `⟨a, b⟩` |
| (c) `opaque` with its equation | 0.2 / 0.3 / 0.3 | 0.3 / 0.3 / 0.3 | 0.3 / 0.3 / 0.3 | neither `.1` nor `⟨a, b⟩`: each use is a cast |
| (d) a product, the functions `noncomputable` | 0.2 / 0.2 / 0.2 | 0.2 / 0.2 / 0.2 | 0.3 / 4.5 / - | all of it, but the oracle cannot run it |

So a plain definition does not help, (c) works only as `opaque`, and (d) fails at a record.

**On our own text.** One program with a swap, a deep read, a generic pair, a list, a destructuring and a record field, translated with the limit off. I made the structures from it by hand: each `Tuple_…` of `Shapes.lean` is one, with a codec of its own.

| Levels | product | structures |
| --- | --- | --- |
| 10 | 0.7 | 0.6 |
| 18 | the definitions do not end in 60 s | 0.7 |
| 30 | not run | definitions 0.8, with codecs 1.0, with five theorems 0.9 |

The theorems: what `swap` gives, by `rfl` and by `tsl_vcgen`; a read through all levels; equality from the two members; `rcases`. No function of the text needed a change, since these make their new tuples only above the named types.

**Two facts for the question of instruction 2.**
1. A generic function is emitted once for each type that it is called with. So a type has one form in a program, and no such call needs a conversion.
2. No recording changes with any form: they hold TSIR, not Lean.

**What a structure breaks for a user** (tried): `(a, b)` as a term and as a pattern, `Prod.ext`, `Prod.fst`, `map Prod.fst`, and a use where `A × B` is asked. What stays: `.1`, `.2`, `.2.1` when the second field is the product of the rest, `⟨a, b⟩` as a term and as a pattern, `cases`, `injection`, `simp`, `rfl`.

**The three forms.** What is said of (a) and (c) beyond the times is from reading the translator.

| | (a) each tuple type | (b) only what cannot be built today | (c) `opaque` for the types of (b) |
| --- | --- | --- | --- |
| Programs of the recordings whose Lean text can change | up to 181 of 616 | only those made for the limit | as (b) |
| Goldens in Lean | 2 of 24 | 0 | 0 |
| Proofs of users that can break | each that uses one of the five | none that holds today, but for the case below | as (b) |
| Equality | `BEq` derived | derived where Lean finds it, as for a record | none without a cast |
| JSON and codecs | every codec of a tuple changes | a named codec for each structure, a step in the JSON encoder | a cast in each |
| Spreads, entries of a map | `Object.entries` gives products: a conversion at each | products as today: a pair that repeats no part is no structure | as (b) |
| Narrowing, conversions | each pattern `(a, b)` is `⟨a, b⟩` | the same, at these types only | a cast before and after |

**How late (b) can begin.** Products below, structures from one level on, 30 levels in all, with a swap, a list and two theorems:

| First structure at level | 16 | 17 | 18 | 19 | 20 |
| --- | --- | --- | --- | --- | --- |
| seconds | 1.2 | 2.1 | 3.8 | 7.2 | 13.7 |

Nearly all of it is the first structure, once in a program. The use of the levels above adds under 0.1 s.

**How large types are** (instruction 1), in parts as the limit counts them: nine packages of qadi at most 21, the five outside projects at most 4. Of the recordings 597 could be read and 19 not; 17 have more than 100 parts, and those are tests of sizes. So no program that we know needs this today.

**Recommended: (b), begun as late as possible.** A tuple type that repeats a part and that Lean would write out in more than 589,823 parts is a structure, and so is each `Tuple_…` above it. That is the largest size that built in every place where T-P6-448 measured pairs. Below it the text stays the same.
- The case that can break: a program that builds today with a pair of 589,824 to about 2 million parts, which only a parameter, a list or an unused local allows. Its `.1` and `.2` still hold.
- The refusal goes for tuples, also inside lists, options and records.
- The price for a program with such a type is one declaration of about 7 s.
- `drt` compares no more than today: a value of a chain of pairs alone has 2^n leaves, over its bound of 100,000 parts. What is won is that `verify` builds the function, and proofs about it hold.
- Function types and library types stay refused. A function type needs a second field that means nothing, and every call of it changes: a task of its own, when a program asks for it.

**The other choice is to leave it.** The refusal names a way out that works, an interface with two fields, and no known program meets it. (b) is worth its code only for the aim that no program is refused for the size of a tuple.

**Files of (b):** `shapes.ts`, `large-types.ts` (not in `touches` yet), `codec.ts`, `convert.ts`, `expr/tuple.ts`, `expr/element-narrowing.ts`, `adapters/json.ts`, their tests, and EL-COMP-008 with a CCR. By reading, `stmt.ts`, `external-operands.ts`, `expr/spread-merge.ts` and `expr/iteration.ts` need no change. No claimed task holds one of these today.

**Not tried:** the text of the oracle with structures; a tuple of three or more members at the limit; the mix of products and structures on our own text; the translator itself with (b).

### 2027-01-01T09:51Z · obj-O1 · (b) is chosen; the three things not tried are tried, with a prototype that is not committed

The coordinator chose (b). The prototype is the translator itself: one function in `shapes.ts` decides, and the emitters of literals, conversions and codecs ask it. The program of the trial has eleven functions, a record, lists, an optional parameter, entries of an object and the whole oracle. Lean 4.34.0, processor seconds for the definitions with the codecs / the oracle, at most 7 GB:

| Program | Parts of the largest type | Form | Definitions | Oracle |
| --- | --- | --- | --- | --- |
| pairs, 17 levels | 262,143 | today | 69 | 101 |
| triples, 11 levels | 354,293 | today | 107 | 130 |
| pairs, 18 levels | 524,287 | today | 155 | not measured: my own time limit ended it |
| pairs, 19 levels | 1,048,575 | structures from 589,824, more heartbeats | 68 | 159 |
| pairs, 20 levels | 2,097,151 | the same | 59 | 147 |
| pairs, 30 levels | 2 · 10^9 | the same | 58 | 149 |
| pairs, 30 levels | 2 · 10^9 | structures from 262,144, heartbeats as today | 28 | 88 |

- **The text of the oracle.** With the heartbeats of today, the codec of a record and five places of the oracle do not build when structures begin at 589,824: one declaration writes the codec of the products just below the first structure twice. Two remedies build. A codec of its own for each level (24 s) needs a place for those definitions, also in a `mutual` block. `set_option maxHeartbeats … in` before a codec or an entry of the oracle that holds a structure needs only the same question asked there; it is the one that I take. The functions of the user keep Lean's own limit. A start at 262,144 would need neither, but it changes forms that build today.
- **Three and more members.** The second field is the product of the rest, and for five members that alone can be four fifths of the type. So the rest is a structure too where it is over the limit, by the same question: `.2.1` and `⟨a, b, c⟩` hold. Triples of 20 levels and five-tuples of 14 build their definitions (35 and 25 s, heartbeats as today).
- **Products and structures mixed.** Pairs with a string or a list before the two, a tuple that holds structures and small products, and a conversion member by member from `number` to `number | undefined` through both forms: all build. An entry `[string, V]` stays a product, which the library gives and takes.
- **In the codecs** the bound parts of a type with a structure state their types. Without a structure the text is as before.
- A record that holds a structure derives no `Repr` and `BEq`. At the limit it derives none today either: 128 instances are Lean's bound.
- Two more places than in the note build a tuple: `Effect.all` (`effect.ts`), and the answers of a callback in the oracle (`oracle.ts`), which the library takes as a product.

No trial needs another form below the limit. Not shown yet: values against Node, `JSON.stringify` of a structure (the front end refused my program), the equality of the recordings and the goldens, 4.38.0-rc2 with the prototype.

### 2027-01-01T12:07Z · obj-O1 · claimed → review
- Did: a tuple of more than 589,823 parts, with two members at the least that have parts, is a structure `Tuple_<n>_<hash>` with `fst` and `snd`. `packages/translate/src/tuple-forms.ts` is the one place that decides, and literals, patterns, conversions, narrowing, `Effect.all`, codecs, the oracle, JSON and the signatures of external calls ask it. The bound is an argument there; the package exports `index.ts` alone, so no user can change it. `TSL-E500` stays for function types and library types. Text: EL-COMP-008, EL-COMP-016, CCR-EL-833.
- Before our own definitions that take a structure apart stands `set_option maxHeartbeats 1000000 in`, a finite number, and never before a function of the program. A test holds that.

**Lean 4.34.0 at the real bound**, final form of the codecs, processor seconds and the most memory. Programs of eleven functions, a record, lists, an optional parameter and the whole oracle; no error in any:

| Program | Definitions | Oracle |
| --- | --- | --- |
| pairs, 19 levels | 49 s, 3.7 GB | 134 s, 5.8 GB |
| pairs, 20 levels | 41 s, 3.4 GB | 93 s, 4.7 GB |
| pairs, 30 levels | 50 s, 3.4 GB | 133 s, 4.8 GB |
| triples, 20 levels | 35 s, 2.4 GB | 103 s, 3.6 GB |
| five-tuples, 14 levels | 17 s, 2.1 GB | 73 s, 3.5 GB |

On 4.38.0-rc2: triples of 20 levels 23 / 69 s, pairs of 30 levels 44 / 80 s, and the program of the low bound, no error. These builds came before the last two changes, of the signatures of external calls. The large programs have no external call.

- **Values against Node**, under a bound of 20 parts: 20 functions of a number (`#guard` of Node's answer, four arguments each), and nine requests in the protocol of `drt`, among them a recursive record. At the real bound nothing is compared with Node: `drt` draws no value of that size. The functions of `externals.ts` are type-checked by Lean and not run, as an external has no value there.
- **Nothing smaller changes:** of 622 recordings 19 have no program, and 600 of the other 603 give the same bytes as the base 086dffbbb. The three: `shared-types` with 30 levels has structures now, and two programs of refused functions have a message without the hint at this task. The golden program (53 modules, 108 files) and the 161 files of the corpus are byte-identical. The 24 `fixtures/golden/*.lean` are of the old `effect-lean emit` and say nothing here. My earlier count of 607 had the 19 in it.
- **Found on the way:**
  - The front end took twice the time for each further level in `JSON.stringify` of a deep tuple, on main too (5.6 s at 21 levels). It keeps the shapes now: 0.8 s at 30 levels, refused as before (`TSL-E305`).
  - The codecs as functions of our library cost 2.4 times the time and the memory (triples, oracle: 265 s and 8.7 GB against 103 s and 3.6 GB). They are written inline. Commit "the bound parts of a codec ... say their types" came from a wrong guess of mine about that cost; the types are as in the trials and stay.
  - A pair of two different large tuples in an external call was a product in the signature and a structure in the value, which Lean refuses. It is a type variable now, with the digest of what it hides.
- Tests: `tuple-structures.test.ts` is new. In `large-types.test.ts` the rows about refused pairs are about functions now, or gone, since pairs are not refused; one row builds the largest product. In `shared-types.test.ts` the pattern of a signature allows a third variable.
- Acceptance:
  - on 4ce7f51b2: `vitest run` of `shared-types`, `tuple-structures`, `externals`, `mutation-emit-shapes`, `large-types` → 130 passed; `guards` 538, `source-readers` 381, `source-rows` 91, `test-lists` 14 passed
  - after it, only names in the plan and of the provenance file changed: `spec-changes --check`, `check-fixture-provenance` and the 16 static steps → green
  - on 78ed87d2d, before the digest: the whole of `packages/tsir` → 2,753 passed; `record-tsir --check` → 622 as the front end gives them; the other near tests → 337 of 338, the red one is the signature that the digest repairs
- Tree: 5696433fe1290f133b8e503eafca5fcbf9297241 before this entry; base 086dffbbb
- Baseline-only: no
- Probes: none; no mutation run (D-21)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commits of `tsl/T-P6-450`
- Deviations: none
- Open: the whole suites of front, translate, cli and drt were not run by me; they come from the gate. JSON of a structure at the real bound cannot be reached: the value would have to be written out as one literal. A record that holds a structure derives no `Repr` and `BEq`.
- Next: `lean/TsLean/Lib/Json.lean` has one definition more, so the records of Lean runs end.

### 2027-01-01T13:00Z · obj-O1 · two repairs after the review of c6ea5939b
This entry corrects two sentences of the one above: **JSON of a structure at the real bound can be reached** (`const e: readonly T[] = []; return JSON.stringify(e)`, found by the reviewer), and `lean/` **is unchanged** by this task: the definition in `Json.lean` is gone again.

- **A, one size for one Lean type.** `() => number` and `(u: undefined) => number` are one Lean type and had the sizes 2 and 3. `types.ts#partsInLean` gives the types whose text stands in the Lean text of a type. `leanType` writes these and both counts count these, so they cannot drift apart. The same gap was there for what a function throws, the key of a map, the element of a set and the arguments of a library type without a model.
- **B, the text of JSON.** `term-once.ts` binds a part that is large and repeats a part by one `let`. It was in `codec.ts`, and the codecs use it from there. Looked at, one after the other:
  - encoder of `JSON.stringify`: doubled for tuples. Repaired, and a structure is taken apart inline: with a function of the library Lean gave the function up from 19 levels on.
  - decoder of `JSON.parse`: doubled for records, with no tuple in it, on main too. Repaired.
  - shapes of records in `forms.ts`, and their comparison within one list: doubled. Each once now.
  - `external-operands.ts`, asked for each library call: doubled for tuples and records, and so did the Lean text of its checks (`JSON.stringify` of `number | null | undefined`, which is an external). Repaired.
  - codecs and the oracle: no doubling; records have codecs by name there.
- Time at 30 levels of pairs: front 0.6 s, translation under 0.1 s. Before: 22 levels 14 s and then `TSL-E599`, and 30 did not end (the reviewer's numbers).
- **Lean 4.34.0, default heartbeats**, processor seconds and the most memory, no error: encoder of pairs 22 levels 14.2 s, 1.4 GB, 30 levels 14.1 s, 1.4 GB; of triples 20 levels 13.4 s; of five-tuples 14 levels 10.1 s; decoder of records 30 levels 2.4 s, 1.0 GB; checks of an operand 22 and 30 levels 10.7 s and 11.0 s, 1.3 GB. So no refusal is needed.
- **Against Node**, at the bound of 20 parts: two functions more, `jsonOfParts` and `parsed`, with a part that is bound. At the real bound only the types are large and the list is empty: built, not compared.
- **A large tuple of functions** (sentence in EL-COMP-008, from the reviewer): for `readonly [B17, B16]` of functions Lean gives up the structure. Translated again without what `declarationsAt` names, the program builds, and a function without that type keeps its answer. Tried with the translator and `lean`, not with the command `verify`.
- Bytes against 896346bc4: all 622 recordings that both trees have, 19 of them without a program, and the golden program (53 modules, 108 files) give the same Lean
- Tests: `vitest run` of `packages/tsir`, of `packages/translate/test/external*` and of nine more files of the translator, among them `tuple-structures`, `large-types`, `shared-types` and `adapter-json`, with `import-layers-translate` and `test-lists` → 3,059 passed
- Regenerated artifacts: the recording of `tuple-structures`, whose program has two functions more
- Not run by me: the whole suites of front, translate, cli and drt; mutation (D-21)

### 2027-01-01T15:00Z · obj-O1 · the red in landing place 2: the walks over every recorded program
`throw-free-programs-5` ended with `RangeError: Invalid string length` on the join with T-P6-820 (16cefa098). The program is `shared-types/deep.ts`, with types of 30 levels: refused on main, translated since this task, so the walks reach its 24 functions for the first time.

- **Who asked:** the test support. `throw-free-library.ts#typeTextOf` wrote the type of an operand of a library call without its name. Structures have their names there now; every other text is as it was.
- **Behind it, one after the other:**
  - test support, `throw-free-results.ts#without`: walked each path of a type, the minutes before the error. Once each now. It gives each structure an equality, and `value-printer.ts` writes one as `⟨a, b⟩`.
  - **translate, a defect of this task:** a record that holds a large tuple of itself. A tuple in a `mutual` block has no name, so it was written out while the rest of the program used the structure. Under a low bound Lean refused such a program, and at the real bound, with 24 levels, the translation did not end; main refuses it. Such a tuple is a product now: `TSL-E500` from 8,388,606 parts on, as on main (28 ms at 24 levels, 38 ms at 30).
  - **drt, `arbitraryFor`:** for a list of records with such a tuple the list is drawn empty, but the values of the record were built all the same. Reached by programs that this task translates. What no drawn value can hold is not built now.
- **The guard:** `leanType` without names stops at a structure at once, with a message that says what to ask instead. `lean-parts.ts` is split off `types.ts` for it, without a change.
- **A cheaper form:** `small-structures.ts` translates a program that has a structure with a bound of 1,000 parts for whoever gives Lean every recorded program. At the real bound Lean took more than 3 minutes and 3.8 GB for the comparison and was not ready.
- **The nightly `lean-of-recordings` would have been red too.** It expects an exact number of programs that Lean refuses: 10 before this task, 5 now. And at the real bound Lean gave up `claimed` of `deep.ts`, which makes one tuple of 30 levels into another member by member. That limit stays for users, `verify` leaves the function out by name; it is in EL-COMP-008. With the low bound the four programs of `shared-types` take 42 s and are all accepted, before 7.8 minutes.
- **Why I had not seen it:** I ran none of the throw-free files and named only "whole suites" as left to the gate. Without `TSL_TEST_FRESH=1` such a file compares one small program and is green, so also a whole suite of mine would not have shown it.
- **Compared with Node now:** of the 48 functions of that program 35 by value, 3 for the throw alone, 10 not at all, since their smallest value has more than 100,000 parts. All 32 of `tuple-structures` by value.
- **Processor seconds of the six files**, whole: 604 (105, 148, 45, 38, 145, 124), where the red run took 3,687 and place 2 names about 600 for its rounds before. That is with the answers of Lean that are kept. Without them the program of the red takes 110, on main 120, where its large types are refused; `tuple-structures` is new and takes 21.
- Bytes: all 624 recordings give the same Lean as 16cefa098, 19 of them without a program
- Tests: the six throw-free files with `TSL_TEST_FRESH=1` → 6 passed; 21 near files, among them the walkers `every-name-has-an-owner`, `refused-type-takes-its-users`, `throw-free-rules` and `recorded-tsir` → 560 passed, and 5 of them again after the last change → 114 passed; `guards`, `source-readers`, `source-rows`, `test-lists` → green; `lean-of-recordings --only` for `large-types`, `tuple-structures`, `shared-types` → 0 failures
- Not run by me: the whole suites of front, translate, cli and drt; the whole `lean-of-recordings`; `scripts/throw-free.mjs`; mutation (D-21)

### 2027-01-01T18:40Z · obj-O1 · a red in place 2, repaired (19023f860 on 558ccd42a, branch `tsl/T-P6-450-names`)
- name-capture.test.ts read `set_option maxHeartbeats 1000000 in` in front of a codec as names of the program. `support/core-heads.ts` takes out exactly that line now, in front of a codec or a `mutual` block. Tests only.
- The translator is right where a source declares `maxHeartbeats` and `set_option`: a row of tuple-structures.test.ts shows it with Lean.
- Green on 19023f860: name-capture, cross-module-ref, core-name-guard, tuple-structures, declaration-too-large (87 tests), the types of the tests. Read by a7fb9eca0ca867727: yes.

### 2027-01-01T17:51Z · obj-O6 (reviewer) · review → done (code head bfd2c10b6)
- **Read:** every step up to ea33b6dd1, and the repair 19023f860, which is bfd2c10b6 here with the same patch. No finding is open.
- **My first yes missed two reds.** The walks over every recorded program (throw-free) and one row of `name-capture` were red only in the gate. I had not run `name-capture` and had said so; the throw-free files I had run without `TSL_TEST_FRESH=1`, where each compares one small program. Both are repaired by the author.
- **The repair of `name-capture`** changes tests only. I read it and ran nothing of it; my yes was on condition that `name-capture`, `core-name-guard`, `tuple-structures` and `cross-module-ref` are green, and they are part of the green translate suite below.
- **Gate of landing place 2 on bfd2c10b6** (tree aaea001be), 2027-01-01, 18:34 to 18:50 local time, as place 2 reports it: 34 checks green, 9 of them kept from 558ccd42a. front 413 files, 24,090 tests; translate 470 files, 5,930 tests; cli 129 files, 3,169 tests and 1 skipped; drt 51 files, 1,115 tests and 1 skipped; also lean-build, outcomes, qadi-e2e, throw-free over every program, generality-census, generality-proofs, recorded-tsir and script-tests. Most results of the suites are reused file by file from earlier runs on the same inputs.
- **Not run:** `pnpm check` (the sentinel, PROTOCOL §9.2), mutation (D-21).
