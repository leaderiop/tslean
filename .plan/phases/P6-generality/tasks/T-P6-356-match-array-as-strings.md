---
id: T-P6-356
title: "The matches of a regular expression are refused TSL-E512 at a place that takes strings (`s.match(/a/g)` returned as `string[]`, mapped with `(x) => x.length`)"
phase: P6
lane: translate
status: done
owner: obj-O7
claimed_at: 2026-12-31T20:28Z
size: S
priority: normal
depends_on: [T-P6-326]
human_gate: null
touches:
  - "packages/tsir/src/builtins/regex.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/front/src/value-sources.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/expr/ext-call.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/expr/unknown-elements.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/test/match-array-as-strings.test.ts"
  - "packages/front/test/fixtures/match-array-as-strings/**"
  - "packages/front/test/same-node.test.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/landing.ts"
  - "packages/translate/test/match-array-as-strings.test.ts"
  - "packages/translate/test/fixtures/match-array-as-strings/**"
  - "packages/translate/test/comments-and-checker-panic.test.ts"
  - "packages/translate/test/fixtures/comments-and-checker-panic/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/changes/CCR-EL-801.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-801
---

# T-P6-356 — a match array where strings are expected

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf196-impl-T-P6-326, from its probes. Loud, never a wrong value.

## Goal
A match array is accepted at `string[]`, with the value Node has, and a capture that took no part never becomes a string.

## Why
```ts
export function k0(s: string): readonly string[] { const m = s.match(/a/g); return m === null ? ["n"] : m }          // TSL-E512
export function k3(s: string): readonly number[] { const m = s.match(/a/g); return m === null ? [] : m.map((x) => x.length) } // TSL-E512
```
`str | undefined[] → str[] has no conversion`. The library types the elements `string`, and the model keeps `string | undefined` (EL-COMP-012, *Match arrays*), since a capture that took no part is `undefined`. An element read has the narrowing of the option, which fails the model where the value is `undefined`; the list, a callback over it and a spread of it have none.

## Read first
- `packages/translate/src/convert.ts`: the conversions of lists and of functions
- `spec/components/012-jsstring-semantics.md`: *Match arrays (T-P6-44)*

## Instructions
1. Red first, against Node: the result, a declared local, an argument, a field, a spread, `map`, `filter`, `join`; with `g` and without, a capture that took no part, no match.
2. One rule for the conversion: each element is narrowed as `m[i]` is, and an `undefined` one fails the model. A list that is written in place afterwards keeps its own rules.
3. The rows of `refused.ts` of T-P6-326 follow.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/match-array-as-strings.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T20:28Z · obj-O7 · claimed
- **What the real programs need, read in `.plan/reports/P6-open-task-uses/`.** Of the 15 calls of `match`, none is refused only for the reason of this task. `validateAndParse` of compare-versions stops at `match.shift()` on its own match array (TSL-E313): that comes into this slice. The functions of std-semver read `.groups`, but their expressions are `new RegExp` of a computed text (T-P11-13), so `.groups` would free none of them. Those of tempo stop at other causes.
- `touches` += `receiver-mutation.ts` for the `shift`, and a front test.

### 2026-12-31T22:47Z · obj-O7 · in-progress → review
- **What it does.** A match array is accepted where strings are expected: a result, a declared local, an argument, a spread, and inside a record, a tuple, a list, a dictionary or a `ReadonlyMap`. Each element is checked where it lands; a capture that took no part is a model failure there, never a string. Until then the elements keep their real type `string | undefined`, whatever the library says: `m.slice(1)` and the other members that give the elements, `Array.from(m)`, a local that holds such a list, a callback's parameter, the name in `for…of`. So `x ?? "-"`, `x === undefined` and `rest.length` have Node's value.
- **The program may write its own match array** (`m.shift()`): `match` and `exec` with a regular expression make a new array, and `if (m)`, `!m`, `m === null` give it no second name.
- **Where the facts are.** The catalogue: which members give the elements (`facts.elements`, `facts.result`), which callback parameters are elements (`facts.callbacks`), and one new fact of a form, `makesResult`. One conversion point stays: `landing.ts` names the check and the type after it, `emit.ts` converts.
- **A list that the program itself declares `(string | undefined)[]`** keeps its own rules. My first version reached it too; the recordings showed it (`t427.ts`), and it has rows now.
- **Real programs, all refusals before and after.** One gain, nothing lost: `validateAndParse` of compare-versions. The other 14 uses of the report stand in functions that are accepted already or refused for other reasons.
- **Acceptance.**
  - `match-array-as-strings.test.ts` (translate): 66 functions on 7 texts, each in Node and in the Lean compiler. Nine functions are model failures on the two texts with an absent capture, as stated in the test. Three shapes stay refused (TSL-E512): a union with a text, an optional field, a recursive record. On main the functions of `Why` are refused, so it is red there.
  - `match-array-as-strings.test.ts` (front): 22.
  - The five rows of T-P6-326 moved from refused to accepted.
  - `gen-corpus-lean --check`: 161 files byte-identical. `gen-tsir-goldens --check`: 54. `record-tsir --check`: 599.
- **Recordings that changed: 4, and one made new.** In three only `ownedLocals` and the content hash; in compare-versions the accepted function too. Compared by a script.
- **Whole suites, once, on 994386a0d** (the same source as here): tsir 2704 passed; translate 5808 passed; front 22,568 passed and 1 failed, `record-field-accounting`, a 30 s time limit at a load of about 100. Alone it passes, 7 of 7.
- **Mutants by hand.** 32: 29 killed, six of these only after I added rows. One stood in a branch that did nothing, which I removed. Two survive: `none === "undef"` in `maybeText`, and "another part differs" in `lacksOnlyTexts`. I found no program without a cast that reaches them, and did not prove that none does.
- **Limits.** `if (m && c)` before a write stays refused, by R-Escape (TSL-E313/E300). `x || "-"` and `x?.length` on an element ask for a string, so an absent capture is a model failure and not Node's value. `join` has no model in Lean and stays an external function, which is given the real elements.
- **Not run.** `pnpm check` (the gate), the comparison with Node of the DRT, the verify report.
- **Next.** Reviewer a7fb9eca0ca867727. The risky place is `keptTextsType` / `yieldsTexts` in `unknown-elements.ts`: a list that is typed as strings and is not.

### 2026-12-31T23:46Z · obj-O7 · review → review (the finding of the reviewer)
- **`reduce` and `reduceRight` of a match array without an initial value are refused, TSL-E214.** The branch emitted Lean for them that does not compile. The first accumulator is an element, which may be `undefined` where the checker says `string`, so the program's own test for it was folded away. The refusal is `refuseFoldFromText` in `unknown-elements.ts`; which member folds, and at which argument it starts, is read from the catalogue. It also takes the two older forms on `m.slice(1)`. With an initial value, or on a local that is declared a list of strings, both are admitted.
- **Rows:** six refused (flag `g`, `?? []`, an absent capture first, a named function, `reduceRight`, a callback of one parameter) and four admitted beside them. Four mutants by hand, all killed; one needed the row `foldedRight`.
- **Swept for the same kind of fault:** 88 forms of the members of an array, each on `m`, `m.slice(1)` and a match with `g`, on four texts, with the externals declared in Lean. No form that is emitted is rejected by Lean, and none that Lean can run has another value than Node's. A form that ends in an external without a model is only type checked there. The sweep is not committed.
- **Spec 012 §6.1:** two sentences, for this refusal and for the list that a callback takes as its last parameter.
- **Whole suites on 87f528948:** front 22,569 passed, translate 5,808 passed, no failure. tsir has no change since its run on 994386a0d. `record-tsir --check`: 599. The comparison of the real programs was not run again.

### 2026-12-31T23:47Z · obj-O6 · review → done (head 40279eccd)
- **Verdict:** approved. I read the source, the spec, the fixtures and both tests, at bacfc99a5 and then what changed since.
- **A probe of my own:** about 125 functions on "", "a", "ab" and "ba", in Node and in real Lean: members that give elements, callbacks, second names before a write, casts, named lists, nested callbacks, folds. No wrong value on either head; what differs from Node is a model failure or an external without a model.
- **Found and repaired:** a fold without an initial value was emitted as Lean that does not compile, where main refuses it. On the new source it is refused in each of the 11 shapes that I tried, and folds of a list of strings, or with an initial value, are emitted and accepted by Lean.
- **Run by me on 40279eccd:** both new tests and `comments-and-checker-panic`, 25 of 25.
- **Open, no reason to wait:** the two mutants that survive in `maybeText` and `lacksOnlyTexts`. I found no program that reaches them either.
- **From the author, not run by me:** the whole suites of `front` and `translate` on the last source, the mutants, the sweep of 88 forms, `record-tsir --check`. **Not repeated on the last source:** the comparison of the real programs. **Run by nobody yet:** the gate, the DRT, the verify report and `pnpm check`.
- **For the landing:** the recording 32a5cfbf… conflicts with main and has to be made again. T-P6-537 changes it too.

### 2027-01-01T00:41Z · obj-O7 · two repairs after the gate on 41328283f, no source changed
- **The census of the generality corpus is made again.** Only compare-versions@497a7e0 moves: 6 extracted and translated instead of 5, 9 refused instead of 10. The sixth is `validateAndParse`, the gain that the handoff names. It is right: the emitted function returns `List (Option JsString)`, so a capture that took no part stays absent as in Node, and `match.shift()` takes the first element off the function's own match.
- **`packages/front/test/same-node.test.ts`** draws 12 recorded programs, and the new fixture changed the draw to one that the test could not hold. The config it writes inherited the `include` of the fixture beside its own `files`, so files outside the root came in and the project was refused. It now says `include: []`; 32 of 32 pass. ab0b6d688e5b7ff60 found the cause.
- **Not silent for a user:** `extract`, `analyze` and `verify` name such a file (TSL-E005) and end with exit code 2, tried on two projects.

### 2027-01-01T00:44Z · obj-O6 · done confirmed (head 5b9da5673, on 91093cdb7)
- **What moved since my first `done`:** the rebase with one solved line in `checkedClaims` (`landing.ts`), which keeps the change of T-P6-338 and that of this task; the recording 32a5cfbf…, which differs from its base in one `ownedLocals` and the hash; `match-array-as-strings.test.ts` (`expectRejected`, the entry in `SPAWNING_TESTS`); the two repairs after the gate. I read all of it, and it is right. The patch of `front/src`, `tsir/src`, `convert.ts` and the spec is the one that I reviewed.
- **The census:** the sixth declaration of compare-versions is right to accept. I ran `validateAndParse` with its own regular expression in Node and in real Lean on ten texts: the same list, with the absent captures absent, or an error in both.
- **Missed by me the first time:** the weak control and the missing entry in `SPAWNING_TESTS`.
- **From landing place 1, not run by me, on 41328283f (b0e6f4120 on main):** `translate` whole 5,832 of 5,832; `front` whole, one red test in `same-node`, repaired since and 32 of 32 alone; `drt` whole 1,114 passed, 1 skipped; `smt` whole 446. generality-census was red there and runs again in the second hold.
- **Open when I write this:** `cli`. 121 of 123 files are green or reused; `kept-library` and `drt-blind-spots` were red by time limits and are repeated. The landing merges only when it is green. `pnpm check` is left to the sentinel.
