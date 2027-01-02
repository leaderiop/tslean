---
id: T-P6-900
title: "A verify checks what its program and its theorems rest on, and not the whole of our library again"
phase: P6
lane: process
status: in-progress
owner: obj-landing-2
claimed_at: 2027-01-02T16:05Z
size: M
priority: normal
depends_on: [T-P6-895]
human_gate: null
touches:
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/never.ts"
  - "packages/cli/src/lean/verdict.ts"
  - "packages/cli/src/lean/repository-built.ts"
  - "packages/cli/test/lean-own-library.test.ts"
  - "scripts/gen-judge.mjs"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-900 — What a verify has to check of our own library

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-landing-2, by decision of the coordinator. Two readers judge the design, each without the answer of the other. No line of the checking program changes before the coordinator has decided, and no option that leaves out a check is added, for tests neither.

## Goal
A `verify` of a small program does not spend half of its time on parts of `TsLean` that neither the program nor its theorems use. No PROVEN rests on less than before.

## Why
Each `verify` loads the program, its proofs and `TsLean`, and then does everything for every constant of all three. A program of 6 functions with 8 theorems was measured: 4,470 constants, of which 14 are the program's and its proofs'. These 14 rest on 51 constants, themselves included. The report already counts so: "kernel replay of 51 declarations ok".

Processor time in ms on a busy machine (load 111 to 121), one run each, the checking program unchanged and its functions called one by one. Small: the program above. Corpus: `TsLeanCorpus` with `TsLeanProofs`, 11,351 constants, of which 6,895 are their own; these rest on 7,797.

| Step | small, all | small, the 51 | corpus, all | corpus, the 7,797 |
| --- | --- | --- | --- | --- |
| kernel replay, with a second loading of the toolchain | 4,150 | 1,170 | 10,740 | 8,030 |
| of it the loading alone | 1,150 | 1,150 | 1,370 | 1,370 |
| names that look alike | 1,790 | 570 | 3,160 | 2,440 |
| names that do not read back | 470 | 10 | 1,170 | 760 |
| axioms reached | 540 | 70 | 890 | 850 |
| sum | 6,950 | 1,820 | 15,960 | 12,080 |

On a calmer machine the whole checking program took 7.5 s for the small one, of 10.1 s for the whole `verify`. So A below should save about half of a small `verify`; that is a calculation, nothing was built.

## What PROVEN rests on today
1. Lean's toolchain as it lies on the disk, and its kernel.
2. Our checking program, held by its committed hash, or read as text.
3. The compiled files of `TsLean`, held against committed hashes (`repository-built.ts`, `own-library.ts`), and those of the generated library against their traces.
4. The replay in this run: the kernel accepts every constant outside the toolchain.
5. What the statement shows is what it says: the checks of names, and the reading without notations and options of any library.

## A. Only what is used is replayed
**Form.** The roots are all constants of every module that is not one of the modules of `TsLean` named in `repository-built.ts`, and also every theorem and every declaration that the report speaks of, wherever it stands. `closureOutside`, which exists and serves the separate runs today, gives what they rest on, axioms and copies of theorems included. Replayed are these. Where the sources of `TsLean` are not those of the committed hashes (`ownLibrary` is `changed`), everything is replayed as today. The audit of `TsLean` itself (`scripts/check-lean-axioms.mjs`, INV-EL-003) stays whole.

**PROVEN then rests on** the same five points. Only point 4 reads: every constant that the program or a theorem uses.

**To get a false PROVEN** somebody would have to alter the same things as today. An altered constant of `TsLean` that is used is replayed. One that is not used is no longer reported by the replay, and no theorem says anything about it.

**Why nothing outside the closure can matter to a proof.** The kernel checks in an environment that holds the toolchain and what was replayed, and nothing else. A constant that the closure had missed is unknown there, so the theorem is refused and not believed. Tried with the small program: each of the 37 constants of `TsLean` left out of the 51, one at a time. 36 times the replay failed. Once it did not: `TsLean.JsNum.rec`. The kernel makes a recursor itself from its type and uses that one; the replay only compares the library's copy with it, and without the copy there is nothing to compare. The closure follows recursors, so the comparison stays for each that is used.

**What else the run reads of constants outside the closure, and what has to be true of it:**
- *Notations, options, unexpanders:* loaded as data and reset to the toolchain's (`withToolchainExtensions`, `onlyBorneOut`). The replay says nothing about them today either.
- *Structures, matchers, instances of our modules:* taken from entries of all modules. A structure is read from the kernel's constants, and a matcher counts where the kernel finds both forms equal (`checkedMatcher`). What a statement shows is named in it, so it is in the closure. **Both readers refuted this last sentence; see "The two answers".**
- *Opaque constants* (`opaquesIn`): the walk goes through all, but the answer is taken from the names in a statement, which are in the closure.
- *A theorem that nobody can use* (`never.ts`): the search may find a proof that uses constants outside the closure, and `accepted` asks the kernel in the environment of the libraries, where these were not replayed. A wrong one could only add the warning. Still, the constants of such a proof have to be replayed too, or the proof does not count.
- *Code that runs in place of a definition, a module with the name of a toolchain module, redeclared or reserved names, axioms and unsafe constants declared anywhere:* asked of all modules as today. Together they cost little.

**The names.** These two checks can also be asked of the closure alone, as a second step:
- *Look-alike:* a reader sees only names in the closure. But one of these can look like a name of `TsLean` outside it. So each name of the closure is compared with all names, those of `TsLean` outside the closure being treated as Lean's own are today. Both calls said nothing for the two programs; a planted pair was not tried.
- *Not read back:* asked of the names of the closure, and of those that they bind.

**What is lost.** A bad constant in `TsLean` that the program does not use is no finding of a user's `verify` any more. The gate of every change to `lean/` still finds it. The numbers `declarations`, `replayed` and `skipped` of an audit get another meaning, which the report has to say.

## B. Each part once in one pass
Same checks over the same 4,470, with less walking. What is done twice today: the names that a constant binds are collected for both checks of names (370 to 430 ms in three runs), and the toolchain is loaded once for the libraries and once more for the replay (about 1,150 ms).
- The first can be shared with no change of meaning. It saves about 0.4 s alone, and almost nothing after A.
- The second cannot be dropped simply: the replay needs an environment with the toolchain alone, so that a constant of a library is unknown until the kernel has accepted it. The environment of the checking program itself is no substitute without a judgement of its own, for it also holds our program.

**PROVEN rests on** the same as today. B alone leaves the replay of 4,470 as it is.

## C. A replay made earlier, by hash
**Form.** For files of `TsLean` with exactly the committed bytes the replay is left out, and they are loaded as the toolchain is.
- *Who replays, and when:* `check-lean-axioms.mjs` replays `TsLean` in the check of each landing that changes `lean/`. But `gen-judge.mjs`, which writes the hashes, replays nothing. So it would have to replay the very files that it hashes, and a check would have to do both again, or somebody can commit a hash without a replay.
- *Other platforms and versions of Lean:* where the bytes differ, `verify` builds `TsLean` again today and accepts that build. Such a file has no replay, so it is replayed in the run.
- *The report* has to say for each run whether `TsLean` was replayed in it or earlier, and a switch has to replay everything now.
- *The names:* comparisons within `TsLean` could be kept with the hash. Those between the user's names and `TsLean` cannot, since the user's are new.

**PROVEN then rests** also on a replay in another run, on a machine that the user does not see. **To get a false PROVEN** it would be enough to bring a false constant together with its hash into the repository, past the check there. Today the user's own run finds that.

**After A it leaves little to gain:** of the small program about 0.02 s of replay, of the corpus the replay of 902 constants of `TsLean`, by proportion about 0.7 s of 12.

## Proposal
A for the replay, with the rule for `never.ts`. Then A for the names, as a step of its own with its own rows. The shared walk of B only where it makes the code simpler. Not C.

## Questions to the readers
1. Is there anything that the report says of a theorem, its statement or its premises that depends on a constant outside the closure of the roots?
2. Are the roots right, also where a module of a user is called `TsLean.X`, or a proof library declares something in the namespace of `TsLean`?
3. Is the recursor the only thing that the replay passes over in silence when it is missing?
4. Is a finding about an unused constant of `TsLean` owed to the user, and if so for what reason?
5. Which rows must be red before such a change is believed?

## The two answers
Neither found a way to a false PROVEN through A. Readers: a1784db934f6842b7 (first) and aa005cd24177a883f (second).

| Form | first | second |
| --- | --- | --- |
| A, the replay | yes, 5 conditions | yes, 3 conditions |
| A, the names | yes, on conditions | yes, 1 condition |
| B, the shared walk | yes | yes |
| B, one environment for both | no | no |
| C | no | no |

**What the design had wrong.** A statement's text does not depend only on constants that it names.
- `structureOf?` reads the projections of a structure by names that it makes. Without them, the second reader saw `{ negative := false, … }` become `TsLean.Fraction.mk false 0 0`.
- `checkedMatcher` compares with a matcher that Lean makes from `casesOn`. That comparison decides whether a reader sees a `match`. After A as first written it could rest on a `casesOn` that was not replayed. With a changed compiled file whose hash is committed too, that would be a way to a statement that shows something else than it says; an ill-typed one is found by the replay today. This follows from reading, and nobody tried it.
- `never.ts` uses `noConfusion` and the like. Without these, two remarks of two were lost. It also runs in a process of its own, which replays nothing.

**What the second reader tried:** the unchanged checking program on whole libraries and on the same ones cut down to the closure. For `TsLeanCorpus` with `TsLeanProofs` (956 theorems, 2,256 declarations) the report is the same but for the counts of the audit. Of a library written against the design, 4 of 5 theorems differed. With the larger closure below the verdict's report was the same again.

**C has one more fault, found by the first reader:** if `TsLean` counts as trusted, the run no longer sees its opaque constants, and it believes the list of axioms in the compiled file. A theorem could then show too few premises.

## The form after the answers
1. **Roots:** every constant of a module that `repository-built.ts` does not name, by `declModule` and not by name; every theorem and declaration in the report; and a user's copies of theorems of `TsLean`.
2. **Closure:** as `closureOutside`, and for each inductive type in it also its recursors, `casesOn`, `noConfusion` and the projections of a structure, until nothing is added.
3. **What Lean makes while it reads:** a matcher counts only where all its constants outside the toolchain were replayed. For a remark of `never.ts`, what its proof uses is replayed in that process, and only where a proof was found; that costs one more loading of the toolchain, about 1.1 s.
4. **Only the replay gets the smaller set.** The walk over the axioms stays over all, and the introspection gets all constants as today. The separate runs have the same form as the one run.
5. **All is replayed** where `ownLibrary` is `changed`.
6. **The report** says how many constants of `TsLean` were replayed, and that the rest is held by its hash alone. The replay of all of `TsLean` in the repository has to run on the very bytes whose hashes are committed.
7. **The names** are a second step: the closure against all of `env.constants`, and the refused names over all, as today. `toolchain-name` stays over all modules.

**Seconds, calculated again without the saving on axioms:** small 6,950 to about 2,290 ms, corpus 15,960 to about 12,120 ms. The larger closure of point 2 is not in these numbers; for a library of the second reader it was 141 constants in place of 114.

**Rows that have to be red first:**
- a constant that the kernel refuses, used by the statement, only by the proof, through an instance, by a definition of the program, and in a user's copy of a theorem
- an axiom and an opaque constant of `TsLean` behind two definitions: still named
- a wrong recursor and a wrong `casesOn` of a type of which only the type is used
- a structure value, a matcher made by hand and the two remarks of `never`: the same report as before
- a pair of names that look alike, in each direction, with the name of `TsLean` outside the closure
- an unused constant that the kernel refuses: the audit of `TsLean` is red, a user's `verify` says nothing
- `changed`: everything is replayed
- in general: the report on a library cut down to the closure is the report on the whole one

These rows need damaged libraries, made for the test. They need the coordinator's word before anybody makes one.

**Open beside A, and the same today:** the replay never compares the record of an inductive type (`isRec`, `numIndices`) with the kernel's own, and `structureOf?` and `never.ts` read it.

## Decided by the coordinator, 2027-01-02
A is built in the corrected form, with all conditions of both readers. Each step has a review of its own by both of them (aa005cd24177a883f, a1784db934f6842b7).
- **1a.** The repository replays all of `TsLean`, on the very bytes whose hashes are committed. A hash without a replay is red in the check, and `gen-judge.mjs` cannot write one. It lands before 1b or with it, never after.
- **1b.** `verify` replays the closure. A switch replays everything in the run. The nightly or the full check uses it on the corpus and compares both reports: equal but for the counts.
- **1c.** The names, with the shared walk of B. The second loading of the toolchain stays.

**The rule, held by construction and not by a list:** whatever the checking program or the printing reads and that was not replayed in this run leads to a refusal, and not to a remark left out.

**The report and the spec** say how many constants of `TsLean` were replayed in this run, and that the rest is held by hash against the repository's replay.

**C is dropped.** After A it leaves little to gain. PROVEN would rest on a replay that the user's run does not make, a false constant with its hash would never meet a kernel there, and with `TsLean` as trusted a theorem could show too few premises.

**Rows with a bad library** are made the way that the tests here make them already. Beyond that, a library in the test's own folder, made while the test runs, with a constant that the kernel refuses or an axiom too many, inside and outside the closure. No files with damaged bytes, nothing that runs code in the reader or steers it, no altered checking program. So the rows with a wrong recursor or `casesOn`, and the library cut down to the closure, are made only if they fit into this.

**Measured after 1b:** a small `verify`, the corpus and the suite of cli, against 6.95 and 16.0 s.

## Acceptance criteria
- [x] Both readers have answered, each without seeing the other's answer
- [x] The coordinator has decided the form, and it stands here
- [ ] 1a: the hashes of `TsLean` are written only after a replay of these bytes, and the check is red for a hash without one
- [ ] 1b: `verify` replays the closure, and refuses where anything else would be read
- [ ] 1b: a switch replays everything, and the two reports on the corpus are equal but for the counts
- [ ] 1b: the report and the spec say what was replayed in the run, and what is held by hash
- [ ] 1c: the names of the closure against all others, in both directions, and the bound names read once
- [ ] The rows of "The form after the answers" that the decision allows, each red before it is believed
- [ ] The seconds after 1b stand here
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The dear test files of `packages/cli`, which are counted beside this.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
