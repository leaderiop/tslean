---
id: T-P6-610
title: "The differential test never runs a class member on its own, nor a function that takes a callback"
phase: P6
lane: drt
status: done
owner: obj-O6
claimed_at: 2026-12-29T09:54Z
size: L
priority: critical-path
depends_on: [T-P6-313]
human_gate: null
touches:
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/drt-blind-spots.test.ts"
  - "packages/cli/test/drt-class-member-kinds.test.ts"
  - "packages/cli/test/drt-nothing-compared.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/cli/test/effect-gate-corpus.test.ts"
  - "packages/cli/test/fixtures/drt-blind-spots/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/drt/src/as-called.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/handed.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/blind-spots.test.ts"
  - "packages/drt/test/handed.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/no-codec-agreement.test.ts"
  - "packages/translate/test/oracle-class-members.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/unknown-codec.test.ts"
  - "packages/tsir/src/value.ts"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/changes/CCR-EL-610.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/decisions/014-differential-random-testing-gate.md"
  - "vitest.config.ts"
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/**"
  - "scripts/throw-free.mjs"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P6-610 — The differential test never runs a class member on its own, nor a function that takes a callback

> **Split off T-P6-313 on 2026-12-29 by obj-O6.** That task has aliases, key orders, numbers and keys that hold `undefined`. These two situations need a new form of input, not another draw.

## Goal
A method, a getter and a constructor of a class are run and compared by themselves, and a function with a callback parameter is run with callbacks that write, that return a value for `void`, and that read further arguments.

## Why
Every declaration of the two kinds stands under `notRun`, so no case can find a false statement about it. S10 and S13 of the [coverage study](../../../reports/coverage-study-2026-12-26.md) are false statements about callbacks; T-P6-302 and T-P6-303 closed those that were known, by reading.

## Read first
- EL-COMP-009 §7.3 (forms), §8 (what is not run), §8.7
- [ADR-EL-014](../../../../spec/decisions/014-differential-random-testing-gate.md): "A form for function values is added with the first declaration that needs one"
- `packages/drt/src/as-called.ts`: the ways a case calls Node, kept by confirmation, replay and shrinker

## Instructions
1. Class members: an instance is drawn as its constructor makes it, with drawn arguments, never as a bag of fields. The request names the constructor's arguments and the member's.
2. Callbacks: a finite table from arguments to answers, the same in Node and in Lean, with one answer for everything else. In Node the same table also writes an object that it can reach, returns a value where the type says `void`, or reads one argument more, by the number of the case.
3. One commit for each, with a seeded defect that only the new cases find. Land class members first.
4. Count both in `situations`.
5. **A drawn value that belongs to no member of a union** (from instruction 5 of T-P6-313, which that task did not do): an open record, the one a union of records with no tag maps to, is drawn field by field, so `{ readonly a: string } | { readonly b: string }` gets a value of no member (`{}`, 5 of 400 samples), which no typed caller passes. Draw one member, then its keys. The TSIR does not say which keys a member has: read T-P6-298 first.

## Acceptance criteria
- [x] for each situation, a seeded defect is found with the new generator and not with the old one
- [x] no case holds a value of no member of an untagged union of records, or the report counts such cases by name (instruction 5)
- [x] the number of declarations under `notRun` for these two reasons, before and after, on the corpus, qadi and tempo
- [x] the corpus gate still ends within its time budget
- [x] Hand-applied mutants of each changed rule are killed (6 live, judged in the review entry)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- A callback that writes makes a statement false that rests on `a:function-input`. Such a case is no defect where the entry names it: the report has to tell the two apart.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T09:54Z · obj-O6 · todo → claimed
- Claimed before T-P6-313 is done, on the coordinator's word. Branch `tsl/T-P6-610`, on c683003ec of `tsl/T-P6-313`; it lands after it.
- Order: class members, then callbacks.

### 2026-12-29T15:43Z · obj-O6 · claimed → review
- Did: (1) a method and a get accessor run on an object that the constructor makes, a constructor and a static by themselves (`oracle.ts` `renderMade`, `Oracle.lean` `onMade`, the worker's `exportOf`). What the object holds is compared before and after the member; a change is a `shape` divergence, also when the object is too large to be read only after the call. (2) A parameter that is a function gets one that gives one of three answers of the request. One number picks it: it starts from a drawn text of the request and goes on over all the arguments, each encoded at its type (`inputOf`, `TsLean.Oracle.digest` and `callback`, `packages/drt/src/handed.ts`). In Node it also writes, reads further arguments or answers for `void`, unless an entry `a:function-input` of the declaration, or of the constructor of its object, assumes that it does not. (3) A case that holds a record of an untagged union is counted (`untagged-union`), and its divergence says so. (4) `notCompared` in the row of each function, and a line before the number of compared functions, name what no case can show of it.
- The two reviews (a16a6959638695214). Of f72f24dd6: each of its programs is a row of `drt-blind-spots.test.ts`. Of ab864c841: without the text, two arguments whose numbers have one rest by three shared their answer in every case; `sorted` and `orTwo` are rows. 4,000 texts of my own, 300 pairs of values: no pair is always tied, the most tied is `""` against `[]` (0.88).
- On top of T-P6-604 (one conflict, `tsrunner.ts`): a member and the constructor of its object run inside `during`, so a fault that the constructor leaves behind comes from its call; the module still loads from a message, after `handed.ts`.
- Acceptance, on b29ca9e20 (base 4223e3273). The head is the same change on 5bdea8c6a, which has the same code as 4223e3273 (`git diff` of `packages lean spec scripts` is empty); there the types, the five test files of this task (96 passed), `check-front-hygiene`, the spec checks and `check-lean-axioms TsLean` exit 0 again:
  - `pnpm ts-lean drt --profile pr`: exit 0, 229 of 229 compared, 44,407 cases in 8.9 s, 0 divergences, 0 flaky, 0 harness; `.reports/tsl/drt/pr.json` is byte-identical to the committed one.
  - `npx vitest run` of `packages/drt/test/` and of the files of `translate` and `cli` that the change touches (`oracle*`, `mutation-emit-oracle*`, `drt-*`, `effect-gate-corpus`, `record-class-instances`, `analyze*`, `replay*`): exit 0, 82 files, 1301 passed, 1 skipped.
  - `tsc -p packages/tsconfig.json --noEmit`: exit 0. `lake build TsLean.Tests.Oracle`: exit 0 (before the rebase; no Lean file of mine changed in it).
  - Before the rebase onto 4223e3273, on `main` of the day, exit 0 each: `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr`, `check-doc-examples`, `check-lean-axioms TsLean`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `gen-lean-tokens --check`, `record-tsir --check` (504 recordings). `check-plan --touches-diff T-P6-610`: exit 0, all inside.
- `notRun`: exported declarations that run, before → after: corpus 227 → 229 of 229; qadi (`tsconfig.whole.json`) 72 → 73 of 73; tempo (`tsconfig.ts-lean.json`, from its own folder) 13 → 13 of 60, none of whose refusals is one of the two reasons. The new one of qadi, `fieldsClause`: 80 cases agree, 120 are outside the model, 0 divergences.
- Probes, by hand. The first round, 72: 42 killed; of the 30 that lived, 24 got rows and were killed, five were of code that is gone since, and the last is under *Living* (`analyze.ts`). The second round, 44, on ab864c841: 25 killed. **The other 19 proved nothing**, because one row was red on the clean code; they were run again after a green clean run, and 16 are killed, six of them only with a new row or a new assertion and one by a `#guard` of `Tests/Oracle.lean`. For the text and the growth, 6: all killed, one with a new row; without the text on both sides `sorted` has 0 divergences. For the lines shared with T-P6-604, 4: 2 killed. The 25 and the first round were run before the text was added and are not run again.
- Living, 6: the limit on the size of a picture (`MAX_NODES`) and `handed` left out when no call needs it cost time only; `if (!(error instanceof Refused)) throw error` in `inputOf` needs a fault of `codecOf`; that the module waits for `handed.ts` is an order that no input decides every time; the message when `handed.ts` does not load needs a broken installation; `inputs: "given"` in `analyze.ts`: no test of `analyze*` or `replay*` sees it (123 pass without it). The view itself has a row in `drt-blind-spots.test.ts`, and what `analyze` does with a method is T-P6-628.
- Tree: 87dbca916f392b991f2f1cb3c1304bd07fd17ccc before this entry; base 5bdea8c6a (place 1, not on `main` yet when this was written).
- Regenerated artifacts: `.reports/tsl/drt/pr.json`, one recording.
- Flakes: none.
- Not ticked: the hand mistakes, since 6 live (above), for the reviewer to judge; `pnpm check`, deferred to the sentinel.
- Deviations: 1. Instruction 5 is met by the count, not by drawing one member: the TSIR does not say which keys a member has, and two unions with the same fields are one record on purpose (T-P6-298). 2. Instruction 2 asks for a table from arguments to answers: it saw only the part that its rows named, so a number of all the arguments picks the answer. 3. A function in a record, a list or an answer, one that an Effect function takes, and one that throws are not drawn; the blind spot says so. 4. A made entry whose constructor or member writes an argument, or whose two throw types differ, is refused with the reason. 5. The whole suites of `translate` and `cli` were not run (coordinator, 2026-12-29: only what the change touches). 6. Estimate miss: seven files more in `touches` (06b1c1d28).
- Open: T-P6-628 (`ts-lean analyze` on a counterexample of a method). An object with more than 50,000 rows before the call is not compared.
- Next: it lands after T-P6-604.

### 2026-12-29T15:50Z · obj-O1-rev-262 · review → done
- Read: the commits after ab864c841 in full, and what the rebase onto 5bdea8c6a changed in the eight before (`git range-diff`: only `tsrunner.ts`). The two findings of ab864c841 are repaired.
- The meeting with T-P6-604 in `tsrunner.ts` is right: the object is made inside the function that `during` calls, so what a constructor leaves behind belongs to its call; the module is still imported from a message, which is now sent after `handed.ts` is there; when that file does not load, every call gets a load failure and nothing hangs.
- Ran on 95476574d: `handed`, `tsrunner`, `blind-spots` of `drt` and `oracle-class-members` of `translate`, 226 of 226. Six mistakes by hand against `handed.test.ts`, clean run green first, all killed: no `during`, no `ANSWERS`, `handed` not given to the worker, growth not seen, no text in the pick, the module never begun.
- My own program with real Lean, 100 cases each: `"asc"` and `"desc"` exchanged 27 divergences, 2 and 0 exchanged 31; a member that adds to a nested map and one that empties a set 100 each; the constructor beside them 0.
- The mistakes that live: accepted. Two cost time only, three need a broken installation, a fault of our own codec or an order that no input decides. `inputs: "given"` is needed: without it `analyze` would hand the record of a counterexample to the constructor as its first argument. Instruction 4 of T-P6-628, claimed on top of this task, asks for the row that finds it.
- Not run by me: the corpus gate, qadi and tempo; the committed `pr.json` says 229 of 229 and 44,407 cases, as the entry above. `pnpm check` stays with the sentinel.

### 2026-12-29T15:54Z · obj-O1-rev-262 · note
- Correction of my entry above: that `analyze` without `inputs: "given"` would hand the record to the constructor I took from the runner and did not run. The author ran it: the output is the same with and without the option, since `openReplayTarget` replaces every entry of the table by one read from the TSIR. So the option protects nothing today; T-P6-628 repairs that and takes the option out. The verdict stays.
- Joined with T-P6-616 (375bb5b7c), which changes `tsrunner.ts` too: `git merge-tree` has no conflict, the types pass, and `handed`, `tsrunner`, `tsrunner.property`, `blind-spots` and `drt-blind-spots` pass, 211 of 211.

### 2026-12-29T16:59Z · obj-O6 · plan amendment (PROTOCOL §6.3, M2)
- `touches` += `.reports/tsl/drt/mutation.json`: check-step 86 is red on 27f02a7a5, 53 of 717 results are of programs whose module this task changed. No active task holds the report.
- `touches` += `vitest.config.ts`: the gate `source-readers` asks for `handed.test.ts` in the list of the tests that start processes.

### 2026-12-29T17:07Z · obj-O6 · note (done stays; PROTOCOL M3)
- Check-step 86 was red on 27f02a7a5. The branch is rebased onto `main` (d01c70d34 and this task's amendment; of `packages lean spec scripts` only `spec/CHANGES.md` differs from 27f02a7a5), and the 53 results whose program changed were run again there.
- `node scripts/drt-mutation.mjs --jobs 3 --scope program`: exit 0. "717 mutants: 672 killed (14 by the nightly profile), 0 survived, 0 not compared, 38 equivalent, 5 outside only, 2 unreachable, 0 stillborn, 0 errors; kill rate 93.72 %". `--check-fresh --scope program`: exit 0.
- Against the report before: the same 717 ids, and no result has another status. One kill came from the nightly profile and now comes from the short one (`iterative-json-depth-guard.ts#exceedsJsonDepth:const+1:3`, case 79), so 15 became 14. In `field-path-project.ts#projectRec` some kills come at another case (1473 before, 2038 now). The 664 results that are older than a shared input are not repeated; the task owes no run for them (M1).
- Two more rows of the gate were red on 27f02a7a5 and would have come after step 86. `source-readers`: `handed.test.ts` starts processes and was not in `SPAWNING_TESTS`. `guards`: `drt-corpus.ts` looked for the `#` of an id by hand; now `idName`. Neither changes what a run does. `gate.mjs --only` `static-steps`, `source-readers`, `guards`, `source-rows`: exit 0 each on this head.

### 2026-12-29T17:21Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/cli/test/drt.test.ts`, `packages/translate/test/no-codec-agreement.test.ts`, `packages/translate/test/unknown-codec.test.ts`: rows of T-VAL-06, T-TRK-55 and T-P6-412 expect that a parameter which is itself a function is refused; this task gives it an entry. Found by ab8aa09ce4c03d8c2.

### 2026-12-29T17:42Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/cli/test/golden/corpus.report.digest.json`: the report of the corpus says of `Directory.findUser` and `SignatureHistory.signaturesFor` that they are compared themselves, no longer through a function that uses the class. All claims in the digest are the same; its size and hash are not.

### 2026-12-29T18:25Z · obj-O6 · note (done stays; PROTOCOL M3)
- Four tests stated what was so before this task. `drt.test.ts` (T-VAL-06), `no-codec-agreement.test.ts` and `unknown-codec.test.ts` expected that a parameter which is itself a function is refused: such a parameter is now drawn, and each file has a row for that; a function inside a list, and a function as a result, stay refused and keep their rows. `verify.test.ts` compares the digest of the corpus report: in the rows of `Directory.findUser` and `SignatureHistory.signaturesFor`, `node` goes from "through" to "itself"; every claim is the same.
- Counts, on 284448c61 where nothing else is said. After the rebase onto 4e2da572a the code is the same (`git diff 284448c61 HEAD -- packages lean spec scripts tests fixtures .reports vitest.config.ts` is empty).
  - `packages/translate/test packages/tsir/test packages/drt/test`, whole: 518 files passed, 9090 tests passed, 1 skipped, no error. The run began on f1fe0010c, before the three tests were repaired; the two of them that are in `translate` were also run after it: exit 0.
  - `packages/cli/test`, whole, on 100b7e41c: exit 1, 87 files, 2420 passed, 1 failed: the digest, which 284448c61 writes again. `verify.test.ts` on 284448c61: exit 0, 46 passed.
  - `gate.mjs --only` `static-steps`, `source-readers`, `guards`, `source-rows`: exit 0 each. `check-plan --touches-diff`: exit 0, 43 paths.
- `.reports/tsl/verify/report.json` is committed too, the file whose hash the digest states: sha256 07111daf…, made on 284448c61 by a16a6959638695214 and by me, the same bytes. The branch is rebased once more, onto the amendment for it, which changes plan files only.
- Not run: `pnpm check`, deferred to the sentinel.

### 2026-12-29T18:26Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `.reports/tsl/verify/report.json`: the command of §7 writes it together with the digest. Found by ab8aa09ce4c03d8c2.

### 2026-12-29T18:29Z · obj-O1-rev-262 · second look at 6a5e459ea, `done` stays
- Why: check-step 86 was red on 27f02a7a5. In my first review I had not run it; the static steps of the gate are run on every head from now on.
- Read: the five commits after 750e27a7e. The report of the mutants, the parser of ids in `drt-corpus.ts`, the line in `SPAWNING_TESTS`, the three tests of refusals (the row of T-VAL-06 asks for a function inside a list, which is still refused on both sides; a new row shows that a function as a parameter is drawn), and the digest of the corpus report.
- drt-mutation: reviewer sampled 103 of 717 on f1fe0010c: the 53 results that were written again, and 50 others with all 5 outside only and both unreachable among them; every survivor is in the 53. 58 killed, 38 equivalent, 5 outside only, 2 unreachable: each as in the report before this task and in the new one. No mutant that was killed is missed. The commits after f1fe0010c change tests, the corpus report and its digest only.
- The corpus report: made by me on 284448c61, it has the bytes of the committed one, and so has its digest. Against the report of `main` six leaves differ, all of `Directory.findUser` and `SignatureHistory.signaturesFor`, which are "compared: itself" and were "through".
- Ran: the static steps on 284448c61 and on 6a5e459ea, green (step 86 included); the rows of T-VAL-06 on 100b7e41c, 4 of 4.
- The suites, run by the author: translate, tsir and drt whole, 518 files, 9090 passed, 1 skipped (begun on f1fe0010c; the two files of translate that 100b7e41c repairs were run again after it, and pass here too); cli whole, 87 files, 2420 passed and one red, the digest that 284448c61 renews. I ran that test on 284448c61: green.
- **Not run before the landing: the other 614 mutants.** `drt-mutation --check-fresh --scope program` says that all 717 results are older than a change of an input that all share. This departs from PROTOCOL §9. The coordinator decided it (2026-12-29): one run with `--all` on `main` after the landing, by obj-O1-rev-262, which covers the tasks that land beside this one too. Its result is recorded here. A verdict that is worse than in the report goes to the coordinator at once, and this task is then repaired or taken back.

### 2026-12-29T19:45Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `support/throw-free.ts`, `throw-free-compared.test.ts` and its fixture: the gate of the landing (check `throw-free`) showed that this comparison calls a method or a get accessor without an object, and that it does not find the Lean text of a member of a class. T-P6-528 holds `support/throw-free.ts` too.

### 2026-12-29T19:54Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `scripts/throw-free.mjs`: its text says what the list `not-compared.json` is for.

### 2026-12-29T19:56Z · obj-O6 · note (done stays until the new commit is read; PROTOCOL M3)
- The check `throw-free` of the gate was red on 137215563. `throw-free` called a method or a get accessor with a record as its first argument, which the runner answers with "not-callable"; 17 members of the new fixture `drt-blind-spots/members.ts` met that. Three faults of the comparison, repaired in `packages/translate/test/support/throw-free.ts`:
  - the constructor makes the object of a member, on both sides, as in `drt`. Where Lean has no constructor of the class (an inherited one, a refused one) no call is made, and the reason is `no object: Lean has no constructor of its class`, which needs its entry in the list like every other;
  - the export is asked by `exportNameOf`: with a class as the default export and another one under its name, the wrong class ran (`Positive.isOne` of `drt-blind-spots`, Node true and Lean false);
  - the Lean text of a member was looked up under a part of its name and not found, so every member counted as one that reaches a library function without a body, and only its throw was compared.
- `TZ=UTC node --experimental-strip-types scripts/throw-free.mjs`, all programs, on this commit: exit 0, 0 functions with a fault. No function that is compared for the first time gives another value than Node. 41 functions are named "COMPARED BY NOW": the landing takes them off the list with `--write`.
- The list: 19 entries keep their function and get the new reason instead of "Node: not-callable"; 8 are new, all with the new reason: five members of `Longer` (`drt-blind-spots`) and three of `Wider`, a new class of the fixture. `drt` does not run them either, for the same reason.

### 2026-12-29T22:05Z · obj-O6 · hand mutants of the repair of `throw-free`
- 13 mutants of the changed lines of `packages/translate/test/support/throw-free.ts`, on 7d892c5d1: 8 killed, 5 live (`name`, `refused-maker`, `maker-clock`, `maker-opaque`, `err-type`). The coordinator let the landing go on without rows for the five.
- T-P6-657 has a row for each in its first commit (175655861 on its branch). Each of the five is killed there; `err-type` needed a constructor that throws a record, since a text or an error of the library has the type that the mutant writes.
