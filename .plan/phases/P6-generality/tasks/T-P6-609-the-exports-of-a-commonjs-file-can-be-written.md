---
id: T-P6-609
title: "A value that is read through the exports object of a CommonJS file is refused, or its claim says so, when code can write that object"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-29T11:39Z
size: M
priority: critical-path
depends_on: [T-P6-543]
human_gate: null
touches:
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/test/exports-object.test.ts"
  - "packages/front/test/same-node.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-609.md"
  - "packages/front/src/lower/exports-object.ts"
  - "packages/front/src/lower/file-kind.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/import-cycles.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-exports-object/**"
  - "packages/cli/test/written-export.test.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/013-tsl-report.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-609
---

# T-P6-609 — The exports of a CommonJS file can be written

> **Filed 2026-12-29 under PROTOCOL §16** (O1) by obj-O1, found while T-P6-543 was repaired. A false result.

## Goal
Under CommonJS an `export const` is a member of an ordinary object. Where code of the program can write that object, no value is claimed that the write changes, or the claim names it.

## Why
On main a8b74b8dd, `module: commonjs`, `strict`. Every program type-checks. Each time `read` is `extracted` as 6, Node gives 8, and no entry of the claim speaks about it; only the line that writes is refused (TSL-E242).

```ts
// r.ts
export const x: number = 5
// w.ts
import * as r from "./r.ts"
Object.assign(r, { x: 7 })
// b.ts
import "./w.ts"
import { x } from "./r.ts"
export const b: number = x + 1
```

`read` returns `b`. The same with, in place of the second line of `w.ts` or in `r.ts` itself:

| The write | Lean | Node |
|---|---|---|
| `(r as { x: number }).x = 7`, with `import * as r`, `import r = require` or `require(...)` | 6 | 8 |
| in `r.ts`: `exports.x = 7`, `module.exports.x = 7`, `Object.assign(exports, { x: 7 })` | 6 | 8 |
| in `r.ts`: `module.exports = { x: 7 }`, also in a function that somebody calls, or through a function that gets `module` | 6 | 8 |
| in `r.ts`: `(this as any).x = 7` outside of functions, where `this` is `exports` (found by obj-O1-rev-430) | 6 | 8 |
| in `r.ts`: `var module: any` and `module.exports = { x: 7 }`: that `var` is the variable that Node gives the file (found by obj-O1-rev-430) | 6 | 8 |
| in `r.ts`: `exports.f = () => 7` after `export function f` | 6 | 8 |
| in `r.ts`: `exports.x = 7`, and `export const y = () => x` in the same file (TypeScript writes `exports.x` there too) | 6 | 8 |
| `r.js` with `checkJs`: `exports.x = c.x` and below it `exports.x = 7`; `module.exports = require("./c.ts")` and below it `module.exports = { x: 7 }` | 6 | 8 |

As ES modules the exports of a module cannot be written. T-P6-543 refuses what a file with hand-written exports hands on while it stands on an import cycle, and nothing else.

## Instructions
1. Find every way in which code gets the object of a file: `exports`, `module`, `this` at the top of a file, `require`, `import * as`, `import x = require`, `import()`, `module.children`, `require.cache`. Say for each whether it can write, and whether an existing rule covers it (T-P6-461, T-P6-490, T-P6-498, T-P6-560).
2. Reuse the rule that covers a constant object that is given away: the object of a module is one. Only under CommonJS; `writesExports` and `kindsOf` in `lower/load-order.ts` say which files that concerns.
3. Whoever only reads names of an `import * as` keeps his values.
4. Decided by the coordinator, 2026-12-29: a write that the source shows refuses every reader (its own file too); an exports object that reaches code which the source does not show gives an entry in the claim; ES modules stay silent.
   Second decision, the same day (answer B): code that is built out of a text is code that the source does not show, so an export without state gets an entry that names the place and the exports, through callers too. Refused stay a write that the source shows, `module.children`, `require.cache`, a loader, units with state, and an alias of `module` or `exports` that ends in built code. The comparison with Node must report a function whose export such code writes.
5. Whether a file is a CommonJS module comes from the options and the kind of the file: `.cts` and `.cjs`, and the `type` of the nearest `package.json`. `kindsOf` does not read the `type` yet and takes `Node16` to `NodeNext` for both kinds at once.
6. Count what it costs in the fixtures, the libraries and our own packages.

## Acceptance criteria
- [x] A row for each line of the table and each way of instruction 1, compiled by `tsc` and run in Node: refused, or the entry is in the claim; each red without its rule
- [x] Rows for harmless programs that stay extracted: names read through `import * as`, `module.exports = require(...)` without a write
- [x] The price is counted and stands in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Foreign code that writes the exports of a file: `a:unwritten` (T-P6-490).

## Handoff log

### 2026-12-29, obj-O1 — for review by a868d9042a7000864, third round

**What it does.** `lower/exports-object.ts` follows each expression that gives the exports object of a CommonJS file and gives three answers: written (refused, `TSL-E244`), given away (entry `a:unwritten`), neither. `lower/file-kind.ts` says which file is a CommonJS module; `kindsOf` of T-P6-543 uses it too.

**The review of 546be4852** found 36 of 106 programs with a false value. All 36 are refused now; none was moved to another task. They had one cause, and it is asked in one place now: which code runs, and can the program put something else there? (`functionsAt`, `settle`).
- A function counts only where the file that exports it is named, and nothing replaces it: no assignment to its name, no write of the export under any name, no gift of that file's object. Otherwise the object is given away. The same holds for a function of the library whose name the program writes on any object.
- `toString`, `valueOf` and `then` run without a call that the source shows.
- Another object in `exports`, another prototype and `arguments` of the file are writes. `default` and `"module.exports"` are the object itself.
- 52 programs of my own showed 4 more false values, closed too: `Object.keys` replaced; `export default`, `export *` and `"module.exports"` in ES modules.
- `this.x = 7` in a method of a class that code takes as a value refuses `x` (the question about `C.prototype.go.call(r)`).
- The question about `package.json`: both stores of results have each `package.json` above a file in their key (`recorded-program.ts`, `output-baseline.mjs`); the commands keep no results.

**The second look on 3a3f24883** found one more cause: an `eval` of a text in the source that only reads counted as harmless, but it hands out what it reads. `eval("module").exports.x = 7` was silent, and so was `eval("o").n = 7` for any object of the program, on main too. Now a text is harmless only if it names nothing and calls nothing: numbers, strings, `true`, `false`, `null`, `typeof`, `void` and operators on them. `undefined` is a name: a module can declare it. The line is the one of T-P6-640 (obj-O9) without `undefined`; T-P6-640 drops its copy. Rows: 8 programs on the exports and 9 on other objects, each compared with Node, 23 texts that can hand out a map and 9 that cannot.

**Three writes keep an entry though the source shows them** (coordinator, 2026-12-29): another `Object` on `globalThis`, a field of a class whose base returns its argument, a getter run by `Reflect.get(C.prototype, "q", r)`. The entry is true and names the place. EL-COMP-007 §10 has a line for each, and each has a row with Node's 8.

**Harmless, but refused:** `exports = {}` at the end of a file (only a later export is lost), `require.main`, `process.mainModule`.

**With T-P6-490 and T-P6-533, decided at the rebase:** a program that changes what Node loads modules with finds the exports as a loader does; code on a built-in object, which can be handed `Function`, counts as code out of a text. Both have a row.

**Known limit.** Node runs a `.ts` file with `import` or `export` as an ES module, so the comparison cannot refute the entry for such a file: T-P6-626, T-P6-627.

**Price**, 741 programs, main 1c0d0dd1b against this branch, both counted today: no program extracts less. zod (`tsconfig.ts-lean.json`) 18 as before, 7 entries more: 4 of this task (`INVALID`, `OK` three times) and 3 of T-P6-490 for `OK`, which is a member of an object now. No other program differs. **Not counted:** our package translate, which main itself did not finish in 4 h 45 min of processor time (T-P6-649). The `eval` rule was counted alone, by obj-O9 on e776a5ea4 (there `undefined` was still harmless): 0 of 741 programs differ. cli and front were counted on 7bbdbda60 against b35e84f04, before the review, without a difference, and not again.

**Recordings.** Seven differ from main, by new entries and by the number of claims that an entry of T-P6-490 reaches. The TSIR goldens are unchanged.

**Planted mistakes**, by `hand-mutants.mjs` against the whole of `exports-object.test.ts`: 98, of which 97 are killed. 84 of the kills were counted before the two rebases and not again, 13 after them. One survives, `lib-origin`: without `name === undefined ||` before `resolveOrigin` the answer is the same, because a computed key has no origin in the library; the test stays for the types.
For the `eval` condition 23 more: 18 killed. Five survive and change no answer: without the parentheses, `=`, `;` or `#` among the forbidden characters a text still has to name something to hand it out, and `eval` with no argument or two does not type-check, or gets a harmless text anyway.

**Commands on this head**
All on a4fe30ce2, or on add59b8cb, which differs from it in this file only; the commit after it changes only this file too.
- `npx vitest run` of the touched test files (exports-object, import-cycles, same-node, written-export, function-input-register, mutation-scope, builtin-facts-guard): exit 0, 807 tests
- all guards (`packages/front/test/*guard*`, `tests/*guard*`), front's program-config, random-numbers, vitest-projects: exit 0, 472 tests
- the four `packages/front/test/lower-panic*.test.ts`: exit 0, 553 tests
- `node scripts/record-tsir.mjs --check --jobs 4`: exit 0, 505 recordings
- `gate.mjs --only static-steps` and `--only test-lists`: green
- Generated files: nothing moved in this round.
- **Whole suites: in the gate.**

`tests/builtin-facts-guard.test.ts` has one row more, for `MAKES_PRIMITIVE`: the catalogue has a row for a member, none for who runs it without a name in the source.

### 2026-12-29T23:16Z · obj-O1-rev-430 · review → done (head 204fdfa81)
- **Did:** read the code whole in three rounds; each finding was a program that Node ran with another value and that the claim did not name. All are closed in the task, the `eval` rule for every object of the program included. After 441530e97 only one `EXEMPT` row and this file change.
- **Acceptance:** met but for `pnpm check` (the sentinel, PROTOCOL §9.2). Whole suites: in the gate. By the coordinator's order (2026-12-29) the gate itself is the whole run for this task.
- **Tree:** 204fdfa81 on `tsl/O1-exports-object`.
- **Probes:** 189 programs of my own beside Node on 441530e97: none is silent. Three writes that the source shows have the entry and not the refusal, as the coordinator agreed: another `Object` on `globalThis`, a field of a class whose base returns its argument, a getter run by `Reflect.get(C.prototype, "q", r)`. EL-COMP-007 §10 names each.
- **Mutants:** eight by hand on 441530e97 in `lower/exports-object.ts`, each against `exports-object.test.ts`, stopped at the first red row: the gifts settle after one round, unseen writes are left out, an instance is not taken, a gift that is replaced, `this` as a parameter, whole names, the variable of a statement, a file open to all. All eight killed.
- **Commands:** by me on 441530e97: `exports-object`, `program-config`, `same-node-guard`, `source-rows-guard` green, static steps passed; on 204fdfa81 `builtin-facts-guard` 44 of 44.
- **By the author, not repeated by me:** the touched files 807, the guards 472, the four lower-panic files 553, `record-tsir --check` 505 recordings, static steps and test lists.
- **Not run by me:** the whole suites, the price on 741 programs, the author's 121 mutants, the DRT and verify reports, a full check.
- **Limits:** the three entries above; harmless programs that are refused (`exports = {}` at the end of a file, `require.main`, `process.mainModule`); a `.ts` file with `import` or `export` in Node (T-P6-626, T-P6-627).
- **Recordings, regenerated artifacts, flakes, baseline-only:** nothing moved after 441530e97. No flakes. Baseline-only: no.
- **Valid for:** this head, and one move in which range-diff shows only "=".
