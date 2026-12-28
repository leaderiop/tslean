---
id: T-P6-539
title: "`require(\"./a.ts\").S.v = 2` writes the state of another file and nobody sees it: `read` is extracted with 1, and Node reads 2"
phase: P6
lane: front
status: claimed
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
- [ ] Each form above is refused, and the message names the place
- [ ] `require` of a harmless module of Node stays as it is. That of a package counts: the checker resolves no name in a `require`, and the name of the project or a linked folder is a file of the program (changed by obj-O1 while building; T-P6-521 can tell them apart by where the file lies)
- [ ] Each changed recording, golden and census number has a cause
- [ ] Hand-applied mutants of each new branch are killed
- [ ] Step 89 green for both libraries
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
