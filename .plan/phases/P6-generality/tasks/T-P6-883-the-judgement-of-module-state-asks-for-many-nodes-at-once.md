---
id: T-P6-883
title: "The judgement about the state of modules asks the checker node by node: a fifth of an extraction of fixtures/apps and a third of one of qadi core"
phase: P6
lane: front
status: review
owner: obj-O6
claimed_at: 2027-01-02T08:44Z
size: M
priority: normal
depends_on: [T-P6-847]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/test/kept-answers.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/support/kept-answers.ts"
  - "packages/front/test/support/object-literal-places.ts"
  - "packages/front/test/missing-answers.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - "packages/front/test/work-count.test.ts"
  - "scripts/lib/gate-rules.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-883 — The judgement about module state asks for many nodes at once

> **Filed 2027-01-02 under PROTOCOL §16** by obj-O7, on the order of the coordinator: a slice of O7.

## Goal
`moduleInitJudgement` gives the same answers with a small part of its requests.

## Why
Measured at fc78d3357 (T-P6-847) in processor seconds, two runs each, on a loaded machine. The checker is a process of its own, so both are counted.

| | the judgement, Node and checker | the whole extraction | part |
|---|---|---|---|
| fixtures/apps | 1.0 + 1.0 | 7.7 + 3.6 | 18 % |
| qadi core (two calls of it) | 8.8 + 3.3 | 28.1 + 9.0 | 33 % |

In a profile of qadi core 57 % of the time of the judgement in Node goes through `requestSync`, one request for each node: `reference`, `canonicalSymbol` and `pastEmptyTuple` ask most. (A sentence stood here that an earlier trial of keeping answers saved 8 %, and that the gain is therefore not in asking less often. It is struck, by its author: see the entry of the handoff that explains the 8 %.)

## Scope
- Ask for the symbols and the types of all nodes that a walk will need in one request, as 692f251ab does for the values of type `any`. Ask nothing twice.
- The second call on qadi core: say what makes it necessary, and give it what the first has read.
- No answer changes: every recording and every golden stays equal. An answer of the checker that is shorter than the question is noticed, as in cb3611363.
- T-P6-882 takes away the questions whether a type that is no reference is a tuple or an array, which are a part of these. So measure again after it, and take the numbers above as the state before it.
- T-P6-862 works on the same file. Its author and the one who takes this task agree who goes first.

## Acceptance
- [x] Both measurements again, by the same script (the clocks of the two processes, read before and after the call): the part is given for both, and it is under 10 % or the task says what is left and why.
- [x] A row counts the requests of the judgement for a program and for one four times as long.
- [x] `node scripts/record-tsir.mjs --all` and `gen-tsir-goldens.mjs` change no file; `outcomes` is green.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T08:44Z · obj-O6 · claim
- By the coordinator's word. Reviewer: aa005cd24177a883f. Measured so far on ba3b54d8d (main with T-P6-871, T-P6-847 and T-P6-876).
- **The cause:** the judgement asks the same questions again. Questions in the whole extraction, in the judgement, and of these asked before word for word: qadi core 569,839, 288,018, 274,272 (95 %); tempo 114,843, 69,000, 67,083 (97 %); five lines with Effect 8,078, 7,462, 229 (3 %). The last program's are those of the comparison with the second program (packages-alone.ts), which T-P6-884 takes away.
- **Conditions of the coordinator for a memory of answers:**
  1. One place, where the front end asks the checker. That the places in module-init.ts share one reading of a symbol is a second commit, if it does not get harder to read.
  2. It lives as long as the program that was asked, and no longer. No answer reaches a second program, such as that of packages-alone.ts, or a later version of a file. A row for each.
  3. A list of the kinds of question that are kept, each with its reason. A kind that is not named is asked as today. What gives a new answer each time is not kept.
  4. The comparison of every repeated answer stays as a mode that a test switches on, over at least tempo and the small programs. A difference is red, and one found before the building is told to the coordinator first.
  5. Peak memory of qadi core before and after: a little more is accepted, not half as much again.
  6. Recordings and outcomes equal byte for byte; a row counts the questions of a fixture; processor seconds without the counter, three runs each in turn. packages-alone.ts, declared-types.ts and node-syntax.ts are not touched.
- **Owed here:** why an earlier trial saved 8 % and today's another number.

### 2027-01-02T10:43Z · obj-O6 · claimed → review (code head e540afc45)
- Did: one memory in packages/front/src/tsapi.ts, where the front end asks the checker. It names 15 questions whose answer is kept, each with its reason, and the kinds of node for the two questions about a node. A question or a kind that is not named is asked as before. `symbolAtOnce`, an older memory for one question, is gone into it. module-init.ts is not touched.
- **Questions of an extraction, before and after:** qadi core 569,839 → 81,158, tempo 114,843 → 22,373, fixtures/apps 87,239 → 32,840, five lines with Effect: not fewer worth naming (229 of 7,462 in the judgement were repeats).
- **Processor seconds of both processes, mean of three runs each in turn, without the counter:** qadi core 22.4 → 17.5 (22 % less; 38 % less by the clock), tempo 7.1 → 6.1 (14 %; 27 %), fixtures/apps 11.7 → 9.5 (19 %; 23 %), five lines 2.6 → 2.6. Instructions: 24, 15, 9 and 0 % less. For fixtures/apps the instructions are the better measure, the seconds vary much. The result of every run has the same hash.
- **Peak memory of qadi core:** our process 487 → 520 MiB, its larger checker 541 → 392 MiB (means of three).
- **The judgement alone,** mean of two runs, both processes: qadi core 15.6 → 8.3 s, fixtures/apps 3.0 → 2.1 s. That is 46 and 21 % of an extraction, not under 10 %. What is left in qadi core is no repeated question: our own walks over the code, of which none stands out in a profile, and the comparison with the second program (T-P6-884). The repeated lookups in module-init.ts take about 0.3 of 21 s, so the second commit, one shared reading of a symbol there, was not made.
- **Why an earlier trial saved 8 %:** it was obj-O6's own (T-P6-865, 2027-01-01), on fixtures/apps. It kept 45,717 of 86,468 answers by the text of the question, and the 8 % is of the Node process alone. Run again beside a memory by object, three runs each: the old form saves 18 % of the instructions in qadi core and 3 to 4 % in fixtures/apps; the new form 24 and 9 %. So most of the difference is the program: fixtures/apps is small, and its time goes elsewhere (next line). The rest is the form: by text, each question is still written as JSON, and each answer is still turned into objects.
- **Where the time of a small program goes,** processor seconds, one machine, two runs (not repaired here):
  - Node starts and loads front: 0.9 to 1.0.
  - fixtures/apps, three checkers: the program's own 2.0 to 2.1 (type-check 0.8 to 0.9, opening 0.35), the packages alone 0.5 (opening 0.3), the specs 0.4 (type-check of a small file with the library 0.3). Node 6.5, of which about 1 waits for or reads answers.
  - Five lines with Effect, two checkers: its own 1.6 (type-check 0.9, opening 0.3), the packages alone 0.55. Node 1.3 to 1.4.
  - To start the process itself takes about 5 ms. Opening and type-checking the library is what costs. The first checker is needed. The second is what T-P6-884 looks at. The third belongs to the pass over the specs (`withSpecDir`) and could perhaps be a second project of the first; nobody has tried that.
- **What is not kept, and why:** the type of an object literal is made anew for each question, and so is that of what it passes through: an array, parentheses, `as const`, `satisfies`, `await`, an assignment, a name behind a dot, and a call of a method of such a thing (`[{ a: 1 }].fill(x)`). tempo alone shows only the plain literal; the generated program and the run over all fixtures found the others.
- **The comparison:** all 927 fixture projects, each kept answer asked again, 11.9 million answers: none differs.
- **The order of the questions** (asked by the coordinator): first answers forwards and backwards in two programs, 161,000 in fixtures/apps, tempo and qadi core: no difference in what they say. In the generated program there was one: `const y = yield x`, in a generator without a written type that is an argument of a generic call, is `unknown` or `any`, by the order. It is an error of a strict program (TS7057), so no accepted program has it. main has the same.
- Rows: packages/front/test/kept-answers.test.ts, 17. The generated program has an object literal at 64 places, each put into each; every kind of node that is kept has to stand there with one. A second program with the same nodes, a later version of a file, a panic, a list of which a part is known, a list that is too short, the count for tempo (under 25,000) and for a program of 20 and of 80 functions.
- Acceptance: documents, test-lists, static-steps, source-rows, guards, package types, test types, `check-gate-readers --any` → exit 0. source-readers → red for the list of module states, repaired in e540afc45; that file and two near ones → exit 0, 40 rows. plan-state → red for the touches, which are on main since 917fa6395; not run again yet.
- Acceptance: `gen-tsir-goldens`, `record-tsir --all` → exit 0, no file changed. 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions → ok (exit 3, the partial run passed).
- Tree: 2406154397408f95278887849a9a08d3852c8fad; base 994e558a8. It joins main 1880d5eb1 without a conflict.
- Baseline-only: no
- Probes: 12 hand mutants of the memory, all killed. They were run before the rule for calls became narrower; the old rule for calls is killed by the generated row.
- Regenerated artifacts: none changed
- Flakes: none
- Evidence: 0a91e2808, e540afc45
- Deviations: depends_on no longer names T-P6-882: the two change different lines of tsapi.ts, and nothing here needs it.
- Open: the whole front suite, the panic files among it, waits in the queue and has NOT run on this head. Not run: `pnpm check`, Stryker.
- Next: review by aa005cd24177a883f, then a landing place. To go back: revert the 2 commits.

### 2027-01-02T11:30Z · obj-O6 · the front suite, and a third commit (code head c5708c15b)
- The whole front suite ran on e540afc45: 420 of 425 files green, 14 of 24,641 rows red in 5 files.
  - 8 rows were ours, 6 in tsapi.test.ts and 2 in call-flows.test.ts: they plant a panic on the class `Checker` after the adapter exists, and the memory had bound the methods when the adapter was made. A method is looked up at each question now. One of these rows asked the same walk twice on one checker and expected the second to ask again; the panic gets a fresh program.
  - 6 rows were not ours (long-programs, names-in-paths, thrown-type-long-chain): the suite was started without the `TMPDIR` inside the repository that the gate sets.
- The hand mutants again, on the final rule, 15: 14 killed. The one that lived kept the type at the end of a chain of more than 50 links; it has a row now, and that row kills it.
- Acceptance on c5708c15b: all nine quick checks → exit 0. The five files that were red, sibling-declarators and kept-answers, whole, with the gate's `TMPDIR` → exit 0. The whole suite was not run again after the third commit.
- The goldens, recordings and outcomes of the entry before were made on e540afc45. The third commit changes only how a method is found, not what is kept.
- Review: yes of aa005cd24177a883f, on e540afc45 and gone over to c5708c15b.
- Tree: 61434733b84934ee4aa5d7b4de65e11c476e1d3f
- Next: `done` by the reviewer, then landing place 2. To go back: revert the 3 commits.
