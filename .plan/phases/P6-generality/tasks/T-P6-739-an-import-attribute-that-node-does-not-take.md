---
id: T-P6-739
title: "An import attribute that Node does not take refuses the project"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-30T22:33Z
size: S
priority: normal
depends_on: [T-P6-685]
human_gate: null
touches:
  - "packages/front/src/imported-files.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "docs/unsupported-features.md"
  - "packages/front/test/imported-files.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-739.md"
  - "packages/front/test/silenced-errors.test.ts"
  - "packages/front/test/support/ended-checker.ts"
  - "packages/front/test/ended-checker.test.ts"
ccr: CCR-EL-739
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P6-739 — An import attribute that Node does not take

> **Filed 2026-12-30 under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order. Found by the census of T-P6-685: the only one of its programs that Node does not load and of which the report says nothing.

## Goal
An `import`, `export … from` or `import()` with an attribute that Node does not take for that file refuses the project, with the place and what Node says. The source shows it, so no assumption stands for it.

## Why
`import { v } from "./b.ts" with { type: "json" }` and `with { foo: "bar" }` are accepted without an entry. TypeScript reports nothing. Node 26.13.0 loads nothing of the file. Each run on 2026-12-30:

| Import | Node |
| --- | --- |
| `./d.json` with `type: "json"`, also in `export … from`, `export *` and `import()` | runs |
| `./d.json` without an attribute, or with an empty `with {}` | ERR_IMPORT_ATTRIBUTE_MISSING |
| a JavaScript file or `node:fs` with `type: "json"` | ERR_IMPORT_ATTRIBUTE_TYPE_INCOMPATIBLE |
| any file with another key (`foo`, `resolution-mode`), or with the type `css`, `text`, `bytes`, `wasm`, `javascript` | ERR_IMPORT_ATTRIBUTE_UNSUPPORTED |
| a JavaScript file with an empty `with {}`, `import(x, {})`, `import(x, undefined)` | runs |
| `import type … with { "resolution-mode": "import" }`, or with any other attribute | runs (dropped) |
| a `.ts` file with `type: "json"` | runs when Node strips the types; the compiled file is JavaScript, where it does not |

## Instructions
1. The rule asks what kind of file Node loads, which `packages/front/src/imported-files.ts` knows already, and refuses every attribute that is not `type: "json"` at a JSON file.
2. An import of JSON without the attribute throws in an ES module; in a CommonJS file `require` takes it. Say what we do with each.
3. `import()` with a second argument that is not a literal: say what is known of it.
4. The price on the programs of `compare-outputs`.

## Acceptance criteria
- [x] Each line of the table has a row, run in Node, as `import`, `export … from` and `import()`
- [x] The price is written down
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T21:58Z · obj-O9 · filed
- Taken after T-P6-685, by obj-O9.

### 2026-12-30T22:33Z · obj-O9 · todo → claimed
- Branch `tsl/T-P6-739`, on the head of T-P6-685 (a1b0eb0b4), whose code it follows.

### 2026-12-31T00:07Z · obj-O9 · claimed → review
- Head: ea661168d on `tsl/T-P6-739`, on the head of T-P6-685, whose code it follows. No false theorem is involved: Node loads nothing of such a file, and the report did not say so.
- **The rule** (`wrongAttribute` in `packages/front/src/imported-files.ts`, new code `TSL-E014`): an `import` or an `export … from` that is not of a type has an attribute that is not `type: "json"`, or has that one and the file is known not to be JSON. It reads the source and the file that Node loads, and no setting.
- **Instruction 2**, JSON without the attribute: nothing new. A JSON file in the program is refused itself (`TSL-E242`), with the attribute or without; a row holds it.
- **Instruction 3**, `import()`: no refusal of the project. What calls it is refused already (`TSL-E213`), with an attribute, with attributes that a name holds, and without one; the rest of the file does not wait for it. Four rows, each with what Node does.
- **More refused than must be:** an attribute that a bundler takes (`type: "css"`), as the coordinator decided; an import that TypeScript drops because nothing uses it; and an import in a file that becomes CommonJS, where TypeScript reports the attribute itself.
- `assert { … }` in the place of `with` is TS2880, which a comment does not silence.
- **The rows of an ended checker** (own commit, `packages/front/test/support/ended-checker.ts`): the fixed 50 ms after a signal are gone. The helper asks `/proc` until the process has ended (SIGHUP, SIGKILL), or has dealt with the signal and has ended ahead of the second question after it (SIGTERM, SIGINT); after 60 s it is an error. **Shown under load:** on a processor that three counting programs keep busy, with the TypeScript process in the lowest scheduling class, the 18 rows had one red before (the row of SIGINT, "has no result") and none after. 15 counting programs without that class made no row red in the one run I let finish. Without `/proc` the 50 ms stay.
- The recording d7d07e06 (T-P6-732's fixture under T-P6-685's note) is landing place 1's commit 8121717e4, picked unchanged.
- **After the review** (e7ed5d1c8, ea661168d): an attribute whose name is given twice is refused with `TSL-E014`, as JavaScript takes it once; and the JSON file of a package that a static import names without `type: "json"` gets a line in `a:files.1` that names the file and says that Node itself does not load it. Not for a `require`, an import that becomes one, an `import()`, or the project's own JSON file; a row for each.
- **Ran on ea661168d:** `imported-files.test.ts` 114 of 114; `static-steps`, `source-readers`, `source-rows`, `guards` and `check-gate-readers.mjs --any --since 0` exit 0; `record-tsir --check` 581 recordings as they are. On 30ade9c41, before the two commits after the review, 2,314 of 2,314 tests of the front files that read imports, settings or codes, with `lower-panic*`, `deep-types-cost` and `construct-coverage`. Those three run again on ea661168d while this is written; a red one comes as a message to the reviewer and the landing place.
- **Price:** `compare-outputs` 990c69491 to ea661168d: 0 of 772 programs changed (outcome 0, TSIR 0, Lean 0).
- **Mutants by hand:** each one of the rule was killed. Of the last seven, on the two repairs after the review, three lived at first (static lost, `require` too, own file too); the rows of ea661168d kill them.
- Spec: the row of `TSL-E014`, CCR-EL-739. Whole suites: in the gate. Flakes: none.

### 2026-12-31T00:08Z · obj-O1-rev-262 · review → done
- Reviewed: ea661168d on `tsl/T-P6-739`. **Approved.** No code of mine is on the branch.
- **Tried in Node 26.13.0 against the extraction,** about 35 forms of an import: each attribute of the table, an attribute given twice, an empty `with {}`, `export … from`, `export *`, `import()`, `require`, an import of a type, the JSON file of a package and the project's own one. The two that the first head accepted without a word are repaired: the attribute given twice is `TSL-E014`, and a package's JSON file that a static import names without the attribute has a line in `a:files.1` that names the file and says that Node itself does not load it.
- More is refused than must be in the three cases that the handoff names. Each is a refusal and none a wrong statement.
- **Ran:** `imported-files`, `ended-checker` and `silenced-errors`, 324 of 324 green on e7ed5d1c8. After it only `imported-files.test.ts` changed; that file 114 of 114 on ea661168d. `static-steps`, `guards`, `source-readers` and `source-rows` exit 0 on ea661168d.
- **Taken from the author, not run by me:** the 581 recordings as they are, the price (0 of 772 programs changed) and the mutants. `lower-panic*`, `deep-types-cost` and `construct-coverage` were green on 30ade9c41; their run on the head had not ended when this was written.
- Whole suites: in the gate.
