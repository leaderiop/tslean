# EL-COMP-014 — `TsLean.Array` semantics

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-014 |
> | Revision | 1.12 |
> | Effective Date | 2026-09-27 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.12 (2026-12-12): CCR-EL-294 — T-P0-45 names the call form `Array.includes:unknown` in §6.3: `xs.includes(v)` over a list of values typed `unknown` (the carrier `TsLean.Unknown`, EL-COMP-008 `TSL-E101`) emits `TsLean.Unknown.includes`, SameValueZero over the carrier decided on primitives; a comparison the carrier cannot decide is a model failure. No other row changes. |
> | Change History | 1.11 (2026-12-11): CCR-EL-292 — T-P2-53 gives `toSorted` its own translator rows (§6.3): `xs.toSorted()` and `xs.toSorted(cmp)` (ECMA-262 §23.1.3.34), on an `Array` or a `ReadonlyArray` receiver, are the call forms `Array.toSorted:default` (`sortDefaultStr` / `sortDefault`) and `Array.toSorted:cmp` (`TsLean.Array.toSorted`, receiver last), with the call-shape and element rules of `sort`, where they were the opaque external. `toSorted` writes no receiver, so it has no freshness condition (no TSL-E313: a parameter receiver extracts). The comparator-less rows of `sort` and `toSorted` now read the element type through the program's declarations: an alias of `string` or `number` declared in any module (the checker erases it) and a string-carried enum declaration (a string-literal union or a string `enum`, T-BLT-36) reach the string row, where a literal union or an enum was the opaque external. |
> | Change History | 1.10 (2026-12-01): CCR-EL-262 — T-P6-25 (ADR-EL-006 amendment "Types are an input", clause (e), H-14) adds to §3 that the `a[i]` row holds whatever `noUncheckedIndexedAccess` says: when the flag is off, the checker's bare element type is not evidence, and an index read whose checker type omits `undefined` and whose use needs the element is refused at its site or lowered option-typed. Text only; T-P6-27 implements it. |
> | Change History | 1.9 (2026-10-08): CCR-EL-224 — T-BLT-15 (C03.16; D-03) states the element-option rule of §3 and emits it. For an array whose elements are `W \| undefined`, `a[i]`, `a.at(i)` and `a.find(f)` read `Option W`, not `Option (Option W)`: an element `undefined` and an index out of range (or a `find` that misses) are the same JavaScript value, so the Lean read of an element, `Option (Option W)`, is joined (`Option.join`) at one point in the translator. Before this change the nested option was loud for a returned result, `?? d`, `x !== undefined` narrowing and a pair, but `const x = a[i]; x === undefined` and `a.at(i) === undefined` elaborated and were silently wrong for an element `undefined` (`isNone` of the outer option). The `Array.at` form is now selected over such an array (the T-BLT-14 refusal is lifted). An element `W \| null` stays outside the model (`null` is not the missing index) and an option of an option is refused TSL-E500. |
> | Change History | 1.8 (2026-10-08): CCR-EL-223 — T-BLT-14 (C03.15; D-03) gives the `.at()` call its own translator row (§6.3): `xs.at(i)` over an array or a readonly array is the call form `Array.at`, emitted as `TsLean.Array.atIndex` (fallible: a fractional index fails `nonIntegral`), where it was the opaque external; the bracket read `xs[i]` stays `getIndex` and the two constructs are tested side by side on the same inputs (a negative index is `undefined` for `[]` and counts from the end for `.at()`). A tuple receiver, an index that is not a plain number and any other arity stay the opaque external. |
> | Change History | 1.7 (2026-10-05): CCR-EL-209 — T-BLT-07 (C03.1, C03.2, C03.6; D-03 §8) replaces the registry/row agreement test of §6.3 by a structural guarantee: the translator's facade table (`packages/translate/src/facade.ts`) is keyed by the recorded call form (`libCall.form`) and is complete by type, so a form without a row is a compile error, and the translator no longer re-derives the call shape from the types. No modelled shape changes and the generated Lean is byte-identical. |
> | Change History | 1.6 (2026-10-05): CCR-EL-203 — T-BLT-06 (C03.6; D-03 §6) names the call forms of every Array row in §6.3: the selected form is recorded on the `libCall` (`libCall.form`, EL-COMP-005 revision 1.15 §6.2, `tsir/0.3`), so the translator reads the shape the front-end modelled instead of re-deriving it from the types. No modelled shape changes. |
> | Change History | 1.5 (2026-09-30): CCR-EL-175 — T-P2-30 models the index argument of the callback methods (§1, §6, §6.3): a callback that declares `(element, index)` (`reduce`: `(accumulator, element, index)`) lowers to the index-passing rows `mapIdxM`/`filterIdxM`/`findIdxM`/`someIdxM`/`everyIdxM`/`reduceIdxM`, which pass the position as `JsNum.int k` with the same order, short-circuiting, call count and fault propagation as the index-free rows (Node grid rows with a callback that throws at every position); the index parameter must be typed `number` and the array argument stays refused. A predicate (`filter`, `find`, `some`, `every`) must return a boolean: JavaScript tests any other result for truthiness, which no row models, so such a call is the opaque external (it previously reached the Boolean row and did not elaborate). The `ReadonlyArray` forms of `slice`, `concat`, `includes` and `indexOf` get the rows of the `Array` forms. |
> | Change History | 1.4 (2026-09-30): CCR-EL-171 — T-P2-29 routes `Array#sort` to the facade (§6.3) and makes every sort row exact (§7): `sort()` on `string[]` is `sortDefaultStr` (UTF-16 code-unit order, total, pure), `sort()` on `number[]` stays `sortDefault`, and `sort(cmp)`/`toSorted(cmp)` call the comparator on every ordered pair and answer only for a consistent comparator, whose stable result is unique; a throwing, frac-valued or inconsistent comparator fails the model. The former documented divergence (a cyclic comparator that never contradicted itself on an evaluated pair got a deterministic, engine-independent answer that Node need not agree with) is removed, and the §8 refusal of the string default sort is lifted. |
> | Change History | 1.3 (2026-09-29): CCR-EL-150 — T-P2-22 lifts the structural recursion gate of §6.3: the `ReadonlyArray` callback rows are interpreted in every function, so mutual recursion through a callback works and the proofs over generated code drop their hypotheses about the former opaque externals. |
> | Change History | 1.2 (2026-09-29): CCR-EL-149 — T-P1-21 makes the number element equalities fallible (§5): two erased `frac` operands fail `nonIntegral` instead of comparing equal, so `[0.5].includes(0.7)` no longer answers `true`; the search rows of §6.3 use `includesM`/`indexOfM` and the pure number equalities are removed. |
> | Change History | 1.1 (2026-09-29): CCR-EL-146 — T-P0-30 adds §6.3, the translator rows and the exact call shapes each models (registry status contract; `reduce(f, init)`, `slice`, `concat`, `includes`, `indexOf`), and states which shapes stay the opaque external. |
> | Change History | 1.0 (2026-09-27): The `List α` array model, dense-array input boundary, index/`at`/`slice` rules, SameValueZero versus strict search, the monadic callback operations with their `partial_fixpoint` monotonicity obligations, the lazy display boundary of the default sort, comparator sign rules with the inconsistency refusal, and the built-in TypeError vocabulary are established by CCR-EL-104. |

This document is the normative contract for ECMAScript `Array` objects in
verified code. It implements [ADR-EL-007](../decisions/007-jsresult-carrier.md)
(the `JsResult` carrier and `partial_fixpoint` recursion) and
[ADR-EL-012](../decisions/012-tier1-ownership.md) (mutation only on owned
arrays) against [ECMA-262 Array
semantics](https://tc39.es/ecma262/#sec-array-objects) (section numbers below
use the ES2023 layout; `§n` points at this document's own sections).
Where this model cannot determine the JavaScript result, it fails
explicitly; it MUST NOT guess.

## 1. Model shape and input boundary

A JavaScript array of modeled elements is a `List α` in `TsLean.Array`. The
model is **dense**: an array is exactly the sequence of its indexed elements.
Sparse arrays (the `delete` operator on indices, array literals with elisions,
`length` writes that add or remove trailing elements) are **refused by the
front-end**, not modeled. An element of an element type that cannot represent
`undefined` therefore never observes a hole, and `a[i]` out of range is
modeled as `none`, matching `noUncheckedIndexedAccess`.

JavaScript calls an array callback with `(element, index, array)`. A callback
declaring the element (for `reduce`: the accumulator and the element) and,
optionally, the index is modeled: the index is the element's position `k`,
passed as `JsNum.int k` (§6). A callback that declares the array argument is
refused (the opaque external, §6.3). `for…of` iterates a snapshot;
the live-iteration refusal is ADR-EL-010's.

Mutation is modeled as **functional updates**; whether a call may mutate a
given array is the front-end's Tier-1 ownership decision (ADR-EL-012), which
is why `sort` is exposed beside `toSorted` with the same result.

## 2. Completion and built-in failures

Operations described as `fail e` return `failModel e` in `JsResult`; this is
neither a JavaScript exception nor divergence. Proofs claiming normal
completion MUST show the failure unreachable. Built-in JavaScript **throws**
carry a `JsBuiltinError` value (`typeError` in v0) on the `thrown` channel —
catchable by translated `try`/`catch`. A translated module composes its own
error vocabulary with `JsBuiltinError` (for example through a sum type); the
composition is fixed by the translator (P2).

| Failure | Meaning |
| --- | --- |
| `nonIntegral` | JavaScript would truncate, display, or sign a `frac` whose value the model erased. |
| `unsafeNumber` | JavaScript would display an unsafe integer with rounded digits; the model refuses the lossy result. |
| `unsupported` | The comparator is inconsistent (§7). |
| `thrown .typeError` | A real built-in TypeError: `reduce`/`reduce`-shaped calls with no initial value on an empty array (§6). |

## 3. Length and indexing

Indexes are `JsNum`. A **non-int** (`frac`, `nan`) or **negative** index reads
as absent, exactly like JavaScript's string-keyed property lookup missing.

| JavaScript form | Normative result |
| --- | --- |
| `a.length` | `int (List.length xs)` |
| `a[i]` | the element at canonical index `i` (integer, `0 ≤ i < length`), else `none` (undefined); a `frac` or negative `i` is absent |
| `a.at(i)` | `int i ≥ 0` reads `i`; negative `int i` reads `length + i`; `nan` truncates to `+0` and reads the first element; out of range → `none`; a `frac` index `fail nonIntegral` (JavaScript truncates it; the model erased its value); the infinities are `none` |

**Unchecked index reads.** The `a[i]` row is the model's semantics whatever
the project's `noUncheckedIndexedAccess`. When that flag is off, the checker
types `a[i]` as the bare element type, which is not evidence (ADR-EL-006
clause (e)): an index read whose checker type omits `undefined` and whose use
needs the element is refused at its site, or lowered option-typed as in the
row above, per clause (e) of ADR-EL-006.

`slice` bounds and `at` reuse the `ToIntegerOrInfinity` boundary
([ECMA-262 §7.1.5](https://tc39.es/ecma262/#sec-tointegerorinfinity)): `nan`
becomes `+0`, `frac` fails, the infinities clamp.

**Element options.** JavaScript has one `undefined`. When the elements of `a` are
`W | undefined`, an element `undefined` and an index out of range are the same value, so
`a[i]` is `Option W`, never `Option (Option W)`: the read of the list, `getIndex` over
`List (Option W)`, is joined (`Option.join`). The same holds for `a.at(i)` and `a.find(f)`
(the rows that read an element of the receiver, §6.3). Only the immediate element option is
joined: `a: (W | undefined)[][]` reads `a[i]` as `Option (List (Option W))`. An element
`W | null` is not joined (`null` is not the missing index `undefined`, so one `none` would conflate
them) and its read is refused TSL-E500, as is any other path that would emit `Option (Option _)`.

## 4. slice, concat, and join

| JavaScript form | Normative result |
| --- | --- |
| `a.slice(b, e)` | clamp both bounds to `[0, length]` after the `ToIntegerOrInfinity` boundary of §3, with a negative bound counting from the end; the result is the elements from the clamped start up to `max(end - start, 0)` of them; `e ≤ b` is empty. The translator passes both bounds (the one-argument form is `slice(b, a.length)`). |
| `a.concat(b)` | `xs ++ ys`. The element-argument forms of `concat` are refused (§10). |
| `a.join(sep)` | the elements displayed by the `String()` row of EL-COMP-006, intercalated with `sep` (the default `","` is the translator's argument). A `frac` or unsafe integer element fails `nonIntegral` / `unsafeNumber`. The `undefined`/`null` → `""` row is vacuous over number arrays (§1). |

## 5. Search: SameValueZero versus strict equality

The two families deliberately differ on NaN, as JavaScript does:

| JavaScript form | Equality | Normative result |
| --- | --- | --- |
| `a.includes(x)` | SameValueZero (ECMA-262 §7.2.11): NaN is found, either zero sign matches | `true`/`false` |
| `a.indexOf(x)` | strict (ECMA-262 §7.2.14): NaN is never found | first index as `int`, else `-1` |
| `a.lastIndexOf(x)` | strict | last index as `int`, else `-1` |

The number instantiations are `sameValueZeroNumM` and `strictNumM`; both fold
the zero signs (EL-COMP-006 §2). The `fromIndex` arguments are refused in v0
(§10).

**Erased fractions.** `frac` stands for every finite non-integer with its value
erased, so `0.5` and `0.7` are both `frac`; a pure Boolean `frac == frac` would
answer from the erased payload (`[0.5].includes(0.7)` would be `true`,
`[0.5].indexOf(0.7)` would be `0`). The number equalities are therefore
fallible, exactly like `JsNum.strictEq` (EL-COMP-006 §4): two `frac` operands
fail `nonIntegral`; a `frac` against an integer, an infinity or NaN is decided
(`false`); NaN, signed-zero, infinity and integer rows are unchanged. The
searches (`includesM`, `indexOfM`, `lastIndexOfM`) compare elements in
JavaScript order (left to right, right to left for `lastIndexOf`) and stop at
the first hit, so a `frac`-versus-`frac` comparison REACHED before a hit fails
the call, and a hit before it answers (`[1, 0.5].includes(1)` is `true`). The
pure generic `includes`/`indexOf`/`lastIndexOf` remain for element types whose
Boolean equality is exact and MUST NOT be used for `number` elements.

## 6. Callback operations

Each row exists in a pure form (callback `α → β` or `α → Bool`) and a
**monadic** form (callback into `JsResult`); the monadic forms are what
translated code with a failing callback uses.

| JavaScript form | Model | Notes |
| --- | --- | --- |
| `a.map(f)` | `map` / `mapM` | |
| `a.filter(p)` | `filter` / `filterM` | |
| `a.find(p)` | `find` / `findM` | first match, else `none` (undefined) |
| `a.findIndex(p)` | `findIndex` / (monadic) | `-1` when unmatched |
| `a.findLast(p)` | `findLast` / (monadic) | last match, else `none` |
| `a.findLastIndex(p)` | `findLastIndex` / `findLastIndexM` | `-1` when unmatched; the predicate runs right-to-left |
| `a.some(p)` | `any` / `someM` | short-circuits |
| `a.every(p)` | `every` / `everyM` | short-circuits |
| `a.reduce(f, init)` | `reduce` / `reduceM` | left fold, callback `(accumulator, element)` |
| `a.reduce(f)` | `reduce1` / `reduce1M` | empty array → `thrown .typeError`; single element returned without calling `f` |
| `a.flat()` | `flat` | depth 1; over `List (List α)` |
| `a.flatMap(f)` | `flatMap` / `flatMapM` | `map` then `flat` at depth 1 |
| `a.map((x, i) => ..)` | `mapIdxM` | the callback receives `JsNum.int k` for the element at position `k` |
| `a.filter((x, i) => ..)` | `filterIdxM` | as `filterM`, with the index |
| `a.find((x, i) => ..)` | `findIdxM` | as `findM`, with the index |
| `a.some((x, i) => ..)` | `someIdxM` | short-circuits at the first `true`; positions after it are never visited |
| `a.every((x, i) => ..)` | `everyIdxM` | short-circuits at the first `false` |
| `a.reduce((acc, x, i) => .., init)` | `reduceIdxM` | with an initial value the first call receives index `0` |

The index-passing forms are defined by an explicit walk from a start position
(`mapIdxFromM f k xs`, …; the `…IdxM` form starts at `0`), element by element
from the left, exactly like the index-free forms: the callback is called once
per visited element, in order, a callback fault ends the walk, and
`some`/`every`/`find` stop at the deciding element. For a pure callback each
is the list function over `xs.zipIdx` (`everyIdxFromM_pure`, …).

`reduce` without an initial value on an empty array throws a TypeError
([ECMA-262 §23.1.3.23](https://tc39.es/ecma262/#sec-array.prototype.reduce));
the model raises the catchable `thrown .typeError`. A proof may rely on
`length ≥ 1` to show the throw unreachable.

### 6.3 Translator rows and the call shapes they model

The front-end lowers a call to a `libCall` only when its registry entry is
`modelled`, which means the translator has a row onto the facade; an entry
without a faithful row is `opaque` and the call is the opaque external
(`extCall`), never a facade name that does not exist. The translator's facade
table is keyed by the recorded call form (`libCall.form`, below) and is
complete by type: a form without a row is a compile error, not a test failure,
and a test probes every name the rows emit in real Lean. A row models one **call shape**; a call of any
other shape is the opaque external, decided by the front-end from the
checker's signature and the operand types, never guessed:

Each modelled shape is one **call form** of the row's catalogue entry
(`@ts-lean/tsir/builtins`), named by a `FormId`; the front-end selects it once and
records it on the `libCall` as `form` (EL-COMP-005 §6.2). The `FormId`s of the rows below:

| Row | `FormId`s |
| --- | --- |
| `map`, `filter`, `find`, `some`, `every` | `Array.<member>` (callback `(value)`), `Array.<member>:idx` (callback `(value, index)`) |
| `reduce` | `Array.reduce`, `Array.reduce:idx` |
| `flat` | `Array.flat` |
| `slice` | `Array.slice` |
| `at` | `Array.at` |
| `concat` | `Array.concat` |
| `includes`, `indexOf` | `Array.includes:num`, `Array.indexOf:num` |
| `includes` over values typed `unknown` | `Array.includes:unknown` (`TsLean.Unknown.includes`, EL-COMP-008 `TSL-E101`, T-P0-45) |
| `sort` | `Array.sort:default` (`sort()`), `Array.sort:cmp` (`sort(cmp)`) |
| `toSorted` | `Array.toSorted:default` (`toSorted()`), `Array.toSorted:cmp` (`toSorted(cmp)`) |
| `Array.isArray` | `Array.isArray` (lowered to a `typeTest`, not a `libCall`) |

| Row | Modelled shape | Everything else |
| --- | --- | --- |
| `map`, `filter`, `find`, `some`, `every` | exactly one argument, a callback of a function type with one parameter `(value)` (the `…M` rows) or two `(value, index)` with the index typed `number` (the `…IdxM` rows, §6); for the predicates `filter`, `find`, `some`, `every` the callback returns `boolean` | `thisArg`; a callback declaring the array parameter or a rest parameter, an index typed otherwise (an optional `i?: number` is `number \| undefined`), a callback with no single call signature (function literal or identifier alike: JavaScript passes `(value, index, array)`); a predicate returning anything but a boolean (JavaScript tests the result for truthiness) |
| `reduce` | `reduce(f, init)`, `f` with two parameters `(accumulator, element)` (`reduceM`) or three `(accumulator, element, index)` with the index typed `number` (`reduceIdxM`); a left fold, the empty array yields `init` | no initial value (the empty-array TypeError is not representable at the facade's error type); a callback that declares `(acc, x, index, array)` |
| `flat` | no argument (depth 1) | a depth argument |
| `slice` | zero, one or two arguments of type `number` (an absent start is `0`, an absent end is `length`, §4) | more arguments; a bound typed `number \| undefined` |
| `at` | exactly one argument of type `number` (`atIndex`: a negative integer counts from the end, `nan` reads the first element, an infinity or an index out of range is `none`, a `frac` index fails `nonIntegral`, §3); the receiver is an array or a readonly array (an element type `W \| undefined` reads `Option W`: the row's `Option (Option W)` is joined, §3 element options) | a tuple receiver (a product, not a list); an index that is not a plain number; no argument |
| `concat` | one argument that is an array of the receiver's element type | an element argument, several arguments, an array of another element type (TypeScript types `xs.concat(y)` with `y` an array as an element when the element type is itself an array, while JavaScript spreads it) |
| `includes`, `indexOf` | one argument, number elements (`includesM sameValueZeroNumM`, `indexOfM strictNumM`, fallible on two `frac` operands, §5) | `fromIndex`; string, boolean or record elements (identity-keyed membership is refused, EL-COMP-007 R-Identity) |
| `sort` | `sort()` over `string` elements or string-carried enum elements (a string-literal union or a string `enum`, aliases followed through the program's declarations: `sortDefaultStr`, pure) or `number` elements (`sortDefault`); `sort(cmp)` with a comparator of exactly two parameters over elements that cannot be `undefined` (`sort cmp`, receiver last, §7). The receiver must be a fresh temporary (`[...xs].sort()`), or the declaration is refused (TSL-E313), so the functional result is the whole effect | a comparator-less sort over any other element type (booleans, records, number or boolean literal types, refs the program's declarations do not resolve to `string`, `number` or a string-carried enum); a comparator with another arity, a rest parameter or no single call signature (an `undefined` comparator included); elements that may be `undefined` (sorted last without a comparison, ECMA-262 §23.1.3.30.1) |
| `toSorted` | the shapes of `sort`, with the same element rule and comparator rule: `toSorted()` (`sortDefaultStr` / `sortDefault`) and `toSorted(cmp)` (`TsLean.Array.toSorted cmp`, receiver last, §7), on an `Array` or a `ReadonlyArray` receiver. `toSorted` sorts a copy (ECMA-262 §23.1.3.34) and writes no receiver, so it has **no** freshness condition: `xs.toSorted()` on a parameter extracts. It differs from `sort` in one row, a hole read as `undefined` where `sort` skips it, which is vacuous over the admitted elements (none may be `undefined`, and the input boundary has no holes, §1) | the shapes `sort` leaves to the opaque external, the same list |
| `join` and the `String`/`Number`/`Object` entries | none yet | the opaque external |

The `slice`, `at`, `concat`, `includes` and `indexOf` rows cover the `ReadonlyArray`
forms as well (a call on a `ReadonlyArray<T>` receiver resolves to that owner's
declaration); the modelled shapes are the same.

The `ReadonlyArray` forms of the callback rows (`map`, `filter`, `find`,
`some`, `every`, `reduce`, `flat`) are interpreted in **every** function, exactly
like the `Array` forms: a recursive call may sit inside a callback of any
function, including one that never names itself (mutual recursion through a
callback, `f` calls `g` inside `xs.map(...)` and `g` calls `f`), and the
monotone combinators of §6.1 are what make `partial_fixpoint` accept it. A call
shape the rows do not model (§6.3 table) is the opaque external whatever the
function is. A callback method modelled by a row is no longer an uninterpreted
constant, so a proof about generated code needs no hypothesis about it: the
behaviour is the definition of `TsLean.Array.mapM`/`filterM`/`findM`/`someM`/
`everyM`/`reduceM` (T-P2-22) and of their index-passing forms (T-P2-30).

### 6.1 Monotonicity obligations

A recursive translated call may sit inside a monadic callback
(ADR-EL-010). `partial_fixpoint` accepts such a body only if the combinator
is monotone in the callback argument, so `TsLean.Array` registers
`@[partial_fixpoint_monotone]` lemmas for **every** monadic variant:
`mapM`, `filterM`, `findM`, `findIdxAuxM`, `findLastIndexM`, `someM`,
`everyM`, `reduceM`, `reduce1M`, `flatMapM`, the index-passing walks
`mapIdxFromM`/`mapIdxM`, `filterIdxFromM`/`filterIdxM`,
`findIdxFromM`/`findIdxM`, `someIdxFromM`/`someIdxM`,
`everyIdxFromM`/`everyIdxM` and `reduceIdxFromM`/`reduceIdxM`, and the comparator sorts
`cmpSignM`, `signMatrix`, `toSorted` and `sort` (§7). The translator MUST emit
calls only against these combinators (or core combinators already registered
in `Init.Internal.Order.Lemmas`) when a recursive callback is in scope; any
new monadic combinator lands together with its lemma, or the translated
output will not compile.

### 6.2 Spec lemmas

For a total callback (`∀ x, run (f x) = some (.ok (g x))`), the `run`-level
spec lemmas `mapM_pure_total`, `filterM_pure_total`, `findM_pure_total`, and
`reduceM_pure_total` rewrite the monadic operation to its pure counterpart.
`TsLean.Spec` (T-P1-09) builds on these; proofs discharge the totality
hypotheses and rewrite.

## 7. Sorting

A comparator result is sign-normalized:

| Comparator result | Meaning |
| --- | --- |
| `int 0` or `nan` | equal (CompareArrayElements maps NaN to `+0`) |
| negative `int` | less |
| positive `int` | greater |
| `posInf` / `negInf` | greater / less |
| `frac` | `fail nonIntegral` — a `frac` result has no sign in the model |

**Comparator sorts** (`toSorted(cmp)`, and `sort(cmp)` as the same functional
update; mutating legality is ADR-EL-012's). An array of at most one element is
returned unchanged without calling the comparator, like every engine. Otherwise
the model calls the comparator on **every ordered pair** of elements, the
diagonal included (`signMatrix`), because which pairs an engine compares is
implementation-defined (ECMA-262 §23.1.3.30.1 SortIndexedProperties). The
answer is then exact or a failure, never a guess:

- a call that throws a JavaScript exception fails the model `unsupported`
  (`cmpSignM`): whether Node throws depends on whether its algorithm reaches
  that pair; a call that fails the model propagates its failure;
- the indices are merge-sorted stably by "sign ≤ 0" and the sign matrix is
  checked to be **exactly** the one induced by the resulting dense ranks
  (`sortBySigns`): `sign i j` is the sign of `rank i − rank j` for every pair.
  This holds iff the comparator is consistent on these elements (a total
  preorder with `cmp(a, a) = 0` and antisymmetric signs, ECMA-262
  §23.1.3.30). Then the stable sorted order is unique and equals the result of
  every conforming engine (ES2019 requires stability; V8's TimSort only reads
  comparator signs). Any other matrix — a contradiction on a pair, a cycle, a
  broken transitivity, an element unequal to itself — is an inconsistent
  comparator whose order the specification leaves implementation-defined, and
  the model fails `unsupported`.

The comparator is pure by construction: a comparator that writes a captured
binding (TSL-E302) or mutates a captured collection (TSL-E313) is refused by
the front-end, so calling it on more pairs than an engine does changes no
observable state.

The cost is `n²` comparator calls; the combinators `cmpSignM`, `signMatrix`,
`toSorted` and `sort` carry `@[partial_fixpoint_monotone]` lemmas (§6.1), so a
recursive call may sit inside a comparator.

**Default sort over numbers** (`a.sort()` on number elements, `sortDefault`):
every element is converted by the `String()` row of EL-COMP-006 and the
resulting keys compare in code-unit order — `[10, 9, 1]` sorts to
`[1, 10, 9]`. The `String()` outputs of the v0 numeric model are ASCII, where
code-unit order and Lean `String` order coincide; the `undefined`-elements-last
row is vacuous over number arrays. The conversion happens **lazily inside
comparisons**, like CompareArrayElements: an array whose comparisons never
involve a nondisplayable element (any length-1 array) sorts without failing.
With at least two elements every element takes part in some comparison of the
merge, so a successful result used every key and is the unique stable sort by
those (totally ordered) keys.

**Default sort over strings** (`a.sort()` on string elements,
`sortDefaultStr`): the keys are the strings themselves, compared by
`JsString.lt`, the UTF-16 code-unit order of EL-COMP-012 §2 (`"😀"` sorts
before `"～"`, EV-11). The order is a strict total order, so the result is the
unique `le`-sorted permutation of the input; it never calls user code and
never fails, and the translator emits it as a pure term. The spec lemmas
`sortDefaultStr_perm`, `sortDefaultStr_sorted`, `mem_sortDefaultStr`,
`sortDefaultStr_eq_of_perm_sorted` (any sorted permutation IS the result) and
`sortDefaultStr_perm_eq` (the result depends only on the multiset) are what
proofs use.

## 8. Explicitly refused operations

The following are outside v0 and MUST be rejected by the front-end, not
silently approximated:

- sparse arrays and holes (§1), `delete` on indices, `length` writes;
- the mutating methods `push`, `pop`, `shift`, `unshift`, `splice`,
  `reverse`, `fill`, `copyWithin` — until ADR-EL-012's ownership analysis
  admits a functional update;
- the array argument of a callback (`(element, index, array)`, §1) and the
  `fromIndex` argument of the search methods (§5);
- `Array.from` with iterables, typed arrays, array subclasses, and
  `Array.isArray` (static, type-directed);
- the default form of `sort` and `toSorted` on element types other than
  `string`, a string-carried enum and `number`, and both over elements that
  may be `undefined` (§6.3, §7);
- element arguments to `concat`, and `flat` at depths other than 1.

## 9. Justification and validation obligations

The model is validated against Node by the generated grid
`lean/TsLean/Tests/GridArray.lean` (from `scripts/grids/array.mjs`): every
row computes the real JavaScript result at generation time, and rows that
assert a model failure are justified by the JS side of the row (an erased
`frac`, an unsafe integer, an inconsistent comparator). A mismatch between
this document and Node is a specification defect and requires a new CCR; Node
wins for the observable JavaScript result, while the deliberate model-failure
boundary is governed by this section, EL-COMP-006, and ADR-EL-012.

Reviews MUST include rows at: empty arrays, single-element arrays, negative
and `nan`/`frac` indices, `slice` clamping and `e ≤ b`, the
`includes`-versus-`indexOf` NaN divergence, the `frac`-versus-`frac` failure rows of `includes`/`indexOf`/`lastIndexOf` beside a hit-before-frac row, `reduce` on the empty array, the
`[10, 9, 1]` default-sort row, a NaN comparator result, both deliberate
sort failures, and for each index-passing row the index values and a callback
that throws at every position (the positions the walk reaches are Node's). Each monadic combinator's monotonicity lemma is exercised by a
compiled `partial_fixpoint` definition in `lean/TsLean/Tests/Array.lean`.
