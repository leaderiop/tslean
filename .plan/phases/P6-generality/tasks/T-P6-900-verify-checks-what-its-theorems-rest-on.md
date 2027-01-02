---
id: T-P6-900
title: "A verify checks what its program and its theorems rest on, and not the whole of our library again (design first)"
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
- *Structures, matchers, instances of our modules:* taken from entries of all modules. A structure is read from the kernel's constants, and a matcher counts where the kernel finds both forms equal (`checkedMatcher`). What a statement shows is named in it, so it is in the closure.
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

## Acceptance criteria
- [ ] Both readers have answered, each without seeing the other's answer
- [ ] The coordinator has decided the form, and it stands here
- [ ] The rest of the criteria is written with that decision

## Out of scope
- The dear test files of `packages/cli`, which are counted beside this.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
