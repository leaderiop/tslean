---
id: T-P6-692
title: "A write to a built-in object under a key whose type is a type parameter is assumed away, not refused"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-30
size: S
priority: normal
depends_on: [T-P6-677]
human_gate: null
ccr: null
touches:
  - "packages/front/test/support/shown-target-programs.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/src/lower/built-in-writes.ts"
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/changed-built-in-table.test.ts"
  - "packages/front/test/support/changed-built-in-programs.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/support/shown-target-programs.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "spec/components/007-ownership-tier1.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-692 — A key whose type is a type parameter

> **Filed 2026-12-30 under PROTOCOL §16** (O5) by obj-O5. Found by a868d9042a7000864 in the review of T-P6-677; main has it too.

## Goal
A write to a built-in object under a key that the source does not show refuses the users of every member that the key can name.

## Why
`export const p = <K extends "Math">(k: K): void => { (globalThis as any)[k].abs = 1 }; p("Math")` changes `Math.abs`, and a function of another file that uses `Math.abs` is extracted without TSL-E244. It is not silent: the function has the entries `a:realm.1.unshown`, with the place of the write, and `a:realm.1.abs.unshown`. But the source shows this write, so it is to be refused as with a `k: string`. `Source.namesOfKey` takes a part of the key's type for a name only where it is a literal, a text, `any` or `unknown`, and each other part for no name. The same with `K extends string`, `K extends "Math" | "JSON"`, `K extends PropertyKey`, `keyof T`, `T["k"]`, a conditional type, `NoInfer<K>`, `NonNullable<K>`, `string & {}` and `"Math" & { … }`.

Two more of the kind, found in the search over every place that asks for the type of a key: a type that a caller claims (`k: "JSON"`, called with `"Math" as any`), and `Array[Symbol.species]`, which is `Array` itself.

## Instructions
1. The forms as rows, red.
2. The other way round: only a part that is known to be a number or a symbol is no name; each other one without a text can be any name. A constraint is not read, because `any` fits each one.
3. EL-COMP-007 §10 says the rule.

## Acceptance criteria
- [x] Each form is refused, and a key that is a number, a symbol or another name still refuses nothing more.
- [x] A mutant for each condition is killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T14:35Z · obj-O5 · claimed → review
- Did: `built-in-source.ts`: a key that the source does not show can be every name whatever its type is; only a number names none. `built-in-writes.ts`: a constructor under `Symbol.species` is itself, and the type of a key is believed for one use alone, a call of a function of `Math` and its likes with primitives in and out. EL-COMP-007 §10 says the rule.
- **What changes for a reader (corrected):** no write was silent before. Each function that uses the member had the entries `a:realm.1.unshown` and `a:realm.1.<name>.unshown` with the place of the write. Where the source shows which object is written to, that assumption is a refusal now (TSL-E244). Where it does not show the object, or the key is a number, the assumption stays (four rows hold it).
- **What it costs: nothing.** The 758 programs of the front end before (0dce64851) and after (04208542a): 0 outcomes and 0 TSIR changed, so no function that was extracted with the assumption is refused now.
- **Why a claimed type does no harm in `Math[method](x)`:** no member that `Math` has or inherits changes anything when it gets primitives alone. `constructor` makes a new object, `__defineGetter__` throws without a function, `valueOf` gives `Math` itself, typed as a number, and a write to it needs a second cast, which is seen. Rows: `"constructor" as any`, `"__defineGetter__" as any`; one with an object as the argument, one whose result is taken for an object, and one of any name are refused. It holds for these objects only: `Array.prototype[k](1)` with `"push"` claimed to be `"indexOf"` puts a 1 into `Array.prototype`, and is refused.
- Acceptance: `changed-built-in*`, `lower-panic*`, `tests/vitest-projects`, `tests/import-layers`: 9 files, 1954 of 1954; `record-tsir --check`: 521 recordings are what the front end gives; static steps exit 0. All on bee7e5951.
- 33 kinds of key by 36 kinds of write: 1188 programs, all refused (first version of the repair, before the rule for `Math[method](x)` was closed; not repeated).
- Tree: 3d4d6af8c5696e0ba836cd4f6b2e86f1c50266ca; base fe31b63da: T-P6-568 on c1c1c6d57 (T-P6-371, 663, 672)
- Baseline-only: no
- Probes: 13 mutants, 9 killed. The four that lived: "called or not" and "any object, not only `Math`" got a row each and are killed; two conditions made no difference and are gone from the code (`every` name known: one that is not counts as any name; `owner === SOME` under `Symbol.species`: `isConstructor` holds for it already).
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the reviewer's 42 programs of his own, on 44d00cf2d
- Deviations: none
- Open: T-P6-695, a key whose type is a claimed number: it stays an assumption. The comparison of the 758 programs was not repeated on this base nor after the last commit, which changes two conditions and rows; the recordings were. Whole suites not run.
- Next: T-P6-568 lies under it; both land in one round.

### 2026-12-30T14:29Z · obj-O1-rev-430 · review → done (head f69a61a39)
- **Did:** review of e8597ea1f, e3b43c70f, f63d64db5 and bee7e5951 on fe31b63da, approved. The first two were read on their older base (range-diff "=").
- **The two conditions that went:** a part whose name is unknown now counts as any name, which refuses more; under `Symbol.species` only constructors have an instance side, and `isConstructor` holds for any object.
- **Acceptance:** the first two criteria hold. Whole suites: in the gate.
- **Tree:** f69a61a39, worktree /home/yopu/Project/Perso/tsl-O1-rev-430.
- **Probes, 56 programs of my own, run in Node and through the front end on this head:**
  - 35 meant to change a built-in through a key with a false type (by `never`, a claimed literal, `Symbol.species`, an inherited member, a destructuring, `Reflect.set`, `Object.assign`). 33 change one in Node: each is refused, or named as an assumption where the source shows no object or the key claims to be a number. One is ill-typed, one changes nothing.
  - 21 harmless ones, such as `Math[k](x)` with `"floor" | "ceil"`: the same answers as before the change.
- **Commands:** `changed-built-in`, `changed-built-in-table`, `program-config`, `same-node-guard`, `source-rows-guard`, `builtin-facts-guard`, `vitest-projects`, `import-layers`: 1508 passed; the four `lower-panic` files: 565 passed.
- **By the author, not repeated by me:** the 13 mutants, `record-tsir --check`, the static steps, the 758 programs (on the older base, before bee7e5951).
- **Not run by me:** `pnpm check`, whole suites, mutants.
- **Limits:** the author's: a key that claims to be a number stays an assumption (T-P6-695).
- **Correction elsewhere:** one sentence of my entry in T-P6-677 was wrong and is put right in the same commit.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** f69a61a39, and a move of it whose `git range-diff` shows only equal patches.

### 2026-12-30T17:15Z · obj-O5 · done → review
- **Why again:** the gate of landing place 1 was red on 862c06949 in two files that neither I nor the reviewer had run, and the task left the round. The code is as reviewed; seven rows changed what they expect.
- Did, `support/shown-target-programs.ts`, five rows (`generic get`, `generic get string`, `generic get proto of a list`, `Reflect.get generic`, `destructured generic`): EEEEEEEE → EEEREEEE. Each program changes `Array.prototype.includes` through `o[k]` with `k: K extends string`. The reader that is refused now, `[1, 2].includes(1)`, is the one whose answer changes in Node; the seven others keep their assumption.
- Did, `types-that-lie.test.ts`, two rows ("a computed name taken out of Object", "the same with a type that lies"): an assumption → a refusal, so their names stand in `OUT_OF_SIGHT`. They reach a member of `Object` under a name that only a false type tells; the same program with `any` was refused already.
- **What was wrong in my first entry:** "What it costs: nothing" holds for the 758 programs compared there. Of the programs in the tests of the front end these seven are refused now, and were extracted with an assumption.
- Acceptance: `npx vitest run packages/front/test` exit 0: 364 files, 21439 tests, all green, with these rows on ffa84aaac.
- Tree: ec9b6d27b05461c59b8d731c954cd832d31af397; commit 73e254b1c on ffa84aaac
- Baseline-only: no
- Probes: none new, the code did not change
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the reviewer asked Node for the generic programs: in the five rows `rInc` alone changes its answer
- Deviations: none
- Open: T-P6-695, as before
- Next: goes onto main after the round of place 1, which has T-P6-568 under it.

### 2026-12-30T17:14Z · obj-O1-rev-430 · review → done (head 052238ff4)
- **Did:** second review, of the two commits on ffa84aaac: 73e254b1c changes what seven rows of two test files expect, 052238ff4 is the handoff. The code is the one of my first review. Approved.
- **The five rows of `shown-target`:** the refusal is right. I ran each program in Node: `rInc`, the fourth letter, is the only reader whose answer changes, and it is the one refused now. The other seven letters stay an assumption, so nothing became silent.
- **The two rows of `types-that-lie`:** the refusal is right. Both reach a member of `Object` under a computed name whose literal type is false; the same program with `any` was refused already.
- **Acceptance:** as in my first entry. Whole suites: in the gate; all of `packages/front/test` is green by the author.
- **Tree:** 052238ff4, worktree /home/yopu/Project/Perso/tsl-O1-rev-430.
- **Probes:** none planted; the eight generic programs of `shown-target` asked in Node.
- **Commands:** `shown-target` and `types-that-lie` with this change on ffa84aaac: 495 passed.
- **By the author, not repeated by me:** all of `packages/front/test`, 364 files, 21,439 tests, on the same text before the commit.
- **Not run by me:** `pnpm check`, the other suites, the static steps on this head.
- **Limits:** my first review names whole suites as not run, but not these two files, which judge this change. T-P6-695 stays open, as before.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** 052238ff4, and a move of it whose `git range-diff` shows only equal patches or a difference in the tracker.
