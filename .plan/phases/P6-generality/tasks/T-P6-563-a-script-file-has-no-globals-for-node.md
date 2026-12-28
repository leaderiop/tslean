---
id: T-P6-563
title: "What a file without import and export declares is global for the checker and local for Node: another file reads a value that is not there"
phase: P6
lane: front
status: claimed
owner: obj-O1-a091
claimed_at: 2026-12-28T20:33Z
size: S
priority: critical-path
depends_on: [T-P6-546]
human_gate: null
touches:
  - "packages/front/src/script-files.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/script-files.test.ts"
  - "packages/front/test/computed-key-of-a-class.test.ts"
  - "packages/front/test/support/computed-keys.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/changes/CCR-EL-563.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-563
---

# T-P6-563 — A script file has no globals for Node

> **Filed 2026-12-28T20:18Z under PROTOCOL §16** by obj-O6, a slice of O1. Found in the review of T-P6-546; seen on main at b0b7888be.

## Goal
A name in the program means the declaration that it has when the program runs.

## Why
TypeScript takes a file with no `import` and no `export` for a script, and what it declares is global in the whole program. Node runs each file as a module, so the name is local there.
```ts
// g.ts, named in files or include
const performance: { readonly timeOrigin: number } = { timeOrigin: 1 }
// a.ts
export const f = (): number => performance.timeOrigin
```
With `module: esnext`, `moduleResolution: bundler`, `lib: ["esnext"]` and `types: []`, `f` is extracted with 1. Node gives the time at which it was started.

| program (`module: esnext`, `bundler`) | today | Node |
| --- | --- | --- |
| `const performance = { timeOrigin: 1 }` in g.ts, read in a.ts | extracted, 1 | another number |
| `function btoa(x: number): number { return 1 }` in g.ts, called in a.ts | extracted, 1 | the text "NQ==" |
| `const G: number = 1` in g.ts, read in a.ts; also with `import "./g.ts"`, and `function G` by `/// <reference path>` | extracted, 1 | ReferenceError |
| each with `module: nodenext` and `"type": "module"` | TSL-E001 (TS2304) | as above |

With `moduleDetection: "legacy"` the rows of `G` are wrong with `nodenext` too.

## Instructions
1. Red first: the rows above, compared with Node.
2. One rule by what the program does, not by the option: a declaration of a source file that is a script, and that another file names. Decide between refusing at that name and refusing the project. A script whose declarations only it uses stays accepted.
3. Look at what else a script gives the others: an interface or a type (no value, harmless), a namespace, an enum, a class, `declare global` in a module, two scripts, and a name that stands in the library too. `var` and `function` of a script are properties of `globalThis` for the checker.
4. A bundler or a `<script>` in a page can make one scope of the files. If that is to be accepted, it is accepted in words, in an entry of the report.

## Acceptance criteria
- [ ] No row gives a result that Node does not give
- [ ] Declaration files (`declare const G: number`) are read as before
- [ ] How many of our fixture projects and libraries hold a script whose declarations another file names: counted, in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
