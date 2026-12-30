---
id: T-P6-687
title: "The report says that a file without import and export is taken as a module of its own, where one scope could change a claim"
phase: P6
lane: front
status: review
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
  - "packages/front/src/lower/built-in-unshown.ts"
  - "packages/front/test/script-files.test.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/test/counted-assumption-owner.test.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-687.md"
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
3 of the 747 programs of `compare-outputs` get the entry (c4b5ca66f → f0136b989; TSIR alone, no outcome and no Lean text changes): `library-container-names/class`, `merged-enum-refused-part` and `refused-enum-member-names/tsconfig.panic.json`, each with two such files. A fourth one with two, `expression-chain-depth/loader`, is refused before.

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
