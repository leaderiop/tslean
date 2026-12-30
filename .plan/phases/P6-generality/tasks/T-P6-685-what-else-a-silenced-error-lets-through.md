---
id: T-P6-685
title: "A program with a silenced error that Lean refuses or that Node cannot load gets a refusal with a code"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-30T20:46Z
size: M
priority: normal
depends_on: [T-P6-679, T-P6-682]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/silenced-errors.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/front/src/comments.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/lower/written-names.ts"
  - "packages/front/test/written-name.test.ts"
  - "packages/front/test/declared-twice.test.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "docs/unsupported-features.md"
  - "spec/changes/CCR-EL-685.md"
  - "vitest.config.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-685
---

# T-P6-685 — What else a silenced error lets through

> **Filed 2026-12-30 under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order: what the rules of T-P6-679 (a name declared twice) and T-P6-682 (a name that is written) do not cover.

## Goal
A program that `@ts-ignore` lets through is refused with a code and a place where Lean would refuse the emitted project or where Node does not load the file.

## Why
About 100 programs, each with one error of TypeScript under `@ts-ignore`, were extracted and run in Node for T-P6-679. No false theorem was seen in these, but:

- **The Lean build of the whole project fails**: `"3" === n` of a text and a number (TS2367; Node: `false`).
- **Accepted, though Node does not load the file**: two `default` in a `switch` (TS1113), a `const` without a value (TS1155), `const arguments` or `const eval` (TS1215), a setter with two parameters (TS1049), a rest parameter that is not the last (TS1014), a `return` in the module (TS1108), an import or an export of a name that is not there (TS2305, TS2307, TS1192, TS2304), an import of a type as a value.
- **Accepted, and the emitted Lean stops there**: a function that ends without its value (TS2366). Node gives `undefined`.

The list is one of programs tried, not of all errors that TypeScript has.

## Instructions
1. As in T-P6-679, read the program and not the diagnostic, so that it does not matter how the error is silenced.
2. The comparison gets a code, or its meaning (`false`) compared with Node.
3. Look for more forms: the errors of TypeScript with a number from 1000 to 1999 are those of the grammar.

## Acceptance criteria
- [x] Each program above is refused with a code and its place, or has its meaning, with what Node does (`"3" === n`: T-P6-740; the import attribute: T-P6-739)
- [x] The price on the programs of `compare-outputs`
- [x] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T20:46Z · obj-O9 · todo → claimed
- Branch `tsl/T-P6-685`, on main. First the census that the coordinator asked for: which errors a comment or a setting hides, which of them give a false theorem today, each with a small program and the value of Node. The rules come after it.

### 2026-12-30T22:32Z · obj-O9 · claimed → review
- Head: a1b0eb0b4 on `tsl/T-P6-685`, on main 1953069ee. Full review asked: it repairs a false theorem.
- **The rule** (`silencedErrors` in `packages/front/src/project.ts`, new code `TSL-E013`): an error that a comment silences refuses the project where the program runs into it. The number of the error comes from a second checker, which sees the same files without the words of the comments; only a project that has such a comment starts it. Three families:
  1. TS1361 and TS1362, a name that is there as a type only, used as a value. This was the false theorem: `typeof v === "undefined" ? 7 : 8` with `import type { v }` was proven to be 8; Node gives 7.
  2. The errors after which JavaScript cannot read the file (`NOT_READ`), each run in Node in at least one form, most in several, outside of what is dropped with the types. A number that Node takes in some forms is not there: modifiers (1042, 1184), regular expressions, `new.target` (17013).
  3. The import or export, not of a type, of a name that is not there (TS1192, 2305, 2614, 2724; 2304 and 2552 in an export).
- **Against instruction 1** (read the program, not the diagnostic): the coordinator decided for the number on 2026-12-30.
- **Census.** 649 programs, each as an ES module and as CommonJS, two rounds of 58 and 49, and one of 78 on the errors that keep only their entry. Silenced errors whose program runs on with another value than the model's: family 1, and TS2322, 2355, 2366, 2454, 2554 where `undefined` was `null` (T-P6-732). No third was found. The list is one of programs tried.
- **What keeps the entry `tsIgnore` only**, and why the entry says what happens. It assumes that the error does not stop the program; in Node the module throws while it is loaded or is not found, so nothing of the file can be observed that differs from the model:
  - TS2448, TS2449: a constant or a class read above its line, at the top of a file (`ReferenceError`). What reads the value is refused by the translator (`TSL-E502`, `TSL-E500`). Inside a function every program tried is refused.
  - TS2454: at the top of a file as TS2448. A local ends in the rule of T-P6-732 (`TSL-E508`), not in the entry.
  - TS2689: a class that extends an interface (`ReferenceError` at the class).
  - TS2307, TS2882: a file or a package that is not there. It can be there when the program runs; 58 test files of zod silence it for that.
  - TS2339 is an error of types, but for a private name that its class does not have; that one is refused now, and so is TS2699 (`static prototype`).
- **The note of the entry** had the import of a missing name as its example, which is refused now. It has the import from a missing file instead.
- **Two programs without an error of TypeScript** that Node does not load have the entry `held-early`. The third, an import attribute, is T-P6-739. `"3" === n` and nine more that stop the Lean build are T-P6-740, so the first acceptance criterion is met here only for the rest.
- **More refused than must be:** an unused `import d` or `import { gone }` of a name that is not there, which TypeScript drops when it compiles; Node loads nothing when it runs the `.ts` file itself.
- `delete name` is TS1102, so the case in `written-names.ts` (T-P6-682) could not be reached any more and is gone, with its rows.
- **Mutants** by hand: 41 of the rule. 38 at first: nine lived. Six of them have a row now (a type node, 2339 of a type, 2304 outside an export, both ends of a place, the files of a referenced project). The other three showed code that did nothing and is gone (a second flag of `import type`, the question whether 2305 stands in an import, the question for warnings); what replaced it is killed too. None lives.
- **Price** 1953069ee → fca2ccde8: outcome 0 and Lean 0 of 770 programs; TSIR 27, each the words of the entry's note. Later commits remove what no program reaches.
- One program of `packages/cli/test/assumption-texts.test.ts` imported a missing name under the comment and is refused now; its row imports a missing file. The recordings showed it.
- Tests: 4337 in the 56 files of the front end and the translator that silence an error or list codes, `lower-panic*`, `deep-types-cost` and `construct-coverage` among them, on fca2ccde8; on a1b0eb0b4 those of the change and every other test file outside the front end that silences one. 578 recordings and 54 goldens; the four gate parts and `check-gate-readers`.
- Spec: the row of `TSL-E013`, CCR-EL-685. Whole suites: in the gate. Flakes: none.

### 2026-12-30T22:55Z · obj-O1-rev-262 · review → done
- **Did:** read the change and both heads, approved. The number of a silenced error decides, and it comes from a second checker that does not see the comments.
- **Programs other than the author's:** 74 programs with a silenced error and seven variants of the settings, run in Node and extracted. No false theorem in them on a1b0eb0b4.
- **Asked for and done in e7d05dd6c:** a name that the other file keeps to itself or exports as another one (TS2459, 2460), and a missing default beside a name (2613), were accepted though Node does not load the file. They are refused now, imported and exported again, and so are the forms of `export =` (2595, 2597, 2616). A `const` without a value in a namespace is left alone only where it is exported. I ran the 74 programs again: the rows of these numbers changed, and no other.
- **Accepted still, and right:** `import * as` of a file with `export =`, and `import { T }` of a type without the word `type`. Compiled by `tsc`, both load (run); Node refuses them only because it runs the `.ts` text itself.
- **By the author, not repeated:** the census of 649 programs, the price (0 of 770 programs), the 41 mutants, 4337 tests in 56 files.
- **Run by me** on e7d05dd6c: 14 test files, 1702 of 1703 (`silenced-errors`, `declared-twice`, `written-name`, `assumption-texts`, `construct-coverage`, `comments-and-checker-panic`, `known-values-agree`, `specification-text` and others that name a code or silence an error). `static-steps`, `guards`, `source-readers`, `source-rows` 0.
- **One red, not of this task:** `ended-checker`, the row of SIGHUP, gave a result where an error was expected. Alone it is green three times, 18 of 18. The helper sends the signal and waits 50 ms; at a load of 110 the process, it seems, answered all its questions before it ended, and then the result is whole. I did not prove that. The program of that test silences nothing.
- **Not run on e7d05dd6c:** `lower-panic-fixtures`, `deep-types-cost`; the author ran them on fca2ccde8. `pnpm check`, whole suites. Whole suites: in the gate.
