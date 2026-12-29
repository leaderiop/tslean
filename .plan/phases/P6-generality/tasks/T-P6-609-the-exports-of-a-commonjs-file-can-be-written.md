---
id: T-P6-609
title: "A value that is read through the exports object of a CommonJS file is refused, or its claim says so, when code can write that object"
phase: P6
lane: front
status: claimed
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
- [ ] A row for each line of the table and each way of instruction 1, compiled by `tsc` and run in Node: refused, or the entry is in the claim; each red without its rule
- [ ] Rows for harmless programs that stay extracted: names read through `import * as`, `module.exports = require(...)` without a write
- [ ] The price is counted and stands in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Foreign code that writes the exports of a file: `a:unwritten` (T-P6-490).

## Handoff log

### 2026-12-29, obj-O1 — built, for review by a868d9042a7000864

**What it does.** `lower/exports-object.ts` follows each expression that gives the exports object of a CommonJS file and gives three answers: written (refused, `TSL-E244`), given away (entry), neither. `lower/file-kind.ts` says which file is a CommonJS module; `kindsOf` of T-P6-543 uses it too. Code that is built out of a text gives an entry `a:unwritten` that names the exports and the places (answer B); where an exports object is also given away, it refuses.

**The ways of instruction 1.** Followed to their end: `exports`, `module`, `module.exports`, `this` of the file, `import * as`, `export * as`, `import = require`, `require` of a file of the program, `import()`. Refused by the rules that were there, now for numbers too: `module.children`, `require.cache`, a loader, a `require` of a computed name, an `eval` in a file.

**Rows.** `packages/front/test/exports-object.test.ts`: each program is compiled by `tsc` and run in Node. `packages/cli/test/written-export.test.ts`: the entry reaches the theorem of the caller, and the comparison with Node fails where built code writes the export.

**Known limit.** Node runs a `.ts` file with `import` or `export` as an ES module, so the comparison cannot refute the entry for such a file: T-P6-626, T-P6-627.

**Price**, 731 programs against main before the change: zod 18 extracted as before, 4 entries more (`INVALID`, `OK` three times). No other program differs: tempo, std-semver, qadi 115 of 995, our package tsir 179 of 1,726. Five recordings of temporary projects without a `package.json` have the new entries and nothing else; the TSIR goldens are unchanged.

Our three other packages, main (7bbdbda60) and this branch on the same source files: cli 1,168 of 8,303 extracted, front 203 of 21,818; entries, diagnostics and counts are the same in both, and none of the entries is one of this task. These counts started before the last two changes of `exports-object.ts` (the name of `export =`). translate is still being counted; its figures follow.

**Mutants by hand.** Each rule of the two new files, of the changed lines of `module-init.ts` and `load-order.ts`, and each entry of the lists of functions and operators, taken out or turned round one at a time: 153 at the end, against `exports-object.test.ts` (for `load-order.ts` and the `.mts` rule `import-cycles.test.ts` too). None survives. Two survivors of the last passes were conditions that changed nothing, and are gone. The mutants of the first 89 were run before gate E and before the last rows.

**Found in this code while the mutants were cleared**, both false results, repaired with rows: `(a as any).r.x = 7` where `a.ts` has `export * as r`, also by a pattern; a variable of a namespace that holds the object, reached under `any`.
A number that `export = a` hands on had no entry at its declaration in a program that builds code; it has one now.
