---
id: T-P6-843
title: "A value with a record type can be a list, a function or a boxed primitive: `Array.isArray(o)` and `typeof o` are proven false of Node, and nothing in the report says so"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2027-01-01T16:54Z
size: M
priority: critical-path
depends_on: [T-P6-839]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - ".reports/tsl/drt/**"
  - ".reports/tsl/verify/report.json"
  - "docs/unsupported-features.md"
  - "fixtures/golden/tsir/**"
  - "fixtures/provenance/**"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "packages/cli/test/drt-blind-spots.test.ts"
  - "packages/cli/test/fixtures/drt-blind-spots/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/record-kind.test.ts"
  - "packages/drt/src/as-called.ts"
  - "packages/drt/src/other-kind.ts"
  - "packages/drt/src/own-keys.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/without-runner.ts"
  - "packages/drt/test/blind-spots.test.ts"
  - "packages/drt/test/other-kind.test.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/made-by-program.ts"
  - "packages/front/src/ownership/value-kind.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/primitive-or-record-union/input.ts"
  - "packages/front/test/fixtures/keys-of-a-record/refused.ts"
  - "packages/front/test/fixtures/record-kind/**"
  - "packages/front/test/keys-of-a-record.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/primitive-or-record-union.test.ts"
  - "packages/front/test/record-kind.test.ts"
  - "packages/translate/test/fixtures/record-claimed-as-text/refused.ts"
  - "packages/translate/test/fixtures/unknown-element-nil-test/input.ts"
  - "packages/translate/test/record-claimed-as-text.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/kind-entries.ts"
  - "packages/tsir/test/kind-entries.test.ts"
  - "spec/changes/CCR-EL-851.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/013-tsl-report.md"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/gate-rules.mjs"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-851
---

# T-P6-843 — The kind of a value with a record type

> **Filed 2027-01-01** by obj-O1 (agent obj-O1-rev-430, now as author) on the order of the coordinator: two false theorems on main, found by the fresh study for Gate 0 (branch `tsl/gate0-study`, 25b775c3e, `gate0/theorems/t01-kind-of-a-record`). An edge of T-P6-316.

**Reviewer:** ab8aa09ce4c03d8c2, named by the coordinator.

## Goal
No theorem that is false in Node for such a value stays PROVEN without a located entry that excludes the value. What the program builds itself is refused, what comes from outside is assumed at the theorem.

## Why
```ts
interface HasId { readonly id: number }
export function isList(o: HasId): boolean { return Array.isArray(o) }   // PROVEN: false for every o
export function kind(o: HasId): string { return typeof o }              // PROVEN: "object" for every o
```

TypeScript accepts both calls without a cast: `isList(Object.assign([1], { id: 1 }))` is `true` in Node, and `kind(Object.assign(() => 0, { id: 1 }))` is `"function"`. No named assumption excludes them. The text of `a:realm.6` ("declared properties are own, enumerable data properties") is true of both values. For a union with a record member (`string | Options`, T-P6-108) each such test has a located entry already; for a plain record there is none.

## Decision (coordinator, 2027-01-01)
The same way as for unions. Every question about the KIND of a value with a record type whose answer the model takes from the type gets the located entry at the theorem, in words that exclude a list, a function and a boxed primitive ("is an ordinary object"). Where the value can only come from the program itself there is no entry, if the front end refuses every flow of such a value into the record (`TSL-E305`), and that is shown for all flows.

**The rows of gate 0 (T-P6-857, 2027-01-01).** The study moves from `gate0/` to `tests/fixtures/gate0/`, so each path `gate0/…` in this file is there now. The rows of this task in `rows.mjs`: `t01` `isList_never`, `kind_always` (G0-1). Each is red until the declaration is refused or the theorem names why. `TZ=UTC node scripts/low.mjs -- node --experimental-strip-types tests/fixtures/gate0/all.mjs --part t01`, with Node 22.22.0. Where the entry says it in other words, `words` of the row is changed, and the reviewer reads the words against the value in `node.spec`.

## Where a value comes from (coordinator, 2027-01-01, after the review of 7c0aab33e)
"Made by the program" is a closed list (`ownership/made-by-program.ts`): every source of the value has to be on it, and what is not on it comes from outside. The list follows the TSIR grammar (`schema.ts`), and the test
`packages/front/test/record-kind.test.ts` has two tables that are total over `TsirExpr["k"]` and `TsirStmt["k"]` (`GIVES`, `BINDS`), so a new kind of node does not compile until somebody has looked at it.

| What gives a value | Made by the program | Row |
|---|---|---|
| parameter, also assigned again | never | `assumedListOfRecord`, `assumedParameterWritten`, `ofParameterWritten` |
| variable of a `for…of`, also assigned again | never | `assumedLoopWritten`, `ofLoopWritten` |
| `let` / `const`, with or without a first value | each value it is given is | `assumedLetLater`, `knownLetLater`, `knownAbsentFirst` |
| assignment: in `if`, a loop, `switch`, `catch`, `finally`, chained, `??=`, `&&=` | as the name | `assumedWritten`, `assumedForInit`, `assumedForUpdate`, `assumedCase`, `assumedCatch`, `assumedFinally`, `assumedChain`, `assumedAbsentAssigned`, `assumedAndAssigned` |
| default of a parameter, of a field or of an element | no: the other side is from outside | `assumedDefault`, `assumedFieldDefault`, `assumedItemDefault` |
| field, element, `yield*` | never | `assumedField`, `assumedHeld`, `assumedElement`, `assumedKindOfYielded` |
| `?:`, `&&`, `||`, `??`, a cast | each side is | `assumedOneWay`, `knownBothWays`, `assumedCast`, `knownCast` |
| literal of a list or an object, spread | yes | `knownLiteral`, `knownCopy`, `knownMerge`, `knownGivenLiteral` |
| call of a function of the program, constructor | each `return` is | `assumedCall`, `knownResult`, `knownAgain`, `knownNew` |
| `await` of an async function of the program | as its call: each `return` is | `assumedAwaited`, `assumedAwaitedHere`, `knownAwaited` |
| call of a function that is given, external | never | `assumedCallOfGiven`, `assumedPopped` |
| built-in | it makes the value, or gives one back that is | `assumedAt`, `knownGivenSplit`, `knownSorted`, `knownDate` |
| elements that `flat` asks for | of a literal and of `map` only; not after `fill`, and not of a name | `assumedFilled`, `knownFlat` |
| what a `catch` binds | it is an `unknown`, which holds its kind | |
| assignment by a pattern, `for (q of …)`, assignment in a closure or to a parameter of a lambda, variable of a module, rest of a pattern, call of a function at its place, `Object.freeze`, `Object.assign` | refused | `no-way.ts`, 13 rows |

The test checks that each named function contains the node of its line. Two lines were false before that (`spreadMerge`, `extCall`).

The list of types is closed as well (`kindAnswers`, no `default`): a `Date` is asked for in a `string | Date` and as an element that `flat` asks for (`assumedKindOfDate`, `assumedListOfDate`, `assumedFlatOfDates`).

What has happened to the value since does not matter for its kind: nothing makes an array, a function or a primitive of an object that is there (`knownHandedOut`, whose caller sets another prototype). For the keys it does:
`Object.hasOwn` is accepted only for a name that is never used but to read it (`givenAway`, T-P6-786), so one that was handed out is refused (`ofHandedOut`, `ofPassed`, `ofReturned`, `ofKept`).

**On main before this task:** `own = (o: Dict, k: string, b: boolean) => { if (b) o = { a: 1 }; return Object.hasOwn(o, k) }` was accepted, and `own {a: 1} "k" false = false` PROVEN with no located entry; Node gives `true` for
`Object.defineProperty({ a: 1 }, "k", { value: 1 })` (run on 8e4e6977f).

## Instructions
1. **The table, before the code.** Every question (`typeof`, `Array.isArray`, `instanceof`, what narrowing makes of them, `in`, spread, `Object.keys` and its like, `JSON.stringify`, template text, `==` with a primitive) against every type whose value can be of another kind (a record, a class, a dictionary, a tuple, a function type with fields), with Node beside it. What is PROVEN and false beyond the two goes to the coordinator first.
2. Every flow of a list, a function, a boxed primitive or a `Date` into a record inside the program: refused, each with a row.
3. The entry, the text of the specification (EL-COMP-007 §6 and §10, EL-COMP-013 §4) and the rows.
4. Count how many of the 956 recorded theorems and of the accepted declarations of qadi get the new entry.

## Acceptance criteria
- [x] The two theorems above carry the entry, each in a row that runs Node → exit 0
- [x] The table is complete and stands in a test
- [x] Each flow of step 2 stands in a test
- [x] `node scripts/record-tsir.mjs --check`: unchanged, or each difference with its reason
- [x] Both counts stand in the handoff
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Own keys that the model does not hold: T-P6-839 and T-P6-840.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T16:54Z · obj-O1 · claim
- EL-COMP-007 is held by T-P6-839 (obj-O7). Agreed with its author by message: that task has `no-prototype.ts`, `own-keys.ts` and the entry `a:prototype.*`; this one has `ownership/exact.ts`, `ownership/realm.ts` and the entry `a:realm.6.*`. `touches` gets EL-COMP-007 when that task has landed.

### 2027-01-02T00:46Z · obj-O1 · claimed → review
- **State:** the code is 71fb2fe20 on T-P6-474 and T-P6-852, as 5af0e7747 at landing place 2, whose gate is green by the word of the reviewer.
- **Done:** a question about the kind of a value (`typeof`, `Array.isArray`, `instanceof`, what narrowing makes of them) has the entry `a:realm.6.<name>.<n>` at the theorem where one source of the value is not on the closed list of `ownership/made-by-program.ts`. A flow of another kind of value into a record inside the program stays refused. drt calls each such function with a list, a function and a boxed primitive as well.
- **Count, theorems:** of the 956 recorded theorems, all PROVEN, 40 have a longer list of assumptions: 27 of SimplifyPolicy, 13 of FieldPathProject.
- **Count, qadi:** in core, http, react and audit 0 accepted declarations get the entry and 0 are refused now. The same holds for the five outside projects.
- **Mutants by hand:** 112 of front and 39 of drt, 5 survived; then 60 on the closed list, 5 survived; then 5 on the last lines, 0 survived. Each survivor got a row, was needless code that is gone, or is equal (one: no modelled static call is named `flat` or `concat`).
- **Mutation report of drt:** 717 mutants: 674 killed, 36 survived and registered as equivalent, 5 outside only, 2 unreachable. Measured before the rebase onto T-P6-474, which changed shared Lean inputs, so the next complete run repeats them (D-35). **Correction:** the title of 9252165b3 says "none survived"; it means none without an explanation.
- **Ran by me on b81bef331:** 132 near test files, 5,693 tests, green; the types. The weight rows: 3 of 4 green, the fourth red once by its time limit at a load of 129 and green alone. 71fb2fe20 differs by one word in `scripts/lib/gate-rules.mjs`.
- **Not run by me:** whole suites to their end, `pnpm check` (the sentinel has it).
- **Open:** kinds of an Effect, and entries on `yield*`: T-P6-846. A hidden `then`: T-P6-844.

### 2027-01-02T00:47Z · obj-O7-rev-421 (reviewer) · review → done (5af0e7747)
- **Verdict:** yes, given at 71fb2fe20; 5af0e7747 is that branch on main, all 22 commits equal by range-diff. The handoff entry above is read.
- **Run by me:** six near files at b81bef331, 651 tests green; gate-table, gate-imports-guard and gate-readers.test.ts on a31fefda3 with 71fb2fe20, 108 tests green; probes with real Lean and Node at earlier heads. Not run by me: whole suites, types, lint, the mutants of drt.
- **Gate of landing place 2** (branch tsl/together-2): GREEN, 35 checks on tree ae18cb532, the tree of 5af0e7747; I read that line in its log. The big run before was on a31fefda3, the same code without 71fb2fe20, where gate-readers was the only red. By its report, files / tests, with the files that ran anew in the big run:
  - front with its stress part 417 / 24,415 (49 anew); translate 470 / 5,930 (45); cli 134 / 3,271 and 1 skipped (80, and 34 again at the end); drt 53 / 1,156 and 1 skipped (11); tsir 65 / 2,775; features 15 / 231 (12, and 6 again at the end).
- **Conditions of the review, by the same report:**
  - Ran on 5af0e7747: gate-readers (1,369 of 1,369 test files with a record), spec-readers, throw-free.
  - Ran on a31fefda3, reused on 5af0e7747: outcomes, recorded-tsir, drt-pr, drt-mutation, generality-census, report-claims, qadi-e2e.
  - digest and cli-pins are no checks of their own beside the whole cli suite: their files ran in it on a31fefda3, and the report and the digest were made again there without a difference.
- **Red once, green in the repeat in plain vitest:** heavy-queue (3 s where 2 are allowed) and one row of gate-stages that depends on time.
- **Not run by anybody here:** `pnpm check`, Stryker, tests/test-reuse-answers.test.ts (left to the check of main). The mutation report is from before the rebase (D-35).
- **Open:** T-P6-844 and T-P6-846, as the author says.
