---
id: T-P6-574
title: "What the source shows of a value: a text behind `typeof`, an object that is no function, a member of the library"
phase: P6
lane: front
status: done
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
- [x] The assumption stands once in the report. The set of (declaration, entry) is equal before and after the new way of saying it, over the corpus, tempo and zod. A place inside a declaration that rests on it is listed with the name of that one. The id does not change when a place moves by a line.
- [x] tempo has fewer than 22 places that could write any member, and each one that stays is named with its reason. The numbers of declarations with an entry, before and after, for luxon, zod, std-semver, compare-versions and qadi.
- [x] No program of the reviews of T-P6-490 that changes a built-in in Node becomes silent.
- [x] zod with its own `tsconfig.json` has 26 of 29 declarations back, or more. A program that changes what a function of the library reads is never silent. The programs that go from refused to assumed are named one by one.
- [x] A write through `Object.getPrototypeOf(x)` or `x.constructor`, with `x` shown to be of a class of the program, refuses that class and its users only; with `x` not shown, whatever can stand on it. (Not urgent: seen in a fixture only.)
- [x] Each of the three lines has rows that run in Node, with the form next to it that keeps its entry (`x` written between, one source of `o` that is a function, a second step).
- [x] The entry on `iso8601Match` is gone, or the handoff names each place that still keeps it and why.
- [x] Entries and proven theorems that rest on one, before and after: tempo, std-semver, luxon, zod, qadi and the programs of `compare-outputs`.
- [x] Each changed recording, golden and census number has a cause.
- [x] Hand-applied mutants of each new branch are killed.
- [x] Step 89 green for both libraries.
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

### 2026-12-29 · obj-O5 · the numbers of the acceptance criteria, on T-P6-490/533 rebased over 9e90f02b9
"Before" is T-P6-490/533 (a0add5d24), "after" is this task on top of it; both read the same sources.

**One assumption, the same declarations.** In the corpus report 174 entries `a:realm.1.<name>.unshown` become the one `a:realm.1.unshown` (353 assumptions, now 180). The set of (declaration, entry) is equal: compared for all 470 declarations and all 956 theorems, none differs; 174 and 683 of them rest on it, before and after. The rest of the diff of `.reports/tsl/verify/report.json` and of the digest is the hash of the 48 modules that carry the entry, and so is every line of `.reports/tsl/drt/pr.json` (227 of 227 functions, 44007 cases, no divergence).

**Libraries.** Declarations extracted, and those that rest on the shared entry:

| project | extracted before / after | with an entry before / after | `a:unwritten.*` before / after |
| --- | --- | --- | --- |
| tempo | 67 / 67 | 64 / 64 | 7 / 7 |
| luxon | 33 / 33 | 10 / 10 | 8 / 8 |
| std-semver | 29 / 29 | 0 / 0 | 5 / 5 |
| compare-versions | 5 / 5 | 2 / 2 | 2 / 1 |
| zod (`tsconfig.ts-lean.json`) | 18 / 18 | 12 / 12 | 8 / 8 |
| zod (its own `tsconfig.json`) | 14 / **29** | 0 / 15 | 0 / 12 |
| qadi (the pinned commit) | 115 / 115 | 69 / 69 | 18 / 18 |

The 15 new entries of zod are the 15 declarations that were refused before (TSL-E244). In no project does a declaration lose its entry, or get one that had none and was extracted.

**Places of tempo that could write any member: 22, now 15** (they reach all 64 declarations; in all 28 places, now 21). Gone are `common.ts:445`, `formatDuration.ts:74`, `:91`, `:94`, `:127`, `parse.ts:236` and `relative.ts:121`. What stays:
- Written under a key that is no literal, or by `Object.assign`, on an object that the source does not show to be one of the program: `ap.ts:25`, `common.ts:184`, `:282`, `:314`, `:324`, `parts.ts:252`, `:269`, `:274` (two). At `common.ts:314` and `parts.ts:269` only the type says that the key is a number.
- `common.ts:170`, `part.value = …`: the name is known, the object is a parameter.
- Read under a key that is no literal, and the value goes on to where it could be called or read further: `ap.ts:10` (returned), `common.ts:214` (`value.replace`), `parts.ts:64` and `:144` (put into a record), `parts.ts:283` (a second step, `formats[part][value]`).

The six others write an index or an unnamed member of a list whose origin is not shown, and reach 51: `common.ts:411`, `range.ts:18`, `:46`, `:47`, `parts.ts:36`, `:147`.

**`iso8601Match` keeps its entry**, by 52 places (53 before: `tzDate.ts:23`, behind `typeof`, is gone). All of them, from the rule itself and not from the shortened note:
- 35 are a method of `d`, a `Date` (`d.setDate(…)` in `addDay.ts` and 26 files like it). `d` is what a function of the program gives (`date(…)`, `weekStart(…)`) or a parameter (`handleDateOverflow.ts` and the functions handed to it), and only the declared type says that it is a `Date`.
- 8 are the library's own method only by the type of what it is called on: `ap.ts:9` and `:23` (`dayPeriodMap`), `parts.ts:280` (`memoParts`), `parts.ts:37` (`pattern[2]`), `parts.ts:249` (`new Intl.DateTimeFormat(…)`), `range.ts:18` (`Array(n)`), `:46` and `:47` (`ranges`).
- 1 more of that kind is `common.ts:411`, `clockAgnostic.concat(…).concat(…)`.
- 7 are a text only by its type: a parameter or what comes from one, `date.ts:13`, `iso8601.ts:14`, `parse.ts:226`, `:230`, `:254`, `:261`, `parts.ts:91`.
- 1 is `common.ts:139`, `format[0]`.
The reads under a computed key that the task names (`l[ampm]`, `partMap[partName]`, `d[u]`) are no longer among them. What takes the rest away is T-P6-571: nobody claims a false type.

**`PRIMITIVE_KINDS` in `typeof-test.ts` stays a closed list** and takes no other text: `function-through-a-key.ts` takes any answer but `undefined` as "no function", so `typeof x === "function"` or `"object"` must give none.

**Theorems (step 89), both libraries pass.** std-semver: 27 theorems PROVEN, none rests on an entry, before and after. tempo: 82 PROVEN; 21 rest on the shared entry and 20 on `iso8601Match`, before and after, and the set of each theorem is the same. The other libraries have no theorems of their own.

**Goldens, recordings, censuses.** The 54 goldens, 161 files of the Lean corpus, 504 recordings and both censuses are unchanged on this base.

### 2026-12-29 · obj-O5 · our own programs, and the mutants, on main 1c0d0dd1b
**`compare-outputs`, front end, 739 programs:** 156 changed, none new, gone or without an end. Read by structure and not from the shortened list, with the entries and the hashes left out:
- 147 have the same assumptions for the same declarations; the entries differ in their text.
- 6 lose all their entries, 362 together, because the only places that caused them read a value under an unknown key that goes nowhere: it is compared, added to a number, read by a name, or never used. They are `value-of-a-claimed-literal/kept` (5, `const b3 = okIndex[index()]`), `constant-from-plain-object` unchecked (8, `v === undefined ? 0 : v + 1`), `constants-of-a-type` (93, `u.d === "p"`), `contradicting-constants` (161, `t[k].code === "3"`), `never-nil-comparison` unchecked (6, `h !== undefined`) and `recursive-function-given-to-another` (89, a list of functions whose element is never used).
- zod with its own `tsconfig.json` gets the 15 named above. So 4067 entries become 3720, and 155 programs with one become 150.
- compare-versions, in both configurations, loses `a:unwritten.semver.2` and nothing else.
- Two change an outcome: zod (above), and `panic-changed-built-in/given`, one of the 147, whose source this task changes.

**Mutants: 27, all killed**, one for each rule or condition that the task brings or changes, each against the test file that can see it. `typeof`: `k-true`, `k-then`, `k-and`, `k-scope`, `g-leaves`, `b-not`, `b-and`, `b-eq`, `b-kinds`; the name it is asked of: `t-root`, `t-var`, `t-args`, `t-eval`, `t-script`; where a value ends: `e-arrow`, `e-math`, `e-converts`, `e-asks2`, `e-assigned`, `e-rest2`, `u-altered`; the writes: `o-written`, `g-library`, `q-class`, `q-get`; the report: `v-decls`, `v-uses`. `b-kinds` lives in `shown-value.test.ts`, which has its own list of the kinds, and is killed by `function-through-a-key.test.ts`, which takes any answer as "no function".
Left out, on the coordinator's order (one mutant for one question): texts of messages and their order, moved lines, what only saves time, a second mutant of a condition that has one, and what the reviewer planted himself (a guard before its line, a hoisted function, a written name, an exported name, an async callback, a spread before the argument).
**On 506a457c2**, main 1c0d0dd1b: `verify` with the digest passes and changes no file; static steps green, step 61 among them; goldens, corpus, loop examples and 504 recordings unchanged. **Not run:** the whole front suite, and DRT again after the rebase (front, translate and the corpus are the same as when it passed; main has changed `packages/drt/src/tsrunner.ts` since, which this task does not touch).

### 2026-12-29T19:07Z · obj-O1-rev-430 · review → done (head c6bbf1fec)
- **Did:** read the whole change and the handoff; judged by name the 21 rows that go from refused to assumed (each keeps an entry), the 6 that are silent for a reader, and the 6 fixture programs that lose all their entries. In those six, each place reads a value under an unknown key and only compares it, adds to it, reads or calls a member of it by a known name, or drops it.
- **Acceptance:** all boxes but `pnpm check`. The counts of the libraries, step 89, `compare-outputs`, `verify` and DRT are the author's; I read them and did not run them again.
- **Tree:** /home/yopu/Project/Perso/tsl-O1-rev-430, detached.
- **Probes:** 121 programs of mine beside Node: `typeof` tests, where a value ends, classes of the program, members of a value read under an unknown key. In none does Node change a built-in for a reader about which nothing is said.
- **Mutants:** mine 6 of 6 found (a guard before its line, a hoisted function, a written name, an exported name, an async callback, a spread before the argument); the author's 27 of 27.
- **Commands:** on 506a457c2 `shown-target`, `shown-value`, `program-config`, `missing-answers`, `mutation-scope` 602 of 602; on d2c0e1b9f also `changed-built-in-table` 338, `changed-built-in` 767, `function-input-register` 28, and the static steps. The range-diff between the two shows 17 "=".
- **Not run by me:** the whole front suite, DRT after the rebase, `pnpm check`, macOS, Windows.
- **Limits:** `iso8601Match` keeps its entry, by 52 places that the handoff names; T-P6-571 has the rest.
- **Recordings, regenerated artifacts, flakes, baseline-only:** goldens, recordings, report and digest as the handoff says; no flake seen.
- **Valid for:** this head, and one move whose range-diff shows only "=".

### 2026-12-29T23:16Z · obj-O1-rev-430 · confirmed on the joint branch, done (head 8f4e48adf)
- **Did:** range-diff from the head of my entry above: only imports, a list of new files, digests and texts of spec and plan differ. Read the two commits after it: a row of the `same-node` guard for two statements of one block, and the lists that the guard of the catalogue asks about.
- **Commands:** `same-node-guard` 14 of 14 on 49e52256d. Whole suites: in the gate. By the coordinator's order (2026-12-29) the gate itself is the whole run for this stack (PROTOCOL §9.2).
- **By the author on 49e52256d, not repeated by me:** the four lower-panic files with the three changed-built-in files 1801, 23 guard files 514, the other touched files 922, what `affected-tests.mjs` names beyond them 186, static steps exit 0. The two commits after it change task files and the report digest only; every generator ran, and no golden, corpus file or recording moved.
- **Recordings, regenerated artifacts, flakes, baseline-only:** the report digest: 254 declarations with proven theorems for 253, by T-P6-635; 956 theorems proven as before. No flakes. Baseline-only: no.
- **Valid for:** this head with the other five tasks of the stack, and one move in which range-diff shows only "=".
