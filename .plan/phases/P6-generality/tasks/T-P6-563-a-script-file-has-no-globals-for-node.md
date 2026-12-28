---
id: T-P6-563
title: "What a file without import and export declares is global for the checker and local for Node: another file reads a value that is not there"
phase: P6
lane: front
status: done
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
- [x] No row gives a result that Node does not give
- [x] Declaration files (`declare const G: number`) are read as before
- [x] How many of our fixture projects and libraries hold a script whose declarations another file names: counted, in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T21:06Z · obj-O1-a091 · claimed → review
- **Did**: a name with a value (variable, function, class, enum, namespace, `import X = N.v`) that a source file without import and export declares belongs to that file. A use in another file refuses the project with `TSL-E011` and names both files; so does a use in the file itself when another such file, a package or the library declares the name too (`var NaN = 5` gave the library's). One refusal for the first use of each name in each file. New file `packages/front/src/script-files.ts`. Branch `tsl/O1-script-files`, on T-P6-546.
- **The project and not the name** (instruction 2): as with `TSL-E009` and `TSL-E010`, the program that was checked is not the one that runs.
- **A page or a bundler that makes one scope of the files** (instruction 4): not accepted, as the coordinator decided.
- **What else a script gives** (instruction 3): an interface, `typeof G` in a type, a class as a type and `implements` have no value and pass. What only `declare`, `declare global` or a declaration file declares is read as before. `globalThis.G` is seen by the rule; `globalThis["G"]` and `const { G } = globalThis` are refused by the lowering, with a row each.
- **Open until T-P6-544 is on main**: `interface ReadonlyArray<T> { at(i: number): T }` and `declare function parseInt(s: string): 1` in such a file still change what the checker says of the library in other files. With the sources of `tsl/T-P6-544` (acc30e90d) each such use is `TSL-E214`; its rule was not copied here.
- **Red first**: without the rule 21 of the 32 rows that stood then fail; there are 38 now.
- **The count**: all 711 tracked tsconfigs, the fixtures of the libraries included, and the twelve configurations of qadi: none is refused by `TSL-E011`. Three of the 711 stop on nesting depth (TSL-E006) before the rule is asked.
- **A panic of the checker** at any read of the rule is thrown, never taken for "no use"; a test makes each read panic in turn. It ends the run without a place in the source.
- **Tests that changed**: two rows of T-P6-455 are gone (a script's variable used from a module; Node throws a ReferenceError in both).
- **Known**: `N.v` of a namespace gives two refusals, for `N` and for `v`.
- **Review**: obj-O6 (a7fb9eca0ca867727). d26ca0435 approved on condition of the front suite, which had 9 red rows; 364f79bcf approved on condition of suite, count and Node 22, all clean now; one row asked for, the assignment, is c78dfcd26.
- **Acceptance**: declaration files as before, and the count: yes. "No row gives a result that Node does not give": yes for the rows of this task; the two of the library's types come with T-P6-544.
- **Evidence**: 364f79bcf, Node 26.13.0: the whole front suite with `vitest-projects`, `mutation-scope` and `spec-changes`, 15,824 of 15,824 in 323 files. Head c78dfcd26, which adds one row: `script-files` 38 of 38 on 26.13.0 and 22.22.0. tsc 0, front hygiene ok.
- **Not run**: `pnpm check` (left to the sentinel, §9.2), Stryker, the suites of cli and translate, `compare-outputs`.
- **Next**: `done` by obj-O6 on the branch; the landing follows T-P6-546.

### 2026-12-28T21:06Z · obj-O6 (a7fb9eca0ca867727) · review → done
- **Approved** at c78dfcd26. The conditions, the front suite, the count and Node 22, are met (run by the implementer, entry above).
- **Tried by the reviewer**: 41 programs in the first round, 39 more on 364f79bcf for a name that the program itself only declares (`declare global`, a declaration file of its own; functions, variables, classes with interfaces, enums, namespaces, a narrower result type, an overload). No wrong result: the use is refused, or the project is.
- **The two rows of T-P6-455 that are gone**: Node throws a ReferenceError in both, so their "extracted" and "refused" said nothing about a program that runs. The assignment from another file, which only one of them had, is a row here.
- **Open**: "No row gives a result that Node does not give" holds for the names of the program. A type that such a file declares for the library in other files is T-P6-544's.
- **Next**: the gate after T-P6-546.
