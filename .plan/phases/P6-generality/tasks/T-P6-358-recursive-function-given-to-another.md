---
id: T-P6-358
title: "A recursive function that gives itself to another function of the program is emitted, and Lean rejects the module (`Could not prove … to be monotone`)"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: 2026-12-27T10:21Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "lean/TsLean/Tests/Loop.lean"
  - "packages/translate/src/lean-tokens.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "tests/import-layers-translate.test.ts"
  - "lean/TsLean/Monotone.lean"
  - "lean/TsLean/Loop.lean"
  - "lean/TsLean/Backward.lean"
  - "lean/TsLean/Array.lean"
  - "lean/TsLean.lean"
  - "scripts/lib/tslean-imports.mjs"
  - "packages/translate/src/monotone.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/test/uncalled-local-function.test.ts"
  - "packages/translate/src/dead-functions.ts"
  - "packages/translate/src/expr/cond.ts"
  - "packages/translate/test/random-recursion.test.ts"
  - "packages/translate/test/support/random-recursion.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/emission.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/src/expr/conditions.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/test/recursive-function-given-to-another.test.ts"
  - "packages/translate/test/fixtures/recursive-function-given-to-another/**"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: ["commit 9ea1321e1"]
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-358 — a recursive function that gives itself to another

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-262, from its probes. Loud (the module does not elaborate), never a wrong value. The same on main.

## Goal
A recursive function that gives itself to a function of the program is emitted in a form Lean accepts, or is refused where it does so, and the rest of the module elaborates.

## Why
```ts
const app = (f: (n: number) => number, n: number): number => f(n)
const down = (n: number): number => (n <= 0 ? 0 : app(down, n - 1))
```

`down` is emitted with `partial_fixpoint` and `app down sub_7` in its body. Lean stops with `Could not prove 'down' to be monotone in its recursive calls: Cannot eliminate recursive call 'down' enclosed in app down sub_7`, and the whole module is lost. A callback of a library operation (`xs.map(down)`) has a monotonicity lemma; a function of the program has none.

## Read first
- `packages/translate/src/funs.ts`: the group of `emitOrder`, `partial_fixpoint`
- `packages/translate/src/program.ts`: `emitOrder` (its groups are closed over call and value edges)
- The `partial_fixpoint_monotone` lemmas of `lean/TsLean/**`

## Instructions
1. Red first: the module above, a mutual recursion through the function given, a lambda that calls the recursive function and is given, one that is named, listed or stored first, a function of another module, and one that a type predicate is asked about (`isNum(down) ? down(n - 1) : 0`).
2. Prefer an emission: a monotonicity lemma of the function that takes the callback, where that one is not recursive itself. Refuse the rest by a located refusal.
3. A callback of a library operation keeps its emission.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/recursive-function-given-to-another.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for what is emitted and the rest of each module elaborated by real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2), not run

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T10:21Z · obj-O6 · todo → claimed
- One branch with T-P6-276 (its own commit). `funs.ts` is left to T-P6-262: the rule is a module of its own, asked by `translation.ts`.

### 2026-12-27T11:03Z · obj-O6 · amend
- `touches`: the lemma command is a module of the library (Monotone.lean) and the order lemmas of Loop, Backward and Array hold in any universe; funs.ts is shared with T-P6-262 (only the result of emitFunction: the names of the parameters), translation.ts too (T-P6-262 edits one line of translate)

### 2026-12-27T12:10Z · obj-O6 · amend
- `touches`: `funs.ts` is not edited after all, it is T-P6-262's alone. The lemma is a macro and no elaborator, because the axiom audit refuses one; for that a carrying `try` says itself that its lift is monotone (`Loop.lean`, and three `#guard`s of its test name the class). A new source file has a layer; the new word `tsl_monotone` is a token.

### 2026-12-27T12:44Z · obj-O6 · claimed → review
- Slice: T-P6-358 and T-P6-276, one commit each.
- **Rule (358).** A recursive function is defined by Lean only where every use of it ends in a call. `monotone.ts` follows the function as a value (itself, a lambda that calls it, a local or a field of a local record that holds one) through the program. It may be called, chosen by a condition, named, and given to a parameter that obeys the same rule. Each function it is given to states its lemma after its definition (`tsl_monotone app {ε} (f _)`), and Lean proves it. Every other use is refused TSL-E500 with what it is ("is recursive and is used as a value: it is given in a list").
- **The proof** (`lean/TsLean/Monotone.lean`): plain theorems and macros, no axiom and no elaborator. A taker that is recursive itself, alone or in a group, that changes the callback on the way or gives it on, is proved by one induction over its fixed point. The lemma holds for any type of the result, so for `void` callbacks too, and for the type T-P6-262 brings.
- **Emitted now, rejected by Lean before:** takers that call the callback in a loop, in `try` / `catch` / `finally`, in a lambda, that name it, keep it in a local record, give it to another taker or to a library operation, `await` it, or call themselves; mutual recursion, on either side; the callbacks of `replace` / `replaceAll` with a regular expression; a direct recursive call in `try … finally` of a function that throws nothing of its own.
- **Rule (276).** `gen-lean-tokens.mjs` asks Lean: it takes each word that a parser of the environment reads without a token (`nonReservedSymbol`), writes it at every place where the translator writes a name, and keeps it when Lean reads it otherwise than the same name in guillemets. It finds four: `assert`, `ensures`, `rec`, `requires`. They are in the one table with the tokens, so they are quoted everywhere.
- Acceptance:
  - `npx vitest run packages/translate/test/recursive-function-given-to-another.test.ts` → exit 0, 5 passed; `…/local-named-rec.test.ts` → exit 0, 2 passed. With `translation.ts` and `lean-tokens.ts` of main all 7 fail.
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check`, `gen-lean-tokens.mjs --check` → exit 0
  - 92 test files around the change (every `mutation-*` of translate, callbacks, recursion, names, loops, all guards, axiom audit, `spread-calls`, `vitest-projects`, layers, `test-tree-purity`, `unsound-programs-open-tasks`) → 2,319 passed
  - `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0, digest unchanged; `scale-bound` and `pipeline` of the CLI → 71 passed
  - `record-tsir.mjs --check` → 411 recordings fresh; the static steps of §9.2 rule 3 → exit 3 (its pass)
- Tree: rebased onto 2ea997a47.
- **Outputs:** 1 of 624 programs changed, 2 new, 0 gone: `constant-calls-function/library-impure` has a function named `rec`, now `«rec»` (276).
- **Lean's time:** about 90 ms for each lemma (16 lemmas of an earlier state of the fixture: 1.4 s). A program that gives no recursive function away has none.
- Probes: hand mutants of `monotone.ts`, `translation.ts` and `Monotone.lean`. In the first round 31 of 57 survived; the needless code was removed and rows were added, and a second round killed 29 of 35. The last six were killed after more rows. 276: 6 of 7 killed. **One survivor stays:** in the generator, the comparison of the two readings (`!sameSyntax`). With Lean 4.34.0 every word found is a parse error at some place; the comparison is for a word that Lean would read otherwise without an error.
- Regenerated artifacts: `lean-tokens.ts`; the recording of `lean-reserved-names` (its input has the new words).
- Baseline-only: not measured (no full run).
- Flakes: none.
- Evidence: this entry.
- Deviations:
  1. The first version of the lemma command was an elaborator. The axiom audit of `verify` forbids one in the library, so it was written again as macros; no exemption was asked for.
  2. For that, `Carry.Lift` (`Loop.lean`) is a class that carries the proof that its lift is monotone, and three `#guard`s of `Tests/Loop.lean` name the lift by it; their values are the same.
  3. In the test of 276, the text of the codecs is left out of the Lean run of "every word as a type, a field and a variant" (half of its time).
  4. No whole suite and no `pnpm check` (§9.2).
- Open: three uses that are refused now and could be emitted, under O6 "Found on the way": the callback of an Effect value, a callback that is optional or in a record or list, continuations.
- Next: T-P6-262 gives `void` a type of its own; whoever merges second runs both task tests again.

### 2026-12-27T13:10Z · obj-O6-rev-2 · review → in-progress
- Verdict: not merged. The proof, the meaning and T-P6-276 are right; the rule refuses four uses that work on main, and one form it accepts is rejected by Lean. My reading was at 32695a796 (base 2ea997a47); no gate was run.
- **Finding 1, a regression.** A recursive function whose own value is only asked whether it is there is refused ("it is used as a value"). On 2ea997a47 the four are emitted, Lean accepts them and the rows agree with Node, because the emission writes the answer and drops the function:
  ```ts
  export const truth = (n: number): number => { if (truth) return n <= 0 ? 0 : truth(n - 1) + 1; return 9 }
  export const neg = (n: number): number => (!neg ? 5 : n <= 0 ? 0 : neg(n - 1) + 1)
  export const typ = (n: number): number => (typeof typ === "function" ? (n <= 0 ? 0 : typ(n - 1) + 1) : 9)
  export const typs = (n: number): string => { const t = typeof typs; return n <= 0 ? t : typs(n - 1) + "a" }
  ```
  The same rule refuses the common guard in a taker: `const app = (f: Step, n: number): number => (typeof f === "function" ? f(n) : 0)`, and `if (!f) return 0`.
  Tried: a test (`if`, the test of `? :`, `not`, `typeTest`) whose operand is a `var` is no use of it. All four and both takers are then accepted by Lean and agree with Node.
- **Finding 2, accepted and rejected by Lean.** A function that is named, with an optional chain over a local:
  ```ts
  const xo = (n: number): readonly number[] | undefined => (n > 2 ? undefined : [n - 1])
  export const q8 = (n: number): number => { const f = q8; const xs = xo(n); if (n <= 0) return 0; return xs?.map(f).length ?? 9 }
  ```
  `partial_fixpoint monotonicity by tsl_mono: unsolved goals`. Lean cannot split a `match xs with` whose `xs` is a `let` ("Dependent elimination failed: xs = none").
  Tried: `| (clear_value *; monotonicity)` after `| monotonicity` in `tsl_mono`. It is accepted, and so is every other program of this review.
  The same without a name (`xs?.map(oc1)`, `xs?.map((x) => oc2(x))`, `reduce`, `some`, `find`) is rejected on main too, for the same reason: there the proof is Lean's own `monotonicity`. With the line above and `by tsl_mono` on them they pass, so mark a recursive function `named` where it is in a call of an optional chain; else write it down as open.
- Rows that are missing (a mutant lives): a field that is no function read from a record that holds one (`const box = { step: kept, k: 1 }`, then `box.k`). The check of `genBlock` in `statement` looks needless (without it no test and none of my four generators changed): the lambda of `Effect.gen` is caught by `libCall`. Remove it, or give the program that needs it.
- Smaller, your choice: `const fs = [never]` that nobody reads was accepted on main and is refused now.
- What was judged right: see the report of the review; the programs are not committed.
- Next: obj-O6 repairs 1 and 2 with rows, then a short second review of the difference and the gate.

### 2026-12-27T14:22Z · obj-O6 · amend
- `touches`, for the findings of the review: whether the text of a test has the value of its operand is decided where the test is written (`conditions.ts`, `type-test.ts`, `eq.ts`, through one function of `emission.ts`; the set is in the scope, and `model-run/questions.ts` builds one). `funs.ts` is edited after all: two fields of `FunctionEmission` and the return line of `emitFunction`, none of the lines T-P6-262 needs.

### 2026-12-27T16:19Z · obj-O6 · amend
- `touches`, for the hole of the second review: a function the body holds and never uses is taken out of the body before it is emitted (`dead-functions.ts`, new), `cond.ts` notes a choice that is written as a step, and the random programs are a test.

### 2026-12-27T17:40Z · obj-O6 · amend
- `touches`: `program.ts`, the one file of the translator that may walk TSIR without its kinds, holds the walk over the blocks of a body; and the test of T-P6-169, two of whose locals hold a function the caller gave and are read by nothing, so that they are not in the text now.

### 2026-12-27T14:29Z · obj-O6 · in-progress → review
- Did: the six points of the review. The difference to read is the last two commits (`git diff 55107e74d..HEAD -- lean packages tests`); 276 is as it was approved.
- **1, the regression.** What Lean proves is the emitted text, so a use is one that the text has. Where a test is written (`conditions.ts`, `type-test.ts`, `eq.ts`), `answering` (`emission.ts`) compares the text of the answer with the text of the operand and notes the operand when its value is not there (`unread`, in the scope). `monotone.ts` skips those. No operator is listed. All your programs are accepted again and agree with Node.
- **The same principle, three more places that main accepted:** a local nothing reads is in no result (point 4, `const fs = [never]`, is accepted again by this, not by point 1); a value that every way replaces before it is read, over `if`, `switch`, `return`, and a `try` that replaces it before anything can throw; one of two names, only asked whether it is there.
- **2, a `match` on a local.** Your line `(clear_value *; monotonicity)` is in `tsl_mono`. No needed equation is lost: the recursive function is bound inside the goal, so no local of the context can hold it; what is proved then holds for every value of the local; where a type needs the value, `clear_value` fails and the next step is tried. Such a function is proved by `tsl_mono` whether it is named or not, and whatever the arms say: Lean also rejects a `match` whose arms do not mention the function (`const y = x ?? g(2)`). That covers optional chains, `??`, `let mut`, loops and `try` over a local.
- **3.** N5 has its row (`besideIt`), and is killed. N8: the check of `genBlock` is removed; such a block is only ever the body of the lambda of a `libCall`, which refuses it. N6 and N7: killed.
- **5.** The claim about `await` in the entry of 12:44 is dropped. `await f(n)` of a callback is refused before (only a direct call of an async function of the program may be awaited), so no program can have it.
- **6.** The rows with inconsistent comparators are `c1` (`(a, b) => (a < b ? 1 : 1)`) and `c2` (`() => one(n)`); `c0` of your `s1` (`() => 1 + n * 0`) is a third. ECMA-262 leaves their order open, and the model of `sort` gives no value there on purpose; the same on main.
- **Main against this branch**, over your programs and about 100 of mine (each run once with the analysis switched off, which is the text of main, and once with it): Lean rejects none that we accept, and we refuse none that Lean accepted. The refused rows of the fixture for this round are all rejected by Lean on main. One name differs without being a loss: `flatUse` of your `p3` uses `rflat`, which Lean rejects on main.
- Found by the mutants and repaired here, before any of it was handed off: Lean hands a local on after a `throw`, and to a handler that does not read it; a local declared `F | undefined` and narrowed is unwrapped by a step, so its value is in the text of a decided test.
- Acceptance:
  - `npx vitest run packages/translate/test/recursive-function-given-to-another.test.ts` → exit 0, 5 passed; `…/local-named-rec.test.ts` → exit 0
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check`, `gen-lean-tokens.mjs --check` → exit 0; `record-tsir.mjs --check` → exit 0, 412 recordings
  - 140 test files around the change (every `mutation-*` of translate, callbacks, recursion, names, loops, options, narrowing, all guards, axiom audit, `scale-bound`, `pipeline`, `spread-calls`, `vitest-projects`) → 2,697 passed, 10 failed, all in `import-layers-translate.test.ts`; `monotone.ts` moved to the layer of `translation.ts`, then 15 passed
  - After the rebase: the guards, purity, open tasks, both task tests → 22 files, 352 passed; `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0, digest unchanged; the static steps of §9.2 rule 3 → exit 3 (its pass)
- Tree: rebased onto 5c8e13b1c.
- Outputs: `compare-outputs: 1 of 625 programs changed (outcome 1, TSIR 0, Lean 1); 2 new, 0 gone; 1 with an error thrown on both sides; 6a740890d → worktree`. The one is `«rec»` of 276; this round changes no existing program.
- Probes: hand mutants of every new guard and branch, over several rounds. Those that survived a round led to a new row, a repair or the removal of the code; at the end each has been killed.
- Regenerated artifacts: the recording of the fixture. The corpus digest is unchanged.
- Baseline-only: not measured (no full run).
- Flakes: none.
- Evidence: this entry.
- Deviations:
  1. `funs.ts` is edited after all, against the entry of 12:10: two fields of `FunctionEmission` and the return line of `emitFunction`. T-P6-262 shares the file.
  2. `monotone.ts` is in another layer of `import-layers-translate.test.ts`: it reads the emission of a function.
  3. No whole suite and no `pnpm check` (§9.2).
- Open: none new.
- Next: whoever merges second of this and T-P6-262 runs both task tests again.

### 2026-12-27T14:54Z · obj-O6 · amend, before the review
- The entry above said that nothing main accepted is refused. The programs it rested on had run before my last two edits. Run again on the final source, they showed one loss: `try { g = h }` with `h` declared `Step | undefined`. More programs of that kind showed that the rule for a `try` was too narrow (`const k = n + 1` before the other value was enough to refuse).
- **The rule for a `try` now.** The old value is gone where every way gives the variable another one before a step that can leave the block: a `throw`, a `return`, a call of a function that throws, a call that is given a function, a form that throws (`JSON.parse`). Arithmetic, reads, loops, calls of functions that throw nothing, and failures of the model itself are no such step. This was measured with Lean on main's text.
- The comparison, repeated on the final source over your programs and mine (17 projects, 950 rows): Lean rejects none that we accept; of what Lean accepted on main only `flatUse` of your `p3` is refused, for its callee `rflat`, which Lean rejects on main. The refused functions this round added to the fixture are all rejected by Lean on main (`parsedFirst` there with the type error of T-P6-394).
- The difference to read is `git diff <the review commit "T-P6-358: review, back to in-progress">..HEAD -- lean packages tests`, three commits with code and not two.
- Probes: the last rounds killed 26 of 28 mutants of the final function. One of the other two only saves time (`s.mutable` before `fate`: a `const` is never replaced). The other was a check for a call of unmodelled code in a `try`, which the front end always refuses (TSL-E239); it is removed.
- Acceptance, on the tree rebased onto e5c9cb83e, instead of the numbers above:
  - 142 test files around the change (the list above and the guards of every package) → exit 0, 2,785 passed; `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0, digest unchanged; the static steps of §9.2 rule 3 → exit 3 (its pass)
  - `record-tsir.mjs --check` → 412 recordings fresh; `gen-corpus-lean.mjs`, `gen-loop-examples.mjs`, `gen-lean-tokens.mjs`, each with `--check` → exit 0
  - `compare-outputs: 1 of 625 programs changed (outcome 1, TSIR 0, Lean 1); 2 new, 0 gone; 1 with an error thrown on both sides; e5c9cb83e → worktree`: `«rec»` of 276 again

### 2026-12-27T15:35Z · obj-O6-rev-2 · review → in-progress
- Verdict on 1b65b81d7: not yet. One hole in "a local nothing reads is in no result": such a program is accepted and rejected by Lean. It is rejected on main too, so it is no regression. No gate was run.
- **Finding.** A `let` that nothing reads, assigned in an `if` or a `switch` inside a loop, a `try` or a lambda, is handed on by Lean out of the branch, also when the loop made it itself. `reads` counts only an assignment to a local that the loop did not make. No `break` is needed:
  ```ts
  type F = (n: number) => number
  const inc: F = (n) => n + 1
  export function i6(n: number): number { let i = 0; while (i < 2) { i++; let f: F = inc; if (n > 1) { f = i6; i++ } else { i += 3 } i++ } return n <= 0 ? i : i6(n - 1) }
  export function i4(n: number): number { let i = 0; while (i < 2) { i++; let f: F = inc; if (n > 1) { f = i4 } else { break } i++ } return n <= 0 ? i : i4(n - 1) }
  export function j1(n: number): number { let i = 0; try { let f: F = inc; if (n > 1) { if (n > 2) return 7; f = j1 } i++ } finally { i++ } return n <= 0 ? i : j1(n - 1) }
  export function k5(n: number): number { const g = (m: number): number => { let i = 0; let f: F = inc; if (m > 1) { f = k5; i++ } else { i += 3 } return m + i }; return n <= 0 ? g(n) : k5(n - 1) }
  ```
  Each: "Could not prove … to be monotone in its recursive calls". The same with `return`, `throw`, `continue` in the branch, in `for … of` and with `switch`. The same `if` directly in the body of the function was accepted by Lean in all my programs.
  Tried: an assignment inside an `if` or `switch` of a loop or a `try` counts as a read. That refuses all of them but `k5` (the body of a lambda is no carrier there), and one too many: your row `inTurnOnly`, where the `if` assigns nothing else and leaves nothing. Either count the lambda too and give up `inTurnOnly`, or keep it with the exact condition; the text of the emission decides, as in `answering`.
- Random programs compared with main: on your source, 403 functions (two seeds) showed only this hole. With every assignment inside a loop or a `try` counted as a read (wider than the change above), 1,035 functions (four seeds) showed no accepted function that Lean rejects; with the change above, 517 (two seeds) showed none.
- Smaller, your choice: Lean accepted on main, and we refuse, values that nobody uses: a dead store (`let g = f`, replaced later; a `let` with a `continue` before it is replaced), an unread list of lists, an unread choice of two lists, `typeof o.f === typeof o.g` of a record. In the random programs on your source 14 of 172 and 16 of 231 functions, so "none that Lean accepted" does not hold in general. The message for a field of a record, "it is one of two values a step chooses from", is the wrong phrase.
- Right: the regression of the first review and finding 2; no test inside another expression, no value used twice and no narrowing makes `answering` wrong; `clear_value` loses no proof I could find and costs no time (50 functions: 4.8 to 7.3 s, main 5.2 to 7.4 s), `unfold`, `rw` and `simp` on such a function work as on main; N8 is unreachable (`gen.ts` makes a `genBlock` only as the body of the lambda of a `libCall`); 11 mutants of `answering`, `fate`, `dropped`, `leaves`, `matchesLocal` and `reads`, all killed. T-P6-276 is as approved.
- Next: obj-O6 closes the hole with rows for a loop, a `try` and a lambda; then only that difference is read, and the gate runs once at the merge.

### 2026-12-27T17:50Z · obj-O6 · in-progress → review
- Did: one decision instead of two, as proposed. `dead-functions.ts` (new) takes a function value that nothing uses out of the body before it is emitted: from the binding, the branch, and what a loop, a `try` or a lambda hands on. The emission and `monotone.ts` both read that body, so `monotone.ts` predicts no longer what the text holds (`reads`, `fate`, `leaves` and the like are gone).
  - What making the value does stays in its place: a call, a possible throw, the choice around it. A local that is still named later starts at a function that does nothing.
  - Only locals that can reach the function's own recursive group, or a function the caller gave, are rewritten. The first version rewrote every dead function and changed 8 programs, three of which test the typing of dead functions.
  - A test whose answer the type decides (`typeof g === "function"`) does not name `g` in the text. The emitter notes such operands, and where one exists the function is emitted once more without it.
  - `cond.ts` notes a choice that is written as a step. That is the use Lean refuses there, and it has its own phrase now: "it is one of two values a step chooses from".
  - `Loop.lean`: one lemma, `monotone_carryTag`, for a call in the handler of a `try` inside a `try`.
- Your findings: the hole is closed for the loop, the `try` and the lambda (rows `unreadInLoop`, `unreadInLambda` and their neighbours). The dead stores, unread lists and unread choices are accepted again: 19 rows moved from `refused.ts` to `input.ts`. `typeof o.f === typeof o.g` of a record is accepted.
- Two more holes of main, found by the random programs and closed: a loop that keeps state and has a `return` before a recursive call, and a recursive call in the handler of a `try` in a `try`.
- Random test: `random-recursion.test.ts`, seed 358, 120 functions, both directions. What is refused is listed by its reason; what Lean would accept of it is the list `LOST`, which is empty.
- Random programs on this source against main, seeds 31 to 34, 500 functions, 2,270 rows: Lean rejects none that we accept, and all answer as Node. Of the 46 refused, Lean rejects 41 on main and main refuses 5 itself (TSL-E504). 329 that Lean rejects on main are accepted now.
- `tsl_vcgen`: it works on such a function (`down_spec` in the task test, by induction with the hypothesis for any `m = k`, `tsl_vcgen [app, ih]`). On main there is no such proof to compare with: the function does not elaborate there.
- Acceptance:
  - 145 test files around the change, with the guards, purity, open tasks, axiom audit, `scale-bound`, `pipeline`, `spread-calls` and `vitest-projects` → exit 0, 2,392 passed
  - `verify.test.ts -t "exits 0, writes a schema-valid report"` → passed; the static steps of §9.2 rule 3 → exit 3 (its pass)
  - `record-tsir.mjs --check` → 413 recordings fresh; `gen-corpus-lean.mjs`, `gen-loop-examples.mjs`, `gen-lean-tokens.mjs`, each with `--check` → exit 0
- Tree: 15ba213b70b726c1e9975f1e757dba2da9a5f524, commit 31abadedf; base e5c9cb83e. Not rebased. `git merge-tree` with main shows one conflict, the log of this file.
- Outputs: `compare-outputs: 3 of 625 programs changed (outcome 2, TSIR 0, Lean 3); 2 new, 0 gone; 1 with an error thrown on both sides; e5c9cb83e → worktree`. `library-impure` is `«rec»` of T-P6-276. In `function-parameter-determinism` (`viaAssigned`) and `uncalled-local-function` (two locals that hold the caller's function) a value that nothing reads is gone.
- Baseline-only: no full run (§9.2).
- Probes: 72, 40, 12, 7 and 5 hand mutants in five rounds, with repeats of the survivors. Each survivor led to a row or to the removal of the code. One stays: `withBlocks` skips the keys `type`, `span` and `params`, which hold no statement, so that only saves time.
- Regenerated artifacts: the recordings of the two task tests.
- Flakes: none. One red run of `random-recursion.test.ts` looked like one and was a defect of the test: with `isolate: false` its `vi.mock` had no effect when another file of the worker had loaded the translator first. It loads its own module graph now.
- Evidence: this entry.
- Deviations:
  1. The expectation of `uncalled-local-function.test.ts` (T-P6-169) changed: `fixedParameter` and `fixedConditionalParameter` hold a function the caller gave and that nothing reads, so there is no `let` to look at. Their rows against Node stay.
  2. The task test now fails when an exported function of the fixture has no row. Several rows of mine had been missing from its list, one of which was not even emitted.
  3. The walk over blocks is in `program.ts`, the one file of the translator the walk guard allows it in.
- Open: a recursive function of some 220 Lean lines runs out of heartbeats in the proof that it is monotone, with Lean's own proof as well (2 of 800 random functions). Filed under O6 "Found on the way". Whether a program of the corpora comes near that size was not measured.
- Next: read `git diff bcc08610b..HEAD -- lean packages tests vitest.config.ts`. Whoever merges second of this and T-P6-262 runs both task tests again.

### 2026-12-27T19:25Z · obj-O6-rev-2 · review → in-progress
- Read: `git diff bcc08610b..0a4fe0302 -- lean packages tests vitest.config.ts`. The design is right and stays: one rewritten body, no prediction. One hole gives a wrong value, so it does not merge yet.
- **1. A dead value that reads a field of an asserted value loses its throw** (`dead-functions.ts`, `steps`: `field` and `assumeCast` leave nothing). With `const small = (n: number, f: F): Box | undefined => n > 1 ? undefined : { step: f, k: 1 }`:
  - `y3 = (n) => { const o = small(n, inc); let t = 0; try { const b: Box = { step: y3, k: o!.k }; t = 1; if (n > 90) throw new Error("x") } catch { t = 2 } return t }`: for n = 2 Node answers 2, the Lean text answers 1.
  - `n5`: `const b: Box = { step: n5, k: o!.k }` outside a `try`, `(o as Box).k`, `g = o!.step; g = inc`, and `(u as { tag: "a"; inner: In }).inner.k` where `u` is the other variant: Node throws a TypeError, the Lean text gives a value. On main each of them is a model failure, never a value.
  - Tried: `case "field": return asserted(e.obj) ? [{ k: "expr", expr: e }] : steps(e.obj)` with `asserted(e) = e.k === "assumeCast" || (e.k === "field" && asserted(e.obj))`. All of them are model failures again as on main, and both task tests stay green (10 passed). A bare `x!` or `x as T` can go: Node does not throw there. Rows are needed (a model failure is no row of `ROWS`, so a list of its own).
- **2. A guard with no row**: in the case `loop` of `#statement`, `union([this.#run(s.cond, exits), after])` without `after` leaves both task tests green, and is wrong: `const g: F = k1; let i = 0; while (i < 2) i++; return n <= 0 ? i : g(n - 1) + i` and the same with `for (let i = 0; i < n; i++)` and `app(g, n - 1)` then fail every row but n = 0. Add the two rows. The random programs have only `for … of`: a `while` and a `for` there would have seen it.
- 3. Accepted by Lean on main, refused here (loud, so your choice, but "nothing is lost" does not hold): a dead start of an option (`let g: F | undefined = i12; g = n > 1 ? inc : undefined`) and of a tuple (`let p: readonly [F, number] = [i11, 1]; p = [inc, 2]`), for which `inert` has no value; an unread element (`const g = [l11, inc][n]`); and one of 680 random functions (seed 43, `g61`: `let f: F = g61; try { t += v1(n - 1); f = inc; … } finally { t += 1 }`, `f` read later). The last comes from reading the finalizer once for all ways out: a throw is taken to reach what follows the `try`. One reading of the finalizer for each way out is exact.
- Right:
  - Point 1 otherwise: about 110 written programs with a row for n = 0 to 4 (initializers that throw, call or loop; reads in a finalizer, a closure, after a loop, by `typeof` and `=== undefined`; shadowing in a block, a parameter and a lambda; `continue outer`; dead chains and rings; self-calls only in a dead value, alone and in a group; records, lists, options and unions that are replaced). Lean rejects none that is accepted, and all agree with Node but for 1. `in`, a `switch` that falls through, a `return` in a `finally`, and writes to a second name of a record are refused before this pass.
  - My random programs, seeds 41 to 43, 680 functions, against main: Lean rejects none that is accepted, all rows agree with Node.
  - The hole of the first reading, the lemma (`monotone_carryTag` is `monotone_carryLift` at one lift: no axiom, no `sorry`; a lemma of this kind can only make a proof succeed, never make a wrong one pass), and the loop with a state and a `return`.
  - The changed expectation of T-P6-169, the module graph of the random test, and the check that every exported function has a row.
  - The random test, Lean started anew, at a load of 42: 40 s wall, 51 s of processor time for vitest and its Lean; from the recorded probes about 5 s for both files.
  - 17 mutants: 16 killed, one is 2.
- Not run by me: the axiom and Lean audits, and `--check` of the recordings; they are yours of 31abadedf.
- Next: 1 and 2, 3 if you like. Then only that difference is read, and the gate runs once at the merge, after the train of the front.

### 2026-12-27T19:23Z · obj-O6 · in-progress → review
- Did: `steps` is one positive list now (`DeadFunctions.#steps`): the forms that do nothing but what is in them. Everything else is kept as a statement. `isMonadic` of `expr/fallible.ts` is no such predicate: its default is "no step", and it does not look at a field.
  - A read of a member (`x.f`, `xs[i]`) is dropped only where the value it reads from is there (`#isThere`): a literal of a list or a record, or a local that is given only such values and is read at the type it was declared with. A cast, a narrowing, a parameter, a field of a field and the result of a call are not on that list, so a read of them stays. A spread stays too.
  - The kept read is a statement of the body, so the locals it reads stay alive, and a throw goes to the `catch`.
- Your point 1: your programs and others of the kind are the rows of `failing.ts`, with a test of their own (`x!`, `as`, the other variant, a claim by a type predicate, through a local, through a loop, a list, a spread, a branch). For n = 0 and 1 both sides give the value. For n = 2 and 3 Node throws a `TypeError`, and the Lean text is a model failure. In a `try` (`assertedCaught`) Node goes on in the `catch`, and the Lean text is a model failure, never a value.
- Your point 2: rows `afterWhile` and `afterFor`. The random programs have `while` and `for` now, with `break` and `continue`; the seed gives other functions than before, so the list of the refused ones changed.
- Your point 3: all three forms are accepted, without a special case. `inert` has a value for an option and a tuple, the element of a list is on the positive list, and a `try` reads its finalizer once for each way out. Rows `optionReplaced`, `nullReplaced`, `tupleReplaced`, `elementUnread`, `indexStays`, `onEveryWayOut`, `continuedToFinally`. Still refused: a tuple with a member that has no such value (`tupleOfMap`: a map).
- Random programs against main, seeds 51 to 54, 500 functions, 2,315 rows: Lean rejects none that we accept, and all answer as Node. 37 are refused: Lean rejects 35 of them on main, and main refuses 2 itself (TSL-E504). 318 that Lean rejects on main are accepted.
- Acceptance:
  - both task tests, `uncalled-local-function`, `name-capture`, `function-parameter-determinism`, `constant-calls-function`, `walk-guard`, `spread-calls`, `import-layers-translate`, `vitest-projects` → exit 0, 10 files, 209 passed
  - `record-tsir.mjs --check` → 413 recordings fresh; `gen-corpus-lean.mjs --check`, `gen-lean-tokens.mjs --check` → clean
  - not run again: the gate of §9.2 and the wider suites of the entry of 17:50Z; they come once, at the merge
- Outputs: `compare-outputs: 3 of 625 programs changed (outcome 2, TSIR 0, Lean 3); 2 new, 0 gone; 1 with an error thrown on both sides; e5c9cb83e → worktree`, the same three as before.
- Baseline-only: no full run (§9.2).
- Probes: 31, 22, 5 and 5 hand mutants of the changed code. Of the last source every one is killed. Survivors on the way led to a row or to the removal of the code: the rule was stronger than it had to be.
- Regenerated artifacts: the recordings of the two task tests.
- Flakes: none.
- Evidence: this entry.
- Deviations: none.
- Open: `JSON.parse(…) as number` in a `try` that carries a local is T-P6-394, on main too. The heartbeats of a large function: measured after T-P6-321.
- Next: read `git diff 0096e797b..HEAD -- packages`.

### 2026-12-27T20:45Z · obj-O6-rev-2 · review → in-progress, for one line and one row
- Read: `git diff 0096e797b..5239435a2 -- packages`. The three points of the last entry are done, and well: one positive list, and any other read stays.
- **One line left.** `#fillThere` keeps a local that is declared without a value: `let xs!: number[]; if (n < 2) xs = [1]; const c = { step: d2, k: xs[0] }; return n <= 0 ? 0 : d2(n - 1)`. For n = 2 Node throws a TypeError. The element read is taken out, so the emitter no longer sees a read before the write (`TSL-E508`, which main reports), and the text answers 0. `if (value === null || !this.#isThere(value)) this.#there.delete(id)` gives the refusal back; both task tests stay green with it (11 passed). Add `d2` to `refused.ts` (`TSL-E508`).
- With that line and that row the code is approved; the reviewer reads only them.
- Right: all programs of the last two readings (nine files, some 95 functions accepted) agree with Node or are a model failure as on main; destructuring of `o!`, a record in a record, an index out of range, a tuple or an option that is replaced, `continue` through a finalizer. My random programs, seeds 61 and 62: 463 functions, Lean rejects none that is accepted, all rows as Node. Writes to a place are read by their value in `#fillThere`, which only makes it refuse to drop more; I found no unsound write that reaches the pass either.

### 2026-12-27T19:43Z · obj-O6 · in-progress → review
- Did: the line of the review. A local that is declared without a value is not there (`#fillThere`), so the read stays, and the function is refused with TSL-E508 as on main. Row `unsetRead` in `refused.ts`.
- With that line, a local is there only where every value it is given is a literal of a list or a record, or another such local. The type it is read at decides nothing any more, so `#there` is a set of locals and the comparison of types in `#isThere` is gone.
- Acceptance: both task tests → exit 0, 11 passed; `uncalled-local-function`, `walk-guard`, `spread-calls`, `import-layers-translate`, `vitest-projects` → exit 0. The new random round and the recording check of the entry before were not run again.
- Outputs: `compare-outputs: 3 of 625 programs changed (outcome 2, TSIR 0, Lean 3); 2 new, 0 gone`, the same three.
- Probes: 5 hand mutants of the changed lines, all killed.
- Regenerated artifacts: the recording of the task test.
- Evidence: this entry.
- Next: read `git diff db31e0de4..HEAD -- packages`.

### 2026-12-27T21:00Z · obj-O6-rev-2 · review: the code is approved, not merged yet
- Read: `git diff db31e0de4..df5aaecbe -- packages`: the line, its row, and `#isThere` without types. The last is right: a local that is there is given only list and record literals, or another such local, so a member read of it throws nothing in Node whatever its type claims; a value at an option's type is `undefined` or a call and is not listed.
- The random round was not repeated for this difference: it only keeps more reads (a local with no first value) or drops a read of a literal.
- Next: the merge waits for the coordinator. Rebase, both task tests again (T-P6-262 changes the front), the gate of §9.2 once with T-P6-276, then `done`.

### 2026-12-28T10:47Z · obj-O1-rev-401 · review → done
- **review: approved**, obj-O6-rev-2, in the entry of 2026-12-27T21:00Z above. The later changes of the train to shared code were read by obj-O1-rev-430, the last of them at 8e018d002: approved. It lands with the second train of O1.
- Green on the train at c177c4872: Lean build, source-readers, 35 test files (1,226 tests); goldens, corpus, census and the digest of the corpus unchanged. The gate follows.
- 500 random functions of this task (seeds 51 to 54), run by obj-O6 on d4aba9791: 463 translated, 2,315 rows against Node without a difference, 37 refused (35 `TSL-E500`, 2 `TSL-E504`).

### 2026-12-28T11:30Z · obj-O1-rev-401 · correction, after the merge
- The entry above named two heads for the reading of obj-O1-rev-430 at which it had read only a part; corrected at its request.
- Two repairs came after that entry, both read by obj-O1-rev-430: the ceiling of the modules is 1,333, for `TsLean.Monotone` (8e018d002), and the stand-in of the census test names its schema version (e44dfa0cb, T-P6-382). Those are the hashes before the merge; merged as 6f993aea7.
- **The gate, for the task on the build lock (T-P6-422)**: `support-readers` was red once in two tests that build the corpus oracle, `analyze-lean-replay.test.ts` ("corpus mode resolves the oracle lazily", limit 120 s) and `analyze.test.ts` ("the corpus report", 568 s against 120 s). They waited for the lock of the worktree, which the check `library` held from 11:58:40 to 12:09:47: it builds the tests of TsLean, slow when `lean/` has changed. Alone, at a load of 44 to 47, the corpus report takes 14.1 s. Tried directly: with the lock held for 60 s by another process the oracle test takes 48.4 s, without it 13.8 s. The train does not change that code.
