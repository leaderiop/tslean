# EL-COMP-010 — SMT analyzer encoding (bounded)

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-010 |
> | Revision | 1.5 |
> | Effective Date | 2026-09-27 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.5 (2026-10-05): CCR-EL-197 — T-RUN-02 (C06.4, C06.5; D-06 Decisions 4, 5, 8) puts replay behind a port. Replay runs through `ReplayTarget` (`packages/smt/src/replay-target.ts`), which smt owns and the cli composes, so smt imports no execution code and no longer depends on the drt package; the confirmation rules (§7) are stated over the port's `TsReplay` and tested without spawning a process. Behaviour change: an engine call-stack `RangeError` used to be reported as a throw and so CONFIRMED a counterexample; stack overflow is excluded by the declared realm assumption "bounded recursion depth" (ADR-EL-012), so it is now `outside` the model and never confirms (a counterexample that only confirmed through a stack overflow becomes unconfirmed; no corpus or bench function recurses). A result, or an argument left behind by the call, carrying facts the structured clone erases (class instance, accessor, symbol keys, array hole) is likewise `outside`, and a runner failure or a timeout is `failed`; both are unconfirmed with a reason (`outside the model: …`, `replay failed: …`). |
> | Change History | 1.4 (2026-09-30): CCR-EL-178 — T-PS-17 gives fractions their exact value. `jsFrac` carried only an identity witness, so an order question over a fraction was an uninterpreted `hv_le` with totality and partial antisymmetry but no transitivity (`a < b && b < c && c <= a` had unconfirmable havoc models), a fraction literal was not ordered against the integers (`x > -0.5` held for `x = -2^53`), and replay decoded fractions only to fixed representatives while re-solving blocked every fraction at a position, so a counterexample needing another magnitude (`0.25 < x < 0.5`) was never confirmed. Now `jsFrac` is the value split at its floor, `(jsFrac (fint Int) (fpart Real))` with the part in (0, 1) (§2): the failing order rows compare exact values (the real order, total and transitive, asked only of finite non-NaN operands, so NaN stays unordered), a literal is its exact binary64 value, negation is exact, a non-divisible quotient of safe integers has the quotient's floor, and `Math.floor/ceil/trunc/round` of a fraction are exact. Integers and reals never share a constraint (Z3 does not decide mixed ones such as `k < p < k + 1` over cast integers). Inputs and havoc results are well-formed (§2). Replay decodes a fraction first to the binary64 number nearest the model's value, then to the representative sets, and the re-solve block fixes the exact values (§7), so a second magnitude is tried. Implementation finding: a negative literal's part computed in binary64 (`-0.1 + 1` rounds) would misorder `-0.1` against the next double (a false BOUNDED, pinned by the harness shape `negLit`); it is computed over the rationals. |
> | Change History | 1.3 (2026-09-30): CCR-EL-165 — T-PS-15 sharpens answers that were sound but unconfirmed or unknown. The order havoc is one function, `hv_le`: on the failing rows `a < b` is `!(b <= a)` and a fractional `a === b` is `a <= b && b <= a`, with totality and (a fraction against a non-fraction) antisymmetry asserted per application (§2); independent `hv_lt`/`hv_le` values let `!(a < b) && !(a >= b)` hold for a fraction and a number, a counterexample replay never confirmed. `Math.floor`, `Math.ceil`, `Math.trunc` and `Math.round` of one number are encoded (§2; they were unsupported, so `unknown`). Record inputs are decoded for replay and have defaults (§7; they were an "encoder bug"), and a record's number field read is a model failure when it is an unsafe integer (§6). An unconfirmed havoc counterexample is blocked and its query re-solved, a bounded number of rounds (§7). |
> | Change History | 1.2 (2026-09-29): CCR-EL-158 — T-PS-11 adds §7 (replay). Unbound parameters get their type's default instead of failing reification; every JsNum constructor decodes (negative `(- n)` payloads, NaN, ±Infinity, fractions through representative sets — the model's magnitude is never invented); the decoded inputs must satisfy the requires; `no-fail` counterexamples are confirmed by a non-safe-integer result. A module that fails to load is a runner error: the TS runner reported it as a throw, so `ts-lean analyze --bench`, which replayed against a module that did not exist, "confirmed" its seeded bugs without running them. Reviewer amendment (omp-reviewer): the worker posted the call's outcome inside the call's own `try`, so a result the structured clone rejects (an accessor that throws, a function) was reported as a throw, which replay confirms; posting is now outside it and such an outcome is a runner error. |
> | Change History | 1.1 (2026-09-29): CCR-EL-155 — T-PS-10 makes BOUNDED sound. The 1.0 encoder asserted a fall-through `return` unconditionally after an early return (so `if (a === 6546435456) return -1; return 1` with `ensures __result > 0` was BOUNDED), lost the unsupported forms and the result assertions of `if`/loop branches in its forks, ran `for…of` bodies for elements past the array's length, ignored the `negate` flag of `!==`, answered `false` for every comparison with a non-integer operand (`NaN !== NaN`, `Infinity > 0`, `0.5 > 0`), computed unsafe integer arithmetic exactly (`2^54 + 1 === 2^54` is true in JavaScript), and negated each ensures separately. The encoder is now a guarded symbolic executor (§5); `jsFrac` carries an identity witness instead of a magnitude and every operator follows EL-COMP-006, returning a havoc value (an uninterpreted function of the operand values) on its failure rows (§2); an out-of-bounds read is a model escape (§5); the driver solves in exact/havoc/escape tiers (§6). A differential harness (`packages/cli/test/smt-differential.test.ts`) re-checks every verdict against Node. Reviewer amendment (omp-reviewer): three more false BOUNDED closed — a `let` that shadows an outer local leaked out of its block (TSIR ids are source names), and the congruent division havoc identified `1 / 0` with `1 / -0` (`jsInt 0` folds both zeros), so a zero divisor now takes a per-occurrence value; comparisons of two fractions and unsafe-integer inputs are no longer exact (replay cannot reproduce the solver's identity choices or an integer no binary64 value represents); the havoc tier is solved first; array inputs are dense by definition of the domain. |
> | Change History | 1.0 (2026-09-27): CCR-EL-128 — T-PS-01 establishes the SMT-LIB encoding rules for the bounded analysis: the JsNum algebraic datatype with total NaN-propagating operators, Seq(BitVec 16) strings, record and array datatypes, loop unrolling to depth N with the bound-exceeded flag, and honest unsupported-form reporting. The z3-solver@5.2.0 pin is the solver dependency. |

This document defines the SMT-LIB encoding rules used by
`packages/smt/src/encode.ts` to produce bounded verification queries for
TSIR functions, and the meaning of BOUNDED results (ADR-EL-015).

## 1. Sort mapping

| TSIR type | SMT-LIB sort |
| --- | --- |
| num | `JsNum` (algebraic datatype) |
| str | `(Seq (_ BitVec 16))` |
| bool | `Bool` |
| array of T | `(Seq (sort for T))` |
| ref to record R | the R datatype sort |

## 2. JsNum datatype

```smt
(declare-datatypes ((JsNum 0)) ((
  (jsInt (payload Int))
  (jsFrac (fint Int) (fpart Real))
  jsNaN
  jsPosInf
  jsNegInf
)))
```

The constructors denote the EL-COMP-006 §1 domain. `jsFrac` is a finite
non-integer, its exact value split at its floor: `fint` is the floor and
`fpart` the part in the open interval (0, 1), so equal `jsFrac` values
denote the same JavaScript number. The split keeps integers and reals out of
one constraint: comparing a fraction with an integer reads only the floor
(`k + f < p` iff `k < p`), which Z3 decides, where a single Real value
compared with cast integers (`k < p < k + 1`) it does not. −0 folds into
`jsInt 0` (EL-COMP-006 §2). Integer payloads are unbounded.

A value is **well-formed** (`wf`) when, as a fraction, its part lies in
(0, 1) and its floor in [−2^52, 2^52) (every non-integral binary64 value
lies strictly inside (−2^52, 2^52)). Every input is well-formed (asserted at
the parameter's first read, over its numbers, the first N elements of its
arrays and its records' fields), and so is every havoc result. A fraction
literal is its exact binary64 value (`0.1` is 3602879701896397 / 2^55, not
1/10), its part computed over the rationals.

Every numeric operator is a total `define-fun` that implements the matching
EL-COMP-006 table row by row (`numAdd`, `numMul`, `numDiv`, `numMod`,
`numFloorDiv`, `numNeg`, `numLt`, `numLe`, `numEq`, and `numFloor`,
`numCeil`, `numTrunc`, `numRound` for `Math.floor`, `Math.ceil`,
`Math.trunc` and `Math.round` of one number; `>`/`>=` swap the operands,
`!==` negates `numEq`). NaN is unordered and unequal to itself, infinities
are ordered, and `x % 0` is NaN. Exact on fractions:

- the order rows with a fraction (`cmpFail`: both operands finite and not
  NaN, one a fraction, not the same fraction) compare exact values —
  integers by payload, a fraction against an integer by its floor, two
  fractions by floor then part. There JavaScript compares finite numbers by
  their exact values, so this is the JavaScript order, and it is total and
  transitive; NaN and the infinities never reach it (their rows are decided
  by the tables, and `!(a < b)` is not `b <= a` under NaN). `===` on two
  fractions is equality of values;
- negation: −(k + f) is (−k − 1) + (1 − f);
- a non-divisible quotient of safe integers is a fraction whose floor is
  the floor of a / b (rounding is monotone, and the quotient's distance to
  an integer, at least 1/|b|, exceeds half its ulp) and whose part is a
  havoc Real in (0, 1): the rounded quotient is not a / b;
- rounding a fraction k + f: `floor` k, `ceil` k + 1, `trunc` towards zero,
  `round` k + 1 when f ≥ 1/2 (ties up), else k; −0 results fold into
  `jsInt 0`.

On the table's `fail` rows (unsafe integer operand or result, rounded
fraction arithmetic, a zero whose sign decides the answer) the operator
returns a **havoc** argument instead of guessing:

- the havoc value is an uninterpreted function of the operand values, one
  per operator (`hv_add`, `hv_mul`, …; the part of a quotient likewise,
  `hv_fdiv`). Congruence is sound because equal JsNum
  values denote equal JavaScript values,
  and it keeps `x + x === x + x`, or a result bound to `x` against `x`,
  exact. The one exception is a zero divisor (`/` and recognized
  floor division): `jsInt 0` stands for both +0 and −0 and `1 / 0` and
  `1 / -0` are opposite infinities, so each such occurrence takes its own
  unconstrained value instead of the function's;
- it is constrained only by facts that hold for every JavaScript outcome of
  the row (a failing `+`, `−`, `×`, `/` or `%` is never NaN; every result
  is well-formed);
- the occurrence's failure condition, conjoined with its evaluation guard,
  is recorded in the `model-fail` flag. So is every order comparison
  (`<`, `<=`) with a fraction operand, every `===` of two fractions and
  every rounding of a fraction, although the model computes them exactly:
  the solver's reals need not be binary64 values (a model may put a
  fraction strictly between two adjacent doubles), and replay cannot
  reproduce such a choice. (`===` of a fraction and a non-fraction is
  exactly `false`, whatever the magnitude: not a failure.)

Havoc over-approximates the JavaScript result, so an unsat answer remains
sound; a satisfying model that uses a havoc value may be an artifact and
needs replay. Soundness of the exact fraction rows: every concrete execution
is a model — each fraction its floor and part, each havoc its JavaScript
value, every fact above true of it — so unsat means no execution violates
the property.

## 3. Strings

`Seq (_ BitVec 16)` — one UTF-16 code unit per element. String literals are
`str.++` chains of `seq.unit ((_ int2bv 16) code)` per character. Z3's
native code-point string theory is not used (doc 11 risk).

## 4. Records and arrays

Records become algebraic datatypes with one constructor per record decl.
Arrays become sequences of the element sort with `(seq.len s) ≤ N`.
Element field writes reconstruct via the record constructor and update the
sequence with `seq.update`.

## 5. Path guards, bounds, escapes and unsupported forms

The encoder is a guarded symbolic executor. Every statement is lowered
under the condition of the paths that reach it:

- `return v` asserts `(=> live (= result v))` and ends its path; the
  statements after it are lowered only under the paths that did not return,
  and a statement no path reaches is not lowered at all;
- `if`, `switch` (literal cases, in order, by strict equality; an unlabeled
  `break` in a case leaves the switch) and loops fork the live path; the
  paths that complete normally are merged with `ite` over their mutually
  exclusive guards;
- `&&`, `||` and `?:` evaluate their right/branch operands under the
  narrowed guard, so an escape or failure is recorded only where the operand
  is evaluated; value-returning `&&`/`||` return the deciding operand;
- definitional equalities of fresh constants are asserted unguarded (they
  cannot constrain the inputs).

Declarations are block-scoped: TSIR local ids are the source names, so a
`let` that shadows an outer local reuses its id, and every path that
leaves the block (normally, or by `break`/`continue`) gets the outer
binding back. A `for` loop's init declarations and a `for…of` binding leave
scope with the loop.

Loops (`for`, `while`, `do…while`) unroll to N iterations; `break` and
`continue` (with or without a label) join the loop's exits or its update. A
live path that still satisfies the loop condition after the last iteration
asserts `bound-exceeded`, which the script forbids. `for…of` runs iteration
k only on paths where the array has more than k elements. Array inputs have
`(seq.len s) ≤ N`.

A state the sorts cannot represent is a **model escape**, recorded in the
`model-escape` flag rather than dropped: today an array read out of bounds
(JavaScript yields `undefined`).

Unsupported statement or expression forms (calls other than the four
`Math` rounding members of one number, heap writes through a
field or index place, `throw`, `try`, `??`, type tests, object and array
literals, reference equality on objects, values of unencoded types) are
collected from every branch and iteration into `EncodeResult.unsupported`.

## 6. What BOUNDED means

The driver solves each query in tiers on the same script:

1. **exact** — `(not model-escape)`, `(not model-fail)`: a model is an
   *exact* counterexample. Every value on its path is determined by the
   EL-COMP-006 tables, so replay on the real TypeScript must confirm it; a
   non-confirming exact counterexample is an encoder bug. `model-fail` also
   covers what replay cannot reproduce: an order comparison with a
   fraction, a `===` of two fractions or the rounding of a fraction (the
   solver's real need not be a binary64 value)
   and a number input, input array element or record field read that is an
   unsafe integer (the Int payload may be one no binary64 value
   represents).
2. **havoc** (when some operator can fail) — `(not model-escape)`: a model
   is a non-exact counterexample that only replay can confirm. This tier
   contains the exact one, so the driver asks it first: unsat settles the
   query, sat then asks the exact tier for an exact model.
3. **escape** (when an escape is possible) — `model-escape` under the
   requires alone, without the query's goal: satisfiable means the answer is
   `unknown`.

BOUNDED is reported only when every tier is unsat and no unsupported form
was met. It means: no input satisfying the requires, whose loops iterate at
most N times per entry and whose array inputs have at most N elements,
violates the property — over every JavaScript number (NaN, ±Infinity,
fractions, unsafe integers and −0 included) and every dense array (an array
input with holes, such as `new Array<number>(2)`, reads `undefined`, which
the element sort cannot hold: it is outside the analyzed domain). It is not
a proof for unbounded inputs, and Z3 is never part of a PROVEN claim (ADR-EL-015).

## 7. Replay (the only way to REFUTED)

A counterexample becomes evidence only after replay on the real TypeScript
(TSL-S8, ADR-EL-015); `packages/smt/src/reify.ts` implements it.

- **Decoding.** A parameter the model does not bind is unconstrained by
  the query: it gets its type's deterministic default (`0`, `""`, `false`,
  the literal, `[]`) and is recorded in the evidence's `defaulted`. A
  parameter the model binds to a value its type cannot hold (a JsNum that
  is not one, `jsNaN` for the literal type `1`, an integer no binary64
  value represents) is an encoder bug, never defaulted. `jsInt n` (also
  `(- n)`) decodes to the number `n`, `jsNaN`/`jsPosInf`/`jsNegInf` to
  `NaN`/`Infinity`/`-Infinity`, strings from their UTF-16 unit sequences,
  arrays element by element, and a record `(mk:R v1 … vn)` to a plain
  object with R's declared fields (an unbound record parameter gets the
  record of its fields' defaults).
- **Fractions.** `(jsFrac k f)` is the number k + f. Replay decodes it
  first to the binary64 number nearest that value (refused when that
  number is an integer), then, when that does not confirm, maps each
  distinct value to a distinct element of a fixed representative set, equal
  values to the same one. The sets are tried in order (`0.5, 1.5, 2.5, …`,
  then `-0.5, -1.5, …`) and the evidence records the values used
  (`fractions`).
- **Requires.** The decoded inputs must satisfy every requires under real
  JavaScript; otherwise the attempt is unconfirmed.
- **The port.** Execution is behind `ReplayTarget` (`replay-target.ts`):
  `replay({ module, fn, modulePath, args })` resolves, and never rejects,
  with what the real TypeScript did as a `TsReplay`. `replayCounterexample`
  takes the target as a required option (there is no default), so smt
  imports no execution code. The cli composes the production target (drt's
  isolated runner, one module state per call); smt's tests use an
  in-process import and a scripted table. The rules below are stated over
  `TsReplay` and are tested through the port.
- **Confirmation.** The module export is called once per attempt.
  - `threw` confirms (the bounded encoding has no throwing path).
  - `returned` is judged: for `spec` the real result must violate an
    ensures, for `no-fail` it must not be a safe integer.
  - `outside` never confirms. It is a call-stack `RangeError` (stack
    overflow is excluded by the realm assumption "bounded recursion depth",
    ADR-EL-012, so it is not a throw), or a result, or an argument the call
    left behind, carrying facts the structured clone erases (a class
    instance, an accessor, symbol keys, an array hole). The attempt is
    unconfirmed with the reason `outside the model: <reason>`.
  - `failed` never confirms. It is a runner failure (a module that does not
    load, a result or argument the structured clone rejects, a worker that
    died) or a timeout. The attempt is unconfirmed with the reason
    `replay failed: <reason>`.
- **Block and re-solve.** A havoc counterexample that no decoding
  confirms is not given up at once: the class of models whose every
  decoding was replayed (every value the model gives a bound parameter,
  fractions by their exact value) is excluded, and the query's havoc tier
  is solved again at the counterexample's depth, for a bounded number of
  rounds (3 by default). A position may stay fractional with another
  magnitude. Each new model is replayed as
  above; only a confirming execution makes REFUTED, and the evidence then
  carries the model that confirmed and the number of rounds. An unsat
  re-solve means only that no other class exists: the answer stays
  unconfirmed, never BOUNDED. An exact counterexample is never re-solved.
- **Unconfirmed** answers carry their reason: an exact counterexample
  (§6) that execution does not confirm is an encoder bug; a havoc one may
  be an over-approximation artifact. An `outside` or `failed` run is
  neither: its reason is the target's (above), and the block-and-re-solve
  rounds continue past it like past any other unconfirmed attempt.
