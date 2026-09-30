---
id: T-P2-41
title: "Extracted `&&`/`||`/`!` on numbers and a string concatenation with a number literal emit Lean that does not elaborate"
phase: P2
lane: translate
status: done
owner: omp-translate-40
claimed_at: 2026-09-30T19:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/fixtures/truthiness/**"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/stmt.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P2-41 — Non-boolean logic and number-literal concatenation do not elaborate

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** the T-P0-52 review (omp-reviewer, 2026-09-30), operator audit.

## Goal

Every `extracted` declaration that uses `&&`, `||` or `!` on a non-boolean operand, or concatenates a string with a number-literal-typed part, either emits Lean that elaborates and agrees with Node, or is refused by the translator with a located `TSL-E5xx` (never a Lean build failure).

## Why (measured on `tsl/T-P0-52-for-update-crash`, reviewer probe harness, real Lean)

Loud today (the Lean does not elaborate), never silent:

- `(a: number, b: number) => a || b`, `a && b` emit `return (a || b)` over `TsLean.JsNum`: "Application type mismatch … expected Bool". `(a: number) => !a` likewise. JavaScript's `ToBoolean` of a number (`0`, `-0`, `NaN` are falsy) has no emission.
- `let s = "v"; s += 1` (and `"x" + 1`) lowers to `strConcat [s, lit 1]` whose part type is `lit`, not `num`, so `expr.ts` appends the `JsNum` term to a `JsString` without `JsNum.toJsString`: "Application type mismatch". A `number`-typed part (`s += a`) is converted and agrees with Node (`"v12"`).

## Instructions

1. `strConcat`: treat a part whose type is a number literal like a `num` part (`JsNum.toJsString`), and a boolean/`null`/`undefined` literal part by its JavaScript `ToString` (or refuse it, cf. T-P0-51).
2. `logic`/`not` on a non-`bool` operand: emit `ToBoolean` for the operand types the model has (`JsNum`: falsy iff `0` or `nan`; `JsString`: falsy iff empty; an option: falsy iff none, and of its payload), keeping `&&`/`||` value-returning (`a || b` returns `a`, not `true`); otherwise refuse with `TSL-E500`.
3. Node-vs-Lean rows: `0 || 5` = 5, `NaN || 5` = 5, `3 || 5` = 3, `0 && 5` = 0, `3 && 5` = 5, `!0`, `!NaN`, `!2`, `"x" + 1`, `s += 1`.

## Acceptance criteria

- [x] the rows above agree with Node in the real Lean compiler, or the declarations are refused by the translator (test)
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · created
- Probe (T-P0-52 review): `orTruthy`, `andTruthy`, `notNum`, `strMinusAssign` extracted, then failed to elaborate; `strPlusAssign` (`s += a`, `a: number`) agreed with Node.

### 2026-09-30T20:15Z · omp-translate-40 · claimed → review
- Branch: `tsl/T-P2-41-non-boolean-logic`, STACKED on `tsl/T-P2-39-throw-non-record-value` (→ T-P2-38 → T-P2-37 → T-P2-40); merge in that order.
- Did (`expr.ts`, `stmt.ts`): `truthiness` — JavaScript `ToBoolean` (ECMA-262 §7.1.2) as a Lean `Bool` term by static type: a number is falsy exactly at `int 0` (which is also `-0` in the model) and `nan` (the value-erased `frac` is a finite non-integer, never zero: truthy, exact), a string when its units are empty, `undefined`/`null` always, an object/array/map/set/function never, an option when absent else as its payload, an enum as a string, an alias as its target; an opaque value is refused `TSL-E500`. `testDoc` applies it to `!`, the `? :` test, the `if` condition and every loop test (`while`, `for`, `do…while`), so `if (n)`, `n ? a : b` and `while (i)` — the same defect class, also loud before — are covered too. `a || b` / `a && b` over non-booleans (`valueLogic`) return an operand: the left bound once (`let or_l_N := a`, a supplied name), the right emitted only in the branch that needs it; `x || d` with an optional `x` whose payload is the result type unwraps a truthy `x`; any other mixed-carrier shape is refused `TSL-E500`. `strConcat` parts convert by `ToString` (§7.1.17): a number or number literal through `JsNum.toJsString` (exact for integers, `NaN`, `±Infinity`; a model failure on `frac` and on an unsafe integer — never a guessed string), a boolean to `"true"`/`"false"`, `undefined`/`null` to their names, a `bigint` by its digits, an option by `match` (absent → `"undefined"`/`"null"`), an enum as its string; any other part is refused `TSL-E500`. Boolean-only `&&`/`||`/`!` and tests emit exactly what they did.
- Acceptance: `pnpm vitest run packages/translate/test/truthiness.test.ts` → 2/2: 56 real-Lean `#guard` rows vs FRESH Node runs, including every row the task lists — `0 || 5` = 5, `NaN || 5` = 5, `3 || 5` = 3, `0 && 5` = 0, `3 && 5` = 5, `!0`, `!NaN`, `!2`, `"x" + 1` = "x1", `s += 1` = "v1" — and `-0 || 5`, `0.5 || 5` (= the model's `frac`), `Infinity || 5`, `NaN && 5`, `0.5 && 5`, short-circuit with a fallible right operand, `!-0`, `!0.5`, `!Infinity`, string `||`/`&&`/`!`, optional `||` (undefined/0/4/NaN) and `!`, `"v" + n` for 12/-5/0/NaN/±Infinity and model failures for 0.5 and 2^60 (Node prints "v0.5", "v1152921504606847000", digits the model cannot produce), boolean and `undefined` concatenation, `if (n)` over 0/NaN/3/-0, `s ? 1 : 2`, `while (i)`; plus a unit test that `number || string` is refused `TSL-E500`. Against the pre-fix source: fails (Application type mismatch ×7+). The oracle differential was not run: the fixture is not a corpus module and the corpus is unchanged; the rows compare the real Lean result with Node directly.
- Gates: `pnpm check` on 13f3133 → exit 0 (7m05s, vitest 4028/4028 + 7/7; the first run on a16d7fe failed 6 unit tests whose hand-built conditions were number-typed, fixed in 13f3133); on a16d7fe: `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean`/`gen-tsir-goldens`/`gen-lean-grids`/`gen-loop-examples` `--check` twice → all 0 (corpus and EmittedLoops byte-identical); `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → success; `check-lean-axioms` ×4 → clean; `check-plan` → 0. Every translator fixture emits byte-identically; the T-P2-40 validator passes over the new fixture (the `v` of an option's truthiness is a closed binder; `or_l_N` is supplied).
- Deviations: touches narrowed at claim (`truthiness.test.ts` + fixture; T-P4-10 had held `oracle.test.ts`), `packages/translate/src/stmt.ts` added (loop and `if` tests), then `expr.test.ts`/`stmt.test.ts` added: their hand-built TSIR typed test conditions and comparisons as numbers, which now (correctly) take `ToBoolean`; they now carry the boolean type the front-end gives. Tests of `if`/`? :`/`while` on numbers are covered beyond the task's `&&`/`||`/`!` (same defect).
- Open: none.

### 2026-09-30 · omp-reviewer · review → done
- Front matter still said `claimed`; set to `done`; `packages/translate/test/{expr,stmt}.test.ts` added to touches (the handoff named them, the front matter did not).
- Probes (reviewer harness, real Lean vs fresh Node): 71 rows, 67 agree, 4 refused with located codes, none disagree. ToBoolean: `-0 || 5` = 5, `NaN || 5` = 5, `0.5 || 5` = the model's `frac`, `±Infinity || 5`, `-0 && 5` = 0 (`int 0`), `NaN && 5` = NaN, `-0.5 && 5` = 5, `!-0`/`!NaN` true, `!0.25` false, `!!0`/`!!-7`; strings `"" || "d"`, `"a" && ""`, `"" && "x"`, `s ? 1 : 2` for `""`/`"0"`; options `x || 3` for undefined/0/NaN/2, `if (x)` for 0/undefined/4 (0 is falsy: no `!== undefined` shortcut), `!x`; `number | null` `x || 4` for null/0/7; a literal union with an empty member `!c`; bigint `0n ? 1 : 2` = 2, `-2n` = 1; `while (i)`. Single evaluation: `boom(n) || 5` throws once for -1, 5 for 0, 2 for 2 (left bound once, `let or_l_N`); right side only when needed: `1 || boom(-1)` = 1, `0 || boom(-1)` throws, `0 && boom(-1)` = 0, `1 && boom(-1)` throws. ToString: `"v" + n` for 0, `-0` → "v0", -5, ±(2^53-1) exact, NaN/Infinity/-Infinity; model failure (never a string) for 2^53, 1e20, 1e21, -1e21 and 0.5 (the boundary claim holds: every safe integer is below 1e21, so digits are always JavaScript's form); template `${n}!`, `n + ""`, `s += n`, `"b:" + false`, `"o:" + undefined`/`-3`, `"n" + -5n` = "n-5". Refused: a literal-union `c || "red"` (`TSL-E500`, `ref`/`lit` carriers), `r && r.a` (`TSL-E500`), `String(n)` (front `TSL-E213`), `number || string` (front `TSL-E103`).
- Minor (not blocking, into T-P2-46): the bigint concatenation writes `toString` unqualified, outside `EMITTER_VOCABULARY`; a local or module function named `toString` makes it fail to elaborate (loud).
- Gates at this commit (the stack top): `pnpm check` → exit 0 (535 s); tsc → 0; `gen-corpus-lean`/`gen-tsir-goldens`/`gen-lean-grids`/`gen-loop-examples` `--check` twice → byte-identical (129 corpus files, 48 goldens, EmittedLoops); `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → 241 jobs ok; `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanCorpus.Oracle/TsLeanProofs clean; `pnpm ts-lean verify --gate --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, 595/595 PROVEN, digest unchanged; check-registries/links/ccr/dod-table → 0; check-plan → 0; per-module `lake build TsLeanCorpus.Apps.<M>` → 47/47.
- Decision: approved, merged.
