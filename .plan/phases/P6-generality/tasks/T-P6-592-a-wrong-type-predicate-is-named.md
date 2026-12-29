---
id: T-P6-592
title: "A type predicate that is wrong is named by no assumption of the report"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-29T01:23Z
size: S
priority: critical-path
depends_on: [T-P6-560]
human_gate: null
touches:
  - "packages/front/src/trust.ts"
  - "packages/front/src/lower/expr/assume-cast.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/type-predicates.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/tsapi.ts"
  - "spec/changes/CCR-EL-592.md"
  - "packages/front/test/type-predicates-named.test.ts"
  - "packages/front/test/fixtures/type-predicates-named/**"
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/013-tsl-report.md"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/front/src/predicate-uses.ts"
  - "packages/front/test/fixtures/panic-predicates/input.ts"
  - "packages/front/test/fixtures/panic-predicates/tsconfig.json"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "tests/mutation-scope.test.ts"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".plan/mutation-scope.json"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/drt/pr.json"
  - "tests/random-numbers.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-592 — A type predicate that is wrong is named

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order (objective O1). Found by the comparison of T-P6-573.

## Goal
Whoever reads a theorem sees every type predicate that it rests on, unless the body of the predicate proves what it claims.

## Why
```ts
type Item = { readonly k: "item"; readonly tag: string }
type S = Item | { readonly k: "gap" }
const isItem = (s: S): s is Item => s.k.length > 0
const tagLength = (s: S): number => (isItem(s) ? s.tag.length : 0)
export function caught(s: S): number { try { return tagLength(s) } catch { return 1 } }
```
```lean
theorem caught_never_one : run (caught (ε := Empty) (.gap {})) ≠ some (.ok (JsNum.int 1))
```
Node answers 1 for `caught({ k: "gap" })`. `ts-lean verify` says PROVEN, verdict pass, and lists only the realm assumptions and `c:callers`, which hold here. The model stops at the read of `s.tag`, as it must; nothing says that this rests on the word of `isItem`. A wrong `!` or cast at the same place is listed (`a:nonNull`, `a:cast`).

Tried with `verify` on f8863f5e8. Without a word: `x is T` as a function, as an arrow in `filter`, on `unknown`, on `string | undefined`; `asserts s is Item`. Refused: a call of a method that says `this is T` (TSL-E213). An entry of objective O9 has the same for `find`.

## Instructions
1. Each predicate that the program writes gets one entry at its declaration, `x is T`, `asserts x is T` and `this is T`, with the text of the claim and its place. A theorem has the entries of all that it reaches, so one entry at the declaration is enough. A predicate handed to a library function stands inside a function, and is an entry of that function.
2. Decide between the kind `cast` with a text of its own and a new kind. A new kind changes the TSIR version and every recording; say why if you choose it.
3. No entry where the body proves the claim: `s.k === "item"` for `s is Item`, `typeof x === "string"` for `x is string`. The check of the claim has to be ours or the one of TypeScript, and it answers "not proved" for all that it does not know. For `x is T` it asks both answers (coordinator, 2026-12-29): a `true` one means the type, and a `false` one leaves no value of the type, for TypeScript takes the type away in the `else`. The entry says which side is not shown. `asserts x is T` has the one side.
4. A predicate that TypeScript infers (`(s) => s.k === "item"`) has no entry by itself. One that calls a written predicate reaches that one's entry; a row shows it.
5. A predicate of a package or a declaration file without a body has an entry too.
6. Count the new entries by name on the corpus, on our fixtures and on qadi.

## Acceptance criteria
- [x] The program above is a row: its theorem lists the predicate, with its place.
- [x] Rows for each form of instruction 1, one that is proved by its body beside each, and an inferred one that calls a written one.
- [x] Rows for a predicate that is right when `true` and can be `false` for a value of the type (`s.k === "item" && s.tag !== ""`): its entry says "may answer `false`". One whose body TypeScript itself judges (`(s) => s.k === "item" && s.tag !== ""` without a written type) beside it.
- [x] A predicate that a function value has by its type alone (`const isAB: (x: S) => x is A | B = isA`, a parameter, a choice of two functions) has an entry where it is asked.
- [x] Rows for a predicate handed to `filter`, `find`, `every` and `some`, with a narrowing after it.
- [x] The handoff says for how many of the new entries a reader sees the proof in the body.
- [x] A predicate that is no longer named makes a test red (hand-applied mutants).
- [x] The number of new entries stands in the handoff, and each changed recording has a cause.
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
(append-only)

### 2026-12-29 obj-O1: ready for review (a868d9042a7000864)

**What holds now.** Each type predicate in extracted code is an assumption `a:predicate.<n>` of kind `cast`, unless its body proves it. Lowering does not change: what is refused and what is extracted stays the same. No new kind, so the TSIR version stays.

| File | What it decides |
|---|---|
| `packages/front/src/type-predicates.ts` | whether the body of a predicate proves its claim. It knows `===`, `!==`, `&&`, `||`, `!`, a literal, `typeof x` and one member of `x`. What it does not know takes no part of the type away. It asks both answers, and the entry says which one is not shown |
| `packages/front/src/predicate-uses.ts` | where a predicate is asked, or handed on, that no body stands behind: a parameter, a `const` of a written function type, a choice of two functions, a value that holds one and goes to a function that the program is given |

**The `false` answer counts.** TypeScript takes the type away in the `else`. `s.k === "item" && s.tag !== ""` is right when `true`, and `false` for an item with an empty tag.

**Predicates by type alone.** `const isAB: (x: T) => x is A | B = isA` type-checks, and answers `false` for a `B`. The entry is at the first use in each declaration.

**What claims nothing has no entry:** a value of the type `unknown`, `object` or `{}`, and the `cause` of an error. To ask it, the code behind the call takes a step of its own that TypeScript does not check. Spec 013 §4 says so.

**A rule stands only where a row shows it through the whole extraction, with an accepted declaration.** Most shapes that hand a predicate to unknown code are refused today: a package, `call`, `apply`, `bind`, `Reflect.apply`, a tagged template, a proxy, `any`, a class, an overload. Each has a row in the table REFUSED, with the code of its refusal and the rule that it needs if it is ever let in. The wider rules that were written for them are kept as `refs/tsl/old/592-package-rules` (460d3c11f).

**New entries**

| Where | Entries |
|---|---|
| qadi | 6, all written predicates; 103 of 995 declarations extracted, as before |
| std-semver | 2, both written; 29 of 114 |
| tempo, zod, luxon, compare-versions | 0 |
| 711 programs of our own | 942 in 94 programs, most in tests about claims: field-added-by-predicate 137, array-claimed-nils 76, record-claimed-as-text 68, narrowing-find 56, unsound-programs 56, claimed-rest-parameter 42. Counted at 4b8745de6, before the last changes of `predicate-uses.ts` |

A reader sees the proof in the body for none of the entries on qadi and std-semver: a body that shows it takes the entry away.

**Found last, each with a row**

- `p?.(x)`, and a parameter that may be left out, were asked and not named.
- A value of an interface or a class that a package declares, with a predicate as a member, was handed on unnamed. Only TypeScript's library and Effect count as known by what is given to them; any other type is looked into.
- `@types/node` adds members to every list. What a package adds to a type of the library is looked into, and the type stays one of the library.

**Verified with Lean** at 4b8745de6: three theorems about the program of "Why". `caught_never_one` lists `a:predicate.1` with its place, and `c:callers`.

**Mistakes made by hand in `predicate-uses.ts`** (about 50). Those that lived got a row, or the condition went because no accepted program shows it (type parameters of a handed function, a class of a package, a function without a body, a method). Two stay: a value without a type is an error of the checker and not `undefined` (the entry reads the same), and a symbol without a declaration is no part of the library (no program found).

**The join with T-P6-497.** `Proxy` counts as code that builds code now, so the refused shapes of the tests are a program of their own.

### 2026-12-29 obj-O1: the two gaps of the review are closed

- **A member that the declared type hides.** The body proves a part of the value only where that part is one of the claimed type, the same type. `isAssignable` is not asked any more, for primitives neither. Price: an entry where the same literal type is written twice instead of named.
- **A type whose members may all be left out can be a text.** A type is no primitive only where each kind of primitive lacks one of its required members.
- Six rows. Nine mistakes made by hand in the changed lines are killed; asking for a primitive that the checker does not know lives (it is an error either way). The counts are the same: qadi 6, std-semver 2, the others 0. The random test proves 304 of 1521 predicates, as before the repair.
- The reviewer's 80 programs: every accepted one without an entry gives in Node what an honest predicate gives.

### 2026-12-29 obj-O1: moved onto T-P6-461/497/498 and T-P6-560

- The code is that of 076471d8f; the only conflict was the list of the panic sweep, whose test is green.
- The row "a value of the library with a member that is `any`" asks `PropertyDescriptor` now. T-P6-504 reads fields by name, so `AggregateError` is refused for its `cause: unknown` first (TSL-E101 where it was TSL-E100).

### 2026-12-29T10:32Z · obj-O1-rev-430 · review → done (head b021363c5)

- **Did**: the code is the one approved at 076471d8f; all six commits are "=" over the move. The design (qadi 6 entries, std-semver 2, tempo 0, zod 0) is accepted by the coordinator.
- **Acceptance**: each criterion has its rows; the changed recordings have one cause, the new entries.
- **Tree**: b021363c5 on 214a9c092. The code was read and run on 9b049df8f; from there 46 commits are "=" in range-diff, and no byte of `packages/front`, `packages/tsir`, `packages/translate` differs. Of main came T-P6-612 and T-P6-611, read.
- **Recordings**: compared with a script of mine, all 79 changed ones: only the content hash and new `a:predicate` / `a:unwritten` entries. One is replaced, its test program changed. In the TSIR goldens seven new `a:predicate`, nothing else. The digest has the hash and the size of the committed report, by my own count.
- **Probes**: my programs against Node give the same answers as before, but for the order in which a union is printed (T-P6-529).
- **Mutants**: none by me on this head.
- **Commands**, on 9b049df8f: `npx tsc -p packages/tsconfig.json` 0; types-that-lie, import-cycles and text-makers 762 passed.
- **Not run by me**: the whole front suite with the panic sweep (obj-O1: 18224 of 18224) and the translator's (5445 of 5445), both on 9b049df8f; `verify` (956 of 956 PROVEN in the report) and `drt` (227 of 227); the censuses; step 89, which the gate runs; `pnpm check` (deferred to the sentinel, §9.2).
- **Limits**: the same literal type written twice, and not named once, gets an entry that it does not need.
- **Valid for**: this head, and one more move if range-diff shows only "=" and no recording, report or digest changes.
- **Baseline-only**: no
- **Regenerated artifacts**: recordings, TSIR goldens, DRT report, verify report and digest, by obj-O1
- **Flakes**: none

### 2026-12-29 obj-O1: what the gate found on the joint head (tests only)

- `type-predicates-named.test.ts` and `text-makers.test.ts` (T-P6-585) draw their numbers from `tests/support/random.ts` (T-P6-555). The first one's own generator lost digits, so its cases came again. With the shared one the committed seeds pass; so do three more seeds of the first, and 4000 programs of the second with seed 11. With 600 programs its seeds 11 and 13 give fewer than 21 programs without a place, which the test asks for: no false claim, too few cases.
- The first one starts processes, so it stands in `SPAWNING_TESTS`; `shown-value.test.ts` (T-P6-560) has `Math.random()` in the text of a program only and is named in the list of `tests/random-numbers.test.ts`.
- "304 of 1521" random predicates in an entry above was counted with the generator that lost digits, so it counts some predicates more than once. No criterion rests on it.
- Landed with T-P6-560, T-P6-543 and T-P6-585 as 69c9ff438; the gate: 24 checks green.
