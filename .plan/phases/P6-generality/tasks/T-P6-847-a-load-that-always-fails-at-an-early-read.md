---
id: T-P6-847
title: "A module whose loading always fails at a read that comes too early: its functions are accepted and proved"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2027-01-01T17:23Z
size: M
priority: critical-path
depends_on: [T-P6-842]
human_gate: null
touches:
  - "tests/program-runs.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - "packages/front/test/comments-and-checker-panic.test.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/node-file.ts"
  - "packages/front/src/comments.ts"
  - "tests/fixtures/gate0/rows.mjs"
  - "packages/front/test/long-programs.test.ts"
  - "packages/front/test/module-state-doubt.test.ts"
  - "packages/front/test/small-declarations.test.ts"
  - "packages/front/test/callback-signatures.test.ts"
  - "packages/front/test/schema-wiring-origin.test.ts"
  - "packages/front/test/fixtures/schema-wiring-origin/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/file-kind.test.ts"
  - "packages/front/test/unlinked-names.test.ts"
  - "packages/front/test/cycle-outside.test.ts"
  - "packages/front/src/lower/unread-code.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/loads-the-project.ts"
  - "packages/front/src/held-early.ts"
  - "packages/front/src/extract.ts"
  - "docs/unsupported-features.md"
  - "docs/getting-started.md"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/fixtures/unsound-programs/src/h15b.ts"
  - "packages/translate/test/fixtures/constant-initialiser-16/**"
  - "packages/translate/test/fixtures/constant-calls-function/**"
  - "packages/translate/test/constant-initialiser-16.test.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - ".plan/mutation-scope.json"
  - "packages/front/src/lower/failing-load.ts"
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/failing-load.test.ts"
  - "spec/changes/CCR-EL-853.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/adapters/effect-copies.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-853
---

# T-P6-847 — A module whose loading always fails at a read that comes too early

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O5, from a finding of the reviewer of T-P6-842 and on the wish of the coordinator. It was so before T-P6-842.

## Goal
Where the order of loading can be computed and a read before the value is sure, every declaration of the module, and of each module that surely loads it, is refused `TSL-E242`, as after a `throw` at module level (T-P6-640).

## Why
A statement about such a function is PROVEN, and nobody can ever call it.

```ts
// a.ts, and b.ts the same with "./a.js": ES modules
import o from "./b.js"
const t = { n: 1 }
function f(): boolean { return o.n === 1 }
const g = (): number => o.n
export const k = g()
export default t
```

Node ends with `ReferenceError: Cannot access 'o' before initialization` from either file. Only `k` is refused; `f`, `g` and `t` are accepted in both.

```ts
const g = (): number => q
export const k = g()
const q = 1
export function f(x: number): number { return x }
```

This fails in one file. The front end accepts all four, the translator refuses `k` (TSL-E502), and `f` has no entry. By the rules of the language; to be run in Node first.

## Instructions
1. A read is sure when it stands in code that the loading always runs: a statement at module level or in a bare block, and no operand that is skipped sometimes (`&&`, `||`, `??`, `?.`, `?:`, a loop, a `try`, a function that is only made). A call of a function of the program that is known by its declaration counts, with the same rule for its body.
2. Too early is, as ES modules: a `const`, `let` or `class` of the same file that stands below, or a value of a file that has not run. `var` and CommonJS give `undefined` and do not fail by the read alone.
3. In a cycle: refuse only when the load fails from **every** entry. Where it depends on the entry or on a branch, the rule stays as it is.
4. Ask no more of the checker than the rule needs; a panic refuses nothing less than before.
5. G0-5, a finding of the Gate 0 study, by order of the coordinator (2027-01-01): a cycle that goes through code which is not of the program. `a.ts` imports a package, whose code does `require("../../b")`, and `b.ts` has `export const S = K + 1` with `K` of `a.ts`. "s() = 6" was PROVEN; Node gives NaN when it starts at `a.ts`. One graph of who loads whom: TypeScript, JavaScript of the project, and packages as far as they are read. The one check for cycles (`TSL-E249`) works on it.
6. Where code does not show what it loads, a theorem that rests on the order of loading has the entry `a:unread-code`, whose words say that no such code loads a file of the project. Where the look shows that the way leads nowhere into the project, no entry.

## Acceptance criteria
- [ ] The programs t20, t25, t27 and t28 of the study are rows that run Node, with the read in a `try` directly and through a function → exit 0
- [ ] The look into packages costs less than 2 % of an extraction of qadi; the number of recorded declarations with the entry, with and without the look, stands in the handoff
- [ ] Both programs above are refused as a whole, each with a row that runs Node → exit 0
- [ ] Generated programs, compared with Node from every entry: no module that loads is refused by this rule
- [ ] Programs that depend on the entry or a branch keep their answers
- [ ] The count over qadi and the outside projects stands in the handoff
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A load that fails by the value of a call, as `export const k = g(1)` where `g` throws for 1. It stays under "merely can throw"; EL-COMP-007 names it as a limit.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T17:40Z · obj-O5 · the rule stands, its checks run
- **Did:** `lower/failing-load.ts` walks the code that surely runs, and each function that it calls by name. The first `throw` or early read there ends the loading. Branch tsl/T-P6-847 = fd0da3190, one commit on b0633e87c (T-P6-826, 835 and 842 on the joined head).
- **Wider than the finding:** a `throw` in a function that module level surely calls counts too. It is the same walk.
- **Changed from the plan:** an `enum` is none of these. The compiler writes it as `var`, as it does every `const` and class below a `using` at module level. Under CommonJS an `export const` is a member of `exports`, and its read is no error.
- **Against Node:** 52 files that end and 44 that are spared, each loaded; nine cycles with three settings of `module`; 300 generated programs of two or three files, loaded from each file. No module that loads was refused, and none that fails from every file was missed.
- **Limits, in EL-COMP-007 §9:** a loading that fails by the value of a call; a cycle that waits or loads code that nobody read.
- **Count:** no such module in the six packages of qadi and the five outside projects; the rule takes 3 to 250 ms there.
- **Not run yet:** the gate checks on this head, the whole `lower-panic-fixtures`, 50 mutants, the review.

### 2027-01-01T22:14Z · obj-landing-1 · note, the files that generators write
- `touches` + `fixtures/golden/tsir/**`, `.reports/tsl/drt/pr.json`, `.reports/tsl/verify/report.json`, `packages/cli/test/golden/corpus.report.digest.json`: the new words of `a:unread-code` stand in the notes of eight golden files (fdd2f928e), so the comparison with Node is pinned to another TSIR, and the verify report and its digest follow. The joint gate of this round was red in `plan-state` and `drt-pr` by it.

### 2027-01-02T00:38Z · obj-O5 · on the head of T-P6-852, its checks run
- **Did:** the rule of `lower/failing-load.ts`, a cycle through a package or through JavaScript of the project counts as a cycle (G0-5), and the tests whose programs Node cannot load say so now. Branch tsl/T-P6-847-852 = 2cf1caf04, four commits on 6f80661b5 (T-P6-843, T-P6-852). It replaces fd0da3190 and the numbers of the entry before.
- **Tests repaired:** the whole front suite on the old head had 5 red tests of 24,351. In each the program of the test ends with an error when Node loads it. Each has a program that loads now, or a row that says it is refused.
- **Derived files, by their generators on this head:** 75 recordings (47 in notes and the hash alone, 28 programs of which a declaration is refused for a loading that fails); eight hashes and no count in `pr.json`; the same hashes, 11 sentences and the statement of `a:unread-code` in the report.
- **Study with Node 22.22.0, on be96a0286 (the same four changes on e673fc266):**
  - t25: ok, `s` and `s2` refused TSL-E217 for `S` and `S2` (TSL-E249). Node: 0 0 from a.ts, 5 5 from b.ts.
  - t28: ok, the same four codes. Node: 0 0 from a.ts, 5 5 from b.ts.
  - t41: RED, total_3 and other_3 are PROVEN and nothing says why. It is T-P6-863.
  - t20 is refused too, and t27 keeps its 2 PROVEN. The rows stay in `OPEN` until aa005cd24177a883f moves them with his judge.
- **Count:** 864 programs, 52,665 declarations: nothing is newly refused in qadi, in the five outside projects or in `fixtures/`; 10 declarations in test fixtures are, and each of those files fails in Node.
- **Limits:** `wiring` of `schema-wiring-origin/endless.ts` stays "typeOnly" though the file never loads, which realm assumption 5 covers; T-P6-863 writes that down. `jsx: preserve` is not covered.
- **Mutants:** every one that changes an answer is killed after about 17 new rows; the equal ones, with their reasons, are with the reviewer.

### 2027-01-02T03:29Z · obj-landing-1 · note, the call from T-P6-859
- `touches` + `packages/front/src/adapters/effect-copies.ts`: T-P6-859 calls `filesFor` there, whose result this task changes, so the two calls read `.files` of it. The reviewer has read it (fca107b0f). The gate of the landing was red in `plan-state` by it.

### 2027-01-02T07:03Z · obj-O5 · the last head, its checks and its cost
- **Head:** cd93952c1, twelve commits, with the reviewer's yes for the source. What is new since the last entry: which files an import can load is asked once for each package, a file is read as words once in a process, two memories that gained nothing are gone, and the row on comments stands with the rows that start a process.
- **Cost, by processor time** (`panic-match`, our process, three runs each): the first extraction takes 1.13 to 1.19 s against 0.59 to 0.60 s on main 07528d2d5, each further one of the same project 0.27 to 0.37 s against 0.21 to 0.28 s. In instructions of the whole run, TypeScript's process with it: 15.5 thousand million against 12.2 for the first (+27 %), 4.1 to 4.2 against 3.9 for each further one; the base of these is f4ced6b6d.
- **The step that takes it:** the code of the packages behind an import is read as words, once in a process for each text: 203 files of Effect, 4.6 MB. By a profile of one first extraction that is 0.68 s with its compilation by the engine, of 0.88 s for all of `loads-the-project.ts`. A program without Effect does not pay it.
- **It does not grow with the number of projects:** ten projects one after another in one process take 3.9 s on main and 4.7 to 4.8 s here; 0.55 to 0.60 s of that is at the first one that imports Effect, and the other nine differ by -0.03 to +0.13 s each.
- **It does not grow with the depth of types:** tuples nested 3, 10, 20 and 40 deep take 0.07, 0.06, 0.03 and 0.04 s more than on main.
- **Repairs a fault that is on main:** a program with a comment like `// @ts-ignore` and a stray `#`, one that begins no name, never ended. TypeScript's scanner stays at that sign. Smallest program: `// @ts-ignore`, a line break, `#`, a line break. Found by cutting texts at each word.
- **The avoidable part is T-P6-876:** about 0.5 s in each process that imports Effect. With it the first extraction of `panic-match` takes 0.63 s against 0.54 to 0.57 s on main. It lands in the round after this one.
- **One test file beside main,** processor time, one run each: `nested-tuples-written-out` 19.4 s (13.5 user, 5.9 system) against 18.1 s (13.7 and 4.4) on 07528d2d5, 13 of 13 green on both. `lower-panic-fixtures` was not measured beside main: by order of the coordinator it comes from the gate.
- **Checks:** on cd93952c1 documents, plan-state, static-steps, guards, source-readers, source-rows, test-lists and check-test-types, all exit 0. On 2500452e6, whose source of this task is the same, `outcomes` and `drt-pr`, exit 0.
- **The reader of words:** the same words as before in 25,299 installed files, 34,156,171 words, and in 737,391 random texts without `#`.
- **Derived files:** made anew on 07528d2d5, nothing changed.
- **Mutants:** 41 on the final source; they run, and the result follows in an entry of its own.

### 2027-01-02T07:40Z · obj-O5 · the mutants
- **Mutants on the final source (2500452e6, the same source files as the landing head):** 41, of which 28 were killed: 23 in `cycle-outside`, `node-file` and `held-early`, and 5 in the files that have their rows, `code-out-of-a-package` (4) and `effect-release` (1). 13 survive.
- **A real gap, closed by T-P6-862:** `a file is a folder` in `node-file.ts`. For `require("p")` Node takes a file `node_modules/p`, `p.js`, `p.json` or `p.node` too, and ours passes over each place that is no folder. That code is of T-P6-546 and on main already.
- **Five had no row, and the code is right.** T-P6-862 brings the rows, and each was seen to fail with its mutant:
  - `RUNNING: vm`, `RUNNING: repl`, `RUNNING: node:repl`: only `node:vm` had a row.
  - `below: of the whole text`: every row on a line break had one line. The mutant refuses more and accepts nothing more.
  - `nextWord: two steps`: no row had a text right behind the `#`. Such a file is no JavaScript.
- **Five give the same answers:**
  - `between: once`, `between: a comment of one line only`, `between: line comment is none`: what the expression leaves over, the scanner passes itself, and reports the line break too. They cost time only.
  - `package: not kept`: a memory. Without it a further extraction takes 11 % more.
  - `package: none at the top`: only another key for "no package", the same one for all files that have none.
- **Two stand on the safe side:**
  - `copies: not the real path`: the files that Node names are real paths already. Left are sources behind a link, and the program has their real path too. So the mutant can only name one copy of Effect more.
  - `unknown sign has the text before`: it can only add a load, and only in a file that Node refuses to read.
- **From place 1's gate:** `lower-panic-fixtures` green, 372 rows in 837 s by the clock.

### 2027-01-02T07:53Z · obj-O1-rev-430 (reviewer) · claimed → done (58ed6fc06)
- **Read:** all twelve commits. By range-diff the twelve of 58ed6fc06 are equal to those of aa61f6354, and those to 5f45708ce, where the long gate ran. Between these heads only files of the plan, `.tasks/TRACKER.md` and `spec/CHANGES.md` differ.
- **Long gate of landing place 1 on 5f45708ce, by its report:** green, 30 checks, 08:03 to 08:48, none red and none repeated. `lower-panic` ran, 174 of 174, and `lower-panic-fixtures`, 372 of 372. Ran too: generality-census, generality-proofs, report-claims, recorded-tsir, outcomes, features, script-tests and qadi-e2e. Of the front end 407 of 424 files ran, of translate 76 of 470, of cli 91 of 136, of drt 4 of 53; the others were reused. lean-build was kept from before.
- **Short gate on aa61f6354, by its report:** green, 30 checks; documents, plan-state, spec-readers, static-steps, script-tests and gate-readers ran, the others were kept from the long one. The same gate on 58ed6fc06 was still running when this was written; the merge waits for it.
- **372 rows of the panic fixtures, where main has 373:** the list of `panic-module-state` has `canonicalSymbol` no more. Fifteen other targets have it, and "every contained read" is green, so no read is left without a target.
- **Cost of that file:** 455.0 s of processor time at aa61f6354, 446.3 s on main 54c951ea8, one run each (+2 %).
- **Own checks:** 1,747 installed files through the old and the new reader, and no word differs; in random texts only U+1680 does, where the new one is right. The 493 files of Effect are read in about 0.7 s, where it was 1.02 s.
- **Mutants:** 28 of the author's 41 were killed. I accept the reasons for the 13 others; two of them rest on reading alone. Five of the 13, whose code is right, and the gap `a file is a folder`, which was on main before, go to T-P6-862.
- **Of T-P6-842, which this task takes along:** two of nine mutants had survived. One has its row here, the other (`format`) changes no answer. The row `value kept` of T-P6-826 comes here too.
- **Known and open:** a file `.jsx` under `jsx: preserve`, and the sentence on what the realm assumption says of a load that fails, which goes to T-P6-863. In the study t41 stays open for T-P6-863, and t39, t40 and t42 for T-P6-862.
- **Not run:** `pnpm check`, which the sentinel runs after the merge (§9.2), and Stryker.
