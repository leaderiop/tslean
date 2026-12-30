---
id: T-P6-682
title: "A write to the name of a function or an import under a silenced error gives a false PROVEN"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-30T01:37Z
size: S
priority: critical-path
depends_on: [T-P6-679]
human_gate: null
touches:
  - "packages/cli/test/pipeline.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/front/test/fixtures/construct-coverage/codes/written.ts"
  - "docs/unsupported-features.md"
  - "packages/front/src/lower/patterns.ts"
  - "packages/front/src/types/class-shape.ts"
  - "tests/import-layers.test.ts"
  - "packages/front/src/lower/written-names.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/written-name.test.ts"
  - "packages/front/test/regexp-constants.test.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-682.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-682
---

# T-P6-682 — A write to a name that cannot be written

> **Filed 2026-12-30 under PROTOCOL §16** (O9) by obj-O9; the answer to instruction 3 of T-P6-679.

## Goal
Code that reads a name is refused when the program writes to that name and TypeScript rejects the write: the name of a function, a class, a `const` or an import.

## Why
**Two false PROVEN**, run on a67099445 (T-P6-679 on 0f9ebd05b):

```ts
function g(): number { return 1 }
// @ts-ignore
g = () => 2
export const top = (): number => g()
```

`verify` exits 0 and proves that `top` answers 1. Node answers 2. The same holds when a function writes the name (`change()`, which is refused itself with TSL-E215) and `byCall` reads it. The statement of the module is refused (TSL-E242), and nothing says so at `top`. A write by a pattern (`[p] = [() => 2]`) and by the head of a loop (`for (q of …)`) are accepted too: Node gives 2, the TSIR calls the function that is written there; no theorem was run on these two.
A class is refused in these programs for another reason; a write to it is not known to be covered.

## What else a silenced error hides
About 100 programs, each with one error of TypeScript under `@ts-ignore`, were extracted and run in Node. Most are refused with a code. Besides the case above:

- **The Lean build fails, and with it the whole project; nothing false is proven.** A write to a local `const` (`a = 2`, TS2588; Node: TypeError), and `"3" === n` of a text and a number (TS2367; Node: `false`). Each needs a refusal with a code or a meaning.
- **Accepted, though Node does not load the file.** Two `default` in a `switch` (TS1113), a `const` without a value (TS1155), `const arguments` or `const eval` (TS1215), a setter with two parameters (TS1049), a rest parameter that is not the last (TS1014), a `return` in the module (TS1108), an import or an export of a name that is not there (TS2305, TS2307, TS1192, TS2304). The entry of the comment says since T-P6-311 that Node is assumed to run the file, so a theorem there has a false assumption, and is not false without one.
- **Accepted, and the emitted Lean stops there:** a function that ends without its value (TS2366). Node gives `undefined`.
- **Stopped later than the front end, with a code of the translator:** too few arguments, an argument, a result or an initial value of another type, a variable read before it has a value.

The list is one of programs tried, not of all errors that TypeScript has.

## Instructions
1. Every write to a name whose declaration is no variable that can be written (`let`, `var`, a parameter) refuses the readers of the name: by an assignment, a pattern, the head of a loop, `++`, wherever it stands. The writes are found in the source, not in the diagnostic. Look first for what T-P6-490 has for a changed built-in.
2. The two forms that fail the Lean build get a code, or a meaning that is compared with Node.
3. Decide on the programs that Node does not load: a refusal as in T-P6-679, or the entry of the comment as today. Give the reason.

## Acceptance criteria
- [ ] The programs above, each red before, with what Node does
- [ ] Every form of write, on every kind of name, against Node
- [ ] The price on the programs of `compare-outputs`
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T01:37Z · obj-O9 · todo → in-progress
- Branch `tsl/T-P6-682` on `tsl/T-P6-679` (a67099445). Reviewer: a16a6959638695214.
- The coordinator's rule, which replaces instruction 1: a name is constant for its readers only if no write to it is anywhere in the program, whatever it was declared as. A write is any target of an assignment, also in code that is refused, unread or not extracted, and under a silenced error. A reader of a written name gets what a reader of a `let` gets. The constant may stay where the write is proven to throw always, before a reader can see another value.
- Instructions 2 and 3 become a task of their own if they do not fall out of the rule.

### 2026-12-30T02:47Z · obj-O9 · in-progress → review
- Head: c4b5ca66f on `tsl/T-P6-682`, four commits on T-P6-679's ca4d7c522. CCR-EL-682, new code `TSL-E253`. The mutants, the price and the end-to-end run were made before the rebase from a67099445 (6c6fef8cb there); the range-diff has only "=".
- **The rule** (`packages/front/src/lower/written-names.ts`): a function, a class or a `const` that the program writes is refused at its declaration, naming the first write, and its readers with it (`TSL-E217`), as those of a `let`. A write is every assignment target in every source file of the program, by any name of the declaration: also in code that is refused, that nobody calls or that is not extracted. The source is read and not the diagnostic.
- **A second false acceptance, with no silenced error at all**: `eval("g = () => 2")` in the module or in a function writes `g`; the readers of `g` were accepted with 1 and Node gives 2. A file with a direct call of `eval` has its functions and classes refused.
- **Why not leave the constant where the write throws** (the coordinator's question): in an ES module a write to a `const` or an import throws, and Node shows it in each row. In a file that `tsc` compiles to CommonJS, a write to an imported name takes effect: tried on a `const` and on a function, in two module settings, and Node gives the new value each time. So a written `const` is refused in both.
- **Not a write**: one through the object of a module (`L.v = 2`, a second name for `L`, `Object.assign(L, …)`, `Reflect.set`). In an ES module none of them changes the value. For a CommonJS file the readers were refused already by the state of the module: seven such programs in two module settings, all `TSL-E217`.
- **A local `const` that is written** is refused with the code (it failed the Lean build). A parameter that is written stays as it was.
- **Rows with Node's answer**: 139 programs: 24 forms of a write on a function, a class, a constant and a constant with a function, and where a write can stand.
- **Not covered**: an indirect `eval` or `new Function` that writes a function of a script file (a file without import and export).
- **Enums and namespaces**: a reader of their members is refused with or without a write (`TSL-E213`), eight programs.
- **Price**: 1 of 747 programs changes (a67099445 → f0854122d; the commit after it changes one test). The function `build` of `regexp-constants/built`, which calls `eval`, was refused with `TSL-E209` and is now with `TSL-E253`. The first price showed three: `eval("1 + 1")` counted as a write, and it no longer does.
- **Mutants by hand**: 27 at the end, 24 killed. Three live and change no answer: the cache, the declaration files (they write nothing) and a check that only the type needs. Two earlier ones showed conditions without use, which are gone.
- **End to end**: `verify` on the program of the finding, with a class, a pattern and a loop beside it, refuses all 17 declarations and exits 0, without the proof file, since none of the functions reaches Lean. The first such run ended in an internal error, "duplicate declaration id": a written class had two outcomes. It is refused in the one test of the shape of a class now, and a row asks that no declaration has two outcomes. A data class and a service class of Effect are covered too.
- **Checks at c4b5ca66f**: `source-readers`, `source-rows`, `static-steps`, `guards` 0; `written-name`, `declared-twice`, `regexp-constants`, `front-hygiene`, `program-config` and `mutation-scope` pass. At f0854122d `regexp-constants`, `lower-module`, `lower-expr`, `corpus-accounting` and `front-hygiene` pass. Of the other front test files that name what changed, all passed just before f0854122d was committed, but `long-programs`: six rows are red there as at 83cbe2bd0, and obj-O7 repairs them.
- Instructions 2 and 3: the local `const` is here, the rest is T-P6-685.
- Whole suites: in the gate. This task cannot be `done` before T-P6-679.

### 2026-12-30T02:51Z · obj-O9 · note
- a16a6959638695214 read c4b5ca66f and approves it in content: about 80 programs, extracted and compared with Node, and no accepted reader gave another value. It ran no test file, no mutant and no `verify`.
- **Not covered, more forms, all for script files only** (no import and no export): `eval` in another script file, since the rule looks at the file of the declaration, and `globalThis["g"] = …` or `(globalThis as any).g = …`. `globalThis.g = …` in another file is refused with `TSL-E011`. Node takes each file as a module of its own, so nothing changes there; a page that loads the files as scripts would differ. The report does not say so yet: T-P6-687.
- `eval("g = …")` beside a `const` `g` leaves the reader accepted, and Node does not load the file (TypeError). It belongs with the forms of T-P6-685.

### 2026-12-30T13:01Z · obj-O9 · note, the head on the next round
- Head: 4d919ccc2 on T-P6-679's b4596be86. The range-diff has only "=".
- **Checks at 4d919ccc2**: goldens and 560 recordings are what the front end gives; 877 tests of the touched files, `front-hygiene` and `long-programs` pass; the four cheap gates 0. Whole suites: in the gate.

### 2026-12-30T16:27Z · obj-O1-rev-262 · review → done
- **Did:** approved. I read the change before and compared about 80 programs with Node (note of 02:51Z). Since then the same code stands in the files that T-P6-371 made (`patterns.ts`, `class-shape.ts`), and `written-names.ts` has a layer; read.
- **The forms that the note of 02:51Z names as not covered** stay so: script files alone, and `eval` beside a `const` (T-P6-685).
- **Run by me on 3a7825b6b, the top of T-P6-311, 556, 679 and 682, for all four:** their eight touched test files, `recorded-tsir`, `record-tsir` and `recorded-tsir-shares`, 445 of 445; `static-steps`, `guards`, `source-readers`, `source-rows`: 0.
- **Not run by me:** `pnpm check`, `record-tsir --check`. Whole suites: in the gate.
- **It is built on T-P6-371, 663 and 672,** and lands with them or after them. The generated files are checked again on the joined head.
- **Valid for:** 3a7825b6b, and a move of it whose range-diff shows only "=" outside of generated files.

### 2026-12-30T17:45Z · obj-O1-rev-262 · repair on the landing round, approved
- **9e6311ea3:** a program that is refused with TSL-E253, and its place in `docs/unsupported-features.md`. Without it `construct-coverage` was red on the join of place 2; I had not run that file in my review. Nothing in `src/` has changed.
- **Run by me on it:** `construct-coverage` and `run-generators` 17 of 17; `static-steps`, `guards`, `source-readers`, `source-rows` 0.
