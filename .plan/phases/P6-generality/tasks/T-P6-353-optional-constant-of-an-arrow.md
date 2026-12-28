---
id: T-P6-353
title: "A constant of an optional function type whose initialiser is an arrow (`const f: F | undefined = (n) => n + 1`) is emitted as a function, and Lean rejects every test or use of it as an optional value"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2026-12-27T22:54:08Z
size: S
priority: normal
depends_on: [T-P6-259]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/translate/test/optional-constant-of-an-arrow.test.ts"
  - "packages/translate/test/fixtures/optional-constant-of-an-arrow/**"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/translate/src/expr/assume-cast.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/narrowing.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-353 — an optional constant whose initialiser is an arrow

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-rev-T-P6-259, from its review probes. Loud (the module does not elaborate), never a wrong value. The same with the sources before T-P6-259.

## Goal
A module constant declared at a type wider than a function keeps that type, whatever its initialiser is.

## Why
```ts
type F = (n: number) => number
const direct: F | undefined = (n) => n + 1
const use = (f: F | undefined): number => (f === undefined ? 0 : f(1))
export function tested(): number { return direct === undefined ? 0 : direct(4) } // `(direct).isNone`: Invalid field `isNone`
export function handed(): number { return use(direct) }                          // Application type mismatch
export function listed(): number { const fs: readonly (F | undefined)[] = [direct]; return fs.length } // the same
```

The front end lowers a constant whose initialiser is an arrow or a function expression to a function of the module, and its declared type is lost. A read of `direct` has the declared type, `F | undefined`, and the translator tests it as an `Option`; `def direct (n : JsNum)` is none. `F | null` and `F | null | undefined` fail the same way (`Nilable.isNull`), and so do `direct?.(4)` and `direct ? 1 : 0`. With a named function for initialiser (`const direct: F | undefined = five`) the constant stays one, and all of it works (T-P6-259).

Added 2026-12-26 by wf190-impl-T-P6-262, from its probes: the same loss for the result of a plain function type.
```ts
interface Opt { readonly v: number; readonly z?: number }
const mk: (n: number) => Opt = (n) => ({ v: n })
export function read(n: number): number { return mk(n).z ?? 0 } // refused by T-P6-262, `TSL-E500`; before it, Lean rejected the module
```
`mk` is lowered with the result inferred from its body, `{ v: number }`, and not `Opt`. A result that only converts (`number` where the constant says `number | undefined`, a variant where it says the union) is taken to the declared one by T-P6-262, at the call and at the read; one that would leave out an optional field is refused, as no analysis has looked at the returned value there. Lowered at the declared result, each `return` is a flow site of its own, and the exactness analysis answers.

## Read first
- `packages/front/src/lower/module.ts`: the lowering of a variable statement (the test of `SyntaxKind.ArrowFunction` on the initialiser)
- `packages/translate/src/expr.ts`: `optionRef`, `localType`, the `call` case

## Instructions
1. Red first: the forms above, each with `undefined`, `null` and both, a function expression, an initialiser in parentheses or under a cast, a constant of another module, an Effect computation.
2. Decide by the declared type of the constant, in one place. Its result is part of it: `read` above, with a literal, a named value whose type lacks the field (`TSL-E305`), and an arrow with an annotation of its own. A constant declared at a plain function type, or at none, stays a function of the module.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/optional-constant-of-an-arrow.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T22:54Z · obj-O6 · todo → claimed
- `packages/front/src/lower/module.ts` is named by other claimed tasks too (T-P6-303, 371, 382, 410, 413, 441). This one changes `lowerConstDeclarator` and the result in `lowerFunctionLikeBound` only.

### 2026-12-28T01:16Z · obj-O6 · claimed → review
- Did, in `packages/front/src/lower/module.ts`: a constant whose declared type admits `undefined` or `null` stays a constant when its initialiser is an arrow or a function expression (`lowerConstDeclarator`). One declared at a function type stays a function of the module, now with the declared result (`unannotatedResult`), so each `return` is a flow site of its own; an annotation on the function itself still decides, and a declared `void` says nothing about the value.
- Acceptance:
  - `packages/translate/test/optional-constant-of-an-arrow.test.ts` → 4 passed: 19 functions at three arguments and one Effect computation, Node against `#guard`s in Lean. With the old lowering the first forms are rejected or refused.
  - `gen-tsir-goldens.mjs --check` → exit 0; `gen-corpus-lean.mjs --check` → exit 0. Static steps 12, 60, 70, 83, 84 → ok.
  - 23 affected test files → 431 passed, 3 failed, all three of the old train below (the handoff of T-P6-351 names them).
- Tree: abd78fc96dd4c11eec05fc8d58249c3d940a4c06, head 0d407ff6b of `tsl/O6-optional-constant`, on T-P6-351 and T-P6-350, on 6d2763eaf, an old head of the second train. To be rebased once, on its final head.
- Outputs, T-P6-350, 351 and 353 together: `compare-outputs: 7 of 668 programs changed (outcome 6, TSIR 4, Lean 6); 3 new, 0 gone; 1 without an end on both sides; 6d2763eaf → worktree`. It ran on a7f304b2a; after that a step through aliases went, which changed no type of the fixture. No declaration of the front end is lost or won. One is refused by the translator that was emitted: `liedInner` of `unsound-programs/src/m01.ts`, `(): () => unknown` that gives a function of result `void`, a lie on purpose; its only reader was refused before too. Two async arrows are refused with another message.
- Baseline-only: no full run (§9.2).
- Probes: 6 hand mutants, by the outcomes and types of the fixture. 4 are killed, one of them after a row was added. One showed that a step through aliases was needless, and it is gone. One survives: asking any parent with an annotation and not only a variable declaration; the other such place, a field of a class, is refused earlier.
- Regenerated artifacts: one recording.
- Flakes: none.
- Evidence: this entry.
- Deviations: an initialiser under a cast (`((n) => n + 1) as F | undefined`) stays refused, `TSL-E502`, as before. It is not of this rule: `((n) => n + 1) as F` and `five as F | undefined` are refused in the same way in a constant and accepted in a function. It stands under O6, "Found on the way".
- Open: `record-tsir --check` has not finished on this base; it is to run after the rebase, as are the affected files. The recording of `claimed-module-function` is to be made again there: its assumptions change their order.
- Next: a review of the head.

### 2026-12-28T01:51Z · obj-O6 · review → review
- The surviving mutant (any parent with an annotation, not only the declaration of a variable): the condition guards something. The other such parent is a field of a class, `static readonly mk: (n: number) => Opt = (n) => ({ v: n })`; I ran it, and it is refused earlier, `TSL-E121`. The reviewer ran it on both heads too. The condition stays: `unannotatedResult` is about a declared constant, and without the condition the rule would reach fields, untested, on the day they are extracted.
- `liedInner` of `unsound-programs/src/m01.ts`: `const liedInner: () => () => unknown = () => (): void => log(1)`. It was emitted; now `TSL-E512`: "result at body[0].value: () => void → () => an opaque type has no conversion: a `void` may be any value". That is right: the constant is declared to give a function whose result can be inspected, and its body gives one whose result says nothing of its value. Its only reader, `constantInner`, was refused before (`TSL-E500`) and is refused now for the refused constant (`TSL-E507`).
- Finding F2 of the review: `const d: (() => number) | undefined = () => Date.now()` was extracted, as a function, and is refused now, `TSL-E214`, with its reader (`TSL-E217`). It is loud, and accepted as a loss: such a constant is an optional value in Lean, and a constant has no place for the clock, which is a parameter of a function. No program of the repository has the form, so `compare-outputs` does not show it.
- Finding F1, a function written in the constant that throws, is repaired in T-P6-351 (3a83c8f1e).


### 2026-12-28T03:50Z · obj-O6 · review → review
- Two losses are repaired, on `tsl/O6-optional-constant`, now at 46c78ad3b.
- 5a72dec2f, another constant that reads the optional constant (`const e: F = d`, `[d]`, `{ f: d }`, `d!`): its initialiser has no place for a step that can fail. A constant that holds a function by its definition is read as `Option.get d rfl`, which Lean checks. The reviewer approved it in code.
- 46c78ad3b, an optional constant on a cycle of functions: it was `TSL-E500`, and equals Node on the base. The entry above of 01:16Z says that such a constant stays a constant; that is no longer so. An arrow or a function expression declared at `F | undefined` is a function of the module, as on the base, and each read of it has the function's type (`lowerIdentifier`). A read that TypeScript types as only `undefined` or `null` is `TSL-E116`; on the base Lean rejected the module there.
- That also takes back the loss of finding F2: a constant that reads the clock is extracted when it is called.
- New with it: a function of the module under a cast or `!` writes no assumption marker (`assume-cast.ts`), so `const e = five as Wide` is accepted where it was `TSL-E502`, and the conversion at the place decides. A wider parameter is `TSL-E512`. The assumption stays in the TSIR.
- Acceptance: `packages/translate/test/optional-constant-of-an-arrow.test.ts` → 7 passed; 44 functions at three arguments, Node against Lean. 16 test files on constants, casts and guards → 170 passed, 2 failed, both in `name-capture.test.ts`, which asks for recordings of `unsound-programs` and `false-theorems` that this old base lacks. It also found a bare `rfl` in the output, which a function of that name would have taken; it is `_root_.rfl` now, with a row. Static steps 12, 60, 70, 82, 83, 84 → ok.
- Outputs: `compare-outputs: 1 of 668 programs changed (outcome 1, TSIR 0, Lean 1); 0 new, 0 gone; 1 without an end on both sides; 3a83c8f1e → worktree`, run on 5a72dec2f; the one is the fixture. Not run on 46c78ad3b.
- Probes: 7 mutants of 46c78ad3b, run by hand over 84 small programs in Lean: 6 killed. The survivor leaves out the question whether the name is a function's, and no program I tried tells the two apart: the translator asks the declared type of a constant.
- Regenerated artifacts: one recording. Flakes: none. Evidence: this entry.
- Open: after the rebase onto the final head of the second train, once: `compare-outputs`, `record-tsir --check`, the affected files.
- Next: a review of `git diff 5a72dec2f 46c78ad3b`.

### 2026-12-28T13:11Z · obj-O6 · review → review
- Did, for T-P6-350, 351 and 353 together: the rebase on main (7b497f7f6), once, and four recordings made again there. No change of the rules.
- Tree: f6ae99f96e0cd5e13361c0074c1d70c1210faa1a, head 3598daf68 of `tsl/O6-optional-constant`; `git merge-tree` with main has no conflict.
- Acceptance: `record-tsir --check` → 458 current. The affected test files → 237 passed.
- Outputs: `compare-outputs: 9 of 700 programs changed (outcome 9, TSIR 3, Lean 9); 3 new, 0 gone; 2 without an end on both sides; 7b497f7f6 → 3598daf68`. Each of the nine:
  - `constant-calls-function/refused`, `constant-initialiser-16/mutual`, `constant-initialiser-16/recursive`: refused before and after, `TSL-E502`; the text of the refusal is the one of T-P6-350.
  - `unsound-programs` and `false-theorems`, which holds the same file: `liedInner` of `m01.ts` is refused, `TSL-E512`, and was emitted; its only reader, `constantInner`, was refused before and is refused for that now. The entry of 2026-12-28T01:51Z says why this is right.
  - `claimed-module-function`: `first` and `second` have the declared union for result, and not the variant their body builds; a read of an optional constant that is an arrow has the function's type; one marker of an assumed cast is gone.
  - `constant-false-tag-cast`, `uncalled-local-function`: one marker of an assumed cast is gone in each, of a function of the module under a cast. The assumption stays in the TSIR.
  - `recursive-function-given-to-another`: the numbers of two local names in Lean, one lower.
- Baseline-only: no full run (§9.2). Flakes: none. Probes: none new. Evidence: this entry.
- Deviations: none.
- Next: the review of the rebased head.

### 2026-12-28T13:49Z · obj-O6 · review → review
- Did, for T-P6-350, 351 and 353 together: a second rebase, on main at 0339e2b58, over T-P6-488. Only import lines of `packages/front/src/lower/module.ts` met. After it, tests only: the three test files write Node's values with `support/value-printer.ts` (T-P6-427), and the row of the untyped throwers compares what is thrown; before, it took any throw.
- Tree: 38973603d09406fc0aa458af92e51d8e0c9d621c, head fccda5437 of `tsl/O6-optional-constant`.
- Acceptance: `record-tsir --check` → exit 0, 459 current, none made again, and none holds the refusal "a defect of ts-lean" of T-P6-488. 70 test files → 1199 passed, 1 failed: `value-printer-guard`, for the three files above. After the repair that guard and the three files → green. tsc, front hygiene, check-lean-seam, spec-changes → ok.
- Outputs: `compare-outputs` was not run again, as no recording changed; the entry before this one has the nine programs.
- Baseline-only: no full run (§9.2). Flakes: none. Probes: none new. Evidence: this entry.
- Deviations: none.
- Next: the verdict of the reviewer, who runs his programs and step 89 on this branch.

### 2026-12-28T14:04Z · obj-O1-rev-262 · review → done
- Did: independent review. Two losses that it found are repaired and approved: a constant that reads the optional constant (now 1ba123578), and an optional constant on a cycle of functions (now cf0e377c6).
- Tree: c447e8c3c7174e62b7130224e4d07aa0d4cd555d, head 4f284e490 of `tsl/O6-optional-constant`, which holds T-P6-350, 351 and 353, on main 0339e2b58. By `git range-diff` the approved commits differ after both rebases only in context, import lines and the place of the spec entries.
- Acceptance, by the reviewer on 5686249a1 (the source of 4f284e490): 60 small programs, Node against Lean, no value differs; step 89 → SemverProofs 27 and TempoProofs 82 theorems PROVEN. By the author there: `record-tsir --check`, 459 current; 70 test files, 1199 passed and 1 failed (`value-printer-guard`), repaired in fccda5437, which I read, with the four files green after it. `pnpm check`: deferred to the sentinel (§9.2).
- Baseline-only: no
- Probes: among the 60 programs, casts that claim another type (result, parameter, field, element of a list). Each false claim is refused; those accepted equal Node. The 60 results are the same on ac71ae6ee, before the rebase over T-P6-488, as after it.
- Deviations: `liedInner` of `unsound-programs/src/m01.ts` was emitted and is refused, `TSL-E512`; that is right, its type claims a result that its body does not give. A constant `dd` that an optional constant on a cycle names stays refused, as on the base.
- Regenerated artifacts: none by the reviewer. Flakes: none.
- Open: no whole package suite has run on this head; the gate runs them.
- Next: a gate with the three tasks together, before T-P6-371, which moves the code of the front end.

### 2026-12-28T21:36Z · obj-O6 (a7fb9eca0ca867727) · done → done
- **Read**: 7e95a7da1, the repair that the reviewer made in `emitExpr` for `conversion-point-guard`. The value and its conversion are chosen first, then converted by one call. The two cases, their order and their arguments are as before, so the emitted text is the same. Agreed.
- **After gate 2**: the branch stands on T-P6-503 (b0e0708ed). One recording, `unsound-programs`, was made again (4266d4e86): `liedInner` gives the inner result that it is declared at, `unknown`. `record-tsir --check` named no other.
- **Run by me on this head**: nothing; the guard (9 of 9), the 60 programs and step 89 were run by the reviewer.
