---
id: T-P6-574
title: "What the source shows of a value: a text behind `typeof`, an object that is no function, a member of the library"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-29T17:12Z
size: M
priority: critical-path
depends_on: [T-P6-560, T-P6-490, T-P6-533]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "docs/getting-started.md"
  - "packages/front/src/lower/typeof-test.ts"
  - "packages/front/src/lower/function-through-a-key.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/test/changed-node-globals.test.ts"
  - "packages/front/test/fixtures/panic-changed-built-in/given/input.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/support/shown-target-programs.ts"
  - "packages/front/test/support/unshown-entry.ts"
  - "spec/changes/CCR-EL-574.md"
  - "spec/components/013-tsl-report.md"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/shown-value.ts"
  - "packages/front/src/lower/built-in-unshown.ts"
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/src/lower/built-in-writes.ts"
  - "packages/front/src/lower/changed-built-in.ts"
  - "packages/front/test/shown-value.test.ts"
  - "packages/front/test/same-node-guard.test.ts"
  - "packages/front/test/shown-target.test.ts"
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/changed-built-in-table.test.ts"
  - "packages/front/test/support/changed-built-in-programs.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "fixtures/golden/tsir/**"
  - "packages/translate/test/recorded/**"
  - ".reports/tsl/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "tests/builtin-facts-guard.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-574 — What the source shows

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O1 on the coordinator's order, with the landing of T-P6-560.

> **Amended 2026-12-29** by the coordinator: critical-path, starts right after T-P6-490, by obj-O5. T-P6-490 says of nearly every declaration of tempo that a built-in it uses could be changed (63 of 67). That is true and tells a reader little.

> **Amended 2026-12-29** by the coordinator, from the comparison of T-P6-490: the two refusals below that go too far. T-P6-490 lands with them.

> **Amended 2026-12-29** by the coordinator, for obj-O5: the assumption is one statement of the program, told once. Each declaration and theorem that rests on it still names it by its id, on the screen and in the JSON, and `verify` and `report` count the declarations as before. The target "fewer than 10 entries in tempo" is struck and is not counted as reached by the new way of counting: one entry is said once, however many declarations rest on it, so its number says nothing. What counts is how many places could write any member, 22 in tempo when this began.

> **Amended 2026-12-29** by the coordinator, for obj-O5: the table per function of the library (refusal 1) is struck. Following the object that is written to gives zod all 29 of its 29 declarations without it, and a table is one more list that can be wrong. Where the written object and key are not shown, the write is an entry and no refusal; each program that goes from refused to assumed by this stands by name in the handoff, and the reviewer judges it.

## Target
The places of tempo that could write any member: fewer than the 22 of today. The handoff names each one that stays and why.

First, before the three lines below, since these places cause most entries (each reaches every built-in, because the function read could be `__defineGetter__`):
- **A member read under an unknown key, whose value is never called.** `table[name]` goes only where a function does nothing: into a text, a comparison, an arithmetic, a value that `typeof` checks. A function from the prototype does harm only if it is called, or handed to code that can call it. Follow the result that far, by a closed list of the places that are harmless; anywhere else the entry stays.
- **A table that the program made and left as it was, with no inherited member in reach**: asked by `Object.hasOwn` before the read, or made with a null prototype.

The places of tempo that reach every built-in today: `ap.ts:10`, `ap.ts:25`, `common.ts:184`, `:214`, `:282`, `:324`, `:445`, `formatDuration.ts:74`, `:91`, `:94`, `:127`, `parse.ts:236`, `parts.ts:64`, `:144`, `:252`, `:269`, `:274`, `:283`, `relative.ts:121`. Three of them write under or from an unknown key and are likely to stay: `ap.ts:25`, `common.ts:282` and `parts.ts:252` (`Object.assign`).

## Two refusals that go too far (T-P6-490)
1. **A function of the library is touched by any change of a built-in.** zod with its own `tsconfig.json` goes from 29 extracted declarations to 14. `ZodError.ts:210` and `:212` change a prototype (reached from `object-in-es5-env.test.ts:28` and `pipeline.test.ts:7`), and 12 of the 15 that fall are regular expressions of `src/benchmarks` (`datetime.ts`, `ipv4.ts`): `re.test(x)` is taken to hand `re` to the changed code. But `test` runs `RegExp.prototype.exec` and ToString of `x`, nothing else. (The table per function that stood here is struck, see above.)
2. **A write through a prototype that nobody knows** (`Object.getPrototypeOf(x)`, `x.constructor`) refuses every reader of any built-in, also where the source shows that `x` is of a class of the program. Refuse only the declarations that can stand on that prototype; where it is shown to be that of a class of the program, only that class. Not urgent: seen in a fixture only (`unsound-programs/outside/callers.ts:30`, 117 declarations), in no real project.

## Goal
Three more lines in the closed list of what the source itself shows, so that the entry of T-P6-560 on `iso8601Match` goes, or this task says which place still keeps it.

## Why
T-P6-560 lets no type decide what a value is. What the source does not show costs an entry `a:unwritten.<name>.<n>`. In tempo 4 constants have one, and 20 of the 82 proven theorems (6 of the 7 functions with a theorem) rest on the one of `iso8601Match`. It names 23 places: 15 reads or calls under a computed key (`l[ampm]`, `d[u]`, `partMap[partName]`, `Math[method]`), 4 uses of a regular expression by a text that is a parameter or comes from one (`date.match(iso8601Match)`), and 4 other methods of such a text (`dateStr.substring(pos)`). All 20 theorems also rest on an older entry of the same kind.

## Instructions
1. A value behind `typeof x === "string"` (`"number"`, `"boolean"`) is that primitive, as long as it is not written between the test and the use. Look first at `tzDate.ts:23` of tempo.
2. `o[k]` where every source of `o` in the program is an object or list literal, a `Map`, or a constant that is never a function: no key gives the Function constructor in one step. Look at `partMap`, `l` and `d` in tempo. Two steps (`o[k][j]`) are another matter: `o["constructor"]` is a function.
3. A known object of the library, such as `Math`: agent ae7abec53ee039d37 ran all 56 members in Node. Use that table, do not write a second one.
4. What the list forgets costs an entry and never a false result. Keep it so: each line has its reason in the code.
5. T-P6-571 takes the entry away by another way (nobody claims the false type). Do not do its work here.

## Acceptance criteria
- [ ] The assumption stands once in the report. The set of (declaration, entry) is equal before and after the new way of saying it, over the corpus, tempo and zod. A place inside a declaration that rests on it is listed with the name of that one. The id does not change when a place moves by a line.
- [ ] tempo has fewer than 22 places that could write any member, and each one that stays is named with its reason. The numbers of declarations with an entry, before and after, for luxon, zod, std-semver, compare-versions and qadi.
- [ ] No program of the reviews of T-P6-490 that changes a built-in in Node becomes silent.
- [ ] zod with its own `tsconfig.json` has 26 of 29 declarations back, or more. A program that changes what a function of the library reads is never silent. The programs that go from refused to assumed are named one by one.
- [ ] A write through `Object.getPrototypeOf(x)` or `x.constructor`, with `x` shown to be of a class of the program, refuses that class and its users only; with `x` not shown, whatever can stand on it. (Not urgent: seen in a fixture only.)
- [ ] Each of the three lines has rows that run in Node, with the form next to it that keeps its entry (`x` written between, one source of `o` that is a function, a second step).
- [ ] The entry on `iso8601Match` is gone, or the handoff names each place that still keeps it and why.
- [ ] Entries and proven theorems that rest on one, before and after: tempo, std-semver, luxon, zod, qadi and the programs of `compare-outputs`.
- [ ] Each changed recording, golden and census number has a cause.
- [ ] Hand-applied mutants of each new branch are killed.
- [ ] Step 89 green for both libraries.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T15:40Z · obj-O5 · the programs that go from refused to assumed, by name
- Method: all 863 programs of `changed-built-in-programs.ts`, `shown-target-programs.ts` and the two tables of writes, extracted by the code of T-P6-490/533 (3702bb159) and by this one, beside the same readers. 49 gave no answer in either; why, and what is known of them, is the entry below. Not in it: the rows for code on a prototype and for readers alone.
- **Refused before, assumed now: 21 programs.** (The "11 rows" named before were the changed rows of `shown-target.test.ts` only.) Behind each, the readers:
  - `changed-built-in-programs.ts`, NOT_SHOWN: "a constructor that goes out of sight, under a key that nobody knows": f
  - `changed-built-in-programs.ts`, NOT_SHOWN: "the same, by a list": f
  - `changed-built-in-programs.ts`, NOT_SHOWN: "the same, by its type": f
  - `changed-built-in-programs.ts`, NOT_SHOWN: "the constructor of a class that lost its own": f
  - `changed-built-in-programs.ts`, NOT_SHOWN: "the same by Reflect": f
  - `shown-target-programs.ts`: "table lists": rAbs, rInt
  - `shown-target-programs.ts`: "namespace let index": rAbs, rInt, rKeys, rInc, rArr, rIdx, rLen, rX
  - `shown-target-programs.ts`: "ctl namespace let index": rAbs, rInt, rKeys, rInc, rArr, rIdx, rLen, rX
  - `shown-target-programs.ts`: "let index loop of": rAbs, rInt, rKeys, rInc, rArr, rIdx, rLen, rX
  - `shown-target-programs.ts`: "let index or": rInt, rKeys, rInc, rArr
  - `shown-target-programs.ts`: "param number lie": rAbs, rInt, rKeys, rInc, rArr, rIdx, rLen, rX
  - `shown-target-programs.ts`: "generic put": rAbs, rInt, rKeys, rInc, rArr, rIdx, rLen, rX
  - `shown-target-programs.ts`: "generic put typed": rAbs, rInt, rKeys, rInc, rArr, rIdx, rLen, rX
  - `shown-target-programs.ts`: "Symbol key": rAbs, rInt, rKeys, rInc, rArr, rIdx, rLen, rX
  - `shown-target-programs.ts`: "concat species": rAbs, rInt
  - `changed-built-in-table.test.ts`: `class C { }; Object.getPrototypeOf(new C()).x = 1`: rX, S, rState
  - `changed-built-in-table.test.ts`: `class C { }; const c: any = new C(); c.__proto__.x = 1`: rX, S, rState
  - `changed-built-in-table.test.ts`: `class C { }; const c = new C(); c.constructor.prototype.x = 1`: rX
  - `changed-built-in-table.test.ts`: `class C { }; const { constructor: D }: any = new C(); D.isInteger = 1`: rInt
  - `changed-built-in-table.test.ts`: `class C { }; Reflect.get(new C(), "constructor").isInteger = 1`: rInt
  - `changed-built-in-table.test.ts`: `(globalThis as any).go(); (globalThis as any)[k] = any`: rInc, rArr, rIdx, rLen, rX, rGet, rRe
- **Silent now for some reader: 6 programs.** Those of `shown-target-programs.ts` run in Node in their test, which asks that no reader is silent whose answer changes there. In the three rows of the table the object is one the program made, or `any`, a name of the module that nothing ever gives a value.
  - `shown-target-programs.ts`: "let index or": rAbs, rIdx, rLen, rX (before: refused)
  - `shown-target-programs.ts`: "own object given a prototype": rInt, rKeys, rInc, rArr, rIdx (before: refused)
  - `shown-target-programs.ts`: "update": rAbs, rInt, rKeys, rInc, rArr, rIdx, rLen (before: assumed)
  - `changed-built-in-table.test.ts`: `const l = [Number]; any.isInteger = 1; any.now = 1; any.prototype.x = 1; any[k] = 1`: rKeys, rInc, rArr, rLen, rGet, rRe (before: refused)
  - `changed-built-in-table.test.ts`: `const l = [Number]; let o: any = { a: 1 }; o[k] = 1`: rInt, rKeys, rInc, rArr, rLen, rX, rGet, rRe (before: refused)
  - `changed-built-in-table.test.ts`: `const l = [k.constructor]; any[k] = 1`: rAbs, rInt, rKeys, rInc, rArr, rIdx, rLen, rX, rGet, rRe (before: refused)

### 2026-12-29 · obj-O5 · the 49 programs of that comparison without an answer
A program the extraction refuses as a whole has no reader to compare, so the comparison said nothing about these 49. The reason given here before ("not well typed without the rest of their test") was wrong for 19 of them.
- **19 failed by my script** (TS5097: its `tsconfig.json` had no `allowImportingTsExtensions`, which the tests have). Run again with it, by both versions: **the same answer for every reader in all 19**. They are 17 of WAYS_TO_A_WRITE (`f` is refused in each) and the targets "default export" (`rAbs`, `rLen`, `rX` refused) and "default export ctor" (`rInt` refused).
- **30 are refused as a whole for every user too**: 29 rows of `changed-built-in-table.test.ts` have a type error of their own (TSL-E001), and `// script var Math: any = 1, …` declares a name that another file uses (TSL-E011). A `@ts-nocheck` does not help (TSL-E008). No verdict of a declaration exists for them in either version, and this comparison stays silent there.
- What covers the 30 is the table itself, which asks the rule for the writes and needs no well-typed program. 28 have the same expected writes in both versions, and the table passes in both. The other two are new rows of this task, so the old version has no row to compare: `class C { }; const c = new C(); Reflect.getPrototypeOf(c)!.x = 1` and `class C { }; const c = new C(); c.constructor.isInteger = 1`; no write to a built-in is expected of either. Their well-typed forms (`Object.getPrototypeOf(new C())`, `Reflect.get(new C(), "constructor")`) are in the list above, refused before and assumed now.
