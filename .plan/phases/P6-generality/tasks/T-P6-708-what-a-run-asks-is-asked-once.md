---
id: T-P6-708
title: "The run of a constant asks the same questions about the functions it calls again for each constant: 853,361 where 7,033 are enough"
phase: P6
lane: translate
status: done
owner: obj-O7
claimed_at: 2026-12-30T15:28Z
size: S
priority: normal
depends_on: [T-P6-690]
human_gate: null
touches:
  - "packages/translate/src/model-run/run.ts"
  - "packages/translate/src/model-run/claims.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/src/model-run/statements.ts"
  - "packages/translate/src/model-run/expr/call.ts"
  - "packages/front/test/support/calls-made.ts"
  - "packages/translate/test/initialiser-reach.test.ts"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-708 — What the run of a constant asks of an expression is asked once

## Goal
The translator asks once for each expression of the program what the emission checks of it, however many constants run it when the file loads.

## Why
The translator runs each constant that calls something, to know that Lean can finish it. In the seventh shape of T-P6-690 (`const u<i> = r<i>(1)`, where `r<i>` calls `r<i-1>`) the last of n constants makes n calls. Those calls are the program's own. The handoff of T-P6-690 says that all of the growth above 4 is that. It is not. Counted on its code (e0775d3cd), and with a trial that keeps the answers of `claimsOn` for the program:

| Constants `u<i>` | Calls the program makes | Questions asked (`checkedClaims`) | with the trial | Steps | with the trial |
|---|---|---|---|---|---|
| 60 | 1,830 | 7,440 | 537 | 4,540,369 | 3,529,868 |
| 240 | 28,920 | 116,160 | 2,157 | 42,091,217 | 25,436,018 |
| 960 | 381,480 | 853,361 | 7,033 | 302,186,826 | 168,062,402 |

At 960 the budget of the run ends some of them early: 401 of 2,880 declarations are refused, before and with the trial.

- Processor time of the translation at 960, once the program was warm: 11.2 s, and 8.8 s with the trial (one measurement each, busy machine).
- The answers of the translator are equal at 240 and 960, by a digest of all declarations.

`claimsOn` (`model-run/claims.ts`) keeps its answers in `Run.claimed`, and each constant is a `Run` of its own. Its comment already says that the answer is that of the expression.

A second one of the same kind, seen in the code and not measured: `narrowed` asks `ofHeldKind` again at each read of a local or a constant, and makes a scope for the question each time.

From 240 to 960 the trial still takes 6.61 times the steps, because the calls of the program grow 13.2 times. No limit of 5 can hold for this shape with the run in it.

## Instructions
1. The answers of `claimsOn` are kept for the program, not for the run.
2. `ofHeldKind` in `narrowed`: kept in the same way if its answer depends on the expression and its declared type alone. Show that first; if it does not hold, say why and leave it.
3. A row that counts with the run enabled: the questions grow with the expressions of the program, not with its calls.

## Acceptance criteria
- [ ] The row is red on the old source
- [ ] Questions and steps at 60, 240 and 960 are given, before and after
- [ ] The answers are equal on all our programs and on random ones with constants that call functions

## Handoff log
### 2026-12-30T17:54Z · obj-O7 · claimed → review
- **Did:** `model-run/questions.ts` has `question(ask, otherwise)`: a question to the emission about a part of the program is asked once for each part and program, whichever constants run it. `claimsOn`, the kind of a read (`narrowed`), the type of a `let`, the tag of an assignment and the check of a call's result use it. The names (`namesOf`) are kept for the program too. `Run` has lost `names` and `claimed`.
- **Head of the code:** bfb9e62cc6407dee2efdde9795e98f4358dbebed on main 80e1eaa31. It was built and measured as f463aae90 on fa350d9f8 (T-P6-690 before its landing) and moved without a conflict; the range-diff shows an equal commit. Each check below names its head.
- **Instruction 2 (`ofHeldKind`):** its answer depends on the expression and on the types at which its scope holds the locals. A part is in one declaration, and a local is held at one type wherever it runs, so the answer is kept in the same way. That is an argument from reading, not a proof; the comparisons below found no difference.
- **Counts for the shape `calling`, before → after** (f463aae90):

  | Constants | Calls the program makes | Questions (`checkedClaims`) | Steps |
  |---|---|---|---|
  | 60 | 1,830 | 7,440 → 537 | 4,540,369 → 3,068,627 |
  | 240 | 28,920 | 116,160 → 2,157 | 42,091,217 → 17,716,439 |
  | 960 | 381,480 | 853,361 → 7,033 | 302,186,826 → 113,553,430 |

  From 240 to 960 the questions grow 3.3 times. The steps still grow 6.4 times, because the program's own calls grow 13.2 times. Processor time at 960: 11.2 to 11.8 s → 7.4 to 7.8 s (one or two measurements on a busy machine).
- **Acceptance:**
  - The row is red on the old source: the new count row of `initialiser-reach.test.ts` gives 15.7 times there, its limit is 5.
  - Counts at 60, 240 and 960: the table.
  - Equal answers, on f463aae90: `scripts/compare-outputs.mjs` from fa350d9f8, 0 of 768 programs changed. 400 random programs with claims, unions and constants that call functions (a quarter JavaScript): 0 differ. The digests of `calling` at 240 (0c8775687809) and 960 (53690ca8bde8) are equal.
- **Checks on bfb9e62cc:**
  - Whole translate suite through `heavy.mjs`: exit 0, 426 files, 5,618 tests, 18 files reused; record 8d8eff2f17626d2e.
  - `record-tsir --check`: exit 0, 530 recordings current.
  - The test files outside translate that name a changed module or the counting helper (drt arbitrary; front foreign-calls-in-cycles, long-programs, origin, refusal-closure, trusted-keys-cost; tests import-layers-translate, translate-form-guard): exit 0, 8 files, 214 tests.
  - `pnpm typecheck:packages` and `scripts/check-test-types.mjs`: green. Static steps of the gate: on the head of this entry, result in the message to the reviewer.
- **Probes:** four mistakes, each planted alone on f463aae90, none survives.
  - The judgement of a value is kept and not the question → only the two rows of `initialiser-reach.test.ts` with a list of texts.
  - The answer is kept for no part → the count row.
  - The result of a call is never judged → `constant-false-tag-cast.test.ts`.
  - A refusal of the emission is thrown → `constant-false-tag-cast.test.ts`, `constant-undefined-field.test.ts`.
- **Red on the way:** on the old base `name-capture` (T-P6-273), `callback-recursion` and `permission-provenance` (both T-P6-458, repaired by f0dafa0d5) were red. All three are green on bfb9e62cc.
- **Regenerated artifacts:** four new recordings and the request list of `initialiser-reach`; no other output changed.
- **Not run:** the whole front, cli and drt suites (no output changes, §7); `pnpm check`.
- **Baseline-only:** no
- **Open:** none.
- **Next:** review. T-P6-711 stands on this.

### 2026-12-30T18:33Z · obj-O1-rev-262 · review → done
- **Did:** read the whole change, approved. I tried to break the one claim that is argued: that an answer can be kept by the part alone, because a local is held at one type wherever it runs.
- **Why it holds:** the run gives a local its type in four places (a parameter, a `let`, the name of a `for…of`, the name of a `catch`), and each takes it from the text of the program, never from the value. Which local a part means is fixed too: each binding has an id of its own, a read stands behind its binding, and `assertWellScoped` ends an extraction where that is not so (EL-COMP-005 §5.1). So it is no accident of today's code. The key needs no type.
- **Kept against fresh:** in a throwaway build every kept answer was compared with one asked anew at that use. The third column has the answers that change when the types of the locals are taken away; only they can show a mistake in the claim.

  | Programs | Kept answers | that depend on a local | differ |
  |---|---|---|---|
  | 767 of our fixtures, extracted anew | 667,440 | 43 | 0 |
  | 450 random, with predicates that claim another record or other kinds | 847,450 | 3,631 | 0 |
  | 29 by hand (the third column counted for 24 of them) | 1,420 | 26 | 0 |

- **By hand:** narrowing in branches, one function at several types, a shadowed name, a loop variable of several kinds, closures run at two places, false predicates, a `switch`, and expressions that the front end puts at two places of the TSIR. A read before its `const` is refused by the front end (TSL-E213, E232, E235), so no such question is asked.
- **The comparison can see a mistake:** with a parameter held at another type at every second call it found 32 differences in 20 of the random programs, and none in them without that. The programs by hand did not show it, and my first 450 random programs hardly asked a question that depends on a local; they are not counted above.
- **Also ignored by the key:** the declaration and the way the value is used (`use`). Both were the same at each repeated question of all these programs.
- **Not blocking:** I saw no row that would be red if a local's type followed its value; the four new rows are about the judgement, not about that. Who lets a local's type follow its value has to change `question` too.
- **Red on 0d2dcf149, repaired in 03c270fff:** `spread-calls.test.ts` (gate part `source-readers`) named the spread of arguments in `question`. It takes `use` by name now. The two other questions that get `{}` as a third argument, `checksResult` and `tagOfPlace`, have no third parameter, so no answer changes. The comparison above was made on 0d2dcf149 and not again.
- **Run by me on 03c270fff:** the 22 test files of the run and of the constants, and `spread-calls`: 1,140 of 1,140. `static-steps`, `guards`, `source-readers`, `source-rows` 0. On 0d2dcf149, with the files of front, drt and `tests/` that name a changed module: 34 files, 1,522 of 1,522.
- **Not run:** `pnpm check`. Whole suites: in the gate; the author ran the translate suite whole on bfb9e62cc.
- **Valid for** 03c270fff, and a move of it whose range-diff shows only "=".
