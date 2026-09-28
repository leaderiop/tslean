# EL-COMP-010 — SMT analyzer encoding (bounded)

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-010 |
> | Revision | 1.0 |
> | Effective Date | 2026-09-27 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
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
  (jsFrac (fnum Int) (fden Int))
  jsNaN
  jsPosInf
  jsNegInf
)))
```

−0 folds into `jsInt 0` per spec 006 §2. Numeric operators are total
`define-fun` wrappers with NaN propagation:

```smt
(define-fun numAdd ((a JsNum) (b JsNum)) JsNum
  (ite (and (is-jsInt a) (is-jsInt b)) (jsInt (+ (payload a) (payload b))) jsNaN))
```

Comparisons return `Bool` with `false` for non-jsInt operands.

## 3. Strings

`Seq (_ BitVec 16)` — one UTF-16 code unit per element. String literals are
`str.++` chains of `seq.unit ((_ int2bv 16) code)` per character. Z3's
native code-point string theory is not used (doc 11 risk).

## 4. Records and arrays

Records become algebraic datatypes with one constructor per record decl.
Arrays become sequences of the element sort with `(seq.len s) ≤ N`.
Element field writes reconstruct via the record constructor and update the
sequence with `seq.update`.

## 5. Bounds and the bound-exceeded flag

Loops unroll to N iterations. The loop condition still holding after the
last unrolled iteration asserts `bound-exceeded`. Unsupported statement or
expression forms also assert it. A BOUNDED result with `bound-exceeded =
true` is an under-approximation: the solver explored only the first N
iterations.

## 6. What BOUNDED means

A BOUNDED result means: the property was checked for all inputs whose loop
iteration counts are ≤ N and whose statement forms are supported. The
result is sound within those bounds — no false PROVEN verdicts — but it is
not a proof for unbounded inputs. The `EncodeResult.unsupported` list
records which forms were not encoded, so the caller can assess the gap.
