---
id: T-P6-796
title: "A recursion that is given to a function of the program whose own `try` catches has no entry"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2027-01-01T00:52Z
size: M
priority: normal
depends_on: [T-P6-312, T-P6-782]
human_gate: null
touches:
  - "packages/front/src/caught-overflow.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/caught-overflow.test.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-802.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-802
---

# T-P6-796 — A recursion that is given to a function of the program whose own `try` catches has no entry

> **Filed 2026-12-31T21:26Z under PROTOCOL §16** (O9) by obj-O9, by order of the coordinator. Found in the review of T-P6-312. Reviewer: a868d9042a7000864.

## Goal
A caught full stack has its entry `a:realm.5.<name>.<n>` also where the recursion, or a chain of closures, comes in through a parameter of a function of the program: declared, local or a callback.

## Why
```ts
const down = (n: number): number => (n <= 0 ? 0 : 1 + down(n - 1))
const run = (n: number, g: (k: number) => number): number => { try { return g(n) } catch { return -5 } }
export const f = (n: number): number => run(n, down) // f(1e6): -5 in Node, 1000000 in the model
```
The program is accepted and only the module-wide entry covers it (EL-COMP-007 §10 names it). The row of `run` says what the function that it is given must do; the row of `f` does not.

## Measured on 2c591232a (T-P6-312)
Accepted, no located entry, and -5 in Node for `f(1e6)`:
- `run(n, down)`;
- a chain that a loop made, given to such a function: `run(g)`;
- a declared function that a built-in calls back: `[down].map(guard)`, where `guard` has the `try`.

Found by a4acaf9379d5cf3d7 in the review of 2c591232a, the same result, with `F` for `(k: number) => number`:
- a local function: `const run = (h: F): number => { try { return h(n) } catch { return -5 } }; return run(down)`, and `run` given a chain that `reduce` made;
- the same local `run`, called back: `[down].map(run)[0]!`;
- a callback that a function of the program calls: `const each = (h: F, c: (h: F) => number): number => c(h)` and `each(down, (h) => { try { return h(n) } catch { return -5 } })`.

Found while working on it (obj-O9, 2027-01-01): a `try` in a function that a recursion is given and calls at its end.
```ts
const walk = (n: number, h: (k: number) => number): number => (n <= 0 ? h(1) : 1 + walk(n - 1, h))
export const f = (n: number): number => walk(n, (k) => { try { return Math.abs(k) } catch { return -5 } })
```
- Node 26.13.0 (x64, its default stack): `f(13919)` is 13914 and `f(13918)` is 13913. The model has 13920 and 13919. The same in two processes. At any smaller depth the
  values are equal, and deeper the `RangeError` goes outside. The depth depends on the machine and on what runs before; in a longer script it was `f(13916)`.
- `main` has it today (fef0c6e07), and so has the branch of T-P6-312 (87f7e7b4a): the program is accepted, and only the module-wide entry covers it. On `main` no caught full stack has an entry of its own;
  that comes with T-P6-312.

An Effect that wraps itself (open when this was filed): accepted, and no entry is needed. A chain that a loop makes with `map`, `flatMap` or `gen` gives the right value in Node (100000 links). `Effect.catch`,
`Effect.option` and `Effect.result` do not answer for a full stack: the `RangeError` goes outside.

## Instructions
1. Red first: a row for each program under *Measured*, run in Node.
2. An argument that can hold a function flows into the parameter of the function that is called, by position, with a rest parameter; so does what a built-in gives to a callback that is named. Where the text does not show which function is called (a parameter, a function out of a list), it flows into the parameters of every function: fail closed.
3. All calls of one function count as one, so `wrap(wrap(h))` would be a recursion. Count what the recorded programs and the real projects gain by that before it is accepted, and say it in the spec.
4. The exception leaves the spec, or what is left of it is named there.
5. The Effect: a row for what Node does, and an entry or a sentence in the spec.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/caught-overflow.test.ts` → exit 0, the rows of *Measured* red before the change
- [x] a row where the given function does not recurse has no entry
- [x] the gain in entries over the recorded programs is in the handoff
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A function that comes from outside the program: the row says what it must do (T-P6-312).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T02:39Z · obj-O9 · claimed → review
- **Code to review:** 507675cc7, branch `tsl/T-P6-796`, on T-P6-312 (87f7e7b4a). It lands after T-P6-312. This entry changes only the task file.
- **The rule** (`packages/front/src/caught-overflow.ts`):
  - What the calls in the program give a parameter, by place, leads to a recursion for a `try` in the same frame.
  - Where a call does not show which function it calls (a parameter, a function out of a list), this is what each function can be given that the program uses as a value.
  - What a recursion is given runs inside it, at any depth. So the `try` of the `walk` program under *Measured* has its entry.
- **Instruction 3 is solved another way:** what a parameter is given never *makes* a recursion, so `wrap(wrap(h))` is none. A function that gets at itself without a name needs a type that holds itself, or a store; both are refused today, and rows pin that.
- **Price in the recorded programs:** no entry more and none lost (585 files, 25,830 functions, 117 entries). That count was made before two needless conditions went in 0b9c063a8; `record-tsir --check` on the last head shows that nothing else changed. One recording is made again: three notes in `recursive-function-given-to-another` name the parameter now. The real projects were not counted again.
- **Against Node, with random programs:** seed 1 with 25 programs, seeds 2, 3, 4 and 5 with 60 each. In 265 programs 571 `try`s caught a full stack, and each has its entry. On 87f7e7b4a seed 1 misses 23.
  - 937 entries name a `try` that caught nothing at the three depths tried (1e6, 9000, 7800). That is the careful side; the programs are made to be dense in such `try`s.
  - To repeat: `SEED=2 ROUNDS=60 node .tmp/fuzz.mts` in the worktree `tsl-T-P6-782`. The file is not in the repository.
- **An Effect** needs no entry: `Effect.catch` and `Effect.option` do not answer for the `RangeError`. Rows run it with the real library, and spec 007 §10 says it.
- **Mutants by hand:** 17 of 17 killed on 0b9c063a8, whose source and test are those of the last head. Of the 19 before, six lived: two showed needless conditions, which are gone, and four got rows.
- **Ran on 507675cc7, exit 0:** type check of the packages; `caught-overflow` (148 of 148), `deep-types-cost`, `construct-coverage`, `ownership-realm`, `ownership-integration`, `date-local-time`, `assumptions-shown`, `verify-project`, `import-layers`, `census-generality`; the gate parts `static-steps`, `source-readers`, `guards`, `documents`; `record-tsir --check`.
- **Still only the module-wide entry:** a deep value that a built-in walks (`JSON.stringify`), and a list pattern in a function that a recursion calls. Spec 007 §10 names both.
- **Not run:** the whole front, translate, cli and drt suites, `run-generators --long`, `pnpm check`. The gate of the landing place has to run the suites on the joined head.

### 2027-01-01T04:08Z · obj-O9 · review, the gap with `reduce` closed
- **Code to review:** 6b9495d9b, on the same base (87f7e7b4a). This entry changes only the task file. It replaces the numbers of the entry above.
- **The gap, found by a868d9042a7000864:** what a callback of `reduce` or `reduceRight` gives back is its first parameter the next time, and that was not counted as given. Node gives -5, and no entry was there. 5ef7481f7 gives each callback of a built-in its own answers. A callback that the call does not show (`[1, 2].reduce(step, id)` with `step` a parameter) can be given the answers of each function that is used as a value.
- **Rows:** eight new ones with an entry, seven of them red before the repair; five that must have none. The eighth shows a callback with two `return`s.
- **A needless entry by choice:** a callback of `map` that gives back a recursion and has a `try` around its own parameter. The rule asks every built-in, so that a new one cannot slip through.
- **Price in the recorded programs:** 117 entries before and after. One, in `fixedReduceToFnTry`, stands at an earlier name of the same `try`; its recording is made again (cdc0d7820).
- **Random programs with such callbacks,** `FOLD=1`: seeds 1 (25 programs), 2 and 3 (60 each) and 6 (40). 729 accepted functions with a fold, in 217 of them a full stack is caught; 606 caught in all, each with its entry. On 507675cc7 seed 1 misses 5. An earlier count of 185 programs was worth nothing: the generator called the result of `reduce` in place, which is refused.
  - To repeat: `FOLD=1 SEED=2 ROUNDS=60 node .tmp/fuzz.mts` in `tsl-T-P6-782`. Without `FOLD` the generator takes another way through its numbers now, so the seeds of the entry above give other programs.
- **Mutants by hand:** 23 of 23 killed on 6b9495d9b. In the first round one lived, for which the row with two `return`s was missing.
- **Ran on 6b9495d9b, exit 0:** the type check and the 15 checks of the entry above; `caught-overflow` has 161 rows now.
- **Not run:** the whole suites, `run-generators --long`, `pnpm check`.

### 2027-01-01T05:07Z · obj-O1-rev-430 · review → done (head 78b500291)
- **Verdict:** approved. I read the source, the tests and the spec in full, and after the repair all that it changed.
- **Found in the review and repaired:** what a callback of `reduce` or `reduceRight` gives back is its first parameter the next time. Node gave -5 there, and no entry named it (5ef7481f7).
- **Run by me:** 61 small programs on the repaired source. Each one that answers -5 in Node has an entry or is refused.
- **The joined head:** by `git range-diff` the seven commits of source, tests and recordings have the same patch on 78b500291 as on 6b9495d9b; `caught-overflow.ts`, `extract.ts` and the test file are the same byte for byte. One recording was made again there.
- **Run by landing place 2 on 78b500291, green:** whole `front`, 23,207 of 23,207 tests in 393 files (19 by their records; record c938cce717bd758f), and whole `translate`, 5,856 of 5,856 in 458 files (18 by their records; record 41fa9ec4ff3a7cd8).
- **Open when this is written:** `cli` and `gate-readers` in the same gate. The landing place merges only when they are green. This `done` does not cover a repair of a red: I read it first.
- **Accepted as the handoff states it:** the 23 hand mutants and the random programs, which I did not run again. `pnpm check` was not run; it is left to the sentinel.
