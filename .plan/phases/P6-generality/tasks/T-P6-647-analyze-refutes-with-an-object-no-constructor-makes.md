---
id: T-P6-647
title: "`analyze` says REFUTED with an object of a class that its constructor refuses"
phase: P6
lane: drt
status: done
owner: obj-O6
claimed_at: 2026-12-29T18:35Z
size: S
priority: critical-path
depends_on: [T-P6-639]
human_gate: null
touches:
  - "packages/front/src/export-names.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/export-names.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/replay-target.ts"
  - "packages/smt/test/precision.test.ts"
  - "packages/cli/src/class-objects.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/analyze-class-objects.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/fixtures/analyze-members/**"
  - "packages/cli/test/fixtures/analyze-class-objects/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/010-smt-analyzer.md"
  - "vitest.config.ts"
  - "fixtures/README.md"
  - "spec/changes/CCR-EL-644.md"
  - "packages/front/src/types/plain-types.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/plain-types.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/cli/src/plain-objects.ts"
  - "packages/cli/test/fixtures/analyze-derived-types/**"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-644
---

# T-P6-647 — A counterexample that holds an object of a class is not confirmed

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order, critical-path. Found by a868d9042a7000864 in the review of T-P6-639; it is older than that task.

## Goal
`analyze` does not say REFUTED with an object of a class that it wrote itself from the fields.

## Why
```ts
class V { readonly n: number; constructor(n: number) { if (n < 1) throw new RangeError("low"); this.n = n } }
//@ ensures result <= x
function vr(x: number, y: V): number { return y.n >= 1 ? 1 : x - 1 }
```
`vr` is REFUTED with `y = {n: -Infinity}`. No constructor call gives that object. T-P6-628 excluded only the object that a method is called on.

Price, 2026-12-29: of the functions that are extracted, none takes a class: compare-versions 4, std-semver 13, tempo 58, zod 4, qadi 88 (`tsconfig.whole.json`), corpus 249. luxon is refused as a project (JavaScript). The count does not see functions that are refused.

## Instructions
1. Red first: a class as a parameter, inside a record, a list, a union and an option; a derived class, one with a field initialiser, one with a static factory; one of another module.
2. The row is "not confirmed", with the reason and the name of the class. A model of the same query without such an object may still confirm.
3. Beside it in the same file: a counterexample that has nothing to do with a class stays REFUTED.
4. An annotation that holds only because of a constructor is not PROVEN by `verify`.
5. What a constructor call can confirm is T-P6-648.

## Acceptance criteria
- [x] Each position of instruction 1 is "not confirmed"; red before the change
- [x] The mirror row is REFUTED; the annotation of instruction 4 is not PROVEN
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T18:35Z · obj-O6 · todo → claimed
- Claimed with the filing. Branch `tsl/T-P6-647` on b4ac53e24 of T-P6-639; it lands after it. `CCR-EL-644` is reserved.

### 2026-12-29T19:10Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches`: the row for further models stands in `packages/smt/test/precision.test.ts` (it needs a query with more than one model), not in `reify.test.ts`; `fixtures/README.md` gets the row of the fixture; `lean-comparison.ts` is not changed.

### 2026-12-29T19:28Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `analyze-lean-replay.test.ts` and its fixture `analyze-members`: three rows of T-P6-628 were REFUTED with an object of a class. Two take a record now, one is not confirmed.

### 2026-12-29T19:54Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- The rule is turned round, on the coordinator's order after the review: an input is run only if each object in it is of a type that is seen to be plain. An interface that extends a class and a class expression were two ways past the first rule. `touches` += the module that decides it, its call in the mapper, its test, the second fixture and the lists that a new front module is in; `class-objects.ts` becomes `plain-objects.ts`.

### 2026-12-29T19:33Z · obj-O6 · claimed → review
- Did: before an input is run, `classObjectIn` asks whether one of its values holds an object of a class. If so nothing runs, neither Node nor Lean, and the row is `unconfirmed`: "the parameter `y` holds an object of the class `V` by its fields, and whether its constructor makes one is not known". Further models are asked for, after an exact one too.
- What counts is the value: `[]` for a list of the class and `null` for `C | null` are run. In a union, and in a map or a set that is not empty, the type decides.
- Which types are classes comes from the front end (`classTypes`, every class declared at the top level of a module). TSIR writes a class and an interface the same way.
- Red before, `unconfirmed` now: `param`, `atLeast`, `closed` (private constructor, static factory), `fixed` (field initialiser), `derived`, `inRecord`, `inList`. REFUTED before and now, in the same file: `mirror`, `plain` (an interface with the fields of the class), `empty` and `either` (the empty list).
- Not shown by `analyze` itself: an option, a union with `null` and a class of another module are `unknown` to the solver, before and now. Unit rows of `classObjectIn` cover the option and the union. For the class of another module only the rule stands, that every class of the program is in the set.
- PROVEN: the claim `atLeast(y) >= 1` cannot be proven. Lean proves the opposite, that the object with n = 0 gives 0, and that no call of the constructor with 0 gives a value. A theorem ranges over every record of the fields, so it can be too weak and not false.
- Changed rows of T-P6-628: `Low.from(low: Low, …)` was REFUTED with an object of `Low` and is not confirmed now. `Point` of that fixture is an interface now, so that `Low.of` and `field` still show a record that is REFUTED.
- Price: 0 of the functions of the corpus and the five libraries take a class. The `analyze` report of the corpus is the same, 249 rows.
- Acceptance on dc5e3483f (on 137215563, the head of the landing stack): `analyze-class-objects` and `analyze-lean-replay`, 43 passed. `record-tsir --check`: exit 0, 505. On the commit before it, whose code is the same: static-steps, source-readers, guards, source-rows exit 0; all of `packages/smt/test`, `packages/cli/test/analyze*`, `drt-blind-spots`, `export-names`, `check-test-types`, `import-layers*`: 572 passed and one red, the row of `Low.from`, which this head corrects.
- Mutants by hand: 26, all killed; two of them (`alias`, `record`) only with two new rows.
- Flakes: none.
- Deviations: `files` as in the amendments.
- Not ticked: `pnpm check`, deferred to the sentinel.
- Open: a real fault is not confirmed either when its input holds an object of a class: T-P6-648. `drt` still passes a record of drawn fields for such a parameter (its instruction 6).
- Next: review by the finder. It lands after T-P6-639.

### 2026-12-29T20:26Z · obj-O6 · claimed → review (second time)
- The review by a868d9042a7000864 found two ways past the first rule, for a class with a protected member: `interface I extends C` and `InstanceType<typeof E>` of a class expression. By the coordinator's order the rule is turned round: an input is run only if each object in it, at every depth, is of a type that the front end has seen to be plain.
- What is plain (`packages/front/src/types/plain-types.ts`): the mapper notes each type of the checker with the declaration id that it is mapped to. When the program is built, and while its project is open, each noted type is judged: an interface whose bases are plain, an object type, a union or an intersection of such. A class, an interface with a class among its bases at any height, an intersection with a class, a base that the checker does not find and a query without an answer are not. A type parameter or a conditional type says nothing, since what it stands for is mapped by itself. An id is plain if a plain type was mapped to it and no other: an object type with the fields of a class can share the id of the class, and then neither is run.
- It is asked after the lowering, so no answer of the checker can refuse a declaration; `record-tsir --check`: exit 0, 505 recordings, the program is the same. Without the option `schemaDomains` nothing is asked.
- Red before (REFUTED on fffad12e2), `unconfirmed` now: `fromProt` and `exprP` of the reviewer's programs. In all 27 functions of his two programs none is REFUTED. New fixture `analyze-derived-types`: seven routes from a class are not confirmed, five plain types beside them are REFUTED. `plain-types.test.ts`: 13 routes, 13 plain types, the shared id in both orders, and the rule by itself.
- Price: 0 functions, of the corpus (249), compare-versions, std-semver, tempo and zod (4, 13, 58, 4) have a parameter that holds a type which is not plain. luxon is not measured: `analyze` refuses it (TSL-E007, JavaScript). The `analyze` rows of the corpus are the same, 249.
- The price that the numbers do not show: an object type which shares its id with a class is not run either, `readonlyOf` and `pickPriv` of the reviewer's programs for example.
- Acceptance: `packages/smt/test`, `packages/cli/test/analyze*`, `replay*`, `drt-blind-spots`, `packages/front/test/{types,export-names,plain-types}*`, `import-layers*`, `mutation-scope`, `check-test-types`: exit 0, 879 passed. `tsc`, `check-test-types`, `check-extract-callers`: exit 0.
- Mutants by hand: 19 of the changed lines. 13 killed in the first run; the other six (`option`, `elsewhere`, `noBases`, `noLiteral`, `any`, `panic`) after the rows of the rule by itself, all killed.
- The message says "an object of the type" now, since it can be an interface.
- Not ticked: `pnpm check`, deferred to the sentinel.
- Next: review by a868d9042a7000864.

### 2026-12-29T20:32Z · obj-O6 · note
- a868d9042a7000864 says yes to the code of e214eedd3. His wish is in: a plain id whose declaration the type table does not have is not run (`plain-objects.ts`, one row).
- What the rule rests on without a proof: a type parameter or a conditional type has what it stands for mapped by itself. He looked for one that has not and found none.

### 2026-12-29T22:45Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/front/test/support/lower-panic-sweep.ts`: its list `UNREACHED` names the queries that no fixture of the panic sweep reaches. The five of `plain-types.ts` are asked for `analyze` only.

### 2026-12-29T22:55Z · obj-O6 · note, whole suites
- On 8544d6b75: packages/cli 88 files, 2434 passed, exit 0; packages/smt 22 files, 418 passed, exit 0; packages/front exit 1, one red: `lower-panic-fixtures.test.ts`, "every contained read and certain wrap of the swept files is reached by the fixtures". The five queries of `plain-types.ts` were on no list.
- Repaired: the five are in `UNREACHED` with the reason, and `plain-types.test.ts` lets each of them panic: the type is not plain then, so no input that holds it is run. No code of the product changed after 8544d6b75.
- The branch stands on main now (T-P6-610, 628, 643 and 639 are there).

### 2026-12-29T23:16Z · obj-O1-rev-430 · review → done (head 8f4e48adf)
- **Did:** read the code, the rows and CCR-EL-644, before and after the move onto this stack: the same patches but for lines of context.
- **Acceptance:** met but for `pnpm check` (the sentinel). Whole suites: in the gate. By the coordinator's order (2026-12-29) the gate itself is the whole run for this stack (PROTOCOL §9.2).
- **Commands:** by me on d465d4f53, before the move: `plain-types`, `lower-panic-fixtures` and `program-config` 281 of 281, static steps and test types passed. By the author on 8544d6b75: the cli suite 2434 and the smt suite 418; on the stack its own rows, 80.
- **Not run by me:** the whole suites, a full check.
- **By the author on 49e52256d, not repeated by me:** the four lower-panic files with the three changed-built-in files 1801, 23 guard files 514, the other touched files 922, what `affected-tests.mjs` names beyond them 186, static steps exit 0. The two commits after it change task files and the report digest only; every generator ran, and no golden, corpus file or recording moved.
- **Recordings, regenerated artifacts, flakes, baseline-only:** the report digest: 254 declarations with proven theorems for 253, by T-P6-635; 956 theorems proven as before. No flakes. Baseline-only: no.
- **Valid for:** this head with the other five tasks of the stack, and one move in which range-diff shows only "=".
