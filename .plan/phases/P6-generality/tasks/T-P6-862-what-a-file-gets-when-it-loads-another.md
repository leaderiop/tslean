---
id: T-P6-862
title: "What a file gets when it loads another: the value that an ES module gives to require, a require that never loads, and a top level that throws or can throw"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-01T20:25Z
size: L
priority: critical-path
depends_on: [T-P6-847]
human_gate: null
touches:
  - "packages/front/src/unlinked-names.ts"
  - "packages/front/src/lower/failing-load.ts"
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/lower/loads-the-project.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/failing-load.test.ts"
  - "packages/front/test/unlinked-names.test.ts"
  - "packages/front/test/what-a-load-gives.test.ts"
  - "packages/translate/test/recorded/**"
  - "docs/unsupported-features.md"
  - "spec/changes/CCR-EL-862.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-862
---

# T-P6-862 — What a file gets when it loads another

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O5, on the order of the coordinator. The programs are t39, t40 and t41 of the Gate 0 study (G0-11, G0-12, G0-13; branch tsl/T-P6-857-gate0-programs).

## Goal
No theorem speaks of a value that the importing file does not get, or of a file that never loads; and where a load can fail at a line that the model does not run, each theorem that rests on it says so.

## Why
Measured in Node 22.22.0 and 26.13.0, with the front end of T-P6-847:
- **G0-11, a wrong value.** A CommonJS file that loads an ES module with an export named "module.exports" gets that value in place of the exports. Node gives 8, and 3 is accepted: by `import { rate }`, `import * as`, `import m = require`, through `export *` of the ES module, and through a CommonJS file that hands the name on. An ES module between the two takes the effect away.
- **G0-12, never loads.** `require` of an ES module with an `await` at its top, its own or one below it, ends with ERR_REQUIRE_ASYNC_MODULE. `for await` and `await using` count too; `import()` does not.
- **The other way round.** An ES module that imports a name from a CommonJS file gets only the names that Node finds in the text. `export = n` of another module and `export *` of an ES module give none: the import ends with a SyntaxError, and the function is accepted.
- **G0-13, uneven.** A `throw` at the top refuses the whole file. `export const r = BigInt("x")` and a rejected `await` refuse only `r`; the functions beside it, and those of each file that imports it, are PROVEN.

## Instructions
1. G0-11: refuse the import, located, in every file that gets the value by `require`, unless the exact model is simple.
2. G0-12: refuse at the import, by the one graph of who loads whom.
3. The names of a CommonJS file for an ES module: refuse those that Node does not find, in the check that exists for names without a value.
4. Where the top level of a file, or of one that it surely loads, surely throws, nothing of the file is proven.
5. Where something at the top that could throw was not read or was refused, each theorem that rests on that load has one located entry, short on screen. Where everything at the top is known to end normally, there is none.
6. Count first, over the corpus, qadi and the outside projects, how many theorems get that entry. If most of them do, the coordinator decides before the words are built.

## Acceptance criteria
- [ ] Each form above is a row that runs Node, from both kinds of file → exit 0
- [ ] t39, t40 and t41 of the study are green with the words of this task
- [ ] The count of instruction 6 stands in the handoff
- [ ] No program whose load is known to end normally gets the entry; rows for both sides
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- TypeScript 7.1.2 (T-P6-505), which comes after this task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
