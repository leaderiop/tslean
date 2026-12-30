---
id: T-P6-721
title: "An eval whose text only reads a name does not refuse the functions of its file"
phase: P6
lane: front
status: review
owner: obj-O9
claimed_at: 2026-12-30T20:22Z
size: S
priority: normal
depends_on: [T-P6-682, T-P6-687]
human_gate: null
touches:
  - "packages/front/src/lower/written-names.ts"
  - "packages/front/test/written-name.test.ts"
  - "packages/front/test/exports-object.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-721.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-721
---

# T-P6-721 — An eval that only reads

> **Filed 2026-12-30T18:52Z under PROTOCOL §16** (O9) by landing-2, on the coordinator's order. For obj-O9, the author of T-P6-682.

## Goal
`eval("n")` in one function refuses that function, and the other functions of the file stay in the program, where that is shown to be safe.

## Why
Since T-P6-682 (`TSL-E253`) a direct `eval` makes the name of each function and class of its file one that can be written. Only a text that names nothing is exempt (`inertEvalCall`). On 2026-12-30 this turned a row of `packages/cli/test/pipeline.test.ts` red: its program had `eval("n")`, and every function of the file was refused. The rule refuses too much there, which is safe. So the landing changed the test and not the rule.

## Scope
1. Say which texts write nothing and hand out nothing by which other code can write a name of the program.
2. Exempt those and no others. What cannot be shown stays refused.

## What applies
- **A wrong exemption is a false theorem.** This is a change of a safety rule and gets the full review, not one during a landing.
- A text that only reads can still hand something out. Each of these needs an answer, for an ES module and for a file compiled to CommonJS: `module`, `exports`, `require`, `arguments`, `globalThis`, a function or a class of the program, an object of the program, and a name with a getter.
- The author's first trial (2026-12-30) accepted nothing false in an ES module. In a CommonJS file `eval("module")` reaches the exports, and there the readers were refused by the rule on module state (`TSL-E244`). That was a trial and no proof.

## Acceptance criteria
- [x] A row for each name above, in both module forms: refused, or accepted with the reason.
- [x] Programs that write through what such a text handed out, run in Node: none of their theorems is false.
- [x] The row of T-P6-682 that says the whole file is refused changes with this task.
- [x] The specification of `TSL-E253` says which texts are exempt, and why.

## Log

### 2026-12-30T20:22Z · obj-O9 · todo → claimed
- Branch `tsl/T-P6-721`. The first trials were made on 2026-12-30 beside T-P6-682, so the branch has commits already.

### 2026-12-30T20:36Z · obj-O9 · claimed → review
- Head: 480783abf on `tsl/T-P6-721`, on main edfc0899f. Full review asked: this makes a safety rule accept more.
- **The rule** (`CAN_WRITE` in `packages/front/src/lower/written-names.ts`): a direct `eval` leaves the functions and classes of its file in the program if it has one argument, a literal in printable ASCII without `=`, `(`, a backtick, `++`, `--` and `delete`. Writing a name needs one of these: an assignment or a loop head, a count, or a call. All else is refused as before.
- **What a text hands out** is judged by the rules that were there: module state (`TSL-E244`), what holds state, and the entry on writes whose target is not shown. The rule of T-P6-609 on harmless texts (`inertEvalCall`) keeps its meaning.
- **Rows**, compiled with tsc, run in Node, in an ES module and in a CommonJS file: `globalThis`, a function, a class, a getter, a built-in, the prototype of a built-in, `arguments`; in CommonJS alone `module`, `exports`, `require`, `require.cache`; in an ES module alone an object and a list. In each, whoever gets another value in Node is refused or has the entry `a:realm.1.….unshown`. The functions that nothing writes stay in an ES module; in the CommonJS files they are refused with the module state.
- **Found on the way:** the first version let ``Function`g\x3d h``` `` through, a call without a parenthesis with a hidden `=`. It has a row.
- **Limit, for the reviewer:** in a file without import and export that a page runs as a script, `eval("globalThis").g = …` changes `g`, and so does `(globalThis as any).g = …` without any `eval`, on main today. Node runs such a file as a module (T-P6-563), where `g` stays. The entry that says so comes with T-P6-687 (`a:script-files.1`): on its head 3273fe0b4 ten such programs have it. That branch does not have this change yet, so the two together are not tried.
- **More refused than must be**, each with a row: a second argument, and for the rule of T-P6-609 a cast of `eval`.
- **Mutants by hand:** 14, all killed. Two survived at first (`args.length === 1`, and the direct callee in `inertEvalCall`) and have a row now.
- **PROTOCOL §7 at 480783abf:** `static-steps`, `source-readers` (`--front first`), `source-rows`, `guards` and `check-gate-readers.mjs --any --since 0` 0. On d2909396c, whose sources are the same (the last commit changes how a test writes its `tsconfig.json`): tsc 0; 2014 of 2014 tests in 14 files, with all four files of the panic sweep, `deep-types-cost`, `construct-coverage` and `pipeline`; 574 recordings and the goldens are what the front end gives. `source-rows` was red there, which is what the last commit repairs.
- **Price**, edfc0899f against 480783abf: 0 of 770 programs of `compare-outputs` changed (measured on d2909396c).
- Spec: the row of `TSL-E253`, CCR-EL-721. Whole suites: in the gate. Flakes: none.

### 2026-12-30T20:40Z · obj-O9 · note: what the review asked before `done`
- a16a6959638695214 has no objection to the rule at 480783abf. T-P6-721 waits for T-P6-687, whose entry speaks of files that a page runs as scripts, and is rebased onto its `done` head.
- The reason in the comment and in CCR-EL-721 was wrong: a call can be hidden without a parenthesis or a template (`Symbol.hasInstance`). What holds is that `eval` called so, and `Function`, see the global names alone. Corrected on the branch, with two rows.
- Still to do on the rebased head: the touched test files and the list of PROTOCOL §7.
