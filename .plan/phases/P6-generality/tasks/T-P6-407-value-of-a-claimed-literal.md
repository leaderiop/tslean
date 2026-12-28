---
id: T-P6-407
title: "A number, a depth or a member name is read off a literal type, which a cast or a type predicate can claim of any other value"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-27T15:00Z
size: M
priority: normal
depends_on: [T-P6-352]
human_gate: null
touches:
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-written-values/**"
  - "packages/tsir/src/builtins/throws.ts"
  - "packages/tsir/test/built-ins-that-cannot-throw.test.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/test/built-ins-that-cannot-throw.test.ts"
  - "packages/front/test/known-values-agree.test.ts"
  - "packages/front/test/literal-union-keyed-record-access.test.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/written-value.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/test/written-value.test.ts"
  - "packages/tsir/test/external-operands.test.ts"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/expr/constant-value.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/test/value-of-a-claimed-literal.test.ts"
  - "packages/front/test/known-values-agree.test.ts"
  - "packages/front/test/fixtures/value-of-a-claimed-literal/**"
  - "packages/front/test/claimed-element-types.test.ts"
  - "packages/front/test/fixtures/claimed-element-types/**"
  - "packages/front/test/external-lossy-arguments.test.ts"
  - "packages/front/test/fixtures/external-lossy-arguments/**"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/src/expr/declared-types.ts"
  - "packages/translate/src/expr/tags.ts"
  - "packages/translate/test/claimed-element-types.test.ts"
  - "packages/translate/test/fixtures/claimed-element-types/**"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/src/l0*.ts"
  - "packages/translate/test/fixtures/false-theorems/**"
  - "packages/translate/test/support/false-theorems.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "spec/changes/CCR-EL-443.md"
kpis: [TSL-S2]
adrs: []
evidence: ["commit a813d868c", "commit b906b9a8e", "commit 665c7d369", "commit 9509bc586"]
ccr: CCR-EL-443
---

# T-P6-407 — a value is taken from what the program computes, never from a type

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O9, from its three lines under O1 (found in the audit of T-P6-322).

## Goal
Where the translation needs the value of an expression, it takes it from what is written there (a literal, or a constant whose initialiser is one), and never from the type of the expression.

## Why
A cast or a type predicate gives a value a literal type that it does not have. Three places read the value off the type, and each gives a false result:
```ts
Math.sin((200 / 7) as 0.5) === Math.sin(0.5)          // false in Node, proved in Lean
function isHalf(x: number): x is 0.5 { return x !== 0 }
export const sine = (x: number): boolean => (isHalf(x) ? Math.sin(x) === Math.sin(0.5) : true)
// false in Node at 200 / 7; Lean proves that it never is, and no assumption is stated
const r = xs.flat((one() + 1) as 1); typeof r[0]      // "number" in Node, not in Lean
const PUSH = str("push") as "at"; LIST[PUSH](7)       // LIST.length is 2 in Node, 1 in Lean
```

## Read first
- `writtenNumber`, `judgeType` (its case `lit`) in `packages/tsir/src/builtins/external-operands.ts`; `countedDepth` in `claimed-results.ts`; `computedKey` in `module-init.ts`; `constantKeyValue` in `expr/constant-value.ts`, which already follows this rule for keys
- T-P6-322: `known` in `packages/tsir/src/builtins/throws.ts` and `constInitialisers` in `packages/front/src/effects.ts`, on its branch

## Instructions
1. List, with the type checker, every place in `packages/front`, `packages/translate`, `packages/smt` and `packages/tsir` that reads a value out of a type (number, string and boolean literal, unique symbol, enum member, length of a tuple, template literal type). Judge each: is the type claimed or computed there? The table goes in the handoff.
2. One answer to "the value this expression is known to have", used by all of them.
3. Count the existing programs whose output changes. Keep every one whose value the program computes.

## Boundary
What a predicate may claim of a record type is T-P6-401 (obj-O1). This task has no rule about predicates or casts.

`touches` overlaps files that other owners hold (`external-operands.ts`, `claimed-results.ts`, `module-init.ts`, `constant-value.ts`). The coordinator gave the slice with these files. On 2026-12-27 no branch of a holder changed the functions named above (branches O5-built-by-calls, O6-slice-3, O7-repeated-types and T-P6-371 compared); it is checked again before the merge.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/value-of-a-claimed-literal.test.ts packages/translate/test/unsound-programs.test.ts packages/translate/test/false-theorems.test.ts packages/tsir/test/written-value.test.ts` → exit 0, red before the fix
- [x] The programs of *Why* are refused, or give in Lean what Node gives
- [x] Hand-applied mutants of the changed rules are killed
- [x] The table of instruction 1 and the count of instruction 3 are in the handoff

### 2026-12-27T15:38Z · obj-O9 · claimed → review
- Did: whoever needs the VALUE of an expression asks what the program writes, never the type. One rule at two levels, because the front end asks before there is TSIR: `knownValues` (`packages/front/src/lower/expr/constant-value.ts`) over the source, `writtenValues` (new `packages/tsir/src/written-value.ts`) over TSIR. Both give every value an expression can have: a literal, its negation, `undefined`, a `const` given one, both sides of a conditional, `&&`, `||` and `??`; a cast changes nothing; anything else is "not known".
  - `external-operands.ts`: `writtenNumber` uses it, and a number of a literal type is checked as any number is. The second half closed one more false result: `isOne(x) && isOne(y)` with `Math.sin(x) < Math.sin(y)` and with `[x].join()`.
  - `claimed-results.ts` `countedDepth`: the depth is a written one that the declared result counts.
  - `module-init.ts` `computedKey`: the names are the written ones; a member of an object is none, since it may be written before the read. A number or symbol type of the key excuses nothing any more: a predicate can claim the kind too (`isIndex(NAME) ? CALLS[NAME]!(one) : 0` ran `push`).
  - `translate/src/expr/tags.ts` `writesTag`, from T-P6-243, had a walk of its own and did not look at the left side of `&&`: `{ k: EMPTY && "x", v }` with `EMPTY = str("") as "y"` answered `"x"`, Node `""`. It uses the function now, and the run compares.
- **Instruction 1, the places.** The `value` of the literal type of TSIR and `literalValue`, `stringLiteralText`, `tupleElements` of the checker adapter were renamed in a scratch edit; `tsc -p packages/tsconfig.json` then names every read: 189 errors in `front`, `translate`, `smt`, `drt`, `tsir`.

  | What is read | Where | Judgement |
  | --- | --- | --- |
  | a value, claimed | `external-operands.ts` `writtenNumber`, `judgeType`; `claimed-results.ts` `countedDepth`; `module-init.ts` `computedKey`; `tags.ts` `writesTag` (left of `&&`) | repaired here |
  | a value, and the run compares it | `constant-value.ts` `literalKeyOf`, `literalUnionMembers` (each arm tests the key, the last one fails the model), the decoder and the validator (`tsir/src/value.ts`), `smt/src/reify.ts`; the tags a record type leaves out, compared where the record is made (T-P6-243) | right |
  | a value, computed by the checker | an auto-numbered enum member (`constant-value.ts`); a string enum has literal initialisers only | right |
  | the domain of an input | `smt` `encode` of a parameter of a literal type | right: it is what the caller may give |
  | the kind only: string, number, boolean | type facts, `eq`, `index-read`, the forms, `mono`, `str-concat`, `truthiness`, `type-test`, `convert`, `claims` | right; a claim of another kind is an assumption or a check of the run |
  | types compared with types, or printed | `exact`, `structural`, `map-type`, `naming`, `effect`, `wider-record`, `specs`, `held-types` | right: no value |
  | unique symbol, template literal, tuple length | `brand.ts` (kind); a template literal type is `str`; a claimed tuple is refused before (`TSL-E500`, `TSL-E512`) | right |

- **Instruction 3, what changes.** `node scripts/compare-outputs.mjs --base fcc25970b` → 5 of 630 programs, 1 new, 0 gone; the changed ones are the two `claimed-element-types`, `external-lossy-arguments`, `unsound-programs` and `false-theorems`, and their fixtures have new rows too. No corpus program changes.
  - Lost, 5 functions in 2 programs, each a depth of `flat` that only the type of a PARAMETER says (`d?: 1`, `d?: 1 | 2`, `d: 2 = 2`, `d` tested against `undefined`; `flattened` in the translator's fixture). The program computes none of them: a caller may write `f(xs, n as 1)`. They are kept as refused rows.
  - Won, 3 functions: `const z = -0` has its sign now (`zeroSign`, `zeroSignOfArgument`, `localeZeroEq`). The theorem `locale_zero` does not hold of the last, the two zeros are two constants.
  - A written depth, a `const` depth, `LEVELS.two` and `b ? ONE : 1` stay.
- Acceptance, base red and this tree green:
  - `npx vitest run packages/translate/test/unsound-programs.test.ts packages/translate/test/false-theorems.test.ts packages/tsir/test/written-value.test.ts packages/front/test/value-of-a-claimed-literal.test.ts` exit 0. With `src` of `fcc25970b`: 12 of the new programs of `l01.ts` and `l02.ts` are listed as wrong, the three false theorems (`sine_cast`, `sine_predicate`, `join_predicate`) are proved from the standard axioms, and 14 rows of the front test fail. `l03.ts` was read in the emitted Lean on both.
  - `sine === ` as the task writes it is not a theorem: an opaque `Math.sin` may be `NaN`, and `NaN === NaN` is false in the model too. The proofs use `<`: "never true" was proved, and Node answers `true`.
  - 76 files that read these rules, `packages/tsir/test` whole (the unsound programs, the front end's externals, claims, keys, module initialisation, literals; the translator's tags and literals; import layers): exit 0, 2962 passed.
  - `node scripts/record-tsir.mjs --check`: the only differences were the 3 recordings of the programs with new rows, which are written; every other recording is what the front end gives.
  - `npx tsc -p packages/tsconfig.json`, `check-registries`, `check-links`, `check-ccr`, `check-ir-doc`, `check-subset-rules`: exit 0.
- Existing tests changed: `external-operands.test.ts` had one expectation of a literal type as a value, it now expects the check; `flatAsserted` has a truer message (`undefined` flattens one level); the rows above moved from accepted to refused, or back. None is gone.
- Baseline-only: no. Probes: 28 hand mutants of the changed rules (`scripts/hand-mutants.mjs`). 25 killed at once; the other 3 (a written `push` behind a `const`, a `constructor` that the type of a key names, a tag with two written values) were killed after a row for each.
- Regenerated artifacts: `gen-tsir-goldens --check` 53 and `gen-corpus-lean --check` 158 files byte-identical; the corpus digest was not run, its inputs did not change.
- Flakes: none.
- Deferred: `pnpm check` (§9.2). `external-operands.ts` and `written-value.ts` are shared inputs of the DRT keys (D-35): the reports get stale by a shared input, no run was started.
- Residual: a depth given by a parameter could be compared in the run instead of refused; that would keep the five functions above.
- **For the merge.** After T-P6-262 and T-P6-322. T-P6-262 changes `external-operands.ts` and `external-reads.ts` too. T-P6-322 has `known` (`throws.ts`) and `constInitialisers` (`effects.ts`) of its own: they become users of `writtenValues` and `initialisersIn`. O6 slice 3 makes `out.writes` a set: `computedKey` then says `out.writes.add("any")` at the two places. T-P6-371 moves `constant-value.ts`.
- Next: review.

### 2026-12-27T16:05Z · obj-O9-rev-407 · review: the code is approved, one small change asked
- [ ] F1 (message, no wrong result): a refused depth does not say what to do, and the text can be untrue. `(xs, d: 1) => xs.flat(d)` ends with "the program does not fix its value: a name that is not a `const` or an enum member (…)"; the sentence for an absent depth says "write the depth". `xs.flat(0 || 1)` says "the depth given is `0`", and Node gives 1: "may be" is true. With the rebase.
- What both functions say, compared: 251,589 lowered expressions of 596 programs; 86,259 that one of them knows, 83,366 the same on both sides, 2,731 known on the TSIR only (booleans, `null`, a negated name), 162 on the source only (a member of a `const` object, a template), none with two answers. `known-values-agree.test.ts` holds it on 29 expressions.
- Rows added: that test and its fixture `both/`; `noEnum` in `names.ts`; the name of an external whose number is behind a constant of the module (`external-lossy-arguments.test.ts`). The comment of `knownValues` says what it does not know.
- Mutants: 29 of my own, 28 killed, three of them only by the rows above. The one left (`external-reads.ts` without the constants of the module) changes no answer of the 13 programs tried.
- Refused now though the run computes or compares the value, and right before; none is in the 630 programs: `d === 1 ? xs.flat(d) : …` and `switch (d) { case 1: … }`, `LEVELS["one"]` (`LEVELS.one` stays), `0 || 1`, `-(-1)`, `let d: 1 = 1` that nothing writes; and while a module loads, a list called through a counter (`FNS[i]!(i)`), `LIST[Symbol.iterator]()`, a key that is a parameter.

### 2026-12-27T16:50Z · obj-O9 · review, on T-P6-322 (fb9b308e8), with the review's change and the coordinator's three points
- Branch `tsl/T-P6-407-train`. Spec revisions renumbered: README 1.443, EL-COMP-005 1.48, 011 1.25, 013 1.33. `known` (`throws.ts`) and `constInitialisers` (`effects.ts`) of T-P6-322 are users of `writtenValues` and `initialisersIn` now. A choice between two values is no single value: `x.toFixed(b ? 2 : 200)` still names the `RangeError`.
- [x] F1: a refused depth ends with "write the depth as a number"; "the depth given is" only where there is one value, "may be" otherwise.
- **Accepted again**, in both functions by one shared rule (`logicValues`): `&&`, `||` and `??` are evaluated, and the right side is asked only where the left one asks for it (`ONE || f()` is 1). `-(-1)` and `-ONE`. A `let` of a function that nothing writes again, closures and patterns included. `LEVELS["two"]` as `LEVELS.two`, on the source only: `writtenValues` knows no member of an object, as before.
- A `let` counts for its value only, never for an object it holds: `let o: { d: 1 } = { d: 1 }; o.d = f() as 1; xs.flat(o.d)` stays refused (row `letField`). Four like it with a `const` object, written directly, through another name, by a function and by `Object.assign`, are refused by the rules on writes.
- **Not done**: `d === 1 ? xs.flat(d) : 0` and `switch (d) { case 1: … }`. The front end has no narrowing by `===` against a written value at hand. One line under O1.
- **Stay refused though `main` accepted them**, while a module loads: a list called through a counter (`FNS[i]!(i)`), a `let` key, a key that is a parameter typed `"at" | "indexOf"`.
- **The two functions compared** over all 606 projects of the fixtures: 265,445 expressions, 87,708 known on both sides, 421 pairs that are not equal, none of them two answers to one question. 400 are pieces of a long literal that all carry the place of the whole; 21 are a key `"0"` that the TSIR holds as the number 0. The whole comparison takes about 8 minutes of work, so the permanent test does it for the corpus only (more than 400 expressions, some seconds, `known-values-agree.test.ts`), beside the expressions of the reviewer.
- That comparison found one slow case, repaired: a file of 500 KB was read once for each use of a `let`; now once for each `let`.
- Mutants: 22, 14 killed at first. Of the 8 left, 5 got a row and are killed. 3 change no answer: a filter by name before the symbol is asked, the answer for a name that resolves to nothing, and a reason that is replaced by another reason.
- Outputs: `compare-outputs --base fb9b308e8` → 7 of 640 programs changed, 2 new: six are fixtures this task edits, the seventh is `front/…/built-ins-that-cannot-throw`, where a digit count given by a `const` is part of the external's name now. Run before the last commit, which changes no answer.
- Checks: 53 goldens and 158 corpus files identical; typecheck; five spec checks; `record-tsir --all`, 3 recordings written. 85 test files (tsir whole, unsound-programs, false-theorems, name-capture, claimed, external-lossy) → 5214 passed, 2 failed: `wider-record-literals` `toVoid` and `toUnknown`, red since T-P6-262 (c50f58257; green on cd7bf23f6), reported to its owner.
- Not run: the suites of front and translate as a whole, the check-steps, any mutation run. The DRT result gets older by this change of the translator.
- Next: a4acaf9379d5cf3d7 reads the difference to b97261212.

### 2026-12-27 · obj-O9-rev-407 · review of the difference b97261212 → 27f43e103: approved, no change asked
- Admits again: 82 functions that write a `let` in each form, choose with `&&`, `||`, `??` over 0, -0, NaN and "", or read a member by its key: each that could give another depth is refused. Nothing false was admitted.
- 25 values of names and choices against Node: none wrong. Both functions over 5 own programs and a sixth of the fixture projects: 101 pairs not equal, all pieces of a long literal or a template that carry the place of the whole.
- Node against Lean: tags out of a `let`, `&&`, `||` and a member by its key, 240 calls, no difference. `flat` and `toFixed` are external in Lean, so there only the refusals and the thrown types were compared.
- 18 mutants, 17 killed. The one left, `O?.["one"]` on a constant object, has the same value.

### 2026-12-27T21:30Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches`: the panic sweep, and a small fixture of a `let` that is written again. No fixture reached the two reads of `isWrittenAgain`, so `lower-panic-fixtures.test.ts` was red.

### 2026-12-28T01:08Z · obj-O1-rev-401 · claimed → done
- **review: approved**, obj-O9-rev-407, in the entry above. It lands with the first train of O1, whose commits I replayed on T-P6-451 (`git range-diff`: nothing lost). The evidence names the commits of the branch.
- Green on the train: typecheck, 53 goldens and 158 corpus files identical, the digest of the corpus unchanged, `tests/drt-mutation-post-state.test.ts`, `unsound-programs`, `false-theorems`. The gate follows.
- The four criteria were open though the log answers them: the first two test files named there pass here once more, and the mutants, the table and the count are in the entries of 15:38Z and 16:50Z. F1 is answered at 16:50Z.
