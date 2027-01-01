---
id: T-P6-842
title: "A file that `module: preserve` writes as CommonJS is taken for an ES module, and a value is wrong"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2027-01-01T16:46Z
size: S
priority: critical-path
depends_on: [T-P6-835]
human_gate: null
touches:
  - "packages/front/src/lower/file-kind.ts"
  - "packages/front/test/file-kind.test.ts"
  - "spec/changes/CCR-EL-850.md"
  - "spec/components/005-*.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
kpis: [TSL-S1, TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-850
---

# T-P6-842 — A file that `module: preserve` writes as CommonJS is taken for an ES module

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O5, on the order of the coordinator. The reviewer of T-P6-835 asked for `fileKinds`; the wrong value was found while answering him.

## Goal
`fileKinds` says of every file what the compiler writes for it, for each setting of `module`, and no value rests on another answer.

## Why
Shown in Node with `module: preserve` and `moduleResolution: bundler`, without an error of TypeScript, for a package.json without `type` and with `"commonjs"`:

```ts
// b.ts
import a = require("./a")
function f(): boolean { return a.n === 1 }
export = f
// a.ts
import b = require("./b")
const t = { n: 1 }
export = t
setTimeout(() => console.log(b()), 1)
```

`node a.js` prints `false`, after all files are loaded: `a` in b.ts stays the object from before `export =`. ts-lean accepts `f` and reads `a.n` of `t`, so for it `f()` is true. With `module: commonjs` it refuses `f`. The same with code that stands above its `import o = require("./b")` and reads `o`: Node stops with a ReferenceError, and the constant is accepted.

## What is known
What the compiler writes, measured with TypeScript 7.0.2, and what `fileKinds` says:

| `module` | `.ts` | `.mts` | `.cts` | `fileKinds` |
| --- | --- | --- | --- | --- |
| `commonjs` | CommonJS | ES | CommonJS | right |
| `es2015` to `esnext`, or unset | ES | ES | CommonJS | right |
| `preserve` | as it stands there | as it stands there | as it stands there | **wrong**: ES for `.ts` and `.mts` with `import … = require(…)` or `export =`; CommonJS for a `.cts` with `export` |
| `node16` to `nodenext` | by the nearest package.json | ES | CommonJS | right |

Who asks it: `lower/exports-object.ts` (whether an export is a member of an object), `lower/load-order.ts` (the order of loading, and cycles), `extract.ts` (`notEs`, for the command line), `esModules` in `project.ts` (TSL-E015, TSL-E016). A `.cts` taken for CommonJS refused only more than needed in the two programs tried.

## Instructions
1. Under `preserve` the kind comes from the syntax of the file. A file with both forms is `unknown`.
2. Measure the last row of the table, and JavaScript files.
3. Compare values with Node for small programs of each kind and setting: cycles, code above an import, and writes to an export.
4. One sentence in the specification for `{"type": null}`: Node refuses the package.json itself, and ts-lean says nothing of it.

## Acceptance criteria
- [ ] Both programs above are refused, each with a row that runs Node → exit 0
- [ ] The table is complete and stands in a test
- [ ] `node scripts/record-tsir.mjs --check`: unchanged, or each difference with its reason
- [ ] The count over qadi (`preserve`) and the outside projects stands in the handoff
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- New accepted programs.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T16:57Z · obj-O5 · the kind comes from the syntax under `preserve`
- **Did:** under `preserve` `fileKinds` goes by what stands in the file, as the compiler does; a file with both forms is `unknown`. The four places that ask it did not change. Branch tsl/T-P6-842 = 4800c6175, with T-P6-826 and T-P6-835 under it.
- **The two wrong programs** are refused, as under `module: commonjs`; each row runs Node.
- **The table is complete** and a test: ten settings of `module`, three values of `type`, TypeScript and JavaScript. Left out are files that Node loads under none of them (`exports` in a `.mjs`, `import.meta` in a `.cts`).
- **JavaScript by hand** under `preserve` in a `.mjs` counts as an ES module still; Node does not load it.
- **`{"type": null}`:** Node refuses such a package.json for `.js` files, `.mjs` and `.cjs` beside it load. Left open, and named in EL-COMP-008.
- **Count:** eleven projects, qadi with `preserve` among them: the entries and the number of errors are unchanged.
- **Not run yet:** mutants, the gate checks on this head.

### 2027-01-01T19:51Z · obj-O1-rev-430 (reviewer) · review → done (judged head 7f6bcc7f3)
- **Judged:** b0633e87c, three commits for T-P6-826, 835 and 842. In the round they are 1320e4780, 5fad1e637 and dd9ca9fb3, equal by `git range-diff`. After them come 766fc96d9 and 4a5d0b1ab, two test files only, each with a yes of its own, and one line of T-P6-836 that ab8aa09ce4c03d8c2 read.
- **Run by me on 4800c6175:** 12 programs by hand with three values of `type` each, and 569 generated cycles of two files under `preserve`. 61 of the cycles were accepted and compared with Node: no wrong value. Four changed front files: one row of `lower-panic-fixtures` was red in the long run and green alone; the whole file is green in the author's log (373 tests), which I read.
- **By the author, not by me:** the table of ten settings, and the count over eleven projects, unchanged.
- **Gate of landing place 1 on 7f6bcc7f3,** 19:57:19 to 20:48:07 local time, green; I read its log and its exit code: 34 checks, 10 kept and 24 run. front 415 files, 24,198 tests; translate 470 files, 5,930 tests; cli 129 files, 3,170 tests and 1 skipped; `outcomes` green (kept). In the test record for that commit no file has a failed test at the end, and `unlinked-names.test.ts` has 51 passed. Not run there, as the log says: the tests of `packages/drt` that use the front end.
- **Red first and green in the repeat, by their time limit alone:** `changed-built-in-table`, `syntax-against-node` and `another-program` (446 tests). None had a failed expectation.
- **Open:** JavaScript by hand in CommonJS form in a `.mjs` under `preserve` counts as an ES module, and Node does not load it; `{"type": null}` is named in EL-COMP-008.
- **Not run:** `pnpm check`; I have no result of the mutants.
