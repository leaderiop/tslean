---
id: T-P6-679
title: "A name that is declared twice in one scope is refused, also where the source silences TypeScript's error"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-30T01:12Z
size: M
priority: critical-path
depends_on: [T-P6-554, T-P6-640]
human_gate: null
touches:
  - "packages/front/test/support/refusal-projects.ts"
  - "docs/unsupported-features.md"
  - "packages/front/test/deep-types-cost.test.ts"
  - "tests/import-layers.test.ts"
  - "packages/front/src/declared-twice.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/declared-twice.test.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-declared-twice/**"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/changes/CCR-EL-679.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-679
---

# T-P6-679 — A name declared twice

> **Filed and claimed 2026-12-30 under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order; found by T-P6-311.

## Goal
A program in which one scope declares a name twice, in a way that TypeScript rejects, is refused with a code and both places, whatever silences the error.

## Why
**A false PROVEN**, run on main at 85a170bea:

```ts
// b.ts: export const a = 1
// @ts-ignore
import { a } from "./b.ts"
// @ts-ignore
const a = 2
export function f(): number { return a }
```

`verify` proves that `f` answers 1. Node answers 2 on what `tsc` writes, for it drops the import. The same holds for a function.

Of 63 other forms, each in both module kinds at 0f9ebd05b: two constants, functions, classes, methods, getters or default exports end in an internal error ("names two declarations (T-P6-35)"). A parameter or a local declared twice is accepted, though Node cannot load the file.

## Instructions (coordinator, 2026-12-30)
1. One rule, turned round: a name with more than one declaration in one scope is refused, unless the pair is on a short list of forms that TypeScript allows (overloads with one body, merged interfaces, a type beside a value, a getter with its setter, …). It reads the declarations and not the diagnostic.
2. An import is a declaration of its name. A program that Node cannot load is refused too, with that reason. Two types of one name and an object key given twice are refused as well, unless their meaning is proven.
3. Which other silenced errors change what the emitted program does, or what a name means? File what is found; this task does not grow.

## Acceptance criteria
- [ ] The program above is refused, red before; a row for each form of the list, with what Node does
- [ ] Every pair of kinds of declaration in every scope, compared with what TypeScript says of it
- [ ] The price on the programs of `compare-outputs`
- [ ] The answer to instruction 3 is in the handoff
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T01:12Z · obj-O9 · filed → in-progress
- Branch `tsl/T-P6-679` on 0f9ebd05b (T-P6-640 with T-P6-554), as the coordinator said. Reviewer: a16a6959638695214.

### 2026-12-30T02:03Z · obj-O9 · in-progress → review
- Head: ca4d7c522 on `tsl/T-P6-679`, three commits on 0f9ebd05b. CCR-EL-679, new code `TSL-E012`.
- **The rule** (`packages/front/src/declared-twice.ts`) reads the declarations of every scope and not the diagnostic. Two of one name refuse the project with both places, unless the pair is on the list of forms that TypeScript makes one thing of. An import declares its name; two types of one name and an object key given twice are refused too. It runs only when TypeScript reports no error.
- **Compared with TypeScript**: about 6,900 generated programs, each pair of declarations in each scope. It refuses what TypeScript refuses, and block and catch forms for which JavaScript has an error and TypeScript has none.
- **Not refused though TypeScript has an error**, listed in the test: a function or a signature beside a `declare class`, where one of the two is exported or both are; one `var` written twice of which one is exported; a default interface beside a default expression. Node runs the one that there is.
- **Not covered**: one name in two files that TypeScript merges (`declare global`, a module augmentation).
- **Rows with Node's answer**: 57 programs, all under `@ts-ignore`.
- **Price**: 0 of 747 programs change (0f9ebd05b → e90c18a46; the commit after it renames a field). The first price showed one, a fault of the rule: `"\uFEFFa"` beside `a` was taken for one key, since the API drops the mark. It is read exactly now, with a row.
- **Mutants by hand**: 38, then 13 on what was repaired. One lives: what an import brings of which nothing is known counts as a value and a type; no program was found that reaches it.
- **Instruction 3**: two finds are a task of their own. T-P6-682, a write to the name of a function (a false PROVEN). T-P6-685, one form that fails the Lean build and about ten that Node does not load.
- **Checks**: `source-readers`, `source-rows`, `static-steps` 0 at e90c18a46, `guards` 0 at ca4d7c522; the test files of the touched files pass.
- Whole suites: in the gate. This task cannot be `done` before T-P6-640 and T-P6-554 are on main.

### 2026-12-30T02:47Z · obj-O9 · note
- a16a6959638695214 read ca4d7c522 and approves it in content. It ran 13 functions whose names are merged across two files, extracted and then in Lean against Node, and saw no false result; classes, enums and functions merged so are refused by other rules and are untested. The gap stays in the rule: next move, a row for each merged pair in two files when T-P6-685 is built.
- Six rows of `long-programs.test.ts` are red at 83cbe2bd0 (T-P6-640 with T-P6-554) and here with the same numbers, so this task adds nothing to them. obj-O7 repairs them.

### 2026-12-30T13:01Z · obj-O9 · note, the head on the next round
- Head: b4596be86 on T-P6-556's b21b3c7ac. The range-diff has only "=".
- **Checks at b4596be86**: goldens and 560 recordings are what the front end gives; 757 tests of the touched files, `front-hygiene` and `long-programs` pass, so the red rows named above are repaired by T-P6-686; the four cheap gates 0. Whole suites: in the gate.

### 2026-12-30T16:27Z · obj-O1-rev-262 · review → done
- **Did:** approved. I read the change before and tried 13 functions (note of 02:47Z). New since then is one commit, read: `declared-twice.ts` has a layer in `import-layers.test.ts`, and the reader of a literal is imported from the file that T-P6-371 moved it to.
- **The gap of the note of 02:47Z stays open** in T-P6-685: a row for each pair of names merged across two files.
- **Run by me on 3a7825b6b, the top of T-P6-311, 556, 679 and 682, for all four:** their eight touched test files, `recorded-tsir`, `record-tsir` and `recorded-tsir-shares`, 445 of 445; `static-steps`, `guards`, `source-readers`, `source-rows`: 0.
- **Not run by me:** `pnpm check`, `record-tsir --check`. Whole suites: in the gate.
- **It is built on T-P6-371, 663 and 672,** and lands with them or after them. The generated files are checked again on the joined head.
- **Valid for:** d0f45f5c8, and a move of it whose range-diff shows only "=" outside of generated files.

### 2026-12-30T17:45Z · obj-O1-rev-262 · repairs on the landing round, approved
- **Red on the join of place 2, and not run in my review:** `lower-panic-fixtures`, `deep-types-cost` and `construct-coverage`. No verdict was wrong, and nothing in `src/` has changed.
- **4e6a85953, 5c1c7c727, 5dba7308f:** the seven questions to the checker in `declared-twice.ts` stand in `UNREACHED`, although a program reaches them. That is right: they are asked while the project is opened, a panic there refuses all of it, and the sweep counts that as a failure. A row of its own puts a panic at each, once and recurring, and is red for a new question in that file that `panic-declared-twice` does not reach. The row of T-P6-321 counted its reads from 1 instead of 0; repaired.
- **dce50db48:** the search visits each node of a type that is written out in full, once. The names are in the list of the cost row, each with a limit for each node.
- **bc51f67a0:** a program that is refused with TSL-E012, and its place in `docs/unsupported-features.md`.
- **Run by me:** `static-steps`, `guards`, `source-readers`, `source-rows` 0 on 5dba7308f and on 9e6311ea3; `deep-types-cost` 9 of 9 on dce50db48; `construct-coverage` and `run-generators` 17 of 17 on 9e6311ea3. By the author: both sweep files in full, 304 of 304, on 5dba7308f, and three deliberate mistakes against the new limits, all found.
