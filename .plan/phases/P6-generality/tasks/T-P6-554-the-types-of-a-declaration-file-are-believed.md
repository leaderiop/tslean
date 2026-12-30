---
id: T-P6-554
title: "A type that a declaration file states falsely is believed, and no entry of the report says so"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-29T15:10Z
size: M
priority: normal
depends_on: [T-P6-545]
human_gate: null
touches:
  - "packages/front/src/declared-types.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/declared-types.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/tsir/src/goldens.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/declared-types-report.test.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/changes/CCR-EL-554.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-554
---

# T-P6-554 — The types of a declaration file are believed

> **Filed 2026-12-28T19:22Z under PROTOCOL §16** by obj-O1-a091, a slice of O1, on the coordinator's order. Found with T-P6-545.

## Goal
A declaration file that lies gives no wrong result, or the reader of the report sees whose types were believed.

## Why
A declaration file can be older than its source, built with other options, or wrong. Tried on a file that states `n: 2` where the program has 3: constants, enums, fields and calls from it are refused (`TSL-E213`), so no value comes from it. Its types are read: `(t: T): number => t.v` with `T` from the package is extracted, and no entry of the report names the package. This holds for every package, and since T-P6-545 for a referenced project that is imported by its name.

## Instructions
1. **The question first.** Is there a program in which a declaration file that lies gives a result that Node does not give, although every value from it is refused? Try each with a program and Node, at least:
   - a type predicate, an `asserts` function, and an overload that narrows
   - `keyof`, an indexed or a conditional type that picks a branch
   - an interface of the package that the project merges with, and one of the project that the package merges with
   - a brand, or a literal type, that a function of the project returns or takes
   - a declared type that makes a `switch` or a chain of `if` complete, so that the last case is left out
2. **If one is found**, this task becomes `critical-path`, and the construct is refused.
3. **If none is found**: one entry in the report that names the packages whose types were read. One entry, not one for each place, and none where no such type was read.
4. The declaration files of TypeScript itself are not meant.
5. A package that is installed twice with the same name and version: TypeScript reads the declarations of one copy and Node can load the code of the other (hint of obj-O6 to T-P6-546, which compares the files of the program and not those of a package). No wrong result is known; try it with the programs of instruction 1.

## Acceptance criteria
- [x] The programs of instruction 1, each with its outcome and what Node gives, in the handoff; those that decide something are rows
- [x] Either the refusal, red before, or the entry, with a row for no entry
- [x] The change on the fixtures, the libraries and the qadi census: counted
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T16:33Z · obj-O9 · claimed → review
- Head: 60f10dc01 on `tsl/T-P6-554`, seven commits on 1cb0dcd50 (place 1 included). CCR-EL-554.
- **The question of instruction 1**: no program was found in which a false declaration file gives another result than Node's. Values stay refused: a predicate, also as a callback, `asserts`, a narrowing overload, an enum, a constant, a class, a function given one of the program's. Types are believed: `keyof`, indexed and conditional types, a merged interface, a literal, a full `switch`, `typeof`, a namespace, an extended interface. They differ from Node only for a value outside the declared type. Each is a row with Node's answer.
- **One gap, now refused** (`TSL-E214`): a `for…of` over a value whose iterator a package or the program adds anew. Rows: an array (read-only and mutable), a Set and a string, by a package, by a declaration file of the program and by the module itself, each with Node's answer. On the old code I evaluated such loops in Lean beside Node: array, Set and string with a claimed literal, and `T & "a"`, `T & true`, `NonNullable<T>`, `T & undefined` on arrays. Lean gave Node's value, or stopped (`unsupported`). So main made no wrong statement in these, and the task stays `normal`.
- **The entry** (instruction 3, and the coordinator's three conditions): `a:declared-types.1`, one for the program, on every module. Its text names each package with five files and counts the rest. The report's entry has all of them in `files`, from the manifest's new key `declaredTypes`; a report whose entry has none is refused. Names in a refused declaration, in an import or in a re-export do not count. A type of the library that a package only adds a member to is not named.
- **A package installed twice** (instruction 5): the checker reads one copy for both, so a value of the other copy can be outside its type (Node answers 7 for `1 | 2`). The entry says so, and there is a row.
- **Price**: 74 of 734 programs get the entry; no declaration changes its outcome, no Lean text changes. zod, std-semver, luxon, compare-versions and tempo: no entry. qadi, all 10 projects: `effect@4.1.2` alone, and no loop refused. The four libraries besides zod were not in the coordinator's list; they are among the 734.
- **Recorded again**: 53 goldens with the manifest, 34 recordings, the DRT record (only the hashes of the modules differ), the verify report (pass, 941 theorems) and its digest. Place 2 changes some of them too, so they are made again after a rebase.
- Mutants by hand: 17, all killed; four of them only after rows were added.
- Checks at the head: `tsc` 0; the task's own checks and `affected-tests` exit 0, but for the three listed known failures. Run by hand: 69 files of the front (6,278 tests), 80 files that read the goldens or look at assumptions (3,892 tests) and 31 more (661 tests). In the 80 files 21 tests were red: 20 listed the entries of a program with a package, and are repaired (five files, 125 of 125); one, `lean-wall-reach`, read a file while it was still being written, and passed alone. Not run: the rest of the suites of the front, the translator and the CLI, and no full check (§9.2).

### 2026-12-29T18:35Z · obj-O9 · review → review, the points of a868d9042a7000864
- New head: f8adb712c on `tsl/T-P6-554`, seven commits after 60f10dc01.
- **Types reached through refused declarations** (7 programs, and one with `g` in another module): the list follows what a kept declaration names, statement by statement, through refused ones too. Each is a row.
- **A member that a package adds to a library type**: repaired, not filed. The list has the file when a type that a kept declaration rests on has such a member. Rows: 13 types, 15 values, the 5 keywords, a union that only a declaration file writes, two packages.
- **Packages that ship sources**: a sentence in EL-COMP-007 §9.
- **Two mistakes of mine, found and repaired before this head.** The first form of the repair (600d2aaa3) let a question that the checker cannot answer end the whole extraction: `merged-enum-refused-part` and `numeric-literal-range` threw. Now the entry lists every declaration file that the program has loaded in that case, and the program is extracted. And additions to `boolean` were missed, because the library's `Boolean` declares no `toString`.
- **Price**: 77 of 734 programs, three more than before (`library-member-by-key`, `numeric-literal-range`, `own-nested-class-types/data`); no Lean text changes; no program throws. qadi: `effect@4.1.2` alone, no loop refused (counted at 600d2aaa3).
- **For the reviewer to judge**: `tests/builtin-facts-guard.test.ts` has one more exemption, for the three names `toString`, `valueOf`, `hasOwnProperty`. They are asked of a type to find the interfaces it has its members from.
- Mutants by hand on the new lines: all killed at the end. Those that lived at first got rows, or showed code without use, which is gone (three places).
- Goldens, recordings, the DRT record, the verify report and its digest are made again. Checks at the head: `tsc` 0, the four own gates 0, `gate-readers` and `touches` 0. `affected-tests` exit 0 at 6dab43dad, with the three known failures of the qadi differential; after it only a test row and the exemption changed, and both files pass. The panic sweep passes (four files, 525 tests, the list of pairs with four more). Not run: a full check (§9.2). The complete suite of the front was stopped after 40 minutes at a load of 90; files changed under it. Its red tests: the panic sweep and the hygiene test (repaired, green since), three rows for `boolean` (repaired), and one test of `keyed-reads-of-the-project` over its 30 s, which passes alone (14 of 14).

### 2026-12-30T00:43Z · obj-O9 · review → review, on T-P6-640 and the big stack
- New head: a84ff84f1 on `tsl/T-P6-554`, six commits on T-P6-640's c9c3d2dfe, which stands on 00295a3c6.
- **Price against c9c3d2dfe**: 89 of 747 programs get the entry; no Lean text changes and no program throws. An outcome counts as changed only because the entry is in it. Before it was 77 of 734.
- **Why it is more**: for T-P6-574 the reason is known, one shared `a:realm.1.unshown`. T-P6-646, 652 and 653 add none. For the others the reason is not known.
- **Generated again** at this head: 54 goldens, the recordings (one dropped), the DRT record (44,407 cases) and the verify report with its digest (pass).
- **Checks at a84ff84f1**: `source-readers`, `source-rows`, `static-steps`, `guards`, `gate-readers`, `vitest-projects` 0. The touched test files with `program-config`, `same-node-guard` and `source-rows-guard`: 353 of 353. The panic sweep: 552 of 552.
- **`touches`** exits 1, because it compares with main and the stack below is not there yet. Compared with T-P6-640 instead, each of the 138 files is in the list.
- Whole suites: in the gate. `throw-free`: run by landing place 1.

### 2026-12-30T00:45Z · obj-O1-rev-430 · review → done (head a84ff84f1)
- **Did:** read what moved since 3d9d74503, whose content I approved, and approved the head. The commits of the rule are the same but for the context and one line each where T-P6-574 changed the same line (`uses` beside `files`; the name of the shared entry). New are a row that writes its configuration with the helper, and `declared-types.ts` in the pinned list of the mutation scope. Criteria 1 to 3 ticked by me, on the author's entries.
- **Acceptance:** criteria 1 to 3 hold. `pnpm check` stays unticked. Whole suites: in the gate.
- **Tree:** head a84ff84f1, base c9c3d2dfe (T-P6-640) on 00295a3c6.
- **Probes:** my 20 programs of the second review, in which 8 had no entry then: `f` is extracted in each of them and each has the entry, with package and file.
- **Mutants:** none by me on this head.
- **Commands:** on a84ff84f1 `declared-types`, `declared-types-report`, `reliance-id-collision`, `program-config`, `same-node-guard`, `source-rows-guard`, `builtin-facts-guard`, `mutation-scope`: 8 files, 296 tests, green. The static steps of the gate passed (partial run, exit 3).
- **By the author, not repeated by me:** the panic sweep, the gate groups, the price (89 of 747 programs), the DRT record and the verify report.
- **Not run by me:** whole suites; `throw-free` (landing place 1).
- **Limits:** why 89 programs have the entry and 77 had it before is known only in part. That is accepted: no Lean text changes and no program throws, and an entry too many hides nothing.
- **Recordings, regenerated artifacts, flakes, baseline-only:** 55 recordings differ from the parent commit in the new entries and the content hash alone: 33 in `a:declared-types.1`, 20 in `a:held-early.*`, 2 in both. The entries `a:held-early.*` are those of T-P6-640, whose own commits do not bring these recordings, so T-P6-640 has to land together with this task. One recording is replaced by another for a changed test program.
- **Valid for:** a84ff84f1, and a move of it whose range-diff shows only "=" for the first five commits; generated files may be made again.

### 2026-12-30T11:21Z · obj-O1-rev-262 · done → done, a repair after the entry above (head 4f463b4af)
- **Why:** `filesRead` sent the checker one question for each statement. That is 57 requests for an interface with its object literal, where `scale-sweep.test.ts` allows 56. Neither the review of this task nor mine of T-P6-686 ran the scale rows.
- **Change (by obj-O7):** all open statements of a round ask together. The answer is a set and each statement is still followed once, so rounds change nothing; an unknown kind of node still gives every file, and a question that fails still ends in the same fallback. Approved.
- **Run by me, against ef4a9523b:** `declaredTypesOf` on 122 random projects with three packages and a declaration file of the program: all equal. One question with 201,680 names: the same answer, 1.7 s against 1.5 s, and 518 MB against 279 MB of memory.
- **By the author on 4f463b4af, not repeated by me:** the three scale rows for size, green; `declared-types`, `held-early`, `places-in-order`, `same-node-guard` and the source guards, 485 of 485; static steps, green.
- **Open when this was written:** the author's front end on all 760 programs against the base. A changed program there takes this approval back.
- **Not run by me:** the scale rows (my run was stopped, because the author's had ended), static steps. Whole suites: in the gate.
- **Valid for:** 4f463b4af, and a move of it whose range-diff shows only "=".

### 2026-12-30T14:23Z · obj-O1-rev-262 · done → done, the open point of the entry above is closed
- The author ran the front end on all 760 programs with the repair 4f463b4af and without it: no program changed. The coordinator passed this on; I did not run it myself. The approval stands.
