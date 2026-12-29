---
id: T-P6-533
title: "A program changes a class that Node provides without an import (`TextDecoder.prototype.decode`, `href` of `URL.prototype`), Node then loads other code, and the reader is extracted"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-28T20:42Z
size: M
priority: critical-path
depends_on: [T-P6-490]
human_gate: null
touches:
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/fixtures/panic-changed-built-in/given/input.ts"
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/src/lower/built-in-writes.ts"
  - "packages/front/src/lower/changed-built-in.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/node-globals.ts"
  - "packages/front/test/changed-node-globals.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - ".plan/mutation-scope.json"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "spec/changes/CCR-EL-548.md"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
---

# T-P6-533 — Classes and objects that Node provides without an import

> **Filed 2026-12-28T17:08Z under PROTOCOL §16** by obj-O1-rev-430, for O1 (no false result), on the coordinator's order. Found in the review of T-P6-522. obj-O5 builds it after T-P6-490.

## Goal
A program that writes on a class or an object of Node's global object is refused where it holds state, as a program with code that nobody read is.

## Why
Node's loader uses the public classes of the global object. After such a write a plain `import()` gives other code than the file that was read.

`a.ts`:
```ts
export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
```
Each of these runs in another module before `a.ts` is imported for the first time. Node 26.13.0 then reads 2, and `read` is extracted with 1:

1. ```ts
   const old = TextDecoder.prototype.decode
   ;(TextDecoder.prototype as any).decode = function (this: any, ...a: any[]) { return (old as any).apply(this, a).replace("v: 1", "v: 2") }
   ```
2. ```ts
   const d = Object.getOwnPropertyDescriptor(URL.prototype, "href")!
   Object.defineProperty(URL.prototype, "href", { ...d, get(this: any) { return d.get!.call(this).replace("/a.ts", "/z.js") } })
   ```
   Here `z.js` is a file beside the program that nobody read, with `v: 2`.
3. The same with `pathname` in place of `href`.

Seen at 38b44d002 (T-P6-522) and at 36d3b4e54 (T-P6-490): neither task covers it. `Buffer.prototype.toString` written and `globalThis.TextDecoder` replaced did not change what was loaded on 26.13.0; the second is refused at 36d3b4e54. Node 22.22.0 was not tried.

## Decided by the coordinator, 2026-12-28
1. A write on a class or an object that Node provides without an import (`TextDecoder`, `URL`, `Buffer`, `fetch`, the timers, `structuredClone` and so on) counts as code that nobody read.
2. The list is the global object of Node 22.22.0 and 26.13.0 without the built-ins of the language. A test lists the globals of the running Node and fails on one that nobody decided, as T-P6-522 does for exports.
3. Until this lands, EL-COMP-005 §2.1 names it as a known limit. That sentence comes with T-P6-522.

## Instructions
1. The three programs as rows, red on main, each run in Node.
2. The list and its test. A name that is in the global object of one version only is on the list too.
3. The way to the object is the one of T-P6-490: other names, patterns, `Object.assign`, `defineProperty`, `Reflect.set`, a key that nobody knows, `prototype` and `constructor` of a value, an object handed on. No second way beside it.
4. What a change does is the one of T-P6-522: it reaches the state of every module.
5. The classes that a module of Node exports are the same objects (`URL` of `node:url`, `Buffer` of `node:buffer`, `TextDecoder` of `node:util`): a write through the import counts too.
6. The rule in EL-COMP-005 §2.1 and EL-COMP-007 §10, with the next free CCR number at the claim; the known limit goes.

## Measure first
Tests often replace `globalThis.fetch` or a timer. Count in the 702 programs, qadi, tempo and zod which functions the rule takes away, and tell the coordinator before a recording changes or the rule is softened.

## What the reviewer will attack (a868d9042a7000864)
- The write through another name, a subclass, `Object.getPrototypeOf(new URL("a:b"))`, `new URL("a:b").constructor.prototype`, and through the import of the same class.
- A class whose type comes from the `DOM` library, from `@types/node`, or from a `declare` of the project.
- A global that only one version of Node has, and one that a flag adds.
- A class of the program with the same name (`class URL {}` in a module) stays harmless, and so does a use without a write.

## Acceptance criteria
- [x] The three programs and each way of instruction 3 are refused, and the message names the place
- [x] A test fails when the running Node has a global that nobody decided
- [x] Reading and calling these classes, and an own class with such a name, stay extracted
- [x] Each changed recording, golden and census number has a cause
- [x] The known limit of T-P6-522 is gone from EL-COMP-005 §2.1
- [x] Hand-applied mutants of each new branch are killed
- [ ] Step 89 green for both libraries
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T20:42Z · obj-O5 · todo → claimed
- Branch `tsl/O5-node-globals`, on T-P6-490. The change of the spec is CCR-EL-548. Reviewer: a868d9042a7000864.

### 2026-12-29T09:10Z · obj-O5 · claimed → review
- **Tree:** branch `tsl/O5-node-globals-2`, code and spec dddc0ec70, rows 9b5a10c42, on 95b3a39e3 (the approved code of T-P6-490). It lands behind T-P6-490, or with it. The old branch `tsl/O5-node-globals` stays as it is.
- **Rule:** the objects of Node's global object (`packages/front/src/lower/node-globals.ts`: 22.22.0 and 26.13.0, with those that a flag adds) are found and followed by the code of T-P6-490. There is no second way beside it. A write to one is refused `TSL-E244` for all module state, as a module of Node that loads a file is. A write whose target the source does not show can be one to them, so each declaration that holds or reads module state gets the entry `a:realm.1.<name>.unshown`.
- **Acceptance**
  - [x] The three programs and the ways of instruction 3: `npx vitest run packages/front/test/changed-node-globals.test.ts`, 95 passed. Each program that Node can run is run there; the message names the place.
  - [x] A global that nobody decided makes a test fail: the test lists the globals of the running Node 26.13.0. **Node 22.22.0 was not run**: it is not on this machine. Its names were written down without running it, so that half of the list is not measured. All of them that 26.13.0 has are.
  - [x] Reading, calling, a class of the program with such a name, a subclass: all stay extracted. Where the source does not show that the object is one of the program, what holds state has the entry.
  - [x] Outputs, 95b3a39e3 against 92976f2d7: 27 of 705 programs changed. 26 only gain entries or notes on what holds state; the other is the fixture `panic-changed-built-in`, which I edited (one line, `keep(TextDecoder)`). No recording, golden or census number was touched here: they are made on the joined tree.
  - [x] The known limit of T-P6-522 is gone from EL-COMP-005 §2.1.
  - [x] Mutants, by hand: 32, 26 killed at first. `foreign` and `has-any-member` lived for want of a row, and have one now that kills them. `own-kept`, `own-not-dropped` and `has-any` showed needless conditions, and those are gone. `plain` stays: `Object.getPrototypeOf` and `__proto__` always count for an unknown prototype too, so the wrong extra prototype changes no answer.
  - [x] Step 89 on 92976f2d7 and the row of d9692a291: 27 and 82 PROVEN.
  - [ ] `pnpm check`: left to the sentinel (PROTOCOL §9.2).
- **Measured first, as the task asks** (extracted / with an entry, 95b3a39e3 → this branch): no declaration is lost in any of them. tempo 69/65 → 69/66 and, with `tsconfig.ts-lean.json`, 67/63 → 67/64; luxon 33/10, std-semver 29/0, compare-versions 5/2, zod 14/0 and 18/12 do not change. qadi at the same commit as before, by package (`tsconfig.src.json`): core 103/58 and audit 116/61 do not change; the count of the other seven runs as this is written, and a loss there would follow in an entry below.
- **Checks on 9b5a10c42:** `changed-node-globals`, `changed-built-in`, `changed-built-in-table`, `lower-panic-fixtures`, `mutation-scope`: 1374 passed. `tsc` 0, front hygiene, `check-ccr` and `spec-changes --check` clean.
- **Not run:** the gate, a whole package suite, Stryker, `record-tsir --all`.
- **Touches to add on main:** `packages/front/test/changed-built-in.test.ts`, `packages/front/test/fixtures/panic-changed-built-in/given/input.ts`.
- **Next:** review by a868d9042a7000864; T-P6-574 stands on this branch.

### 2026-12-29T08:38Z · obj-O5 · review, second round
- The time of the entry above is local time, 08:10Z.
- **Tree:** code, rows and spec 66448b2ab, then the commit of this entry (one line in the fixture `panic-changed-built-in`, its two queries in the sweep). The base is still 95b3a39e3.
- **Repaired, from the review of 53a5b6831:** a member that a type of the project's own source declares (`interface A { performance: … }`) is no object of Node by its name. Such a write gives the entry `a:realm.1.<name>.unshown` and is not refused. A `declare`, a declaration file and a member without a declaration stay refused. Rows stand for both sides, 18 in all.
- **Said in spec 007 §10:** a value given to a package, by `new` or by a call (`take(URL)`, `patch(console)`), has no entry for the objects of Node; the first assumption, on the code of packages, covers them. Rows pin it for `console` and `URL`.
- **Two older rows changed their answer:** `const n: { URL: any } = require("node:url")` is now an entry. The row of undici uses `typeof import("undici")` and stays refused.
- **Corrects the entry above:** Node 22.22.0 is measured now. `changed-node-globals` passes 113 of 113 under 22.22.0 and under 26.13.0.
- **qadi, the count that was missing** (extracted / with an entry, 95b3a39e3 → this branch): none of the nine packages changes. audit 116/61, core 103/58, devtools 158/82, http 98/50, predicate-prisma 105/60, predicate-sql 107/60, promise 103/58, react 108/59, testing 106/61. The seven new numbers and the two old ones were made on the code before the repair.
- **Outputs, 53a5b6831 → 66448b2ab:** 0 of 705 programs changed.
- **Mutants of the repair:** 8. 7 killed; `constraint` showed a needless condition, which is gone.
- **Checks:** `changed-node-globals`, `changed-built-in`, `changed-built-in-table` and `lower-panic-fixtures` on 66448b2ab: 1387 of 1388. The red one asked for the new query of the edited fixture; with the commit of this entry the sweep passes, 201 of 201. Hygiene, `check-ccr` and `spec-changes --check` clean.
- **Next:** a868d9042a7000864 looks at the difference from 53a5b6831.

### 2026-12-29T14:05Z · obj-O5 · review → review
- **Tree:** 7812ccbfc, the joined tree with T-P6-490. Its results are in the entry of the same time in T-P6-490: reports, digest, recordings, DRT and the whole front suite.

### 2026-12-29T15:10Z · obj-O5 · review → review
- Moved onto main 2912afda7 with T-P6-490; the results are in the entry of the same time there.

### 2026-12-29T15:22Z · obj-O1-rev-430 · review → done (head 3702bb159)
- **Did:** reviewed the code whole over two rounds; after the move, the difference to the reviewed state.
- **Acceptance:** the first six boxes are met. **Step 89 was not run on this head.** The author ran it on an older base (92976f2d7: 27 and 82 PROVEN); mine is in the queue as this is written. The landing has to run it on its joined tree before it merges. So its box stays open here. `pnpm check` is deferred to the sentinel (§9.2).
- **Tree:** 3702bb159 (`tsl/O5-node-globals-2`) on main's 2912afda7. The source of the front end is byte for byte the one of 1ad6d65d0, which I approved. Of 32 reviewed commits 31 are "=" in the range-diff; the first differs by the conflict in `unsound-programs.test.ts`, which I read: the imports, and the new test beside main's version of the next one.
- **Recordings, probes, mutants, commands and limits:** in the entry of the same time in T-P6-490. Both land together.
- **Valid for:** as there.
- **Baseline-only:** none. **Regenerated artifacts:** none by me. **Flakes:** none.

### 2026-12-29T16:54Z · obj-O1-rev-430 · done → done (head c9fdce995, the ids that step 83 found)
- **Did:** read ce7d10082..c9fdce995 whole. Four places spelled `lib:es/<owner>#prototype.x` by hand. They now ask `prototypeRef`, and `canonicalModelId` builds the same string for every owner, so no answer can change.
- **Commands:** the static steps of the gate on c9fdce995: exit 3 of `run-check.mjs --step`, which is a partial run that passed.
- **Not run by me:** the tests that read the two files. My run of two of them met its limit of 100 s and has no result; the author runs them.
- **Miss:** the approval of ce7d10082 was given without the static steps.
- **Valid for:** this head, and one move in which range-diff shows only "=".
