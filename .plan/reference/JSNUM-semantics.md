# JsNum semantics table (draft for `spec/components/006-jsnum-semantics.md`)

> **Status:** planning reference, to be made normative by T-P1-03. It implements ADR-EL-008. Every row is **validated against Node** by the grid tests of T-P1-04 (`scripts/gen-lean-grids.mjs`). If a row here disagrees with Node, Node wins, and the row is corrected with a CCR.

## Representation

```lean
inductive JsNum where
  | int (i : Int)   -- any mathematical integer JS can hold exactly (incl. unsafe ones like 2^60 as *inputs*)
  | frac            -- a finite non-integer (value deliberately NOT tracked in v0)
  | nan
  | posInf
  | negInf
```

**−0 is folded into `int 0`.** That's sound because −0 and +0 agree on `===`, `<`, `+`, `-`, `*`, `String()`, `JSON.stringify` and `%`. They differ only under **sign-observing** operations: `Object.is`, `1/x` (and any division by a zero divisor), `Math.sign` feeding a division, `Math.atan2`. Those either **fail** (`ModelError.signOfZero`) or are **refused** at translation time.

`MAX_SAFE = 2^53 − 1`. `safe i := −MAX_SAFE ≤ i ≤ MAX_SAFE`.

**Model errors** (`fail`), which proofs must show are unreachable: `unsafeNumber` (an arithmetic operand or result isn't a safe integer), `nonIntegral` (the operation needs the value of a `frac`), `signOfZero` (the result depends on the sign of a zero), `unsupported`.

## Arithmetic

| JS | Operands | Result | Notes |
|---|---|---|---|
| `a + b` | int i, int j, all of i, j, i+j safe | `int (i+j)` | exact (IEEE: representable operands and an exactly representable result) |
| | int i, int j, otherwise | `fail unsafeNumber` | JS silently rounds; the model refuses |
| | any `nan` | `nan` | |
| | `posInf + negInf` (either order) | `nan` | |
| | ±Inf + (int or same Inf or frac) | that Inf | |
| | frac + int / frac + frac | `fail nonIntegral` | the value isn't tracked |
| `a - b` | as `a + (-b)` | | `posInf − posInf = nan` |
| `a * b` | int i, int j, safe operands and product | `int (i*j)` | `-3 * 0` is `-0` in JS → `int 0` (folded) |
| | int 0 × ±Inf | `nan` | the sign of the zero is irrelevant |
| | int n≠0 × ±Inf | ±Inf by sign rule | |
| | frac × int 0 | `int 0` | the sign of the result could be −0 → folded; value exact |
| | frac × (nonzero int / frac) | `fail nonIntegral` | |
| | ±Inf × frac | `fail nonIntegral` | the model's `frac` has no sign |
| `a / b` | int i, int j≠0, **both safe**, j ∣ i | `int (i / j)` | exact quotient |
| | int i, int j≠0, both safe, j ∤ i | `frac` | |
| | an unsafe int operand | `fail unsafeNumber` | `Number.isInteger(2**60/3)` is `true` in JS: rounding makes 'non-integral' wrong for unsafe ints |
| | int 0 / int 0 | `nan` | |
| | int i≠0 / int 0 | `fail signOfZero` | ±Infinity depends on the zero's sign |
| | ±Inf / ±Inf | `nan` | |
| | ±Inf / int j≠0 | ±Inf by sign rule | |
| | ±Inf / int 0 | `fail signOfZero` | |
| | int i / ±Inf | `int 0` | (−0 folded) |
| | anything with `nan` | `nan` | |
| | frac involved (other than the cases above) | `fail nonIntegral` | |
| `a % b` | int i, int j≠0 | `int (Int.tmod i j)` | **truncated** remainder, sign of the dividend (`-7 % 2 = -1`). **Not** Lean `%` (`Int.emod`) |
| | int i, int 0 | `nan` | |
| | ±Inf % x | `nan` | |
| | int i % ±Inf | `int i` | |
| | frac involved | `fail nonIntegral` | |
| | `nan` % x or x % `nan` | `nan` | |
| `-a` | int i | `int (−i)` | `-0` → `int 0` |
| | ±Inf / nan / frac | flipped Inf / nan / frac | |
| `a ** b` | int i, int j ≥ 0, result safe | `int (i ^ j)` | v0; `0 ** 0 = 1`. **Declared engine assumption:** ECMA-262 lets `**` be implementation-approximated; V8 is exact on safe results (4,066 cases checked), and that's recorded as ASSUMED |
| | otherwise | `fail unsupported` | v0 |
| `Math.floor(a / b)` (a recognized pattern) | int i, int j≠0, **both safe** | `int (Int.fdiv i j)` | floor division; unsafe operands → `fail unsafeNumber` (`Math.floor(2**60/3)` ≠ `Int.fdiv`) |
| `Math.trunc(a / b)` (a recognized pattern) | int i, int j≠0, both safe | `int (Int.tdiv i j)` | |
| `Math.floor/ceil/trunc/round(a)` | int i | `int i` | |
| | ±Inf / nan | same | |
| | frac | `fail nonIntegral` | |
| `Math.abs(a)` | int i → `int |i|`; frac → frac; ±Inf → posInf; nan → nan | | |
| `Math.min/max(…)` | any nan → nan; ints/Inf exact; frac vs anything else → `fail nonIntegral` | | `min()` = posInf, `max()` = negInf |
| `Math.sign(a)` | int i → `int (sign i)`; ±Inf → ±1; nan → nan; frac → `fail nonIntegral` | | `sign(-0) = -0` → folded |
| `++ -- += -= *=` | desugared by the front-end into the ops above | | |

## Comparison and equality

| JS | Rule |
|---|---|
| `a < b`, `<=`, `>`, `>=` | any `nan` → `false`. Int/Int exact; ±Inf ordered against everything non-NaN. frac vs ±Inf decidable; frac vs int or frac → `fail nonIntegral` |
| `a === b` | int = int by value; `nan === x` false (including `nan`); Inf equal to the same Inf; **frac === int → false** (a non-integer never equals an integer); frac === ±Inf/nan → false; frac === frac → `fail nonIntegral` |
| `a !== b` | `!(a === b)` (with the same failures) |
| `Object.is(a, b)` | **refused** at translation (`TSL-E2xx`, sign-observing) |
| `Number.isInteger(a)` | int → true; others → false |
| `Number.isSafeInteger(a)` | int i → `safe i`; others → false |
| `Number.isFinite(a)` | int, frac → true; nan, ±Inf → false |
| `Number.isNaN(a)` | nan → true; others → false |
| `typeof a` | `"number"` |

## Conversions

| JS | Rule |
|---|---|
| `String(a)`, `` `${a}` ``, `a + ""` (via strConcat) | **safe** int i → decimal digits (unsafe ints print the *rounded double*: `String(2**60)` = `"1152921504606847000"` ≠ the digits of 2^60 → `fail unsafeNumber`) (`-5`, `0` for ±0); larger → `fail unsupported` (JS switches to exponent form); nan → `"NaN"`; ±Inf → `"Infinity"` / `"-Infinity"`; frac → `fail nonIntegral` |
| `JSON.stringify(a)` | safe int → decimal (unsafe → `fail unsafeNumber`, as for `String`); nan and ±Inf → `null` (JS behaviour); frac → `fail nonIntegral` |
| `Number(str)`, `parseInt`, `parseFloat`, unary `+str` | **refused** in v0 (the adapter decides later) |
| bitwise `\| & ^ ~ << >> >>>` | ToInt32 / ToUint32 on int: wrap modulo 2^32 (signed for all except `>>>`); **shift counts are masked to 5 bits** (`1 << 32 === 1`). nan/±Inf → 0; frac → `fail nonIntegral`. Don't use `bv_decide` (it adds a native-code axiom that fails TSL-S5); use `decide`/`omega` on Int mod arithmetic |

## Inputs (the part the operation rules don't cover; see review T1)

Every `number` **input** to a verified function (parameters, fields of input records, results of external calls) is decoded into `JsNum` **as is**, including `frac`, `nan`, ±Inf and unsafe ints. So theorems quantify over **all** JS numbers, not just integers. Proof authors state preconditions explicitly (e.g. `h : a.isSafeInt`). The report lists every such precondition as an **ASSUMED** input domain.

## Justification (TCB note, written up by T-P1-05)

For safe integers i, j with a safe exact result r, IEEE-754 binary64 `+ − ×` returns exactly r. Every integer with |x| ≤ 2^53 is representable, and correctly rounded arithmetic returns the representable exact result unchanged. This is a **documented assumption** (JS engines implement IEEE-754 binary64 per ECMA-262 §6.1.6.1). It's checked empirically by grid tests at the boundaries (±2^53, ±(2^53−1), 2^52 ± 1…) and by DRT. It isn't a Lean axiom (EV-17: Z3 couldn't prove it within 90 s; Lean has no IEEE kernel model).
