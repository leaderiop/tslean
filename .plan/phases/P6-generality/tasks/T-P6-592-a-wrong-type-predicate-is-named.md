---
id: T-P6-592
title: "A type predicate that is wrong is named by no assumption of the report"
phase: P6
lane: front
status: claimed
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
- [ ] The program above is a row: its theorem lists the predicate, with its place.
- [ ] Rows for each form of instruction 1, one that is proved by its body beside each, and an inferred one that calls a written one.
- [ ] Rows for a predicate that is right when `true` and can be `false` for a value of the type (`s.k === "item" && s.tag !== ""`): its entry says "may answer `false`". One whose body TypeScript itself judges (`(s) => s.k === "item" && s.tag !== ""` without a written type) beside it.
- [ ] A predicate that a function value has by its type alone (`const isAB: (x: S) => x is A | B = isA`, a parameter, a choice of two functions) has an entry where it is asked.
- [ ] Rows for a predicate handed to `filter`, `find`, `every` and `some`, with a narrowing after it.
- [ ] The handoff says for how many of the new entries a reader sees the proof in the body.
- [ ] A predicate that is no longer named makes a test red (hand-applied mutants).
- [ ] The number of new entries stands in the handoff, and each changed recording has a cause.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
(append-only)
