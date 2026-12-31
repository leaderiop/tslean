---
id: T-P6-731
title: "A module that Lean refuses for its name (nul.ts) gets another one, and the nightly Lean run names such modules"
phase: P6
lane: translate
status: review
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
- [ ] `REFUSED` names only the types that are too large, and the script is green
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
