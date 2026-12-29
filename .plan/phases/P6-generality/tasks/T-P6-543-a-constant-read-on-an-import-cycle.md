---
id: T-P6-543
title: "A constant read on an import cycle has no value yet, and Lean gives it one"
phase: P6
lane: front
status: review
owner: obj-O1
claimed_at: 2026-12-28T18:30Z
size: M
priority: critical-path
depends_on: [T-P6-539]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/callback-signatures.test.ts"
  - "packages/front/test/import-cycles.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/src/funs.ts"
  - "spec/changes/CCR-EL-543.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/cycle-a.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/cycle-b.ts"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-543
---

# T-P6-543 — A constant read on an import cycle has no value yet

> **Filed 2026-12-28T18:28Z under PROTOCOL §16** by obj-O1-rev-262, found with the option programs of T-P6-542.

## Goal
A constant whose initialiser reads another module's constant before that module gave it a value is refused, as within one module.

## Why
A false result on main, without a warning. With `"module": "commonjs"`:

```ts
// a.ts
import "./b"
export const a: number = 1
// b.ts
import { a } from "./a"
export const b: number = a
export const g = (): number => b
// m.ts
import { a } from "./a"
import { g } from "./b"
export const h = (): number => a - a + g()
```

Node gives `NaN` for `h()`: `b` is `undefined`, for `b.ts` runs before `a.ts` reaches its constant. All four declarations are translated, and Lean gives 1. As ES modules the same files do not load when `a.ts` is reached first (`ReferenceError: Cannot access 'a' before initialization`), and they are accepted as well.

`TSL-E502` refuses this within one module (T-OUT-18). `TSL-E511` refuses a cycle of the Lean imports, and the import of `a.ts` is not one: nothing of `a.ts` names `b.ts`. The comment at `packages/translate/src/funs.ts:263` says that a declaration of another module is never in a dead zone, which holds only without a cycle.

## Instructions
1. The cycle is one of the module graph as JavaScript loads it, side-effect imports, re-exports and refused declarations included; an import that is only of types is none, unless `verbatimModuleSyntax` keeps it.
2. Refuse a constant that reads a value of another module on such a cycle, directly or through a function that its initialiser calls. A read inside a function that runs later is no such read.
3. CommonJS and ES modules alike: the value is `undefined` in one, the load fails in the other.

## Acceptance criteria
- [x] The program above is refused, with both kinds of modules, a row each, red on main
- [x] A cycle whose constants read nothing of the other module is still accepted, a row
- [x] Nothing is newly refused in the fixtures and the libraries without a cause: counted
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T19:55Z · obj-O1 · claimed → review
- Did: `lower/load-order.ts` (new) finds, for each import cycle, what the code that runs at load reads of a module that can still be without its values, for every module as the entry. `lower/module-init.ts` refuses those declarations with the new code TSL-E249 and everything that names them with TSL-E217. A cycle is harmless as long as nothing at load reads such a value. EL-COMP-005 §2.1, EL-COMP-008, CCR-EL-542; the comment in `packages/translate/src/funs.ts`.
- Head: 198ee0e74 on branch `tsl/O1-import-cycles`, stacked on T-P6-539 and on e3b8025b2 of T-P6-522.
- Acceptance, on 198ee0e74: `static-steps`, `source-readers`, `source-rows`, `guards`, `spec-readers` of `scripts/gate.mjs` exit 0; 17 test files, 2644 passed: the rows of both tasks, the panic sweep, the module-state, diagnostics, hygiene and mutation scope tests and those that hold an import cycle.
- Acceptance, on bf00f3c46 (the one later commit adds rows and takes out a comparison that never decided): step 89 passes for both libraries, 27 and 82 theorems PROVEN.
- Rows: 135, a program with one kind of modules each, compiled by `tsc` and loaded in Node once from each of its files. Refused ones have an entry that gives another value or no program; free ones give one value from every entry. Each row also asks this rule alone, because another rule can refuse the same declaration first. One more test lets each call of the checker panic: no early read is hidden.
- Compared with main c89424e85, both tasks and T-P6-522 together. Of 703 programs one changed (on bf00f3c46): `packages/translate/test/fixtures/text-cast-to-a-tag`, where `first` in `cycle-a.ts` is `second` of `cycle-b.ts` and that is `first`. It loads from no entry. `first` and `second` were refused by the translator (TSL-E511) and are refused by the front end now (TSL-E249). Its tests are green. The 8 configurations of the libraries: 0 changed (on 198ee0e74). The census of qadi: the same file (on 1e971f9e0). No recording or golden changed.
- Price: nothing. Cycles at run time: luxon 17 modules, tempo 2, our own packages 73 in three cycles; qadi, zod, std-semver and compare-versions none. All our packages in one program: 730 of 6025 declarations extracted before and after, and no code changed (on 1e971f9e0, against T-P6-522).
- Probes: 74 mutants of `load-order.ts` by hand, 71 killed, one of them by never ending. Three stay: `declarations.length > 0` in `namesOnlyType` (a type-valid program has a declaration for each name it exports; without it the file would count as not loaded), `!this.cycle.has(file)` and `cycle.length < 2` (both only save work: what lies outside a cycle has run before, and a module alone has no other one to wait for).
- Flakes: none.
- Deviations: `pnpm check` is left to the sentinel (§9.2). `require` of a file goes by its path without the ending, every file that fits; T-P6-546 can make that exact.
- Open, for the rebase after gate 2: T-P6-538 admits checked JavaScript files, so cycles through `require` in them need rows; T-P6-523 speaks about the same circle of constants, and its row has to be looked at. The rule takes the file that the checker gives for an import; where Node loads another one, T-P6-546 refuses the program.

### 2026-12-28T20:05Z · obj-O1 · review
- Did: the change record is CCR-EL-543, for T-P6-545 had 542 first; one commit on top of 198ee0e74, nothing else in it.
- Next: main has a row of T-P6-303 in `callback-signatures.test.ts` for two constants of two modules that are each other's value, "extracted". They load from no entry and are TSL-E249 with this task; the row changes with the rebase after gate 2.

### 2026-12-29 obj-O1: joined with T-P6-461/497/498, 560 and 592, ready for review (a868d9042a7000864)

- One commit on T-P6-592. The single steps are the tag `obj-O1/543-steps`. Joined in `lower/module-init.ts`: the rules run up to four times now (with and without the keyed reads, with and without the belief in a type), so what is read too early is asked once and kept (`early`). It is not under a condition: the refusal is the same in each run. The message has the parts of T-P6-498 beside TSL-E249.
- **A fifth class**: under CommonJS a file of the cycle has run, and the file that reads it has no variable for it yet, because its `require` or import stands below the code. Node throws a ReferenceError, or another value arrives. Rows: "an import below the code", "without a cycle, a constant whose import stands below", and those next to them.
- **T-P6-303**: two constants of two modules that are each other's value load from no entry. The row in `callback-signatures.test.ts` says TSL-E249 in place of "extracted".
- **T-P6-523** speaks about the same circle of constants. This task refuses it before the translator sees it. **T-P6-538** (checked JavaScript) and **T-P6-546** (`require` by its exact path) are as the entry above says.
- `text-cast-to-a-tag`: `first` and `second` load from no entry. The front end refuses them, TSL-E249, where the translator did, TSL-E511. Its recording is made again on the last head.
