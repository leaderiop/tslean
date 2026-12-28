---
id: T-P6-448
title: "A type whose smallest value has a size exponential in its depth stops `drt` for lack of memory, and `verify` gives it to Lean, which needs more than 8 GB for it"
phase: P6
lane: drt
status: done
owner: obj-O7
claimed_at: 2026-12-27T23:43Z
size: M
priority: normal
depends_on: [T-P6-382, T-P6-412, T-P6-435]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/reify.test.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/test/shared-types.test.ts"
  - "docs/cli.md"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/report.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/src/pipeline/steps.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/a-defect-is-loud.test.ts"
  - "packages/cli/test/gave-up.test.ts"
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "packages/cli/test/module-isolation.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/report-size.test.ts"
  - "packages/cli/test/verdict.test.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/encode.test.ts"
  - "packages/smt/test/replay-inputs.test.ts"
  - "packages/smt/test/string-bound.test.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/gave-up.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/src/large-types.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/test/gave-up.test.ts"
  - "packages/translate/test/large-types.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/reported-value.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/reported-value.test.ts"
  - "spec/changes/CCR-EL-479.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/013-tsl-report.md"
  - "tests/import-layers-translate.test.ts"
  - "vitest.config.ts"
  - "packages/drt/test/unknown-values.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-448 — The commands end on a type that many paths lead through

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O7, on the coordinator's order, from T-P6-435.

## Goal
`analyze`, `drt` and `verify` end on every program. A program is refused only for what stays exponential in Lean itself, not for a type that DRT or the replay of `analyze` cannot make a value of: there the report says what was not compared.

## Why
Since T-P6-382 a chain `type K0 = readonly [K1, K1]`, … is written once: 30 levels are about 31 nodes with 2^31 paths. T-P6-382 states that Lean's compiler reads a type as a tree and that no emission can change it. That was not taken apart, so it is a question here and not a premise. Measured 2026-12-27 on a busy machine, under `MemoryMax=8G`:

| Command | Program | What happens |
| --- | --- | --- |
| `arbitraryFor` and one sample | 14 / 18 levels of pairs | 0.2 s / 1.6 s |
| the same | 20 and 30 levels of pairs | out of memory (20: built in 4.8 s, no sample) |
| the same | 20 levels of records with two fields of the next | 1.7 s |
| the same | 30 levels of records | built in 6 ms, then out of memory at the first sample |
| `verify --project packages/translate/test/fixtures/shared-types/tsconfig.json` | `deep.ts`, 30 levels | Lean on `Shapes.lean` for more than 3 minutes with 5.4 GB; stopped after 4 minutes. T-P6-382 measured 12 s for 16 levels |

`analyze` had the same fault in `stringBound`, repaired in T-P6-435.

Not tried: `defaultOf` in `packages/smt/src/reify.ts`. By its text it builds the value of an unbound record input for each path, so a chain of records should do the same there.

## Instructions
Instruction 1 of the first text, the cause in Lean, is answered in the handoff of 00:40Z. The repair of the text is T-P6-450; here is what lets every command end until then (coordinator, 2026-12-28).
1. The translator refuses a declaration by name when a type in it is larger than a limit.
   - The limit counts what Lean writes out: the parameterised types and function types, each path; a structure of ours counts once.
   - It stands where Lean demonstrably does not end within a time that this task states, and not lower. No program that verifies today is refused.
   - The diagnostic names the type, its place and its size, says what the user can do today and names T-P6-450. If an interface with two fields for a level helps, it says so, and a test shows that it does.
   - `extract` and `analyze` still work on such a program.
2. `drt`: the generator stops at a size and the report says so ("not compared with Node beyond …"). The program is not refused for it. Every sample stays a tree (ADR-EL-014, EL-COMP-009 §8.7), so values with shared parts are no way out.
3. `smt`: try a chain of records as an unbound input of `defaultOf`. It may answer `unknown`, never hang.

## Acceptance criteria
- [x] Tests, red before, for `verify`, `drt` and `defaultOf`: a chain of 30 levels ends, and another function of the program is judged
- [x] A row just below the limit builds in real Lean; the time at the limit is stated
- [x] The way out that the diagnostic gives is tested in real Lean
- [x] `extract` and `analyze` on a program past the limit
- [x] The report of `drt` says what was not compared, and `analyze` answers `unknown` where it makes no input
- [x] `compare-outputs`: no program that verifies today is refused; each changed program is named, with the reason
- [x] Hand-applied mutants of each limit are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T00:40Z · obj-O7 · instruction 1, what makes Lean run without end
Hand-written files with a chain of pairs, `lean` 4.34.0 alone, one at a time, one measurement each on a busy machine. Times in seconds at 10 / 14 / 18 levels; a start of Lean takes 0.3.

| Form of a level | Used by | Time |
| --- | --- | --- |
| `abbrev` of a product, as we emit it | no function | 0.3 / 0.3 / 0.3 |
| the same | a `noncomputable` function, or a theorem | 0.3 / 0.3 / 0.3 |
| the same | a function that is compiled, `fun x => x` | 0.3 / 0.5 / 3.5 |
| the same | a structure with a field of it | 0.3 / 0.6 / 4.2 |
| `def`, `@[irreducible] def`, `Except`, a pair of our own with type parameters, a structure with one field | the same function | 0.2 to 0.3 / 0.4 to 0.6 / 3.3 to 5.0 |
| a structure without type parameters and with two fields | the same function | 0.3 / 0.3 / 0.4 |
| `abbrev` of a function type | the same function | 0.3 / 1.2 / error, heartbeats in `whnf` |

- The cause is the compiler of Lean (LCNF), not the elaborator. It writes the arguments of a type constructor out, through `abbrev`, `def` and a structure of one field, and stops only at the name of a type without parameters. So the text of T-P6-382 cannot work and another one can.
- A structure at each 8th level with products between is enough: 14 / 30 / 60 levels take 0.3 / 0.3 / 0.35.
- With structures, 10 / 14 / 30 levels: deriving `Repr` 0.4 / 0.5 / 0.6, `BEq` 0.3 / 0.4 / 0.5, `Inhabited` 0.3 / 0.3 / 0.4, a codec as a named function 0.3 / 0.4 / 0.5, build, swap, `Array.map`, `Option` and a proof by `rfl` 0.3 / 0.3 / 0.35. A codec as an instance of a class does not end: the compiler puts instances in line. We emit named functions.
- A function type behind a structure with two fields takes 0.2 / 0.2 / 0.3, but with one field 1.8 at 18 levels.
- Not tried: the text that the translator emits for a whole program with such structures.

### 2026-12-28T01:00Z · obj-O7 · split
- By the coordinator's decision the refusal, the bound of `drt` and `defaultOf` stay here, and the structures are T-P6-450. The refusal ends with it, for tuples.

### 2026-12-27T23:43Z · obj-O7 · claimed; the limit is measured
Branch `tsl/T-P6-448-large-types`, on T-P6-435. `lean` 4.34.0 alone, nice 19, one run at a time, on a busy machine, `def f (x : T) : T := x`. Parts: a pair, a list, an option and a leaf are one each, a tuple of n members is n - 1 pairs.

| Chain | Largest that builds | Smallest that fails |
| --- | --- | --- |
| pairs | 19 levels, 1,048,575 parts, 9.8 s | 1,179,647 parts, 9.7 s |
| triples | 12 levels, 1,062,881 parts, 8.8 s | 13 levels, 3.2 million, 11.9 s |
| tuples of five | 8 levels, 781,249 parts, 6.7 s | 9 levels, 3.9 million, 14.2 s |
| lists of pairs | 18 levels, 786,430 parts, 8.4 s | 1,179,646 parts, 11.2 s |
| options of pairs | 18 levels, 786,430 parts, 7.8 s | 19 levels, 1.6 million, 15.5 s |
| function types | 17 levels, 262,143 parts, 5.4 s | 18 levels, 524,287 parts, 9.8 s |

- Every failure is the error of the heartbeats of a declaration (200000), which count work and not time: the limit does not depend on the machine. The time to the error doubles for each level (24 levels of pairs: 2 minutes, 2.6 GB); 30 did not end in 4 minutes.
- So the limit is 1,179,645 parts: the smallest size that failed, less one. For a chain of function types between 524,287 parts and the limit it is Lean that gives the error, at the declaration, in about 10 s.
- With the refusal switched off and 20 levels, `verify` fails for a record field, a parameter and a list of the type, and passes for an alias that nothing uses; that one is not refused.
- Files outside `touches` that the branch changes, held by other tasks and amended when those land: `packages/translate/src/{codec,funs,translation,type-decls}.ts`, the new `packages/translate/src/large-types.ts` and its test, `packages/drt/src/run.ts`, `packages/drt/test/run.test.ts`, `tests/import-layers-translate.test.ts`.

### 2026-12-28T00:15Z · obj-O7 · implemented, head eb9270cb4 (CCR-EL-479)
- `translate`: `large-types.ts` counts the written-out parts, and a declaration past 1,179,645 is refused with its place, its size and the way out. Real Lean builds 12 levels of triples (1,062,881 parts, the largest that was measured to build) and 30 levels of pairs with the advised interface at two of them.
- `drt`: a value keeps to about 100,000 parts. A type that is only too large when drawn deep is drawn less deep; the report names the parameter and the depth (`shallower`, and a warning). One without a small enough value is in `notRun` with the size. No parameter of the corpus is drawn differently.
- `analyze`: not only `defaultOf`. Every query declared all records of its module, and Z3 ended out of memory after about 35 s for each function, also for those without such a record. A query declares now only the records it has values of. For 30 levels of records: 2 functions without an answer in 70 s before; 1 refuted and 1 "not replayed: … more than 100000 parts" in 0.8 s now. The report over the corpus (191 functions) is the same file as before. Four pinned hashes of `string-bound.test.ts` changed; the scripts differ only by the declaration that is left out.
- Commands, `nice -n 19` under `MemoryMax=8G`: `verify` on `shared-types` passes in 25 s; before, Lean did not end in 4 minutes. On 30 levels of pairs with two other functions `extract` takes 1.7 s, `analyze` 9 s, and `verify` passes with one function refused and two built.
- `compare-outputs --base 79a0b2fa9`: 0 of 660 programs changed, 1 without an end on both sides. That one is `shared-types`: `spell` in `scripts/lib/output-worker.mjs` writes a shared type once for each path. Compared by hand between the two checkouts: the same TSIR but for its hash; 37 declarations more refused, all in `deep.ts` with types of 10^8 parts and more; `input.ts` is as before. The comparison ran before the change of `encode.ts`, which it does not read.
- Mutants: 19, all killed at the end. `codec-made` survived first and has an assertion now. The kill of `no-size-limit` is by the time limit: without the bound the solver does not end.
- Targeted tests: `translate` 3 files, `drt` 4, `smt` 11, `cli/analyze`, the import layers; `typecheck:packages` and the front hygiene. No whole suite and no full check (PROTOCOL §9.2).
- Open: a query that does use a record of 14 levels or more can take Z3 longer than its own time limit (a comparison of two fields of 14 levels, written by hand, was stopped after 60 s). `spell` above. Neither is in this task.
- `touches` lacks these files too, for the amendment: `packages/smt/src/encode.ts` (T-P6-435 has it), `packages/smt/test/{encode,replay-inputs,string-bound}.test.ts` and `spec/`.

### 2026-12-28T02:11Z · obj-O7 · the limit of the entries before this one was wrong; handoff, head 46f04ea26, for a868d9042a7000864
Branch `tsl/T-P6-448-large-types`, on T-P6-435 (7fdb9105d), T-P6-410 and `tsl/train-second` at 246e88e77. It is rebased once more on the final head of that train.

**What was wrong.** 1,179,645 parts came from functions that take the type and also return it. A function that only takes it builds 1,572,863, so eb9270cb4 would have refused programs that build. Measured again on the text that the translator emits, Lean 4.34.0, parts of the largest type that builds / the smallest that does not:

| Where the type stands | Pairs | Functions |
| --- | --- | --- |
| a parameter | 1,572,863 / 2,097,151 | 131,072 / 262,144 |
| a list as a parameter | 1,179,647 / 1,572,863 | 131,072 / 262,144 |
| a field of a record | 589,823 / 1,048,575 | 262,144 / 262,144: it builds as the second field and fails as the first |
| parameter and result | 589,823 / 1,048,575 | 65,536 / 131,072 |

Pairs with a function in them, functions of pairs, and options of functions build at 15 levels in the four places; the front end refused the deeper ones that were tried (`TSL-E118`, its bound on nesting).

**What it does now.**
- Over 2,097,150 parts a declaration is refused before Lean is asked. No chain of that size or more built in any place.
- Below it Lean decides. When a build of `verify --project` or of the oracle of `analyze` fails with a limit that Lean counts (heartbeats, `maxRecDepth`), the declaration at that place is refused (`TSL-E500`, with Lean's message), what uses it is refused with it, and the project is translated and built again (`gave-up.ts`, `runSteps`). Any other error, the kernel's `deep recursion detected` and a time limit in seconds stay failures. The corpus is never retried. A build that passes takes the same way as before.
- A proof that names a refused declaration says so, with code and reason, for every refusal. The verdict is `fail`, as before, and no theorem of that proof file is reported.

**Seen with real Lean** (`packages/cli/test/gave-up.test.ts`): 17 levels of functions taken and returned. The function and its caller in another module are refused; a type that only it uses, and the two other functions, keep their answers; two theorems about those are PROVEN; theorems about the refused two fail with the reason. `analyze` on the same program replays both other functions in Lean, which agrees. `large-types.test.ts` has one type below and one above for six pairs of kind and place.

**`compare-outputs` and `shared-types`.** It cannot compare that program: `spell` in `scripts/lib/output-worker.mjs` writes a shared type once for each path, 2^30 times. By hand, limit off against on: 37 of its 93 declarations are refused, all in `deep.ts`. `pairedWith` has about 10^8 parts, the others about 2 · 10^9:
- types: `SumT`, `SumN`, `Sum`, `Holder`, `HoldK`, `HoldP`, `RecordA`, `RecordByNameNRecT`, `RecordManyValue`, one instance of `Box`;
- functions: `apply`, `both`, `box`, `built`, `claimed`, `claimedHolder`, `claimedSame`, `copied`, `counted`, `first`, `flat`, `generic`, `guarded`, `held`, `kept`, `last`, `lastIndex`, `listed`, `mapped`, `pairedWith`, `pick`, `sum`, `swap`, `updated`, `widened`, one instance each of `keep` and `same`.

Proof for two of them that Lean did not end before: `swap` alone gave no output in 564 s, `pick` alone none in 498 s, with 9.8 GB resident at the last look. A SIGTERM ended both; it was not from my time limit of 600 s, and I do not know who sent it.

**The queries of `analyze`, old encoder against new**: 668 projects, 16,958 functions, unrolling 3. 11,961 have the same scripts; 4,997 differ only by record declarations that are left out. Those were solved with both: every answer is the same (kind, depth, exactness, reason).

**Checks.** Passed: `large-types`, `gave-up` (both), `shared-types`, `pipeline`, `module-isolation`, `oracle-build`, `verify`, `drt`, `cross-module-ref`, `translation`, the import layers, 4 files of `smt` and 2 of `drt`; typecheck, both import checks, front hygiene. Of 17 more mutants 16 are killed; `oracle-forever` survives and is equivalent, for a refused declaration is not emitted and so not named again. Two of them survived at first: one was too weak and has a sharper form, one has a row now.
Not run: `compare-outputs` and `record-tsir --check` on this head (once, on the final head of the train), whole suites, a full check.

**Open.** A failed declaration costs up to a minute on a busy machine, then a second build. The `touches` of this task lack the files that other tasks hold; the list grows by `packages/cli/src/corpus.ts`, `packages/cli/src/pipeline/{drt-corpus,locate,oracle-build,steps,target,verify}.ts`, `packages/cli/test/{gave-up,module-isolation,oracle-build,pipeline}.test.ts`, `packages/translate/src/{gave-up,index}.ts`, `packages/translate/test/gave-up.test.ts` and `vitest.config.ts`.

### 2026-12-28T02:24Z · obj-O7 · correction: `swap` and `pick` reached a memory limit; out of memory is named now, head 26fdb831c
**Correction of the entry before.** The SIGTERM was the end of my own scope. I ran both under `MemoryMax=8G` without swap; the journal has `swap` as run-p3330948, 02:53:54 to 03:03:19, and `pick` as run-p3760855, 03:03:19 to 03:11:36, each with "8G memory peak" and "Failed with result 'oom-kill'". The kernel killed `lean` at 8.3 GB of its own memory (9.8 GB resident with 1.5 GB of files), and systemd ended the rest with SIGTERM. So what is shown is that Lean needs more than 8 GB for each of the two, after 564 s and 498 s. That Lean has no end on them is not shown, nor by the 4 minutes with 5.4 GB of the first entries. The comments and the change history that said "does not end" are corrected.

**What a user sees when Lean runs out of memory.** Tried with real Lean, 28 levels of pairs, the limit of this task off:

| Cause | `verify` said before | It says now |
| --- | --- | --- |
| the system kills Lean (`MemoryMax=2500M`) | `… was not built: Lean exited with code 137` | the same, and "it was killed, as the system does when the memory of the machine or of the run is used up" |
| Lean gets no more memory (`ulimit -v`, `lake build` alone) | `… Lean exited with code 1`; its line `INTERNAL PANIC: out of memory` was dropped | `… Lean ran out of memory (INTERNAL PANIC: out of memory) \| Lean exited with code 1` |

It was a failed build and never a refusal, before and now; but it did not name the memory. The second row "now" is from the recorded lines in a test, not from a whole `verify`. The failure also stands when the same module has a located error, which hid it. In `analyze` it is the reason of `oracle unavailable`, before the warnings of the libraries; as for every missing oracle the Lean side is skipped, the reason is in the report, and the exit code stays 0. Code 137 is only the kill, so the text gives memory as the usual cause.

When the system ends `ts-lean` itself with the whole scope, as it did here, nothing can be printed; `systemd-run -p OOMPolicy=continue` keeps the rest alive.

**Checks.** `pipeline`, `module-isolation`, `oracle-build`: 130 passed; `import-layers-translate`; typecheck, builtin ids, import checks, front hygiene. 4 new mutants, all killed. The commit after them changes comments and one line of the change history of EL-COMP-008 only. Not run: whole suites, `compare-outputs`, `record-tsir --check`.

### 2026-12-28T03:04Z · obj-O7 · the two findings of the review repaired, head d726c7ab7, approved by a868d9042a7000864
**1. The limit of a type's size refused programs that build.** With an unused local list or local function, 2,359,297 parts build and 2,621,441 fail; the limit was 2,097,150. Since what Lean gives up on is left out by name, our limit only has to guard the memory, so it stands where that begins: 8,388,606 parts, 21 levels of pairs. The message says so, and claims nothing of what Lean can build. Measured on Lean 4.34.0, one function with a chain of pairs as its parameter; a module of ours takes about 1.6 GB without it:

| Levels | Parts | Memory at the most | Time to Lean's error |
| --- | --- | --- | --- |
| 21 | 4,194,303 | 1.90 GB | 28 s |
| 22 | 8,388,607 | 1.90 GB | 23 s |
| 23 | 16,777,215 | 2.16 GB | 43 s |
| 24 | 33,554,431 | 2.69 GB | 91 s |
| 25 | 67,108,863 | 3.74 GB | 173 s |
| 26 | 134,217,727 | 5.84 GB | 317 s |

Eight functions of 22 levels take 1.91 GB and 175 s: the time adds up, the memory does not. Function types take 1.72 GB and 15 to 22 s at any size.

**2. `gaveUpIn` went by a folder name.** It takes the path as Lean names it, and only a file that this run wrote. `leanModuleOf` and `lakeFailures` had the same fault. A row with a real build has a proof in `MyProofs/TsLeanProject/Input.lean`.

**Checks.** On the head: `large-types`, `shared-types`, `gave-up` of the translator, 46 passed; typecheck, builtin ids, imports, front hygiene. On the same code before the commit: `gave-up` of the cli with real builds, `module-isolation`, `pipeline`, `oracle-build`, 61 passed. 3 new mutants, all killed. Open: the rebase on the final head of the train, `record-tsir --check`, `compare-outputs`.

### 2026-12-28T03:21Z · obj-O7 · review → claimed: d726c7ab7 is NOT to be landed, its approval is withdrawn
`analyze` can end without a report. Functions with a parameter of 15 levels that they never read get its default value, and the whole value goes into the report: one function gives 65 MB, six give 390 MB, and nine end with "Invalid string length", exit 1, no report and no finding on the terminal. a16a6959638695214 found it in the review of T-P6-463; measured on d726c7ab7 alone.
In work: one writer for the values in the report, on the terminal and in `drt`. A large value has each equal part once, what is still too long is cut and says so, the report has a total, and a report that cannot be written leaves the findings on the terminal and an exit code that is not 0. a868d9042a7000864 reviews that part on the next head.

### 2026-12-28T05:12Z · obj-O7 · claimed → review, head ce190c103
a868d9042a7000864 approved the report writer at dc180f1d2. One commit follows, for their remark: a value that comes with shared parts is unfolded first, so it is written and hashed as the same value written out.

**What changed since d726c7ab7.**
- One writer for values, `packages/tsir/src/reported-value.ts`, for `analyze` and `drt`, in the file and on the terminal. A large value has each equal part once and stays a `tsl-value` (the real oracle answered such a request as it did the whole one). Over 20,000 characters of text it is cut (`analyze --value-limit` writes more), with its length and the SHA-256 of the whole.
- A cut value is never taken for a whole one: `fromJson` and the Lean decoder refuse it, and `claimInvariants` refuses a report whose cut value lacks its length or hash. Every replay runs on the whole value.
- All rows together take at most 100,000,000 characters. A report that cannot be written gives exit 1 from `analyze`, `drt` and `report`, and the findings are printed all the same.
- Nine functions with an unread parameter of 15 levels: no report before; now ten REFUTED and 58 kB.

**Guards.** `walk-guard`, `spread-calls`, `id-grammar-guard` and `translate-front-free-guard` were red on the approved heads of T-P6-410, 435 and 448; I had not run them. Repaired: T-P6-410 at d9e283c51, T-P6-435 at 938bac3f6, and here. The gate's quick checks without `plan-state` are green on 9fa06fc56 but for `memo-in-tests`, which names two tests of the train (T-P6-401, T-P6-407) that its next head has repaired.

**Checks.** `report-size`, `reported-value` and `claims`; `drt.test` with `analyze-lean-replay` (65); the tests of the translator and of `gave-up` that this task touches (55). 21 mutants of the writer: the survivors got rows and are killed, two conditions without effect are gone. The suites of `drt`, `smt` and `tsir` run on ce190c103's parent and are not finished; a run of them together ended at my memory limit of 8 GB (T-P6-470).

**Before it lands.**
- After T-P6-465, which builds the generated library before the proof library: `gaveUpIn` has to read the first build only, with a row in which a proof library prints exactly the line it looks for. A proof can print any file name and any head of a job, so nothing less than two builds closes that.
- On the final head of the second train: `record-tsir --check` and `compare-outputs`, once.

### 2026-12-28T05:37Z · obj-O7 · the suites on dc180f1d2
`drt`: 765 passed. `smt` and `tsir` with `analyze`, `report` and `report-size`: 2,999 passed and 1 failed, the row of ce190c103, which was saved in the worktree during the run and met the old code. a868d9042a7000864 ran `reported-value` and `report-size` on ce190c103: 23 passed. The suites were not repeated there.

### 2026-12-28T19:33Z · obj-O1-rev-430 · review → done (head 9174b7419, on main ffa762b3b)
- Did: independent review. The code and the text were approved at 27e24f68b, the test table of the last commit at ab0c3314b (the same patch here).
- Range-diff of 9eae701e8 against 9174b7419, 23 commits: 20 "=", three "!", read here. In 2 only a neighbouring line differs. In 1 and 10 it is T-P6-530, which is below them now: the import line of `packages/drt/src/arbitrary.ts` (`minOf` is not used any more, `maxOf` stays), and in `packages/drt/test/arbitrary.test.ts` the import lines and the place of the block of T-P6-530 after the one of this task. No line of either task is lost.
- Acceptance, by the reviewer on 9174b7419: `npx vitest run --maxWorkers=2 packages/drt/test/arbitrary.test.ts packages/drt/test/unknown-values.test.ts packages/drt/test/run.test.ts` exit 0, 157 passed.
- By the author, not repeated: the mutants, the suites on earlier heads, the type check of this head.
- **Not run on this head by anybody yet, and a condition of this entry:** `record-tsir --check`, `compare-outputs` against main (no program that verifies today is refused, each changed one named), step 89 for both proof libraries, and the suites of drt, cli, translate and smt. obj-O7 runs them with the joint gate. If one is red, or a program is lost, this entry does not hold and the head comes back to the reviewer.
- Valid for one move, onto a later main or into the joint branch, if the range-diff shows only "=". Otherwise the head goes back to the reviewer.
- This entry is for T-P6-448 alone. T-P6-463, whose three commits stand in the same branch, has its own reviewer.
- Tree: d73fd9e0a5ddbae85e38e1e32031d86709a9eb6a (9174b7419)
- Baseline-only: no
- Probes: those of the earlier rounds; none on this head
- Regenerated artifacts: none by the reviewer
- Flakes: none
- Deviations: none
- Next: the joint gate.

### 2026-12-28T20:20Z · obj-O7 · compare-outputs, and what it could not compare
**The tool.** `compare-outputs --base 0104f8575 --head 0873f28a2`, main against the joined tree of gate 2: 0 of 703 programs changed, 0 new, 0 gone, 2 without an end on both sides. It could not compare those two, printed only their number and exited 0 (T-P6-562 repairs that). Both were compared by hand, each shared value hashed once. The result of the front end is the same for both; the translator differs as follows.

**`packages/front/test/fixtures/no-prototype-deep`**, on main since T-P6-382, not named in this task before:
- `first` goes from emitted to refused, TSL-E500: its parameter is a chain of pairs with about 1 · 10^9 parts. `named` and the types stay.
- This is an improvement and no lost program. With main's text, Lean 4.34.0 was killed at 10 GB after about 8.5 minutes on the module that holds `first`, and left no result, so nothing of that module was built. With the limit all four modules of the program build in about 1 s each, and the refusal gives its reason.
- The limit of what was shown: killed at 10 GB after about 8.5 minutes. Not that Lean never finishes.

**`packages/translate/test/fixtures/shared-types`:**
- The 37 declarations of `deep.ts` named above go from emitted to refused, the same ones.
- `claimedAgain`, `claimedMore` and `listOfTwo` of `refused.ts` were refused before and still are, now for the size of the type of a parameter. The first two were TSL-E500 for another reason; `listOfTwo` was TSL-E512 and is TSL-E500. The size of a type is asked before the body is translated.

a868d9042a7000864 translated both programs independently, with the same numbers, and keeps the entry above, as long as the suites of cli and translate and step 89 are green.
