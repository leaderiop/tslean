---
id: T-P6-554
title: "A type that a declaration file states falsely is believed, and no entry of the report says so"
phase: P6
lane: front
status: review
owner: obj-O9
claimed_at: 2026-12-29T15:10Z
size: M
priority: normal
depends_on: [T-P6-545]
human_gate: null
touches:
  - "packages/front/src/declared-types.ts"
  - ".plan/mutation-scope.json"
  - "vitest.config.ts"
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
- [ ] The programs of instruction 1, each with its outcome and what Node gives, in the handoff; those that decide something are rows
- [ ] Either the refusal, red before, or the entry, with a row for no entry
- [ ] The change on the fixtures, the libraries and the qadi census: counted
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
