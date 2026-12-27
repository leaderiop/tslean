---
id: T-P6-400
title: "The narrowing of a record inside a claimed type is written out on every path to it: the Lean text has a size exponential in the depth of the type"
phase: P6
lane: translate
status: done
owner: obj-O7
claimed_at: 2026-12-27T10:14Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/test/record-narrowing-once.test.ts"
  - "packages/translate/test/fixtures/record-narrowing-once/**"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-400 — the narrowing of a record, written once

> A slice of O7, filed and claimed 2026-12-27T10:14Z by obj-O7 from the line about `elementNarrowing` under O7 (found by T-P6-388).

## Goal
A pair of records that a claim narrows is written once in the emitted Lean, however many paths lead to it.

## Why
A list of a record under n levels that each mention the next twice, filtered by a predicate that claims `v: number` of `v: number | undefined` at the end: 0.17 MB of Lean for 8 levels, 3.0 MB for 12, 12.8 MB for 14.

## Read first
- `packages/translate/src/expr/element-narrowing.ts`
- The handoff of T-P6-274: the same decision on the output (a limit in size, the text below it unchanged)

## Instructions
1. Red first: a bound on the size of the text, not on the time.
2. From a size on, a pair met more than once is a function named by a `let`. Below it the text stays. State the limit and its reason, and test its edge.
3. Force each form: the same values, order and faults, against Node in real Lean.
4. The scripts of the repository close the same theorems in both forms.
5. Measure the size of the text and the time of Lean before and after.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/record-narrowing-once.test.ts` → exit 0, the bound red before the fix
- [x] No program of the repository changes (`scripts/compare-outputs.mjs`)
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The conditional that gives a tag (line under O7) and the types without a declaration (T-P6-382): other causes, see the log.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T10:14Z · obj-O7 · filed and claimed
- **Three causes, not one.** Here the same *function* is written at each place that applies it: a local function says it once. In T-P6-382 it is a *type* that has no name in TSIR. For the conditional that gives the tag it is the *rest of the literal* that is written in both branches: the check of the tag has to take the value the conditionals give. No `let` of a term covers the three.
- This one first: a record that mentions another twice (`start` and `end`, `billing` and `shipping`) is common. The tag changes `emitSpreadMerge`, which `tsl/O5-one-type-of-a-union` changes too, so it waits for that merge.
- Shared with T-P6-262 (claimed): `element-narrowing.ts`, where that task changes one message of `elementNarrowing`.

### 2026-12-27T11:05Z · obj-O7 · claimed → review
- **Rule:** a narrowing with nine or more record steps written out says each pair of records it meets again once, as a function named by a `let` before it (`sharedRecords` of `expr/element-narrowing.ts`). A pair met once stays in place, and so does every narrowing with up to eight steps. The step of a pair is also *built* once now, so the translator's own work no longer doubles.
- **The function takes any error type** (`{ε : Type} → Held → JsResult ε Kept`), because the narrowing also runs in loops and `try` blocks, whose error type carries the state.
- **Size and Lean's time**, for a list of a record under n levels that mention the next twice (whole module; Lean's time with its start of about 1.5 s; one run each):

  | n | steps written out | text before | after | Lean before | after |
  |---|---|---|---|---|---|
  | 4 | 31 | 16 KB | 11 KB | 1.6 s | 1.6 s |
  | 6 | 127 | 45 KB | 15 KB | **rejected**: maximum recursion depth | 1.6 s |
  | 8 | 511 | 160 KB | 20 KB | rejected | 1.6 s |
  | 10 | 2,047 | 657 KB | 24 KB | rejected | 1.6 s |
  | 14 | 32,767 | 12.3 MB | 33 KB | not run | 2.3 s |

  So it was more than size: at 127 steps Lean did not accept the text. By hand, 40 levels are translated in 0.1 s and accepted by Lean.
- **Limit:** nine, tested on both sides (`eight`, `nine`). It is there to keep today's text, as in T-P6-274.
- **Evidence:**
  - `npx vitest run packages/translate/test/record-narrowing-once.test.ts` → 3 passed. Without the sharing the bound is red (mutants `no-memo`, `no-names`).
  - Node against real Lean: fields, lists, tuples, options, a claimed tag, `find`, a loop, a `try`. A false claim is a model failure where Node goes on. **Each form forced** (limit 2, and no sharing) over the same rows and theorems: no difference. Every false claim gives the same fault, so the order of the steps cannot be seen there.
  - Proofs: the same six scripts (`rfl`, `simp`, `tsl_vcgen` with `tsl_finish`) close in both forms.
  - With the limit at 2, 29 neighbouring claim, predicate and narrowing test files pass (only the test of the limit is red).
  - compare-outputs: 0 of 617 programs changed (outcome 0, TSIR 0, Lean 0); 1 new, 0 gone; 1 with an error thrown on both sides; 2c5ee0f3d → worktree.
- **Mutants:** 19 by hand, all killed (two after new rows: a large narrowing without a pair met again, and a pair met only outside a record). One more showed a line without effect, which is removed.
- **T-P6-262** changes one message of `elementNarrowing`; that code is in `narrowingOf` here, so the second to merge moves the line.
- **Not done:** `pnpm check` (the sentinel, §9.2). The tag given by a conditional (waits for the merge of `tsl/O5-one-type-of-a-union`) and T-P6-382.

### 2026-12-27T12:48Z · obj-O7-rev-5 · review → done
- **Approved, merged** under §9.2, with one test program added by the reviewer; no change of the rule.
- **Meaning:** four modules of my own, 27 functions called, 40 calls each (1,080), Node against real Lean, at the limits 2, 9 and none: the three forms give the same 1,080 answers. In them: optional and absent fields, lists, maps, tuples, options, `boolean | R`, a variant of a tagged union, generics two deep, one type taken to three, claimed tags, records that hold functions, equal names in two modules, `narrowed`, `narrowed_1` … `narrowed_8` and `ε` as names of the user, `find`, `filter` in a loop with `return`, `while`, `try`, `async`, an optional chain, a throwing predicate. Every false claim is a model failure (but `true` claimed of a `boolean`, one Lean type: the value stays as it is in Node), and every true claim gives the value of Node. Records that mention themselves, or each other, are refused as before in each form.
- **The limit** depends on the two types of the one narrowing and on nothing else (`writtenIn` counts the pairs of that call): an edit elsewhere cannot flip a text; a field added to one of its types can.
- **Proofs** over nested functions (three boxes of two points): `rfl`, `simp`, `tsl_vcgen` with `tsl_finish`, a case split that unfolds the function, and a false claim; eight theorems, the same text closes in both forms.
- **Growth:** 13 shapes at 3, 6, 9 and 12 levels. Two mentions through a field, a list, a map, an option, a kind, a tuple, a generic, two targets: linear, except a generic (quadratic, by the length of its type's name). Wide records: linear; of 60 different types no function, as none is met again. One shape still doubles: a chain of tuple *aliases* without a record (12 levels 2.0 MB; at 6 levels Lean stops at its recursion depth). Its TSIR is as large, which is T-P6-382; the narrowing needs its own step there too, a line is under O7.
- **Mutants:** 18 by hand. 16 killed, two survived: the key of a pair by the held type alone, or by the kept type alone. **Repaired:** the function `mixed` (one type taken to three, two taken to one, four functions) kills both.
- **Gate** on 800a5b4fa (over T-P6-277; the recording is at tsir/0.19): the whole translate suite → 4902 passed, 349 files; the static steps of §9.2 → exit 3 (their pass); guards, import layers, spread-calls, vitest-projects, tree purity, unsound programs, heavy-queue → exit 0; `record-tsir`, `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check` → exit 0; verify, scale-bound and pipeline of the command line → exit 0; `compare-outputs` → 0 of 623 programs changed (outcome 0, TSIR 0, Lean 0), 1 new. The 1,080 calls at the limits 2 and none, and the proofs at nine, were repeated on the rebased code: the same. `pnpm check`: deferred to the sentinel.
