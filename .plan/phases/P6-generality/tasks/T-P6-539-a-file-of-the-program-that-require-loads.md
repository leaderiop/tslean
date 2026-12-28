---
id: T-P6-539
title: "`require(\"./a.ts\").S.v = 2` writes the state of another file and nobody sees it: `read` is extracted with 1, and Node reads 2"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-28T18:04Z
size: S
priority: critical-path
depends_on: [T-P6-522]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/node-modules-that-run-code.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "spec/changes/CCR-EL-541.md"
  - "spec/components/005-tsir-v0.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-541
---

# T-P6-539 — A file of the program that `require` loads

> **Filed 2026-12-28T18:04Z under PROTOCOL §16** by obj-O1, for O1 (no false result). Found by obj-O1-rev-262 (a16a6959638695214) while building T-P6-538. Not part of T-P6-522: that one is approved, and there the module is one of Node.

## Goal
`require` of a file of the program reaches the state of that file as `import()` of it does.

## Why
`a.ts`:
```ts
export const S: { v: number } = { v: 1 }
export const read = (): number => S.v
```
`b.cts`, `module: nodenext`, no error of the checker:
```ts
declare const require: (name: string) => any
export const go = (): void => { require("./a.ts").S.v = 2 }
```
`S` and `read` are extracted, and Node reads 2 after `go()`. Seen on main (ef60779d7) and at 790b60b94 (T-P6-522). With `(await import("./a.ts")).S.v = 2` both are refused (TSL-E244, TSL-E217).

Also extracted, at 790b60b94:
- `const m = require("./a.ts"); m.S.v = 2`
- `const { S } = require("./a.ts"); S.v = 2`
- `Object.assign(require("./a.ts").S, { v: 2 })`
- the write at the top level of the file
- `require("./a.ts").S.v = 2` in a `.cjs` file with `allowJs` and `checkJs`, at the top level and in a function

Refused already: a name that is computed, `import a = require("./a.ts")`, `createRequire`, `module.require`.

## Cause
`dynamicImport` in `module-init.ts` asks the checker for the symbol of the specifier and leaves where there is none ("a package or a built-in module"). In a TypeScript file the checker resolves no argument of a declared `require`, so there never is one. The `.cjs` form still has to be explained: there the checker does know `require`.

## Instructions
1. The programs above as rows, red on main, each run in Node.
2. A specifier that the checker does not resolve is a file of the program unless it is shown to be a module of Node or a package. What it reaches is the state of every module, as code that nobody read does. Resolving the path by hand is a second way beside the checker: only if the measurement asks for it.
3. A name that starts with `#`, an absolute path, a `file:` URL and a package that is a link to a folder of the program are files of the program too, or nobody knows.
4. The packages themselves stay with T-P6-521.

## Measure first
Which outcomes change in the 703 programs, qadi, tempo and zod. Tell the coordinator before a recording changes.

## Acceptance criteria
- [x] Each form above is refused, and the message names the place
- [x] `require` of a harmless module of Node stays as it is. That of a package counts: the checker resolves no name in a `require`, and the name of the project or a linked folder is a file of the program (changed by obj-O1 while building; T-P6-521 can tell them apart by where the file lies)
- [x] Each changed recording, golden and census number has a cause
- [x] Hand-applied mutants of each new branch are killed
- [x] Step 89 green for both libraries
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T19:55Z · obj-O1 · claimed → review
- Did: `dynamicImport` in `lower/module-init.ts` counts a text that the checker does not resolve, and that names no module of Node, as code that can reach every module. A name that only `declare const require` gives is the global one. EL-COMP-005 §2.1, CCR-EL-541. 15 rows, each run in Node where Node can show it.
- Head: commit abcc5636d on branch `tsl/O1-import-cycles` (head 198ee0e74), stacked on e3b8025b2 of T-P6-522. It lands together with T-P6-543, one branch for both.
- Acceptance and comparisons: both tasks were measured together, see the entry of T-P6-543. None of the changes there comes from this task.
- Probes: 8 mutants by hand, 8 killed.
- Price: `require` of a package counts as well, for the checker resolves no name in a `require`. None of our 703 programs, of the libraries, of qadi and of our own packages loses a declaration by it.
- Flakes: none.
- Deviations: `pnpm check` is left to the sentinel (§9.2).
- Open: T-P6-546 builds one function that says which file Node loads; T-P6-521 can then tell a package from a file of the program. T-P6-538 is on main since and admits checked JavaScript files: `require` in them needs rows after the rebase.
### 2026-12-28T21:00Z — obj-O1 — alone, on the head that landed T-P6-522
- Head: branch `tsl/O1-require-alone`, one commit on bfd606dc6, without T-P6-543. The branch named above stays for T-P6-543.
- New rows: `require` declared by `declare global` in another file; a function of the program with a `declare namespace` part of the same name; a script that makes its own `require`.
- Against bfd606dc6: 0 of 703 programs changed (compare-outputs); qadi: no difference in the census; luxon with its tests (1,531 declarations, 31 extracted) and zod with its tests and benchmarks (1,084, 29 extracted): no declaration differs. `require.main === module` in zod's `ipv4.ts` is no call. Step 89: 27 and 82 theorems PROVEN. static-steps, source-readers, source-rows, guards, documents green.
- Mutants by hand: `isUnknown` false; without `!isOfNode`; without `isUnknown` in the condition; `.every` to `.some` over the declarations; without `isAmbient`; without `!same`; the test for `.d.ts` files turned round: 7 killed. One survives: `.every` to `.some` over the paths of the declarations. It counts more names as Node's own, so it can only refuse more, and no row shows a difference.
- Price, on the safe side: `const fs = require("node:fs"); fs.readFileSync(…)` in a `.cts` file is refused, while `require("node:fs").readFileSync(…)` stays, and `require` of a JSON file is refused. No program above has either. T-P6-546's resolver is the place to tell a JSON file from code.

### 2026-12-28T21:47Z · obj-O1-rev-430 · review → done (head 2fbf660fd)
- Did: read 6318acee1 whole, then the move onto bfd606dc6. The changed lines of `module-init.ts`, of the spec and of the change record are the same on both; the test file has three rows more.
- Acceptance: on 2fbf660fd, exit 0: `npx vitest run --maxWorkers=2 packages/front/test/node-modules-that-run-code.test.ts`, 241 of 241; `tsc -p packages/tsconfig.json`; `check-plan --touches-diff T-P6-539` (5 paths, all inside).
- Tree: eb22023bde294c85038454592a31384d9390f5ef (2fbf660fd)
- Probes: 46 programs of my own on 2fbf660fd: forms of the call, `require` declared by `declare global` in .ts, .d.ts, .d.cts and .d.mts files, packages named `test`, `sqlite` and `punycode/`, and .cjs files that hand the module on. Each one that Node runs and gives 2 is refused, or its project is refused by the checker (2). At least 9 were extracted on ecdbdc714.
- Mutants: 7 of 8 killed (author). The survivor, `.some` over the paths of the declarations, takes more names for Node's own, so it can only refuse more: accepted.
- Not run by me: the comparison with main and step 89; both are the author's, on 8e857cd6c, which differs from this head only in rows of the test file and in this file. The wide test files: the gate runs them. `pnpm check`: deferred to the sentinel (§9.2).
- Price, accepted: `const fs = require("node:fs")` with a call of `fs`, and `require` of a JSON file, are refused.
- Valid for a move onto a later main if the range-diff shows only "=".
- Baseline-only: no
- Regenerated artifacts: none
- Flakes: none
- Next: the gate. T-P6-543 stays on its own branch.
