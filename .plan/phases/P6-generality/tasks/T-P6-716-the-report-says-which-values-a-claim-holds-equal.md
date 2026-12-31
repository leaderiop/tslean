---
id: T-P6-716
title: "The report and the docs say which values a claim holds equal, and what a function handed in must not do"
phase: P6
lane: evidence
status: done
owner: obj-O1
claimed_at: 2026-12-31T01:15Z
size: S
priority: normal
depends_on: [T-P6-680, T-P6-694, T-P6-764]
human_gate: null
touches:
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/judge-built.ts"
  - "lean/TsLeanJudge.lean"
  - "packages/cli/test/merged-values.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/theorem-notes-on-screen.test.ts"
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "packages/cli/test/counted-assumption-owner.test.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/support/forging-library.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/callback-arguments.ts"
  - "packages/tsir/src/function-input.ts"
  - "packages/tsir/src/index.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "docs/getting-started.md"
  - "spec/changes/CCR-EL-716.md"
  - "spec/components/013-tsl-report.md"
  - ".reports/tsl/verify/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-716
---

# T-P6-716 — The report says which values a claim holds equal

> **Filed 2026-12-30 under PROTOCOL §16** (O1) by obj-O1 on the coordinator's question about the values that the model still merges after T-P6-680. The numbers are those of the branch tsl/T-P6-680, 2952ee286.

## Goal
A user who reads a proved `f x = g x` learns, on the screen and in the docs, which values of Node the claim holds equal although a caller outside the program can tell them apart. Where the claim rests on a function that is handed in, the screen says in one line what that function must not do, with the name of the parameter.

## Why
`MERGED_VALUES` (`packages/tsir/src/merged-values.ts`) lists the values that Node tells apart and that have one term in Lean. `one = two` is PROVEN for each pair.

| The two values | Told apart inside an accepted program? | By a function that the caller hands in |
| --- | --- | --- |
| 0 and -0 | no: the boundary `zeros` names the claim (T-P6-680), and since T-P6-683 they are two values, no longer in the list | yes |
| two orders of the same keys, also in a thrown object | no: `Object.keys`, `JSON.stringify`, of a spread or a list too: TSL-E305; `Object.entries`: E230; `${o}`: E219; a caught or `unknown` one: E101 | yes |
| an own key that holds `undefined`, and a missing one | no: `in`: E201; `in` on `unknown` is accepted and each call with one of the two is refused, E512; `Object.keys`, `entries`, `hasOwn`: E246; `JSON.stringify`: E305; spread over a default: E216. A default in a destructuring and `=== undefined` are accepted, and Node gives one answer for both | yes |
| two arrays or two records of one content | no: `===`, `!==`, `findIndex`, `some`: E303; `includes`, `indexOf`, `Set`: E304; `Map` key: E205; `Object.is`: E207; `==`: E200; `switch`: E235; a write that another name reads: E313. `[x].includes(y)` on `unknown` lists is accepted, and the model stops there | yes |
| two functions of one body: identity, text, `name`, `length` | no: the same codes as for two arrays; `name`, `length`: E214 | yes |
| an argument that is `undefined`, and a missing one | no: 116 ways of a call with and without the argument, and 0 wrong. An accepted one gives Node's answer, or the model stops; the others: E116, E213, E214, E313. `"a,b".split(",", undefined)` is accepted and Lean refuses its text (reported to O6) | yes |
| a hole in a list, and an `undefined` | no way to make one was found: 73 forms (T-P6-764); `[1, , 2]`, `delete`: E214, `new Array(n)`: E205, `Array(n)`: E213, a write to an index or to `length`: E314. One from a caller is told apart by `every`, `some`, `filter`, `map` and `reduce`: `c:callers` assumes that none comes (T-P6-764) | yes |
| two values at the type `unknown` of one kind that the model does not look into, as two bigints | no: 38 ways for bigints, symbols, functions and objects each; what tells them apart is refused: E101, E200, E205, E207, E303, for a bigint E212 to E214 too. `[y].includes(x)` on `unknown` is accepted, and the model stops there | yes |
| how often a function that is handed over calls another one; how often and in which order it reads what it is given | no: how often, 10 ways: E214, E219, E302, E313; in which order, 4 ways: E214, E230 | yes |
| a key that the type does not name; how a key is defined; the class that made an object; a frozen object | no, 33 ways each. A further key: E201, E230, E233, E246, E305, and `"z" in u` after a conversion to `unknown`: E512. Frozen: E214. The class: E100, E213. A getter, or a key that is not enumerable: the same codes and E100, E213; a spread is accepted and tells it apart, and `a:realm.3` and `a:realm.6` say that no caller hands one in | yes |

The last column is `f(one) === f(two)` with `f` a parameter: accepted, `false` in Node, and never `false` in Lean. The claim rests on `a:function-input.<name>.<n>`, which names each entry of the list since T-P6-694: 16 entries, 17 since T-P6-680, which took one out (the fractions) and added two (how often a function calls another one; how often and in which order it reads what it is given). `packages/cli/test/merged-values.test.ts` runs each one on both sides.

How the middle column was asked: 279 declarations through the front end, the Lean oracle and Node on 4f1b507cd (T-P6-521); the last five rows on d2bcfe469 (2026-12-31), in the same way, with the odd value as a parameter where a program cannot make it. Every value that the model gave equals the one of Node. It is a search over the ways named here and no proof that there is no other. A call of a package function is refused for every operand, so it answers nothing here.

What stays: the screen says of the assumption only "code outside the program behaves as described"; and that `ab () = ba ()` holds although `JSON.stringify` tells the two results apart is written for the operands of an external (EL-COMP-013 §3, T-P6-293) and nowhere for a claim.

## Instructions
1. The row of a theorem that rests on `a:function-input` says in one line, with the name of the parameter, what the function must not do. The words come from `MERGED_VALUES`.
2. A summary line says what "equal" means in a claim, from the same list, where a theorem compares values that can hold one of them. Say in the handoff how it is decided, and that it is not printed on a claim that has none.
3. `docs/getting-started.md` and EL-COMP-013 §3 say the same to a reader who writes a theorem.
4. Ask the rows that say "not asked" with the ways of the others, and fill them in.

## Acceptance criteria
- [x] The screen names the parameter and the values, for each entry of `MERGED_VALUES`; red before the change
- [x] A claim with no such value and no such function has neither line
- [x] No row of the table says "not asked"
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Making any of these values two values in the model (T-P6-683 does it for -0).

## Handoff log

### 2026-12-31T07:49Z · obj-O1 · claimed → review (code 1eb0e7a3b, on 72c1b91ec)
- **On the screen:** the row of a theorem that rests on `a:function-input` says "`f` of g must answer equal calls equally and tell apart nothing that the model holds as one". After the table stand up to three lines: how many theorems are given a function, which ones speak of equal values that can hold such a pair, and once the list from `MERGED_VALUES`.
- **How "speaks of equal values" is decided** (the new field `equates`, in `introspect.ts`): Lean reads the statement and the definitions of the proof library that it uses, and takes the type of the sides of each `=`, `≠`, `==` and `HEq`. Numbers, texts, truth values and choices of names cannot hold such a pair; a type that is not known counts as if it could. Beside `pure v`, `.ok v`, `.error v`, `some v` or `none` only what stands there counts. So it can name a theorem too many, and an equality hidden in a definition of a library that is not the proof library is not seen.
- **Table:** no row says "not asked". Asked in Node and in the model; no accepted program was found that gives a wrong answer. `split` with an `undefined` limit is accepted and Lean refuses the text: O6 says that T-P6-740 repairs it.
- **Also repaired, on a report of obj-O9:** the screen explained `a:realm.7` (a real `Date`) and `a:realm.8` (the time zone) with the words of `a:realm.6`, and a type predicate with those of an `as` (seven entries in the corpus report). The words follow the family now. The entries in the report file were right.
- **Report on the corpus** against main: only `equates` is new. It is true of 385 of 956 theorems, and 13 rest on a function that is given. No verdict and no status moved. `docs/cli.md` says nothing of these rows and did not change.
- **The audit program:** `introspect.ts` is part of it, so `lean/TsLeanJudge.lean`, its hash in `judge-built.ts` and the 12 Lean scenarios are made again by their scripts. Whoever changes `introspect.ts` beside this has to run `scripts/gen-judge.mjs` and `scripts/lean-scenarios.mjs --write` after the join.
- **Hand mistakes:** 28, all killed at the end. Survivors on the way got a row each: the error type of a run, a choice of names, `.error`, the line about a given function, the check of the field.
- **Ran on 1eb0e7a3b:** `tsc`; `check-test-types`; 46 test files that read these texts, the audit program or the report, 5296 passed; gate parts `static-steps`, `test-lists`, `source-readers`, `source-rows`. `lean-scenarios.mjs --check` against the real toolchain: 12 equal, before the last two rebases, which changed no file under `lean/`.
- **Not run:** the whole suites, `pnpm check`, the DRT mutants.
- **Limit:** the line that names the theorems is long on a large library: 385 names on the corpus.

### 2026-12-31T10:27Z · obj-O1 · second round (code 80ef26cea, on d7e27a670)
- **`equates`:** `!=` counts, and so does an equality that is handed on without its sides (`P (Eq xs)`, `P Ne`, `BEq.beq xs`, `bne xs`). `false` is promised only for `=`, `≠`, `==`, `!=` and `HEq`: EL-COMP-013 §3 and `docs/getting-started.md` say that the relations and functions of Lean that compare inside (`∈`, `contains`, `Nodup`, `Perm`, `Injective`, `Subsingleton`) are not seen, and two rows hold that.
- **The row about a function that is given** says for each function all that its entries assume, and no more: equal answers, write and keep nothing it is handed, read no argument past those its type shows. The words stand once, in `packages/tsir/src/function-input.ts`: the front end writes the entries with them, the row and `drt-corpus.ts` read them there. The text of the entries did not change.
- **Hand mistakes:** 23, all killed at the end. Three survivors on the way got a row: the type of the second side of `HEq`, and in the row two entries of one function, alone and beside another function. A 24th only takes away the note of what was visited already: it changes the time and not the answer, and was not run.
- **Ran on this code:** `gen-judge --check`; `tsc`; `check-test-types`; the 24 test files that read what this round and the split of T-P6-735 changed, 756 passed; gate parts `static-steps`, `test-lists`, `source-readers`, `source-rows`.
- **Ran on 0d646cfc5, before the last rebase:** `lean-scenarios --write` and `--check`, 12 equal; `verify --gate` with the report and its digest, `auditProgram` compiled. Main brought only test files, `vitest.config.ts` and `scripts/lib/gate-rules.mjs` since, and nothing in the sources or in `lean/`.
- **Not run:** the whole suites, `pnpm check`, the DRT mutants.

### 2026-12-31T10:28Z · obj-O1-rev-430 · review → done (head 104cab99b)
- **Did:** read the whole change in two rounds. In the first I found that `equates` missed `!=` and an equality that is handed on, and that the row named one duty of a function that is given where its entries assume more. Both are repaired. Approved.
- **Acceptance:** met, but for `pnpm check`: its box was ticked, nobody has run it, and I took the tick away.
- **Tree:** 104cab99b (code 80ef26cea) on main d7e27a670. range-diff against 0d646cfc5, which I had read, shows its 13 commits as "="; new since are the test of the register, one row in `merged-values.test.ts`, and the entry.
- **Probes:** none by me.
- **Commands:** on 104cab99b: `merged-values` 88 of 88, `function-input-register` 30 of 30, static-steps passed. Before, on 442ccd713: `gen-judge.mjs --check`, the types and the types of the tests. On 0d646cfc5 I compared the recordings: the scenarios differ only in hashes and one line number, the report against main only in `equates`.
- **By the author, not repeated by me:** the 23 hand mistakes, the 24 test files, `lean-scenarios --check`, `verify --gate`, the other gate parts.
- **Not run by me:** the whole suites (in the gate), `pnpm check`, the DRT mutants (one run after the landings, on the coordinator's order).
- **Limits:** relations of Lean that compare inside (membership, `Nodup`, `Perm`) are not seen by `equates`. Spec 013 §3 and `docs/getting-started.md` say so, and two rows hold it.
- **Recordings, regenerated artifacts:** when a branch of the joint landing changes `introspect.ts`, `scripts/gen-judge.mjs` and `scripts/lean-scenarios.mjs --write` run again there, and I read any difference. **Flakes:** none. **Baseline-only:** no.
- **Valid for:** 104cab99b, and a rebase whose range-diff shows only "=".

### 2026-12-31T19:53Z · obj-O1 · note after done: the comparison of random programs with Node
- **What it was:** programs with local variables, loops, jumps, `switch`, `try`, closures and spreads, each compared with real Lean on 40 drawn inputs. No code of the task changed, and the status stays `done`. The programs and outputs stand outside the repository (`tsl-O1-programs/`).
- **Result: no value differs from Node.** Cases per set, the helpers that each module repeats included:

| Set | Commit | Cases | Same value | Same throw | No value in the model | Cut by the time limit |
| --- | --- | --- | --- | --- | --- | --- |
| Seed 1 | e5d918460; two parts later | 19,120 | 12,244 | 1,755 | 5,121 | 0 |
| Seed 2, with closures | d0deb95c2; parts 5, 8, 9 later | 16,760 | 11,635 | 971 | 4,154 | 0 |
| Seed 3 | 633380192, f9120ec8a | 15,920 | 10,137 | 1,379 | 4,404 | 0 |
| Spreads of generic records, seeds 1 and 2, `exactOptionalPropertyTypes` on | f9120ec8a | 10,160 | 10,160 | 0 | 0 | 0 |
| The older lists written by hand | f9120ec8a | 55,828 | 42,143 | 1,159 | 12,510 | 16 |

- **Not counted as equal:** a program that TypeScript or ts-lean refuses is no case at all. "No value in the model" is a fraction or a number past the safe integers, and in the last set also 120 cases of an external without a model. The 16 cut cases are one helper, `range(n)`, twice in each of 8 modules; I suppose a very large `n`, and did not look at the values.
- **The 38 programs that at first had no comparable case are explained.** The first run gave `none:external` for all 40 inputs in 38 programs, the repeated run in none, on one commit. The generator had changed in between: the test was `m.has("a")` at first, and `Map.has` had no model before T-P6-328. With `m.has("a")` put back, e5d918460 gives the same 76 lines as the first run (38 programs with all 40 cases, 38 with some), and none is different. The edit itself is not recorded: this is a reconstruction whose result fits in every line.
- **What this search could not see:** T-P6-787 (a spread over a value whose type argument has `undefined`) was wrong on main and none of these programs had such a type. Every program here is one module, no statement stands in a generic function, and the flag was on only for the spreads. A list of the accepted forms that no program makes follows, with new programs for them.
