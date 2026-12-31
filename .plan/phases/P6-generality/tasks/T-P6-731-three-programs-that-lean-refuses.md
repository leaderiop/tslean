---
id: T-P6-731
title: "A module that Lean refuses for its name (nul.ts) gets another one, and the nightly Lean run names such modules"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: "2026-12-30T23:22Z"
size: M
priority: critical-path
depends_on: [T-P6-722, T-P6-742]
human_gate: null
touches:
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/expr/tag-reads.ts"
  - "packages/translate/src/effect-types.ts"
  - "packages/translate/test/**"
  - "packages/front/test/**"
  - "scripts/lean-of-recordings.mjs"
  - "tests/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-731 — A module that Lean refuses for its name

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6. Found by T-P6-722, whose `scripts/lean-of-recordings.mjs` lets Lean compile every recorded program and every fixture project.

> **Narrowed 2026-12-31:** filed for three programs. The generator is T-P6-742, and the tag of an `Option` is T-P6-267, which is on main. What is left here is the name of a module.

## Goal
Lean accepts the name of every module that we write, or the translator refuses it by name.

## Why
The module is called translated and is not. Nothing false is claimed of it: the build fails.
- `packages/front/test/fixtures/refused-writer-forms/nul.ts`: the module is named `….Nul`, and Lean 4.34 refuses it: "module name is not portable: 'Nul' is a reserved file name on some operating systems". `scripts/lean-of-recordings.mjs` does not see it, because it joins the modules of a program in one text.

## Instructions
1. For the names, take the list from Lean's own check (`con`, `prn`, `aux`, `nul`, `com1`…, `lpt1`…, in any case) and look at every part of a module name, folders too.
2. Take the entry of the tag out of `REFUSED` in `scripts/lean-of-recordings.mjs`, and let the script name a module that Lean would refuse for its name.

## Acceptance criteria
- [x] A module of such a name gets one that Lean accepts, or is refused by name, with a row that was red before
- [x] The rows of the tag that T-P6-267 does not have stand in its test
- [x] `REFUSED` names only the types that are too large, and the script is green
- [x] Hand-applied mutants of the changed rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T06:21Z · obj-O6 · claimed → review
- **Head:** the code is e55723898, directly on main (fd4cf4ead). It takes the place of the version approved at 2441b5269, which is not to land.
- **Less than before:** T-P6-267 landed first and gives the tag of an `Option` and a `Result` from the constructor. `libraryTagTest`, `LIBRARY_TAGS`, the branches in `type-test.ts` and `library-tag.test.ts` are left out. All rows of that test were run on main's code first: green, so main has no gap there.
- **Two rows added to T-P6-267's test:** the tag tested in a type predicate, and `?.` on a value that can be `null` and `undefined`. They are green without a change of code.
- **The generator** (`assignsOuter`) is T-P6-742: refused by name (`TSL-E302`). Nothing of it is here.
- **`nul.ts`:** a part of a module name that Lean refuses as a file name gets a `_` at its end, a folder too: `Nul_`. The list is that of Lean 4.34's `checkComponentPortability`, in any case. A root of such a name is refused. `nul.ts` beside `nul_.ts` is refused with `TSL-E510`, as any two modules of one name.
- **`lean-of-recordings.mjs`:** it asks Lean's own `checkModuleNamePortability` for the name of every module. `REFUSED` names only the types that are too large.
- **Mutants:** the 5 of the module names, by hand on e55723898: 5 killed. The other 6 were of the part that is left out.
- **Ran on e55723898:** the three changed test files, 33 tests, green; tsc and `check-test-types` ok; `lean-of-recordings --only` for `library-container-names`, `refused-writer-forms` and `tag-of-an-option`: 0 failures; `run-generators main` green: all recordings made again, 0 written; the gate groups `static-steps`, `source-readers`, `guards`, `source-rows`: 0.
- **Not run on e55723898:** the whole `lean-of-recordings` (0 failures on the old content, 830 programs), whole suites, `pnpm check`.
- **Order:** nothing here needs T-P6-740 or T-P6-751 any more.

### 2026-12-31T06:49Z · obj-O6 · review → review
- **Head:** the last code commit is f69dbfc15, on 16f1e4004 (T-P6-740, T-P6-751 and T-P6-761 on T-P6-659 and T-P6-514). `git range-diff fd4cf4ead..efbcbb0e1 16f1e4004..816c93005`: both commits are equal, apart from the recording, which is made again on `tsir/0.21`.
- **Ran on 5dd16134f,** which has T-P6-741 on top: the three changed test files, green; tsc and `check-test-types` ok; `static-steps` 0; `record-tsir --check` green, 584 recordings.
- **Open:** the whole `lean-of-recordings` has not run on this content. Its box is open again until the hold has run it.

### 2026-12-31T07:53Z · obj-O1-rev-262 · review → done
- **Approved:** f69dbfc15, which is e55723898 of the handoff on the new base. It takes the place of the version approved at 2441b5269: T-P6-267 had landed the same tag reads, which I had not seen when I approved both.
- **Kind of change:** local: a module name changes only when a part of it is one that Lean refuses. It went through the wide hold of T-P6-740, 751, 761, 731 and 741 all the same: two holds of landing place 1, on code that differs in three files of T-P6-757 in `packages/cli` only. Head 3abd5d903 on main fd022f430, files run / reused, all green: front 367 / 5, translate 431 / 4, drt 51 / 0, tsir 41 / 21, smt 20 / 3, script-tests 118 / 66, features 12 / 3; among them `lower-panic*`, `deep-types-cost`, `construct-coverage` and `lean-of-recordings.test.ts`. Head ba79ebde0 on main fa4ace8a7: cli 52 / 60 and the other suites green, five of the six throw-free shares green. The sixth was red in `literal-of-many-elements/refused.ts#joinedList` alone, a row of T-P6-256 at Lean's limit of heartbeats, which T-P6-768 repairs. The entry stands on b6c66097f, which has these commits unchanged. **Open when I write this:** throw-free whole together with T-P6-768, and the gate readers. The landing merges only when both are green.
- **Read:** `lean-names.ts` and `lean-of-recordings.mjs` are byte for byte those of the first approval; the two new rows of `tag-of-an-option-or-a-result` have the right terms for both nils.
- **"The script is green":** the whole `lean-of-recordings` ran once on the join b7a9ff484: exit 0, 834 programs, 43,814 emitted declarations, Lean accepts 824. The 10 others are the types that are too large, which `REFUSED` names.
- **By me on efbcbb0e1:** the three changed test files, 33 tests, green.
- **By the author:** the 5 mutants of the module names on e55723898, each killed.
