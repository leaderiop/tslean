---
id: T-P6-669
title: "Signatures of a default function without a name and an implementation with one are one overload set, with one outcome"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-31T11:42Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/overload-implementations.test.ts"
  - "packages/translate/test/overload-implementations.test.ts"
  - "packages/translate/test/fixtures/overload-without-a-name/**"
  - "packages/front/test/fixtures/panic-nameless-signature/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/packages_translate_test_fixtures_overload-without-a-name_tsconfig.json_input.ts_other.ts.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-669 — An overload set whose signatures have no name

> **Filed 2026-12-29 under PROTOCOL §16** (O1) by obj-O1-rev-262 on the coordinator's order.

## Goal
`export default function(a: string): string;` followed by `export default function g(…) { … }` gets one outcome, that of the overload set: extracted when `overloadGap` finds nothing, else one `TSL-E230` that says why.

## Why
```ts
export default function(a: string): string;
export default function g(a: string | number): string | number { return 1 }
export const u = (): number => g("x").length // `undefined` in Node
```
TypeScript takes this without an error. `overloadRun` (`lower/module.ts`) puts together neighbours of the same name, and the signature has none. So the signature is refused alone (`TSL-E230`, "has no body"), and `g` is extracted without the look of `overloadGap` at what the signature claims.

**No wrong result came out of it** (measured on a719b6c54). `g` itself is typed by its own signature and agrees with Node. Every use of it is refused `TSL-E213`: a call in the file and from another one, recursion, `map(g)`, `{ g }`, `ns.default`, a re-export, and handing it to a parameter of type `typeof g`. That is so only because the symbol's first declaration is the signature without a name. Whoever repairs that lookup makes the claim of the signature believed.

**The forms with and without `default` agree.** The report that started this said that `export default function g` with overloads is extracted where the same function without `default` is refused. That was wrong: the two programs compared had different signatures. 14 sets in three forms each (named, `default` with a name, `default` without one) had the same answer for the function. Among them were a result the body does not keep, `any` in the implementation, two overloads with different results, a type predicate and more arguments than the implementation has; each of these is refused in all three forms. The functions of the accepted sets, and their callers where the translator takes them, had the values of Node in Lean (36 functions equal, none different; four callers are refused by the translator).

## Instructions
1. A signature without a name belongs to the implementation that follows it: in a module that is right without an error of TypeScript, `export default function(…);` can have no other one.
2. The set has one outcome under the name of the implementation. A use of an accepted set resolves as a use of any other.

## Acceptance criteria
- [x] The program above has one refusal, `TSL-E230`, which names the result that the body does not keep; no outcome for `<anonymous>`
- [x] The same set with fitting signatures is extracted, and a call of it from its own file and from another one has the value of Node
- [x] Rows for two signatures without a name, and for a signature with more parameters than the implementation

## Found beside it, not part of this task
- A default function without any name is extracted, and an `import g from` that calls it is refused `TSL-E213`. Too strict, not wrong.
- `(a?: unknown)` does not count as a parameter that takes `undefined`, so a set with a signature `(): number` over it is refused `TSL-E230`; and a call that omits it is refused by the translator (`TSL-E500`). Too strict, not wrong.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T11:59Z · obj-O1 · claimed → review (code 40e69fda0, on 30804dc35)
- **Did:** a signature without a name belongs to the declaration that follows it (`overloadName`, `lower/module.ts`), so the set has one outcome under the name of its implementation. A use finds it by the name of the declaration that has a body (`moduleDeclId`, `lower/context.ts`). Calls in the file, from another file and through a re-export, recursion, `map(g)`, `{ g }` and `typeof g` resolve as for any other set. `ns.default(…)` stays refused (`TSL-E213`).
- **More than was filed:** with type parameters such a set was extracted on main without the look of `overloadGap`, and its callers too (`export default function<T>(a: T): "a"; export default function g<T>(a: T): "a" | "b" { return "b" }`). It is refused now, as the same set with names is, also where its signatures fit. No wrong value was found on main: in 7 programs whose signature claims something false, 49 functions and instances have the value of Node in Lean, and a claimed tag of a record is tested at run time. The comparison marked three more as different, each a function that returns the claimed literal itself: it has no code for `"b"` at the type `"a"`. I read the emitted text of one of them, and it returns `"b"`.
- **A text repaired beside it:** a caller of any generic overload set was told that the set "is not extracted and nothing refused it, which is a defect of ts-lean". It names the refusal now (`rowOfGeneric`).
- **Node against Lean:** `overload-without-a-name` (two signatures, recursion, calls from two files) is a test. By hand: 9 more functions equal. `typed(g)` with `f: typeof g` calls a function the comparison cannot run.
- **Hand mistakes:** 8, 7 killed. The survivor asks the implementation for the name before the first declaration; where both have a name it is the same one.
- **Ran on this code after the rebase:** the 8 test files that read overload sets, the closure over refused declarations or the new program, 138 passed. Before the rebase: `tsc`, `check-test-types`, `tsapi`.
- **Not run:** the whole suites, `record-tsir.mjs --check`, `pnpm check`. No file of `packages` or `fixtures` but the new one has such a signature, and no recording holds the repaired text.
- **No change of the specification:** EL-COMP-005 §2 already says that such a function is one function.

### 2026-12-31T12:08Z · obj-O1 · second round (code 0cffba6ce)
- **Repaired, found by the reviewer:** a signature without a name took the name of whatever function came next. Where that is no default export (TypeScript reports it, and `@ts-ignore` can silence that), the signature left the report without an outcome. It keeps its `TSL-E230` as `<anonymous>` now, as on main. A default export behind it still makes a set.
- **Rows:** the program of the reviewer with a result that fits and one that does not, and the same comment before a set that fits.
- **Hand mistakes** on the changed lines: 3, all killed. The other 5 of the first round are in lines that did not change.
- **Ran:** `tsc`, `check-test-types`, `overload-implementations` of the front end, 38 passed. `overloaded-declaration` and `overloaded-functions` passed on the same source, before the last edit of the test file.

### 2026-12-31T12:30Z · obj-O1 · third round (tests only)
- **The sweep of lost checker reads reaches the new question** (`declarationsOf` in `moduleDeclId`), asked by the reviewer: fixture `panic-nameless-signature`, a set that fits and is used, a set that is refused and is used, and a use of that use. A panic at any of its reads accepts nothing that is refused without it.
- **Ran:** `lower-panic-fixtures` and both files `overload-implementations`, 312 passed. No source file changed.

### 2026-12-31T12:57Z · obj-O1 · fourth round (two guards were red at the landing)
- **`id-grammar-guard`:** `rowOfGeneric` cut an id by hand. It reads the module and the name with `idModule` and `idName` now.
- **`value-printer-guard`:** the test of `overload-without-a-name` wrote its Lean values itself. It uses `support/value-printer.ts` now.
- **Ran:** `tsc`, `check-test-types`, both files `overload-implementations` and all 24 files `*guard*` of `tests` and `packages`: 26 files, 579 passed.

### 2026-12-31T13:14Z · obj-O1-rev-430 · review → done (head 5300a9726)
- **Verdict:** approved after three repairs. This takes the place of my first `done` (4fdf43f85), which was red at the landing.
- **First repair, a declaration that vanished:** under `// @ts-ignore` a signature without a name took the name of any function after it, so it had no outcome where main refuses it (TSL-E230). The next function must be a default export now, with rows for it.
- **Second repair, a red test:** `lower-panic-fixtures` had no fixture that reaches the new question in `moduleDeclId`. `panic-nameless-signature` does.
- **Third repair, two red guards:** `rowOfGeneric` cut an id by hand, and a test wrote Lean values itself. Both use the common functions now. The search begins at the same place and finds the same rows. I had not run the guards before my first `done`.
- **Compared:** 29 shapes of a default overload set, each written with the name and with blanks of the same length, alone and with a second file that imports it (58 comparisons, on this head). Outcomes, diagnostics and program are the same in 53. Two of the other five are the `@ts-ignore` program above, which is refused under another name. Three differ only in a text: `typeof` of the default import names the function by the text of its signature, or as "interface default". Not wrong, not repaired here.
- **Hand mistakes:** the author's 8 ran before the rebase; the patch-id is the same before and after it. He ran 3 more on the lines of the first repair, 3 killed.
- **Run by me on this head:** `lower-panic-fixtures`, both `overload-implementations`, `refusal-closure` and `refused-type-takes-its-users`, 345 passed; the gate parts `guards`, `static-steps` and `source-readers`, green.
- **Not run:** `pnpm check` (the sentinel, PROTOCOL §9.2). Whole suites: in the gate.
