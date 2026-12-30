---
id: T-P6-687
title: "The report says that a file without import and export is taken as a module of its own, where one scope could change a claim"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-30T02:52Z
size: S
priority: normal
depends_on: [T-P6-311, T-P6-682]
human_gate: null
touches:
  - "packages/front/src/script-files.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/lower/written-names.ts"
  - "packages/front/test/script-files.test.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/test/counted-assumption-owner.test.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-687.md"
  - "docs/getting-started.md"
  - "packages/translate/test/recorded/**"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-script-files/**"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-687
---

# T-P6-687 — One scope for several files

> **Filed under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order; it answers a limit of T-P6-682 and instruction 4 of T-P6-563.

## Goal
Who reads a claim about a file without import and export knows that the file is taken as a module of its own.

## Why
Node loads each such file as a module, and so does the model. A web page that loads the files as scripts gives them one scope. Then a write in another file changes what a function reads, and nothing says so. The report has no line on it: `a:files.1` is about imports, and the realm assumptions do not name it.

Run on c4b5ca66f, with `function g(): number { return 1 }` and `const f = (): number => g()` in a.ts, and in b.ts, which has no import and no export:

| b.ts | today |
| --- | --- |
| `g = () => 2`, `globalThis.g = () => 2` | refused, `TSL-E011` (T-P6-563) |
| `eval("g = () => 2")`, `(0, eval)("g = () => 2")`, `new Function("g = () => 2")()` | `f` is extracted |
| `globalThis["g"] = () => 2` under `@ts-ignore`, `(globalThis as any).g = () => 2` | `f` is extracted |

None is false against Node, which gives 1. None of them was run in a page.

## Instructions
1. One entry for the program: such a file is taken as a module of its own, as Node loads it. It names the files.
2. It stands only at claims about a file without import and export, and only when the program has a second such file, or a direct `eval` or a write to `globalThis` anywhere. Decide on an indirect `eval` and `new Function` too: they write a global name of the page.
3. The table of the families (T-P6-311) gets its row, with a program that makes the text false.

## Known price
e4d40b828 → 6ce6ef654: 5 of 771 programs of `compare-outputs`, TSIR alone, no outcome and no Lean text: `library-container-names/class`, `library-container-names/merged`, `merged-enum-refused-part`, `refused-enum-member-names/tsconfig.panic.json` and `container-reads`. One program is new, `panic-script-files`. Three have two or more such files (`class`, `merged-enum-refused-part`, `tsconfig.panic.json`); `merged` and `container-reads` have exactly one.

## Acceptance criteria
- [ ] Each row of the table that is extracted has the entry; one such file alone, without `eval` and `globalThis`, has none
- [ ] The number of the programs that get the entry
- [ ] Hand-applied mutants of the condition are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T02:52Z · obj-O9 · todo → in-progress
- Branch `tsl/T-P6-687` on `tsl/T-P6-682` (c4b5ca66f), as the coordinator said. The row in the table of the families (T-P6-311) comes with the rebase, since c4b5ca66f does not hold that table.

### 2026-12-30T03:33Z · obj-O9 · in-progress → review
- Head: f0136b989 on `tsl/T-P6-687`, three commits on T-P6-682's c4b5ca66f. CCR-EL-687; no new code of a refusal.
- **The entry** `a:script-files.1` (`scriptsOfOneScope` in `packages/front/src/script-files.ts`) stands at each module that is a file without import and export, and names such files, five at most. It is there when the program has a second such file, or when a running file reaches the global object by a name that the source does not show: each use of `eval` or `Function`, and each use of `globalThis`, `window`, `self`, `global` or the `this` of a file, but the read of a named property. So an indirect `eval` and `new Function` count (instruction 2).
- **Both answers are run**: 18 forms of the write, each in Node, which gives 1, and as scripts in one `node:vm` context, which gives 2. A `node:vm` context stands for the page; no browser was used.
- **Price**: 3 of 747 programs, TSIR alone. A first price, at 791d3ccb4, showed a fourth, `library-container-names/merged`: the word `global` of `declare global` counted as a use. It no longer does, nor does `regexp.global`. The other way round, `{ globalThis }` and `{ eval }` were missed and count now.
- **Not covered**: another way to the global object than these names, for instance `document.defaultView`, `frames`, `top`, a timer that takes a text, or `[].constructor.constructor`. Code of a page outside the project is not covered either: one such file alone has no entry.
- **Mutants by hand**: 23, all killed.
- **Checks at f0136b989**: `source-readers`, `source-rows`, `static-steps`, `guards` 0; `script-files`, `front-hygiene`, `counted-assumption-owner` and `builtin-facts-guard` pass (765 tests).
- **Left for the rebase**: the row in the table of the families and its program (instruction 3), since c4b5ca66f does not hold that table (T-P6-311).
- Whole suites: in the gate. This task cannot be `done` before T-P6-311 and T-P6-682.

### 2026-12-30T12:11Z · obj-O9 · review, again: the rule is turned round
- Head: a330c6da7 on `tsl/T-P6-687`, on c4b5ca66f. This entry replaces the rule, the price and "Not covered" of the entry before.
- **Why**: the coordinator asked whether a program is accepted that writes a name of a script file by a way that was "not covered". 16 small programs were tried at f0136b989, with `document.defaultView`, `frames`, `top`, timers and intervals that get a text, `document.write` and `[].constructor.constructor` among them. All 16 were accepted, and only `document.defaultView!.eval(…)` had the entry. a16a6959638695214 found one more: `this` in a plain function of the script itself, whose code is sloppy.
- **The rule now**: with two or more such files the entry always stands. With one it stands unless the source shows that no code of the program can reach its names. Harmless are: names that the program declares or imports; names of the language itself; a read of a member of `console`; a read of a name of the language from `globalThis`, `window`, `self` or `global`; `this` in a class or in a function of a module that is no arrow function. Every other name counts, so each name of a page and each that the program only declares. So does each member that the library of a page declares, taken by a name, a key or a pattern, whatever object it is taken from (`e.view`, `e.ownerDocument`), and each member of `any`: a16a6959638695214 found at 1ae639c91 that an event or an element comes in as a parameter. The search of T-P6-490 (`built-in-unshown.ts`) says where an object is written that the source does not show, and where code can be made of a text (`eval`, `Function`, a constructor that is taken out of a value); such a write by a member name that the file does not declare is harmless too.
- **The note** says now "where code can change what they declare from another file or through the global object": the code can stand in the file itself.
- **Rows**: 36 forms, each run in Node (1) and as scripts in one `node:vm` context (2). Names of a page (`document`, timers, `frames`) are small stand-ins in that context; no browser was used. Five rows of `this` in the file itself, in both runs. 20 rows with an object of the page that comes in as a parameter, run in the context alone. 9 rows where nothing shows that the use is harmless, and those where the source shows it.
- **Not covered**: code that is no part of the project, other scripts of the page and packages, also where such code hands in a function, a class or an object with a setter that makes code of what it is given. The spec (EL-COMP-008) and `docs/getting-started.md` name that limit, with the advice `export {}`.
- **Price**: 3 of 747 programs, TSIR alone, the same three. At 1ae639c91 there was a fourth, `container-reads`: `k["A"] = 90` counted, a literal key that the script does not declare.
- **Mutants by hand**: 52, all killed.
- **Checks at a330c6da7**: `source-readers`, `source-rows`, `static-steps`, `guards` 0; 823 tests of `script-files`, `front-hygiene`, `counted-assumption-owner` and `builtin-facts-guard` pass.
- Whole suites: in the gate.

### 2026-12-30T20:45Z · obj-O9 · review, the third time: a list of what is harmless
- Head: 6ce6ef654 on `tsl/T-P6-687`, rebased onto main e4d40b828 after T-P6-311, 556, 679 and 682 landed. This entry replaces the rule of the two before.
- **Why**: a16a6959638695214 tried 32 programs at f0c46da18 where a page object comes in as a parameter; ten of the 29 in which the page gives 2 had no entry. The coordinator decided to turn the rule for one such file round completely, since a list of ways to reach the page can never be shown to be whole.
- **The rule now** (`Harmless` in `packages/front/src/script-files.ts`): with one such file the entry stands unless every name and every member that the running files read is known to be harmless. That is one that the program declares with code, or that the library of the language declares, but for `eval`, `Function`, `constructor`, `Reflect`, `Proxy`, `globalThis` and `__proto__`; its type is a primitive or an object type of the program or the language, never `any`, `unknown`, `object`, a type parameter or a type of a page or a package, also as a part of a union. A pattern is a member read; an assigned object pattern and `...rest` are not harmless. The types that the source names are asked as well. The search of T-P6-490 still says where an object is written that the source does not show, and where code is made of a text.
- **Rows**: the 32 programs of the review: 29 with the entry and 2 in the page; two that use a page object and change nothing, with the entry; one harmless, without. `import("data:…")` has the entry. Eight rows are JavaScript modules, where no type of a page has a name in the code and only the values have one.
- **The table of the families** (instruction 3) has its row, and its program runs both files as scripts in one scope.
- **More entries than needed**, knowingly: reading `globalThis.Math` or `console.log`, a type parameter, or `unknown` beside one such file gives the entry.
- **Price**, e4d40b828 against 6ce6ef654: 5 of 771 programs of `compare-outputs`, TSIR alone, no outcome and no Lean text: `library-container-names/class`, `library-container-names/merged`, `merged-enum-refused-part`, `refused-enum-member-names/tsconfig.panic.json` and `container-reads`. One program is new, `panic-script-files`.
- **Mutants by hand**, one for each condition, at 6ce6ef654: 62 of 67 killed. In the first run 29 of 67 survived:
  - 24 have a row now that kills them (all in `packages/front/test/script-files.test.ts`): value, valueIface, kw any, t declared, short, short symbol, v known, p type, e type, b rest, b member, n string, n computed, n every, m nonnull, k alias, k page, k decl, y union, y inter, y none, class expr, arrow, write key.
  - One condition is gone, `names.length > 0 &&` in `#isKnownMember`: a key without a type now gives `[undefined]`, and the mutant is `n empty`.
  - Five survive. In all five the condition can only give an entry too many; the entry could go missing only without it. `n empty`: a key for which the checker gives no type is not known. `n undefined`: without the guard the member is looked up under no name and not found, the same answer. `y undefined`: a node without a type is not harmless; no such node is known. `y known`: an object type that a page or a package declares is not harmless; no program found that tells it apart. `write read`: an access that is not written gives the entry whatever its key is; no program found that tells it apart.
- **PROTOCOL §7 at 6ce6ef654**: `static-steps` and `source-readers` (`--front first`) 0, `source-rows` and `guards` 0, `check-gate-readers.mjs --any --since 0` 0; `lower-panic-fixtures`, `deep-types-cost` and `construct-coverage` green. The first run of `lower-panic-fixtures`, on 3273fe0b4, was red: the panic sweep reached 19 lines of the rule with no fixture. Now `panic-script-files` reaches each question of `script-files.ts`, and a row faults each, once and again and again: the project is refused each time. `certain` stands at the three reads that had it at the caller, and is gone from two `typeFacts`, which ask the checker only for facts that the rule does not use.
- **Tests at 6ce6ef654**: tsc 0; 14 files, 1720 of 1720, with all four files of the panic sweep; 575 recordings and the goldens are what the front end gives.
- Whole suites: in the gate.

### 2026-12-30T20:54Z · obj-O1-rev-262 · review → done
- **Did:** read the change and its tests over four heads, approved at 6ce6ef654. For one file without import and export the entry now stands unless each name and member is known to be harmless, so an unknown way to the page gives an entry and not a silence.
- **Tried on earlier heads:** 32 programs where an object of the page comes in as a parameter (f0c46da18; ten of the 29 that the page changes had no entry, which turned the rule round), and keys of type `never` and casts that hide `constructor` (3273fe0b4; each has the entry). The commit after 3273fe0b4 moves the containment of a panic to the reads and adds a fixture; the rule answers as before.
- **Tried on a trial merge with T-P6-721** (480783abf and 6ce6ef654, no conflict): 14 programs change a function of the one script when they run in one `node:vm` context. The plain assignment is refused, and the other 13 have `a:script-files.1`. A script with none of this has no entry.
- **The five mutants that survive:** read. Each removes a condition that can only add an entry. For `y known` and `write read` nobody has a program that tells them apart; that is not shown to be equal.
- **Limit:** a `node:vm` context stands for the page, no browser was used. Code outside the project is not seen, which the entry, EL-COMP-008 and `docs/getting-started.md` say.
- **Run by me on 214ae0460** (6ce6ef654 and the handoff entry): `script-files`, `lower-panic-fixtures`, `deep-types-cost`, `construct-coverage`, `assumption-texts`, `counted-assumption-owner`, 555 of 555 in 6 files; `static-steps`, `guards`, `source-readers`, `source-rows` 0.
- **Not run:** `pnpm check`, whole suites. Whole suites: in the gate.
