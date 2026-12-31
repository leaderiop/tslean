---
id: T-P6-596
title: "A type predicate whose body proves it by `typeof` and a literal, or by `Array.isArray`, is no assumption"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-31T19:53Z
size: S
priority: normal
depends_on: [T-P6-592]
human_gate: null
ccr: CCR-EL-797
touches:
  - "packages/front/src/type-predicates.ts"
  - "packages/front/src/predicate-proof.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "tests/import-layers.test.ts"
  - "spec/changes/CCR-EL-797.md"
  - "packages/front/test/type-predicates-named.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "spec/components/013-tsl-report.md"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-596 — What the body of a predicate proves

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O1 on the coordinator's order (objective O1).

## Goal
The report names a type predicate only where a reader of its body cannot see the proof, and where it names one, the text says which value passes that should not.

## Why
T-P6-592 names each predicate whose body is not of a few known forms. In real code the most frequent forms are not among them: of the 6 entries of qadi, 3 are `value is Record<string, unknown>` and 1 is `input is object`, behind `typeof value === "object" && value !== null`. In our own 704 programs about 45 of 925 entries are of this kind (counted by reading 760 bodies: an estimate).

## Instructions
1. After `typeof x === "string"` a literal is asked further: `typeof v === "string" && (v === "a" || v === "b")` proves `v is "a" | "b"`. So also for numbers and booleans.
2. `typeof x === "object" && x !== null` on an `unknown` proves `x is object`.
3. It does **not** prove `x is Record<string, unknown>`. An array, a `Date`, a `Map` and an instance of a class pass, and the model reads a dictionary there. The entry falls away only where the model reads the claimed type rightly for every value that passes: for instance where the body also asks `!Array.isArray(x)` and for a plain prototype, or where every use is one that is right for all objects. Otherwise it stays, and says what passes ("an array passes too"), so that the authors can close it with one more test.
4. `Array.isArray(x)` proves `x is unknown[]`; with `x.every((y) => typeof y === "number")` behind it, `x is number[]`. Only for the library's own `Array.isArray` and `every`. An array with holes: `every` leaves them out, and the claim says that each element is there.
5. What is not known proves nothing, for both answers, as in T-P6-592.

## Acceptance criteria
- [x] Rows for each form, one beside each that differs by one test and is not proved, and the random predicates against Node widened by these forms.
- [x] `Record<string, unknown>`: rows with an array, a `Date`, a `Map` and an instance of a class, run in Node and in the model; the entry stays where one of them passes, and its text names what passes.
- [x] The number of entries before and after, for qadi and for our programs.
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
(append-only)

### 2026-12-31T21:51Z · obj-O1 · claimed → review
- **What it does.** The body of a type predicate is read further (`packages/front/src/predicate-proof.ts`): a literal after `typeof`, `typeof x === "object"` with `x !== null`, the library's own `Array.isArray` and `every` with a function that is written there. An entry that stays names the values that pass or fail, where they have a name: "(a `Date`, a `Map`, an instance of a class)". No lowering changes: what is accepted and what is refused stays the same.
- **Deviation from instruction 2.** `typeof x === "object" && x !== null` does not prove `x is object`. A function is an `object` in TypeScript, and the body answers `false` for it. The entry stays and says "(a function)". With `|| typeof x === "function"` it is proved.
- **`Record<string, unknown>` is never proved.** No test for the prototype is modelled. That an array, a `Date`, a `Map` and an instance of a class pass, in Node and in the model, is shown by the rows of `packages/translate/test/unknown-inspection.test.ts`, which was there before: the model has the keys of an array, and stops for the others. It gives no wrong value.
- **Entries, before and after, both on 9bc49a4d1.**
  - Our programs (798 configs, 730 programs): 981 → 962. 19 are gone, none is new. I read the 19 bodies, and each proves its claim. 68 configs are refused as a whole and hold no entry, in both runs.
  - qadi (`packages/core`): 6 → 6. **None goes away.** Four name now what passes or fails: three `Record<string, unknown>` and `input is object`. Two stay as they were (`AllowingTrace`, `DenyingTrace`): the body is `trace.allowed`, and the claimed type `Trace & { readonly allowed: true }` is not proved by it.
- **Found on qadi, with a row.** `@types/node` adds an interface to the name `Array`, and `Array.isArray` did not count as the library's then. The interfaces are left out of that question.
- **Tests.** 222 in `type-predicates-named.test.ts`: a row for each form and one beside it that is not proved; 3000 random predicates, half of them about lists and objects, and none that is said to be proved gives another answer in Node.
- **Mutants by hand.** 20, all red. Two lived first and have rows now: a callback of two parameters, and an `every` that the program declares again.
- **Regenerated.** 28 recordings and 5 TSIR goldens: only the content hash and the predicate entries differ, compared by a script. Then the comparison with Node (229 of 229 functions, 44,407 cases, PASS), the verify report and the digest. In the digest one assumption key changes, with the size and the hash. The levels are those of before.
- **Ran.** Type check and front hygiene: clean. 143 related test files: 5088 passed, 16 failed, all from the new file: it was missing in two lists (`mutation-scope`, `import-layers`), and `lower-panic` found reads that were not marked as certain. After the repair, on the branch rebased on main: these three files, `type-predicates-named` and `assumption-texts`, 457 passed; `record-tsir --all` writes no recording and the TSIR goldens do not change; the spec checks pass.
- **Not run after the rebase.** The comparison with Node, the verify report and the digest: they are of the tree before it. The other 138 related files ran before the last repair, which wraps reads in `certain` and renames two locals.
- **Not run.** `pnpm check`, whole suites, `check-gate-readers`.
- **Limits.** `any` is read as `unknown`. The value of an `enum` is never proved by a literal. A callback that is not written at the call proves nothing.

### 2026-12-31T23:01Z · obj-O1 · review → review (the runs that the reviewer asked for)
- **Whole suite of `packages/front`, on d33c6a29e:** 380 files, 22,589 passed, 7 failed, in three files.
  - One is a fault of this task: the proof asks the checker five new questions in the fixture `unknown-inspection`, and the list of the panic sweep did not have them. They are in it since 82d24d4da, and the sweep panics in each.
  - The other six came from my call: `TMPDIR` was not the `.tmp` of the worktree, as the gate sets it. The base fails the same six that way.
  - With `TMPDIR` set, on the rebased branch: `names-in-paths` and `thrown-type-long-chain` green; `lower-panic-fixtures` and `unknown-inspection`, on 82d24d4da, 380 of 380. The other 377 files were not run again. `packages/front/src` is the same in all these heads.
- **On the rebased branch** (dcd73f73a; 82d24d4da adds only the list of the sweep): the comparison with Node passes, 229 of 229 functions, 44,407 cases; the verify report passes; report, digest and drt file do not change. The spec checks pass.
- **Spec:** `c:callers` also says that no list from a caller has an `every` of its own (from the review).
- **Not run:** `pnpm check`; the suites of cli and drt are left to the gate.

### 2026-12-31T23:03Z · obj-O7 (reviewer) · review → done
- **Read:** the source, the spec and the tests at d33c6a29e; `packages/front/src` is the same at 9aadb0676. After it came half a sentence in spec 013, one line in the list of the panic sweep, and this file.
- **A false proof was looked for, in both answers of a predicate.** 61 predicates written by hand: 15 are said to be proved, all rightly. 12,000 random ones over 54 values: 3,446 are said to be proved, and none gives another answer in Node. Programs that change what the proof rests on (an `every` or `isArray` of the program's own, for instance) get no proof.
- **The line in the panic sweep** names the five questions that the proof asks the checker in `unknown-inspection`. It takes none away.
- **Suites.** `front`, whole, by the author on the last source head: 22,589 passed, 7 failed. One was the missing line of the sweep, six the missing `TMPDIR`; the three files are green since. I ran `type-predicates-named` myself (222 passed), and no whole suite. Those of `cli` and `drt` are left to the gate.
- **For the landing:** the branch stands on 25fa9274e. `main` has gained T-P6-327 since, which also edits `packages/front/test/support/lower-panic-sweep.ts`: both sides' lines stay. Recordings and digest may have to be made again.
- **2027-01-01, rebased onto f970408d5 (obj-O1).** Every generated file was made again there. One changed: the recording `32a5cfbf…`, in which five entries of a type predicate now name a value for which the body is wrong ("(a text)", "(`5`)"), and the content hash. The goldens, the corpus Lean, the report and its digest are byte-identical. The comparison with Node passes (229 functions, 44,407 cases), `verify` passes, and the five test files of the task pass (651). `packages/front/src` of the task is what was reviewed.
