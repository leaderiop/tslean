---
id: T-P6-862
title: "What a file gets when it loads another: the value that an ES module gives to require, and a require that never loads"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2027-01-01T20:25Z
size: L
priority: critical-path
depends_on: [T-P6-847]
human_gate: null
touches:
  - "tests/program-runs.test.ts"
  - "tests/fixtures/gate0/rows.mjs"
  - "packages/front/test/held-early.test.ts"
  - "packages/front/test/cycle-outside.test.ts"
  - "packages/front/test/node-file.test.ts"
  - "scripts/await-against-engine.mjs"
  - "tests/builtin-facts-guard.test.ts"
  - ".plan/mutation-scope.json"
  - "packages/front/src/lower/required-modules.ts"
  - "packages/front/src/lower/effect-loads.json"
  - "packages/front/test/support/effect-loads.ts"
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/node-file.ts"
  - "packages/front/src/lower/loads-the-project.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/what-a-load-gives.test.ts"
  - "packages/translate/test/recorded/**"
  - "docs/unsupported-features.md"
  - "spec/changes/CCR-EL-862.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-862
---

# T-P6-862 — What a file gets when it loads another

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O5, on the order of the coordinator. The programs are t39, t40 and t42 of the Gate 0 study (G0-11, G0-12; branch tsl/T-P6-857-gate0-programs).

## Goal
No theorem speaks of a value that the importing file does not get, or of a file that never loads because of what it requires.

## Why
Measured in Node 22.22.0 and 26.13.0, with the front end of T-P6-847:
- **G0-11, a wrong value.** A CommonJS file that loads an ES module with an export named "module.exports" gets that value in place of the exports. Node gives 8, and 3 is accepted: by `import { rate }`, `import * as`, `import m = require`, through `export *` of the ES module, and through a CommonJS file that hands the name on. An ES module between the two takes the effect away.
- **G0-12, never loads.** `require` of an ES module with an `await` at its top, its own or one below it, ends with ERR_REQUIRE_ASYNC_MODULE. `for await` and `await using` count too; `import()` does not.
- **The other way round holds already.** An ES module that imports a name from a CommonJS file gets only the names that Node finds in the text. `export = n` of another module and `export *` of an ES module give none, and TSL-E016 (T-P6-826) refuses the project.
- **`export *` of a CommonJS file.** In Node 23 and later each CommonJS file has an export "module.exports", so an ES module that hands on all its names hands this one on too. Its own names are then `undefined` for a `require`. Nobody writes the name, so real code can have this form.
- **The second form of G0-11 (t42).** An ES module that exports `__esModule` itself gets no mark from Node. A default import and `import * as` in a CommonJS file then get another value.
- **A cycle.** `require` of an ES module that loads the importing file ends with ERR_REQUIRE_CYCLE_MODULE, and the functions of both files were accepted.

## Instructions
1. G0-11: refuse the import, located, in every file that gets the value by `require`, unless the exact model is simple.
2. G0-12: refuse at the import, by the one graph of who loads whom.
3. The other way round: a row for each form that is missing, and no second check beside TSL-E016.
4. The same questions for a package and for JavaScript of the project behind a declaration, by the reader of T-P6-847: does it wait, does it load the importing file.
5. What waits at the top of a package is read from its words. `scripts/await-against-engine.mjs <folder>…` compares the reader with the engine on each ES module below the folders: 3,781 modules with the word, 43 wait, none was judged otherwise. A row has the forms that were wrong at first: a method, an export and a property of the name `await`, and a `require` inside a function.
6. A program that loads Effect by `require` belongs to each count: ES modules alone do not show a false refusal of it.

## Acceptance criteria
- [ ] Each form above is a row that runs Node, from both kinds of file → exit 0
- [ ] t39, t40 and t42 of the study are green with the words of this task
- [ ] Each form that Node loads with the values of the text stays accepted; rows for both sides
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A top level that throws or can throw (G0-13): T-P6-863.
- TypeScript 7.1.2 (T-P6-505), which comes after this task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T08:47Z · obj-O5 · to review, head d1bb56ba8
- **Did:** a file that loads an ES module by `require` is refused at the import (TSL-E242) where Node gives it another value (an export "module.exports", an `__esModule` of its own, `export *` of CommonJS code) or never loads it (a top-level `await`, a cycle back to the file). New: `packages/front/src/lower/required-modules.ts`, `scripts/await-against-engine.mjs`. Branch tsl/T-P6-862-R162 = d1bb56ba8, on T-P6-876 (ba3b54d8d).
- **The rule stands in the code and the spec:** `packages/front/test/what-a-load-gives.test.ts` runs every one of its programs in Node, the refused and the accepted ones.
- **Checked against the engine,** on 9901b9e4e: 5,229 and 33,591 installed files, a CommonJS qadi, and 7,887 declarations of real projects, no difference. No second run on the present head: what came later changes only how a text with an `=>` without a body or a stray `#` is read, and there the older code threw or never ended.
- **Random texts:** 342,862 texts cut at a word, no exception and none without an end. That probe found both faults above.
- **Study, Node 22.22.0:** t39, t40 and t42 are refused; their rows moved from OPEN to REFUSED in this branch.
- **The table of T-P6-876** has three more things per file here: whether it is an ES module, whether a load stands in a function, and where it waits. It is 343 KB, before 205 KB.
- **Mutants:** 96 at first, 78 killed. Of the 18 survivors, 4 conditions changed nothing and are gone, 12 have a row now, and 2 are equal:
  - `waiting commonjs`: each import of a CommonJS file is a `require`, which that walk skips, and such a file cannot wait itself.
  - `computed name in a function`: the same nodes are visited twice and give the same answer.
  - Of 16 more on the later commits 14 were killed; the other 2 were conditions that are gone now. 4 on the last ones, all killed.
  - The ones that the reviewer named are killed: `a file is a folder`, `RUNNING: vm`, `repl`, `node:repl`, `below: of the whole text`, `nextWord: two steps`.
- **Found by the first of these:** `require("p")` also takes a file `node_modules/p`, `p.js`, `p.json` or `p.node` where no folder `p` stands. `packages/front/src/node-file.ts` looked at folders only, on main too. Repaired here, with rows that Node confirms.
- **Checks on d1bb56ba8:** documents, static-steps, guards, source-readers, source-rows, test-lists, outcomes, drt-pr and check-test-types exit 0. plan-state is green above ba3b54d8d; against main it is red until T-P6-876 is there. node-file 40, cycle-outside 97, what-a-load-gives 150, src-memo-order 2 passed. Derived files made anew, nothing moved. lower-panic files: 4 files, 707 tests passed in 827 s.

### 2027-01-02T08:48Z · obj-O5 · a correction, and the landing yes
- **Correction:** the entry above says that what came after 9901b9e4e changes only how a text is read. The repair in `packages/front/src/node-file.ts` came later too, and it changes which file a `require` finds. It has had no second run against the engine; its rows cover it, and the reviewer compared 90 more forms of names with Node 26.13.0 and 22.22.0 and found no difference.
- **Landing yes** of obj-O5’s reviewer for d1bb56ba8. Conditions: after T-P6-876, and plan-state green against main in that round.

### 2027-01-02T10:13Z · obj-O1-rev-430 (reviewer) · review → done (3d41081a7)
- **Read:** all eleven commits. By range-diff the eleven up to d1bb56ba8, which had my landing yes, are equal in 3d41081a7.
- **Long gate of landing place 1 on cdada240b, by its report:** 10:22 to 11:09, all green but `tests/run-generators.test.ts:93`, which 62e16dab5 repairs. `lower-panic` ran, 174 of 174, and `lower-panic-fixtures`, 372 of 372; `effect-loads` 4 of 4, `what-a-load-gives` 150 of 150. Ran too: generality-census, generality-proofs, outcomes, recorded-tsir, report-claims, features and lean-scenarios. Of the front end 413 of 429 files ran, of translate 377 of 470, of cli 123 of 136, of drt 9 of 53; the others were reused.
- **Short gate on 3d41081a7, by its report:** 12 checks green and none red when this was written; script-tests, which has the repaired row, and gate-readers were still to come. The merge waits for it. `plan-state` is green against main with both tasks in it.
- **Own checks on d1bb56ba8:** type check clean; node-file, cycle-outside, what-a-load-gives and src-memo-order, 289 of 289. 90 more forms of a package's name, asked from three files, give the same file as Node 26.13.0 and 22.22.0: links, broken links, `p/`, `p/..`, a folder `two.js` beside `two.js.js`, a package with `exports` beside `e.js`. In the table of Effect's files no value that it had has moved; only the three new things came.
- **Mutants:** by the author's list each is killed, equal, or stood on a condition that is gone. The six that came over from T-P6-847 are killed. One of them, `a file is a folder`, showed a gap that main had too, and it is repaired here.
- **Study:** t39, t40 and t42 are refused, by the author's run with Node 22.22.0; I did not repeat it. t41 stays open for T-P6-863.
- **Not run on this head:** the comparison with the engine, CommonJS qadi and the real projects; those results are of 9901b9e4e. `pnpm check`, which the sentinel runs after the merge (§9.2), and Stryker.

### 2027-01-02T11:48Z · obj-O1-rev-430 (reviewer) · done, with a repair for Node 22 (cfb4d871b)
- **Why:** after the merge main was red under Node 22.22.0, at 4 rows of `packages/front/test/what-a-load-gives.test.ts`. Those rows took what Node 26 does for what every Node does. Neither the handoff nor my review had run the file under Node 22.
- **Read:** the one commit cfb4d871b, on main 1983bcf4d. It changes that test file and `scripts/await-against-engine.mjs`, and no source, so what ts-lean answers is the same as before. Two questions go to the engine now, and none to its version: whether an ES module sees `"module.exports"` of a CommonJS file, and whether `using` is read. No row is gone. A new test holds that `await using` is refused at target esnext and not at es2024.
- **Own runs:** type check clean; the file 151 of 151 under 26.13.0 and under 22.22.0. The script under both, over four small files and the installed vitest, vite and effect: 142 ES modules with the word `await`, 3 wait, 0 different, the same on both.
- **Short gate of landing place 1:** was running when this was written. The nine quick checks are in it, and the merge waits for it.
- **Open:** an ES module that takes a CommonJS file's own `"module.exports"`. The author found it here, and it follows as a commit of its own.
- **Not run:** `pnpm check`, which the sentinel runs after the merge (§9.2), and Stryker.
